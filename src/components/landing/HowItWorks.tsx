import { Reveal } from "@/components/ui/reveal";

const steps = [
  { n: "01", title: "Build your profile", desc: "Share your subjects, skill level, learning goals, and availability." },
  { n: "02", title: "Get matched", desc: "Receive compatibility scores based on goals, subjects, level, and time zone." },
  { n: "03", title: "Learn together", desc: "Connect, message, share resources, and track progress side by side." },
];

export function HowItWorks() {
  return (
    <section id="how" className="bg-secondary py-24 text-secondary-foreground">
      <div className="container mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary-glow">How it works</p>
          <h2 className="mt-3 text-balance text-4xl font-bold tracking-tight md:text-5xl">
            From signup to study session in minutes
          </h2>
        </Reveal>

        <div className="mt-16 grid gap-8 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal
              key={s.n}
              direction="left"
              delay={i * 150}
              className="hover-lift group relative rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur"
            >
              <div className="text-5xl font-bold text-primary-glow/40 transition-colors group-hover:text-primary-glow">
                {s.n}
              </div>
              <h3 className="mt-4 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-secondary-foreground/70">{s.desc}</p>
              {i < steps.length - 1 && (
                <div className="absolute right-[-16px] top-1/2 hidden h-px w-8 bg-gradient-to-r from-white/30 to-transparent md:block" />
              )}
            </Reveal>
          ))}
        </div>

        <Reveal
          direction="scale"
          delay={200}
          className="mt-16 grid gap-6 rounded-3xl border border-white/10 bg-white/5 p-8 backdrop-blur md:grid-cols-4"
        >
          {[
            { v: "40%", l: "Learning Goals" },
            { v: "30%", l: "Subjects" },
            { v: "20%", l: "Skill Level" },
            { v: "10%", l: "Availability" },
          ].map((m) => (
            <div key={m.l} className="text-center transition-transform hover:scale-110">
              <div className="animate-gradient bg-[image:var(--gradient-hero)] bg-clip-text text-4xl font-bold text-transparent">
                {m.v}
              </div>
              <div className="mt-1 text-sm text-secondary-foreground/70">{m.l}</div>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
