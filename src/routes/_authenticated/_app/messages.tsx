import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/messages")({
  head: () => ({ meta: [{ title: "Messages — StudyLink" }] }),
  component: () => <ComingSoon title="Messages" description="Real-time one-on-one chat with your study partners." />,
});
