import { z } from "zod";

export const READING_STYLE_VALUES = [
  "default",
  "fun_story",
  "study_notes",
  "exam_prep",
  "eli5",
] as const;

export type ReadingStyleValue = (typeof READING_STYLE_VALUES)[number];

export const readingViewInputSchema = z.object({
  itemId: z.string().uuid(),
  style: z.enum(READING_STYLE_VALUES).optional().default("default"),
});

export function styleInstructions(style: ReadingStyleValue): string {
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

export function buildReadingPrompt(style: ReadingStyleValue) {
  return [
    "You reformat raw study material into engaging markdown.",
    "Rules:",
    "- Preserve every fact, definition, formula and example from the source. Do NOT invent content.",
    "- Bold important terms. Wrap formulas in inline code or block code.",
    "- Sprinkle relevant emojis in headings sparingly (max 1 per heading).",
    "- Output pure GitHub-flavored markdown only. No preamble, no closing remarks.",
    "",
    "STYLE DIRECTIVE:",
    styleInstructions(style),
  ].join("\n");
}
