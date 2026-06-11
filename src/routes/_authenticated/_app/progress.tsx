import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/progress")({
  head: () => ({ meta: [{ title: "Progress — StudyLink" }] }),
  component: () => <ComingSoon title="Progress tracker" description="Goals, streaks, and weekly progress, visualized." />,
});
