import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_study_goals",
  title: "List study goals",
  description: "List the signed-in user's StudyLink study goals with their targets and status.",
  inputSchema: {
    status: z.string().optional().describe("Filter by goal status, e.g. active or completed."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ status }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    let query = supabase
      .from("study_goals")
      .select("id, title, subject, target_minutes, target_date, status, created_at")
      .order("created_at", { ascending: false });
    if (status?.trim()) query = query.eq("status", status.trim());

    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };

    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { goals: data ?? [] },
    };
  },
});
