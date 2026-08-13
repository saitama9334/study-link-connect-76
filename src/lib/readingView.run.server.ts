import { generateText } from "ai";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { buildReadingPrompt, type ReadingStyleValue } from "@/lib/readingView.server";

type SupabaseLike = {
  from: (table: string) => any;
};

export async function runReadingEnhancement(
  supabase: SupabaseLike,
  itemId: string,
  style: ReadingStyleValue,
) {
  const { data: item, error } = await supabase
    .from("library_items")
    .select("id,title,type,pdf_text")
    .eq("id", itemId)
    .maybeSingle();

  if (error) throw new Error(error.message ?? "Could not load this source");
  if (!item) throw new Error("Source not found");

  const raw = (item.pdf_text ?? "").trim();
  if (raw.length < 50) {
    throw new Error("Not enough extracted text yet — run extraction first, then try again.");
  }

  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("AI is not configured yet. Please try again in a moment.");

  const gateway = createLovableAiGatewayProvider(key);
  const model = gateway("google/gemini-2.5-flash");
  const source = raw.slice(0, 40_000);

  try {
    const { text } = await generateText({
      model,
      messages: [
        { role: "system", content: buildReadingPrompt(style) },
        {
          role: "user",
          content: `Title: ${item.title}\nSource type: ${item.type}\n\n---\n${source}`,
        },
      ],
    });

    const markdown = (text ?? "").trim();
    if (!markdown) throw new Error("The AI returned an empty response. Please try again.");
    return { markdown, style };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/429|rate limit/i.test(msg)) throw new Error("Too many requests right now — please retry in a few seconds.");
    if (/402|payment|credit/i.test(msg)) throw new Error("AI credits are exhausted. Add credits to continue.");
    throw new Error(`Couldn't generate the reading view: ${msg}`);
  }
}
