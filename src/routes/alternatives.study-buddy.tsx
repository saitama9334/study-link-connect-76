import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { ArrowRight, Check, X } from "lucide-react";

export const Route = createFileRoute("/alternatives/study-buddy")({
  head: () => ({
    meta: [
      { title: "StudyLink vs StudyBuddy: Best Study Partner Platforms in 2026" },
      {
        name: "description",
        content:
          "Comparing StudyLink and StudyBuddy alternatives? See how smart matching, shared libraries, and progress tracking stack up against generic study-buddy directories.",
      },
      { property: "og:type", content: "article" },
      { property: "og:title", content: "StudyLink vs StudyBuddy: The Best Study Partner Platform" },
      {
        property: "og:description",
        content:
          "A side-by-side look at StudyLink's matching-first approach versus generic study-buddy directories.",
      },
      { property: "og:url", content: "/alternatives/study-buddy" },
    ],
    links: [{ rel: "canonical", href: "/alternatives/study-buddy" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: "StudyLink vs StudyBuddy: Best Study Partner Platforms in 2026",
          description:
            "How StudyLink's smart matching, shared library, and progress tracking compare to generic study-buddy alternatives.",
          author: { "@type": "Organization", name: "StudyLink" },
          publisher: { "@type": "Organization", name: "StudyLink" },
        }),
      },
    ],
  }),
  component: StudyBuddyAlternative,
});

const rows: { feature: string; studylink: boolean; generic: boolean; note?: string }[] = [
  { feature: "Compatibility scoring across subjects, goals, skill level, and availability", studylink: true, generic: false },
  { feature: "Shared resource library with notes, PDFs, and links", studylink: true, generic: false },
  { feature: "AI study tools (summaries, flashcards, source chat)", studylink: true, generic: false },
  { feature: "Progress tracking: streaks, weekly hours, milestones", studylink: true, generic: false },
  { feature: "Public directory of profiles to browse", studylink: true, generic: true },
  { feature: "In-app messaging with your partners", studylink: true, generic: true },
];

function StudyBuddyAlternative() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-sm font-medium uppercase tracking-wider text-primary">Comparison</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-secondary md:text-5xl">
          StudyLink vs StudyBuddy: which study partner platform actually helps you learn?
        </h1>
        <p className="mt-6 text-lg text-muted-foreground">
          If you searched for a <strong>study buddy</strong>, a <strong>StudyBuddy alternative</strong>, or the best
          study partner app, you probably found two very different things: directories that list strangers, and
          platforms built around matching, accountability, and shared work. StudyLink is the second kind.
        </p>

        <section className="mt-12 space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight text-secondary">The short version</h2>
          <p className="text-muted-foreground">
            Generic study-buddy sites and Discord-style servers give you a wall of profiles and hope you click.
            StudyLink pairs you with people who share your subjects, skill level, weekly availability, and specific
            learning goals — then gives you the tools to actually study together: a shared library, AI study tools,
            in-app chat, and progress tracking so you both stay accountable.
          </p>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold tracking-tight text-secondary">Feature comparison</h2>
          <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-sm)]">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Feature</th>
                  <th className="px-4 py-3 text-center">StudyLink</th>
                  <th className="px-4 py-3 text-center">Generic study-buddy sites</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.feature} className="border-t border-border">
                    <td className="px-4 py-3 text-foreground">{r.feature}</td>
                    <td className="px-4 py-3 text-center">
                      {r.studylink ? <Check className="mx-auto h-4 w-4 text-success" /> : <X className="mx-auto h-4 w-4 text-muted-foreground" />}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {r.generic ? <Check className="mx-auto h-4 w-4 text-success" /> : <X className="mx-auto h-4 w-4 text-muted-foreground" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-12 space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight text-secondary">Why matching beats browsing</h2>
          <p className="text-muted-foreground">
            Most people who post on generic study-buddy directories never hear back. Compatibility-based matching
            surfaces the handful of people you're most likely to click with — same subjects, similar level, overlapping
            schedule — so the first message you send is to someone who is actually a fit.
          </p>
        </section>

        <section className="mt-12 space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight text-secondary">Shared library and AI study tools</h2>
          <p className="text-muted-foreground">
            StudyLink turns your notes, PDFs, YouTube lectures, and websites into a shared library. From any source you
            can generate summaries, flashcards, and study guides, or open a chat that answers questions grounded in the
            material. Generic study-partner sites stop at the introduction — StudyLink is where you actually work
            together.
          </p>
        </section>

        <section className="mt-12 space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight text-secondary">Accountability that sticks</h2>
          <p className="text-muted-foreground">
            Streaks, weekly hours, milestone badges, and goal tracking are built into StudyLink. Your partner can see
            your progress (only what you choose to share), which turns a study partnership into a real habit instead of
            a one-time coffee.
          </p>
        </section>

        <section className="mt-16 rounded-2xl border border-border bg-[image:var(--gradient-subtle)] p-8 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-secondary">Ready to try a smarter study-buddy alternative?</h2>
          <p className="mt-3 text-muted-foreground">
            Create a free StudyLink account and get your first compatibility matches in under two minutes.
          </p>
          <Button asChild size="lg" className="mt-6 bg-[image:var(--gradient-hero)] text-primary-foreground">
            <Link to="/auth">
              Get started free <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </section>
      </main>
      <Footer />
    </div>
  );
}
