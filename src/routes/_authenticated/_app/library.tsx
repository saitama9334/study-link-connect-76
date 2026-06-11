import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/library")({
  head: () => ({ meta: [{ title: "My Library — StudyLink" }] }),
  component: () => <ComingSoon title="My Library" description="Upload PDFs, save notes, bookmark learning links, all in one place." />,
});
