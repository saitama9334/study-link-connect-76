import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { generateText } from "ai";

const inputSchema = z.object({
  itemId: z.string().uuid(),
});

export const enhanceTextForReading = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => inputSchema.parse(data))
  .handler(async ({ data, context }) => {
    const supabase = context.supabase;
    const { data: item, error } = await supabase
      .from("library_items")
      .select("id,title,type,pdf_text")
      .eq("id", data.itemId)
      .single();
    if (error || !item) throw new Error("Source not found");
    const raw = (item.pdf_text ?? "").trim();
    if (raw.length < 50) throw new Error("Not enough text to enhance yet.");

    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-2.5-flash");

    // Cap input to keep it fast/cheap
    const source = raw.slice(0, 40_000);

    const { text } = await generateText({
      model,
      messages: [
        {
          role: "system",
          content: [
            "You transform raw extracted study material into an engaging, easy-to-read markdown article.",
            "Rules:",
            "- Preserve every fact, definition, formula and example from the source. Do NOT invent content.",
            "- Add a punchy title (H1), then organize with clear H2/H3 sections.",
            "- Use short paragraphs, bullet lists, numbered steps, and > callouts for key ideas.",
            "- Bold important terms. Wrap formulas in inline code or block code.",
            "- Sprinkle relevant emojis in headings sparingly (max 1 per heading) to make it inviting.",
            "- End with a compact 'Key takeaways' bullet list (3–6 items).",
            "- Output pure GitHub-flavored markdown only. No preamble, no closing remarks.",
          ].join("\n"),
        },
        {
          role: "user",
          content: `Title: ${item.title}\nSource type: ${item.type}\n\n---\n${source}`,
        },
      ],
    });

    return { markdown: text };
  });
