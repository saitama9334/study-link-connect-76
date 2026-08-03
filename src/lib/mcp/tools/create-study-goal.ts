import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "create_study_goal",
  title: "Create study goal",
  description: "Create a new StudyLink study goal for the signed-in user.",
  inputSchema: {
    title: z.string().describe("Short name for the goal."),
    subject: z.string().optional().describe("Subject the goal belongs to."),
    target_minutes: z.number().optional().describe("Total minutes to study for this goal."),
    target_date: z.string().optional().describe("Target completion date as YYYY-MM-DD."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ title, subject, target_minutes, target_date }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const clean = title.trim();
    if (!clean) return { content: [{ type: "text", text: "Title is required" }], isError: true };

    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("study_goals")
      .insert({
        user_id: ctx.getUserId()!,
        title: clean,
        subject: subject?.trim() || null,
        target_minutes: target_minutes && target_minutes > 0 ? Math.round(target_minutes) : 600,
        target_date: target_date?.trim() || null,
      })
      .select()
      .single();

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: `Created goal "${data.title}".` }],
      structuredContent: { goal: data },
    };
  },
});
