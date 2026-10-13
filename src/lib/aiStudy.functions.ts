import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MODES = ["study_guide", "quiz", "flashcards", "notes", "summary"] as const;
type Mode = (typeof MODES)[number];

function buildPrompt(mode: Mode, text: string, title: string) {
  const base = `You are an expert study coach. Use ONLY the source material below to produce output.\n\nTITLE: ${title}\n\nSOURCE:\n"""${text.slice(0, 60000)}"""\n\n`;
  switch (mode) {
    case "study_guide":
      return base + `Produce a comprehensive study guide. Return STRICT JSON with shape: {"title": string, "sections": [{"heading": string, "summary": string, "key_points": string[]}]}.`;
    case "quiz":
      return base + `Generate 8 quiz questions mixing multiple-choice and short-answer. Return STRICT JSON: {"title": string, "questions": [{"q": string, "type": "mcq"|"short", "choices"?: string[], "answer": string, "explanation": string}]}.`;
    case "flashcards":
      return base + `Generate 12 high-yield flashcards. Return STRICT JSON: {"title": string, "cards": [{"front": string, "back": string}]}.`;
    case "notes":
      return base + `Create concise, well-structured study notes in Markdown. Return STRICT JSON: {"title": string, "markdown": string}.`;
    case "summary":
      return base + `Write a tight 200-word summary plus 5 key takeaways. Return STRICT JSON: {"title": string, "summary": string, "takeaways": string[]}.`;
  }
}

export const generateStudyContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      itemId: z.string().uuid().nullable(),
      mode: z.enum(MODES),
      title: z.string().min(1),
      text: z.string().min(1).max(200_000),
    }),
  )
  .handler(async ({ data, context }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("AI is not configured.");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "You produce strictly valid JSON only. No prose, no markdown fences." },
          { role: "user", content: buildPrompt(data.mode, data.text, data.title) },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (res.status === 429) throw new Error("AI rate limit reached. Please try again shortly.");
    if (res.status === 402) throw new Error("AI credits exhausted. Please add credits in Settings.");
    if (!res.ok) throw new Error(`AI error: ${res.status}`);

    const json = await res.json();
    const raw = String(json?.choices?.[0]?.message?.content ?? "{}")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```\s*$/, "");
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      try {
        parsed = m ? JSON.parse(m[0]) : { raw };
      } catch {
        parsed = { raw };
      }
    }

    const { data: saved, error } = await context.supabase
      .from("ai_study_outputs")
      .insert({
        user_id: context.userId,
        item_id: data.itemId,
        mode: data.mode,
        title: data.title,
        content: parsed as never,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return saved;
  });
