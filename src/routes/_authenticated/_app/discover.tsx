import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/discover")({
  head: () => ({ meta: [{ title: "Discover — StudyLink" }] }),
  component: () => <ComingSoon title="Discover study partners" description="Smart matching, compatibility scores, and filters. Building this next." />,
});
