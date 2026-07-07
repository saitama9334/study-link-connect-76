import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const LOVABLE_AI = "https://ai.gateway.lovable.dev/v1";

function requireLovableKey() {
  const k = process.env.LOVABLE_API_KEY;
  if (!k) throw new Error("AI is not configured.");
  return k;
}

async function startRun(supabaseClient: any, itemId: string, userId: string): Promise<string | null> {
  const { data } = await supabaseClient
    .from("library_ingestion_runs")
    .insert({ item_id: itemId, user_id: userId, status: "processing" } as never)
    .select("id")
    .single();
  return (data as any)?.id ?? null;
}

async function finishRun(
  supabaseClient: any,
  runId: string | null,
  outcome: { status: "completed" | "failed"; extracted_text?: string | null; error?: string | null },
) {
  if (!runId) return;
  await supabaseClient
    .from("library_ingestion_runs")
    .update({
      status: outcome.status,
      extracted_text: outcome.extracted_text ?? null,
      char_count: outcome.extracted_text ? outcome.extracted_text.length : null,
      error: outcome.error ?? null,
      finished_at: new Date().toISOString(),
    } as never)
    .eq("id", runId);
}

// ---------- Website ingestion via Firecrawl ----------
async function scrapeWebsite(url: string): Promise<{ markdown: string; title: string; description: string | null }> {
  const fcKey = process.env.FIRECRAWL_API_KEY;
  if (!fcKey) throw new Error("Firecrawl is not connected.");
  const { default: Firecrawl } = await import("@mendable/firecrawl-js");
  const fc = new Firecrawl({ apiKey: fcKey });
  let result: any;
  try {
    result = await fc.scrape(url, { formats: ["markdown"], onlyMainContent: true });
  } catch (e: any) {
    throw new Error(`Couldn't fetch that page: ${e?.message ?? "scrape failed"}`);
  }
  const markdown: string = (result?.markdown as string) ?? (result?.data?.markdown as string) ?? "";
  const meta = result?.metadata ?? result?.data?.metadata ?? {};
  const title: string = (meta?.title as string) || url;
  if (!markdown || markdown.length < 50) {
    throw new Error("Could not extract meaningful text from that URL.");
  }
  return { markdown, title, description: (meta?.description as string) ?? null };
}

export const ingestWebsite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: z.string().url() }).parse)
  .handler(async ({ data, context }) => {
    // Insert a queued row first so the UI can show progress
    const { data: item, error: insErr } = await context.supabase
      .from("library_items")
      .insert({
        user_id: context.userId,
        type: "website" as never,
        title: data.url,
        url: data.url,
        ingestion_status: "processing",
      } as never)
      .select("id,title")
      .single();
    if (insErr || !item) throw new Error(insErr?.message ?? "Insert failed");
    const runId = await startRun(context.supabase, item.id, context.userId);
    try {
      const { markdown, title, description } = await scrapeWebsite(data.url);
      await context.supabase
        .from("library_items")
        .update({
          title: title.slice(0, 180),
          description,
          pdf_text: markdown,
          ingestion_status: "completed",
          ingestion_error: null,
        } as never)
        .eq("id", item.id);
      await finishRun(context.supabase, runId, { status: "completed", extracted_text: markdown });
      return { id: item.id, title: title.slice(0, 180) };
    } catch (e: any) {
      await context.supabase
        .from("library_items")
        .update({ ingestion_status: "failed", ingestion_error: e?.message ?? "Failed" } as never)
        .eq("id", item.id);
      await finishRun(context.supabase, runId, { status: "failed", error: e?.message ?? "Failed" });
      throw e;
    }
  });

// ---------- YouTube ingestion ----------
function extractYouTubeId(url: string): string | null {
  const cleaned = url.trim();
  // Handle bare 11-char IDs
  if (/^[\w-]{11}$/.test(cleaned)) return cleaned;
  const patterns = [
    /(?:youtube\.com|youtube-nocookie\.com|m\.youtube\.com)\/(?:watch\?[^#]*?[?&]?v=|embed\/|shorts\/|live\/|v\/)([\w-]{11})/,
    /youtu\.be\/([\w-]{11})/,
    /[?&]v=([\w-]{11})/,
  ];
  for (const re of patterns) {
    const m = cleaned.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

// Extract a balanced JSON object from `html` starting right after `marker`.
function extractBalancedJSON(html: string, marker: string): any | null {
  const idx = html.indexOf(marker);
  if (idx < 0) return null;
  const start = html.indexOf("{", idx);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let j = start; j < html.length; j++) {
    const c = html[j];
    if (esc) { esc = false; continue; }
    if (c === "\\") { esc = true; continue; }
    if (c === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(html.slice(start, j + 1)); } catch { return null; }
      }
    }
  }
  return null;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/\n/g, " ");
}

async function fetchTranscriptFromBaseUrl(baseUrl: string): Promise<string> {
  const url = baseUrl.replace(/\\u0026/g, "&");
  // Try native XML first, then json3 fallback
  const xmlRes = await fetch(url);
  if (xmlRes.ok) {
    const xml = await xmlRes.text();
    if (xml.includes("<text")) {
      const parts = Array.from(xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)).map((mm) => decodeXmlEntities(mm[1]));
      const t = parts.join(" ").replace(/\s+/g, " ").trim();
      if (t) return t;
    }
  }
  const jsonUrl = url + (url.includes("?") ? "&" : "?") + "fmt=json3";
  const jRes = await fetch(jsonUrl);
  if (jRes.ok) {
    const j = await jRes.json().catch(() => null) as any;
    const events = j?.events as Array<{ segs?: Array<{ utf8?: string }> }> | undefined;
    if (events?.length) {
      const t = events
        .flatMap((e) => (e.segs ?? []).map((s) => s.utf8 ?? ""))
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      if (t) return t;
    }
  }
  return "";
}

async function fetchYoutubeTranscript(videoId: string): Promise<{ transcript: string; title: string }> {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}&hl=en&bpctr=9999999999&has_verified=1`;
  const res = await fetch(watchUrl, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      "accept-language": "en-US,en;q=0.9",
    },
  });
  if (!res.ok) throw new Error(`YouTube fetch failed (${res.status}). The video may be private, age-restricted, or region-blocked.`);
  const html = await res.text();

  const player = extractBalancedJSON(html, "ytInitialPlayerResponse");
  const title: string =
    player?.videoDetails?.title ??
    (html.match(/<title>([^<]+)<\/title>/)?.[1]?.replace(/ - YouTube$/, "").trim() ?? `YouTube video ${videoId}`);

  // Detect unplayable content upfront
  const playability = player?.playabilityStatus?.status;
  if (playability && playability !== "OK") {
    const reason = player?.playabilityStatus?.reason || "Video is not playable.";
    throw new Error(`Can't access this video: ${reason}`);
  }

  const tracks: Array<{ baseUrl: string; languageCode: string; kind?: string; name?: { simpleText?: string } }> =
    player?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];

  if (!tracks.length) {
    throw new Error("This video has no captions/transcript available. Try a video that shows the CC button.");
  }

  // Prefer manual English, then any English (auto), then first available
  const preferred =
    tracks.find((t) => t.languageCode === "en" && !t.kind) ||
    tracks.find((t) => t.languageCode?.startsWith("en")) ||
    tracks[0];

  let transcript = await fetchTranscriptFromBaseUrl(preferred.baseUrl);

  // If preferred failed, try every remaining track
  if (!transcript) {
    for (const t of tracks) {
      if (t === preferred) continue;
      transcript = await fetchTranscriptFromBaseUrl(t.baseUrl);
      if (transcript) break;
    }
  }

  if (!transcript) throw new Error("Transcript was empty — captions may be disabled on this video.");
  return { transcript, title };
}

export const ingestYoutube = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: z.string().url() }).parse)
  .handler(async ({ data, context }) => {
    const id = extractYouTubeId(data.url);
    if (!id) throw new Error("That doesn't look like a YouTube URL.");
    const { data: item, error: insErr } = await context.supabase
      .from("library_items")
      .insert({
        user_id: context.userId,
        type: "youtube" as never,
        title: data.url,
        url: data.url,
        ingestion_status: "processing",
      } as never)
      .select("id,title")
      .single();
    if (insErr || !item) throw new Error(insErr?.message ?? "Insert failed");
    const runId = await startRun(context.supabase, item.id, context.userId);
    try {
      const { transcript, title } = await fetchYoutubeTranscript(id);
      await context.supabase
        .from("library_items")
        .update({
          title: title.slice(0, 180),
          pdf_text: transcript,
          ingestion_status: "completed",
          ingestion_error: null,
        } as never)
        .eq("id", item.id);
      await finishRun(context.supabase, runId, { status: "completed", extracted_text: transcript });
      return { id: item.id, title: title.slice(0, 180) };
    } catch (e: any) {
      await context.supabase
        .from("library_items")
        .update({ ingestion_status: "failed", ingestion_error: e?.message ?? "Failed" } as never)
        .eq("id", item.id);
      await finishRun(context.supabase, runId, { status: "failed", error: e?.message ?? "Failed" });
      throw e;
    }
  });

// ---------- Media (image / audio / video) processing ----------
async function runMediaExtraction(
  supabaseClient: any,
  item: { id: string; type: string; title: string; storage_path: string | null; mime_type: string | null },
): Promise<string> {
  if (!item.storage_path) throw new Error("No file to process.");
  const { data: signed, error: signErr } = await supabaseClient.storage
    .from("library")
    .createSignedUrl(item.storage_path, 600);
  if (signErr || !signed) throw new Error(signErr?.message ?? "Could not access file.");
  const signedUrl = signed.signedUrl;
  const key = requireLovableKey();
  const kind = item.type;

  if (kind === "image") {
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
    return j?.choices?.[0]?.message?.content ?? "";
  }

  if (kind === "audio" || kind === "video" || kind === "recording") {
    const fileRes = await fetch(signedUrl);
    if (!fileRes.ok) throw new Error("Could not download media file.");
    const blob = await fileRes.blob();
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
    return tJson?.text ?? "";
  }

  throw new Error("Unsupported media type.");
}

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
    if (item.pdf_text && item.pdf_text.length > 200) return { id: item.id, cached: true };

    await context.supabase
      .from("library_items")
      .update({ ingestion_status: "processing", ingestion_error: null } as never)
      .eq("id", item.id);
    const runId = await startRun(context.supabase, item.id, context.userId);
    try {
      const extractedText = await runMediaExtraction(context.supabase, item as any);
      if (!extractedText || extractedText.length < 20) {
        throw new Error("Could not extract meaningful content from that file.");
      }
      const { error: upErr } = await context.supabase
        .from("library_items")
        .update({
          pdf_text: extractedText,
          ingestion_status: "completed",
          ingestion_error: null,
        } as never)
        .eq("id", item.id);
      if (upErr) throw new Error(upErr.message);
      await finishRun(context.supabase, runId, { status: "completed", extracted_text: extractedText });
      return { id: item.id, chars: extractedText.length };
    } catch (e: any) {
      await context.supabase
        .from("library_items")
        .update({ ingestion_status: "failed", ingestion_error: e?.message ?? "Failed" } as never)
        .eq("id", item.id);
      await finishRun(context.supabase, runId, { status: "failed", error: e?.message ?? "Failed" });
      throw e;
    }
  });

// ---------- Retry (works for website / youtube / media) ----------
export const retryIngestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ itemId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: item, error } = await context.supabase
      .from("library_items")
      .select("id,type,title,url,storage_path,mime_type")
      .eq("id", data.itemId)
      .maybeSingle();
    if (error || !item) throw new Error("Item not found.");

    await context.supabase
      .from("library_items")
      .update({ ingestion_status: "processing", ingestion_error: null } as never)
      .eq("id", item.id);
    const runId = await startRun(context.supabase, item.id, context.userId);
    try {
      const kind = item.type as string;
      let extracted = "";
      if (kind === "website") {
        if (!item.url) throw new Error("Missing URL to retry.");
        const { markdown, title, description } = await scrapeWebsite(item.url);
        extracted = markdown;
        await context.supabase.from("library_items").update({
          title: title.slice(0, 180), description, pdf_text: markdown,
          ingestion_status: "completed", ingestion_error: null,
        } as never).eq("id", item.id);
      } else if (kind === "youtube") {
        if (!item.url) throw new Error("Missing URL to retry.");
        const id = extractYouTubeId(item.url);
        if (!id) throw new Error("Not a YouTube URL.");
        const { transcript, title } = await fetchYoutubeTranscript(id);
        extracted = transcript;
        await context.supabase.from("library_items").update({
          title: title.slice(0, 180), pdf_text: transcript,
          ingestion_status: "completed", ingestion_error: null,
        } as never).eq("id", item.id);
      } else {
        const text = await runMediaExtraction(context.supabase, item as any);
        if (!text || text.length < 20) throw new Error("Could not extract meaningful content.");
        extracted = text;
        await context.supabase.from("library_items").update({
          pdf_text: text, ingestion_status: "completed", ingestion_error: null,
        } as never).eq("id", item.id);
      }
      await finishRun(context.supabase, runId, { status: "completed", extracted_text: extracted });
      return { id: item.id, ok: true };
    } catch (e: any) {
      await context.supabase
        .from("library_items")
        .update({ ingestion_status: "failed", ingestion_error: e?.message ?? "Failed" } as never)
        .eq("id", item.id);
      await finishRun(context.supabase, runId, { status: "failed", error: e?.message ?? "Failed" });
      throw e;
    }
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
        ingestion_status: "queued",
      } as never)
      .select("id,title")
      .single();
    if (error) throw new Error(error.message);
    return item;
  });
