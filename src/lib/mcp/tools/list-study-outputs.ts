import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_study_outputs",
  title: "List generated study materials",
  description: "List the signed-in user's AI-generated Study Tools materials (study guides, quizzes, flashcards, notes, summaries).",
  inputSchema: {
    mode: z.enum(["study_guide", "quiz", "flashcards", "notes", "summary"]).optional().describe("Only return this kind of material."),
    limit: z.number().int().min(1).max(50).optional().describe("Max results, default 20."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ mode, limit }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("ai_study_outputs")
      .select("id, item_id, mode, title, content, created_at")
      .order("created_at", { ascending: false })
      .limit(limit ?? 20);
    if (mode) query = query.eq("mode", mode);
    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return { content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }] };
  },
});
