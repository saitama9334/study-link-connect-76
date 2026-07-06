import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/app/ComingSoon";

export const Route = createFileRoute("/_authenticated/_app/discover")({
  head: () => ({
    meta: [
      { title: "Discover study partners — StudyLink" },
      { name: "description", content: "Browse compatible study partners on StudyLink with filters for subject, skill level, availability, and learning goals." },
      { property: "og:title", content: "Discover study partners — StudyLink" },
      { property: "og:description", content: "Smart matching, compatibility scores, and filters to find your best study partner." },
      { property: "og:url", content: "/discover" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/discover" }],
  }),
  component: () => <ComingSoon title="Discover study partners" description="Smart matching, compatibility scores, and filters. Building this next." />,
});
