import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const LOVABLE_AI = "https://ai.gateway.lovable.dev/v1";

function requireLovableKey() {
  const k = process.env.LOVABLE_API_KEY;
  if (!k) throw new Error("AI is not configured.");
  return k;
}

// ---------- Website ingestion via Firecrawl ----------
export const ingestWebsite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: z.string().url() }).parse)
  .handler(async ({ data, context }) => {
    const fcKey = process.env.FIRECRAWL_API_KEY;
    if (!fcKey) throw new Error("Firecrawl is not connected.");
    const { default: Firecrawl } = await import("@mendable/firecrawl-js");
    const fc = new Firecrawl({ apiKey: fcKey });
    let result: any;
    try {
      result = await fc.scrape(data.url, { formats: ["markdown"], onlyMainContent: true });
    } catch (e: any) {
      throw new Error(`Couldn't fetch that page: ${e?.message ?? "scrape failed"}`);
    }
    const markdown: string =
      (result?.markdown as string) ??
      (result?.data?.markdown as string) ??
      "";
    const meta = result?.metadata ?? result?.data?.metadata ?? {};
    const title: string = (meta?.title as string) || data.url;
    if (!markdown || markdown.length < 50) {
      throw new Error("Could not extract meaningful text from that URL.");
    }
    const { data: item, error } = await context.supabase
      .from("library_items")
      .insert({
        user_id: context.userId,
        type: "website" as never,
        title: title.slice(0, 180),
        description: (meta?.description as string) ?? null,
        url: data.url,
        pdf_text: markdown,
      })
      .select("id,title")
      .single();
    if (error) throw new Error(error.message);
    return item;
  });

// ---------- YouTube ingestion ----------
function extractYouTubeId(url: string): string | null {
  const m =
    url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{11})/) ||
    url.match(/[?&]v=([\w-]{11})/);
  return m?.[1] ?? null;
}

async function fetchYoutubeTranscript(videoId: string): Promise<{ transcript: string; title: string }> {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}&hl=en`;
  const html = await (await fetch(watchUrl, {
    headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
  })).text();
  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  const title = titleMatch ? titleMatch[1].replace(/ - YouTube$/, "").trim() : `YouTube video ${videoId}`;
  const m = html.match(/"captionTracks":(\[[^\]]+\])/);
  if (!m) throw new Error("No captions available for this video.");
  const tracks = JSON.parse(m[1]) as Array<{ baseUrl: string; languageCode: string; kind?: string }>;
  if (!tracks.length) throw new Error("No captions available for this video.");
  const preferred =
    tracks.find((t) => t.languageCode === "en" && !t.kind) ||
    tracks.find((t) => t.languageCode === "en") ||
    tracks[0];
  const xml = await (await fetch(preferred.baseUrl.replace(/\\u0026/g, "&"))).text();
  const parts = Array.from(xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)).map((mm) =>
    mm[1]
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\n/g, " "),
  );
  const transcript = parts.join(" ").replace(/\s+/g, " ").trim();
  if (!transcript) throw new Error("Transcript was empty.");
  return { transcript, title };
}

export const ingestYoutube = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: z.string().url() }).parse)
  .handler(async ({ data, context }) => {
    const id = extractYouTubeId(data.url);
    if (!id) throw new Error("That doesn't look like a YouTube URL.");
    const { transcript, title } = await fetchYoutubeTranscript(id);
    const { data: item, error } = await context.supabase
      .from("library_items")
      .insert({
        user_id: context.userId,
        type: "youtube" as never,
        title: title.slice(0, 180),
        url: data.url,
        pdf_text: transcript,
      })
      .select("id,title")
      .single();
    if (error) throw new Error(error.message);
    return item;
  });

// ---------- Media (image / audio / video) processing ----------
export const processMediaItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ itemId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: item, error: itemErr } = await context.supabase
      .from("library_items")
      .select("id,type,title,storage_path,mime_type,pdf_text")
      .eq("id", data.itemId)
      .maybeSingle();
    if (itemErr || !item) throw new Error("Item not found.");
    if (item.pdf_text && item.pdf_text.length > 200) {
      return { id: item.id, cached: true };
    }
    if (!item.storage_path) throw new Error("No file to process.");

    const { data: signed, error: signErr } = await context.supabase.storage
      .from("library")
      .createSignedUrl(item.storage_path, 600);
    if (signErr || !signed) throw new Error(signErr?.message ?? "Could not access file.");
    const signedUrl = signed.signedUrl;

    const key = requireLovableKey();
    const kind = item.type as string;
    let extractedText = "";

    if (kind === "image") {
      // Vision: extract text + describe with Gemini
      const res = await fetch(`${LOVABLE_AI}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            {
              role: "system",
              content:
                "Extract ALL readable text from the image verbatim, then add a short description of any diagrams/figures. Output plain text only.",
            },
            {
              role: "user",
              content: [
                { type: "text", text: `Extract everything from this image titled "${item.title}".` },
                { type: "image_url", image_url: { url: signedUrl } },
              ],
            },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Image extraction failed: ${res.status} ${await res.text().catch(() => "")}`);
      const j = await res.json();
      extractedText = j?.choices?.[0]?.message?.content ?? "";
    } else if (kind === "audio" || kind === "video" || kind === "recording") {
      // Download file and forward to transcription endpoint
      const fileRes = await fetch(signedUrl);
      if (!fileRes.ok) throw new Error("Could not download media file.");
      const blob = await fileRes.blob();
      // Guess extension for filename
      const mime = item.mime_type || blob.type || "audio/webm";
      const ext =
        mime.includes("wav") ? "wav" :
        mime.includes("mp3") || mime.includes("mpeg") ? "mp3" :
        mime.includes("m4a") || mime.includes("mp4") ? "m4a" :
        mime.includes("ogg") ? "ogg" :
        mime.includes("webm") ? "webm" : "webm";
      const form = new FormData();
      form.append("model", "openai/gpt-4o-mini-transcribe");
      form.append("file", blob, `media.${ext}`);
      const tRes = await fetch(`${LOVABLE_AI}/audio/transcriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
      });
      if (!tRes.ok) throw new Error(`Transcription failed: ${tRes.status} ${await tRes.text().catch(() => "")}`);
      const tJson = await tRes.json();
      extractedText = tJson?.text ?? "";
    } else {
      throw new Error("Unsupported media type.");
    }

    if (!extractedText || extractedText.length < 20) {
      throw new Error("Could not extract meaningful content from that file.");
    }

    const { error: upErr } = await context.supabase
      .from("library_items")
      .update({ pdf_text: extractedText })
      .eq("id", item.id);
    if (upErr) throw new Error(upErr.message);
    return { id: item.id, chars: extractedText.length };
  });

// ---------- Create a recording/upload placeholder item ----------
export const createMediaItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      type: z.enum(["image", "audio", "video", "recording"]),
      title: z.string().min(1).max(180),
      storagePath: z.string().min(1),
      mimeType: z.string().min(1),
      durationSeconds: z.number().int().nonnegative().optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { data: item, error } = await context.supabase
      .from("library_items")
      .insert({
        user_id: context.userId,
        type: data.type as never,
        title: data.title,
        storage_path: data.storagePath,
        mime_type: data.mimeType,
        duration_seconds: data.durationSeconds ?? null,
      } as never)
      .select("id,title")
      .single();
    if (error) throw new Error(error.message);
    return item;
  });
