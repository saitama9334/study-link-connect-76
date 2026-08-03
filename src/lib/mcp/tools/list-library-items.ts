import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_library_items",
  title: "List library items",
  description:
    "List the signed-in user's StudyLink library sources (PDFs, links, notes, recordings, videos) with optional text search and type filter.",
  inputSchema: {
    search: z.string().optional().describe("Match against the source title."),
    type: z
      .string()
      .optional()
      .describe("Filter by source type, e.g. pdf, link, note, image, audio, video, youtube, website, recording."),
    limit: z.number().optional().describe("Maximum number of items to return (default 25)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ search, type, limit }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("library_items")
      .select("id, title, type, tags, description, ingestion_status, url, created_at")
      .order("created_at", { ascending: false })
      .limit(Math.min(Math.max(limit ?? 25, 1), 100));

    if (search?.trim()) query = query.ilike("title", `%${search.trim()}%`);
    if (type?.trim()) query = query.eq("type", type.trim());

    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };

    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { items: data ?? [] },
    };
  },
});
