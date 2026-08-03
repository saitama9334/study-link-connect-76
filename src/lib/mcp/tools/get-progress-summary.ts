import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_progress_summary",
  title: "Get progress summary",
  description:
    "Summarize the signed-in user's recent StudyLink activity: total study minutes, session count, and per-subject breakdown.",
  inputSchema: {
    days: z.number().optional().describe("Look-back window in days (default 30)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ days }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const window = Math.min(Math.max(Math.round(days ?? 30), 1), 365);
    const since = new Date(Date.now() - window * 24 * 60 * 60 * 1000).toISOString();

    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("study_sessions")
      .select("duration_minutes, subject, started_at")
      .gte("started_at", since);

    if (error) return { content: [{ type: "text", text: error.message }], isError: true };

    const sessions = data ?? [];
    const totalMinutes = sessions.reduce((sum, s) => sum + (s.duration_minutes ?? 0), 0);
    const bySubject: Record<string, number> = {};
    for (const s of sessions) {
      const key = s.subject?.trim() || "Unspecified";
      bySubject[key] = (bySubject[key] ?? 0) + (s.duration_minutes ?? 0);
    }

    const summary = {
      days: window,
      sessionCount: sessions.length,
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      minutesBySubject: bySubject,
    };

    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
      structuredContent: summary,
    };
  },
});
