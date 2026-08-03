import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

const MAX_CHARS = 20000;

export default defineTool({
  name: "get_source_text",
  title: "Get source text",
  description:
    "Return the extracted text of one StudyLink library source so it can be summarized, quizzed, or discussed.",
  inputSchema: {
    id: z.string().describe("The library item id, from list_library_items."),
    offset: z.number().optional().describe("Character offset to start from (for long documents)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id, offset }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("library_items")
      .select("id, title, type, ingestion_status, ingestion_error, pdf_text")
      .eq("id", id)
      .maybeSingle();

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data) return { content: [{ type: "text", text: "Source not found" }], isError: true };

    const full = data.pdf_text ?? "";
    if (!full) {
      const reason =
        data.ingestion_error ??
        `No extracted text yet (status: ${data.ingestion_status}). Open the source in StudyLink to extract or retry it.`;
      return { content: [{ type: "text", text: reason }], isError: true };
    }

    const start = Math.max(offset ?? 0, 0);
    const chunk = full.slice(start, start + MAX_CHARS);
    const nextOffset = start + chunk.length < full.length ? start + chunk.length : null;

    return {
      content: [{ type: "text", text: chunk }],
      structuredContent: {
        id: data.id,
        title: data.title,
        type: data.type,
        totalChars: full.length,
        offset: start,
        nextOffset,
      },
    };
  },
});
