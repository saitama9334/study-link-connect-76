import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "log_study_session",
  title: "Log study session",
  description: "Record a completed study session for the signed-in user in StudyLink.",
  inputSchema: {
    duration_minutes: z.number().describe("How long the session lasted, in minutes."),
    subject: z.string().optional().describe("Subject studied."),
    notes: z.string().optional().describe("Notes about what was covered."),
    goal_id: z.string().optional().describe("Study goal id this session counts toward."),
    started_at: z.string().optional().describe("ISO timestamp of when the session started."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ duration_minutes, subject, notes, goal_id, started_at }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const minutes = Math.round(duration_minutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      return { content: [{ type: "text", text: "duration_minutes must be greater than 0" }], isError: true };
    }

    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("study_sessions")
      .insert({
        user_id: ctx.getUserId()!,
        duration_minutes: minutes,
        subject: subject?.trim() || null,
        notes: notes?.trim() || null,
        goal_id: goal_id?.trim() || null,
        started_at: started_at?.trim() || new Date().toISOString(),
      })
      .select()
      .single();

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: `Logged a ${minutes} minute study session.` }],
      structuredContent: { session: data },
    };
  },
});
