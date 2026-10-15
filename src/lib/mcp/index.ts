import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listLibraryItems from "./tools/list-library-items";
import getSourceText from "./tools/get-source-text";
import listStudyGoals from "./tools/list-study-goals";
import createStudyGoal from "./tools/create-study-goal";
import logStudySession from "./tools/log-study-session";
import getProgressSummary from "./tools/get-progress-summary";
import listStudyOutputs from "./tools/list-study-outputs";

// The OAuth issuer must be the direct Supabase host; the project ref is the only
// value that survives publish unchanged and Vite inlines it at build time.
const projectRef = import.meta.env['VITE_SUPABASE_PROJECT_ID'] ?? "project-ref-unset";

export default defineMcp({
  name: "study-connect-hub",
  title: "Study Connect Hub",
  version: "0.1.0",
  instructions:
    "Tools for StudyLink. Browse the signed-in student's library sources and their extracted text, review and create study goals, log study sessions, and summarize recent study progress, and read generated Study Tools materials.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    listLibraryItems,
    getSourceText,
    listStudyGoals,
    createStudyGoal,
    logStudySession,
    getProgressSummary,
    listStudyOutputs,
  ],
});
