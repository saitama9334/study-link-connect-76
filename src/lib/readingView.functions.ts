import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { generateText } from "ai";

const STYLES = ["default", "fun_story", "study_notes", "exam_prep", "eli5"] as const;
type ReadingStyle = (typeof STYLES)[number];

const inputSchema = z.object({
  itemId: z.string().uuid(),
  style: z.enum(STYLES).optional().default("default"),
});

function styleInstructions(style: ReadingStyle): string {
  switch (style) {
    case "fun_story":
      return [
        "Rewrite as a FUN, engaging story or narrative journey.",
        "Use vivid analogies, characters, and playful language while keeping ALL facts accurate.",
        "Structure with a catchy H1 title, chapter-like H2 sections, and a punchy '🎯 Key takeaways' list at the end.",
      ].join(" ");
    case "study_notes":
      return [
        "Format as CONCISE, well-structured study notes.",
        "Heavy use of H2/H3 headings, tight bullet lists, bold key terms, and numbered steps.",
        "Include a compact 'Key takeaways' section at the end.",
      ].join(" ");
    case "exam_prep":
      return [
        "Format as focused EXAM PREP material.",
        "Include: 'Must-know facts', 'Common pitfalls', a short 'Practice questions' section (with answers hidden under bold 'Answer:' lines), and mnemonics where useful.",
        "End with a 'Quick recap' bullet list.",
      ].join(" ");
    case "eli5":
      return [
        "Explain like I'm 5: use very simple language, short sentences, and everyday analogies.",
        "Keep every fact from the source but strip jargon. Add friendly emojis in headings.",
        "End with a tiny 'Remember this' bullet list.",
      ].join(" ");
    case "default":
    default:
      return [
        "Transform into an engaging, easy-to-read markdown article.",
        "Punchy H1 title, clear H2/H3 sections, short paragraphs, bullet lists and > callouts for key ideas.",
        "End with a compact 'Key takeaways' list (3–6 items).",
      ].join(" ");
  }
}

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

    const source = raw.slice(0, 40_000);

    const { text } = await generateText({
      model,
      messages: [
        {
          role: "system",
          content: [
            "You reformat raw study material into engaging markdown.",
            "Rules:",
            "- Preserve every fact, definition, formula and example from the source. Do NOT invent content.",
            "- Bold important terms. Wrap formulas in inline code or block code.",
            "- Sprinkle relevant emojis in headings sparingly (max 1 per heading).",
            "- Output pure GitHub-flavored markdown only. No preamble, no closing remarks.",
            "",
            "STYLE DIRECTIVE:",
            styleInstructions(data.style),
          ].join("\n"),
        },
        {
          role: "user",
          content: `Title: ${item.title}\nSource type: ${item.type}\n\n---\n${source}`,
        },
      ],
    });

    return { markdown: text, style: data.style };
  });
