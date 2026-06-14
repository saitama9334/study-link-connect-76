import { Brain, Library, MessageSquare, LineChart } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";

const features = [
  {
    icon: Brain,
    title: "Smart Matching",
    desc: "Our algorithm matches you on learning goals, subjects, skill level, and availability for the perfect study fit.",
  },
  {
    icon: Library,
    title: "Resource Library",
    desc: "Upload PDFs, save notes, and bookmark learning links. All your study materials in one organized place.",
  },
  {
    icon: MessageSquare,
    title: "Real-time Messaging",
    desc: "Chat one-on-one with study partners, share resources, and keep the conversation focused on learning.",
  },
  {
    icon: LineChart,
    title: "Progress Tracking",
    desc: "Set learning goals, build study streaks, and watch your progress unfold week after week.",
  },
];

export function Features() {
  return (
    <section id="features" className="py-24">
      <div className="container mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary">Everything you need</p>
          <h2 className="mt-3 text-balance text-4xl font-bold tracking-tight text-secondary md:text-5xl">
            Built for focused, collaborative learning
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            All the tools serious students need to find partners, organize resources, and stay accountable.
          </p>
        </Reveal>

        <div className="mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {features.map((f, i) => (
            <Reveal
              key={f.title}
              delay={i * 100}
              className="hover-lift group relative rounded-2xl border border-border bg-[image:var(--gradient-card)] p-6 shadow-[var(--shadow-sm)]"
            >
              <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-all duration-300 group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground group-hover:shadow-[var(--shadow-glow)]">
                <f.icon className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-semibold text-secondary">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
