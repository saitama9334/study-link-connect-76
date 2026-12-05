import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { sourcePercent } from "./studyPlanProgress";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AiPlan = {
  summary: string;
  topics: string[];
  days: { day: number; date: string; focus: string; tasks: { id: string; text: string; sourceId: string | null; minutes: number }[] }[];
  recommended: { sourceId: string; reason: string }[];
  generated_at?: string;
};

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "topics", "days", "recommended"],
  properties: {
    summary: { type: "string" },
    topics: { type: "array", items: { type: "string" } },
    days: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["day", "focus", "tasks"],
        properties: {
          day: { type: "integer" },
          focus: { type: "string" },
          tasks: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["text", "sourceId", "minutes"],
              properties: {
                text: { type: "string" },
                sourceId: { type: ["string", "null"] },
                minutes: { type: "integer" },
              },
            },
          },
        },
      },
    },
    recommended: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["sourceId", "reason"],
        properties: { sourceId: { type: "string" }, reason: { type: "string" } },
      },
    },
  },
};

export const generatePlanAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ planId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("AI is not configured.");
    const sb = context.supabase;

    const { data: plan, error } = await sb.from("study_plans").select("*").eq("id", data.planId).maybeSingle();
    if (error || !plan) throw new Error("Plan not found");
    const { data: items, error: itemsError } = await sb
      .from("library_items")
      .select("id,title,type,tags,pdf_text,ingestion_status")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(40);

    if (itemsError) throw new Error(itemsError.message);
    const tracked = (plan.source_progress ?? {}) as Record<string, number>;
    const progressPlan = { source_progress: tracked, ai_plan: plan.ai_plan as AiPlan | null, completed_tasks: plan.completed_tasks ?? [] };

    const today = new Date();
    const deadline = plan.deadline ? new Date(plan.deadline) : null;
    const daysAvail = deadline
      ? Math.max(1, Math.min(30, Math.ceil((deadline.getTime() - today.getTime()) / 86400000)))
      : 7;

    const library = (items ?? [])
      .map((i) => `- id=${i.id} | ${i.type} | "${i.title}" | tags: ${(i.tags ?? []).join(", ")} | selected: ${i.id in tracked} | extraction: ${i.ingestion_status} | extracted characters: ${i.pdf_text?.length ?? 0} | progress: ${sourcePercent(progressPlan, i.id, { ingestion_status: i.ingestion_status, chars: i.pdf_text?.length ?? 0 })}% | excerpt: ${(i.pdf_text ?? "").slice(0, 400).replace(/\s+/g, " ")}`)
      .join("\n");

    const prompt = `Build a study plan.
PLAN: ${plan.title}
GOAL: ${plan.goal ?? "(none)"}
EXISTING TOPICS: ${(plan.topics ?? []).join(", ") || "(none)"}
DAYS AVAILABLE: ${daysAvail} (day 1 is today)

LIBRARY SOURCES:
${library || "(empty)"}

Prioritize selected sources for daily tasks. Source progress includes extraction readiness: extracted text is not evidence that the student has read or mastered it. Do not tell the student they have studied halfway merely because a source is 50% ready. Use extraction status to schedule source preparation when text is not ready. Recommend unselected library sources separately rather than assigning them unless needed.

Return: a 1-2 sentence summary; 4-10 topics to cover; exactly ${daysAvail} days, each with a short focus and 2-4 bite-sized tasks (15-60 minutes) — set sourceId to a library id from the list when a task uses it, else null; and up to 5 recommended library sources (only ids from the list) with a one-line reason. Never invent ids.`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        reasoning_effort: "low",
        stream: true,
        messages: [
          { role: "system", content: "You are a practical study-planning coach." },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_schema", json_schema: { name: "study_plan", strict: true, schema } },
      }),
    });
    if (res.status === 429) throw new Error("AI is busy right now. Please try again in a minute.");
    if (res.status === 402) throw new Error("AI credits are used up. Add credits to keep using the assistant.");
    if (!res.ok || !res.body) throw new Error(`AI error (${res.status})`);

    // Consume SSE stream
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let out = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith("data:")) continue;
        const payload = t.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          out += JSON.parse(payload)?.choices?.[0]?.delta?.content ?? "";
        } catch { /* partial */ }
      }
    }

    let parsed: AiPlan;
    try { parsed = JSON.parse(out); } catch { throw new Error("The assistant returned an unreadable plan. Try again."); }

    const validIds = new Set((items ?? []).map((i) => i.id));
    const plan2: AiPlan = {
      summary: parsed.summary,
      topics: parsed.topics.slice(0, 12),
      days: parsed.days.slice(0, daysAvail).map((d, idx) => {
        const date = new Date(today.getTime() + idx * 86400000).toISOString().slice(0, 10);
        return {
          day: idx + 1,
          date,
          focus: d.focus,
          tasks: d.tasks.map((t, j) => ({
            id: `${idx}-${j}`,
            text: t.text,
            minutes: t.minutes,
            sourceId: t.sourceId && validIds.has(t.sourceId) ? t.sourceId : null,
          })),
        };
      }),
      recommended: parsed.recommended.filter((r) => validIds.has(r.sourceId)).slice(0, 5),
      generated_at: new Date().toISOString(),
    };

    const { error: upErr } = await sb
      .from("study_plans")
      .update({ ai_plan: plan2 as never, completed_tasks: [] })
      .eq("id", data.planId);
    if (upErr) throw new Error(upErr.message);
    return plan2;
  });
