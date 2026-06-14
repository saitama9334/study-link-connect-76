import { Reveal } from "@/components/ui/reveal";

const testimonials = [
  { q: "I found a calculus partner in 3 days. We went from struggling to acing the midterm.", n: "Maya R.", r: "University Student" },
  { q: "Finally a platform built for actual studying, not just chatting. The matching is scary good.", n: "Daniel K.", r: "Self-Learner" },
  { q: "My study streak is at 47 days. Having an accountability partner changes everything.", n: "Priya S.", r: "High School Student" },
];

export function Testimonials() {
  return (
    <section id="testimonials" className="py-24">
      <div className="container mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary">Loved by students</p>
          <h2 className="mt-3 text-balance text-4xl font-bold tracking-tight text-secondary md:text-5xl">
            Real partners. Real progress.
          </h2>
        </Reveal>

        <div className="mt-16 grid gap-6 md:grid-cols-3">
          {testimonials.map((t, i) => (
            <Reveal
              key={t.n}
              delay={i * 120}
              as="figure"
              className="hover-lift rounded-2xl border border-border bg-card p-7 shadow-[var(--shadow-sm)]"
            >
              <blockquote className="text-base leading-relaxed text-foreground">"{t.q}"</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-[image:var(--gradient-hero)]" />
                <div>
                  <div className="text-sm font-semibold text-secondary">{t.n}</div>
                  <div className="text-xs text-muted-foreground">{t.r}</div>
                </div>
              </figcaption>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
