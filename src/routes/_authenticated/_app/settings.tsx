import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/settings")({
  head: () => ({ meta: [{ title: "Settings — StudyLink" }] }),
  component: () => <ComingSoon title="Settings" description="Account preferences, notifications, and privacy." />,
});
