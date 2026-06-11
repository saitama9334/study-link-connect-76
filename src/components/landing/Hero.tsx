import { ArrowRight, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import heroImg from "@/assets/hero-illustration.jpg";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-[image:var(--gradient-subtle)]" />
      <div className="absolute left-1/2 top-0 -z-10 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />

      <div className="container mx-auto grid max-w-7xl items-center gap-12 px-6 py-20 md:py-28 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col items-start">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-muted-foreground shadow-[var(--shadow-sm)]">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Smart matching for serious learners
          </div>

          <h1 className="text-balance text-5xl font-bold leading-[1.05] tracking-tight text-secondary md:text-6xl lg:text-7xl">
            Find Your Study Partner.{" "}
            <span className="bg-[image:var(--gradient-hero)] bg-clip-text text-transparent">
              Achieve More Together.
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-lg text-muted-foreground md:text-xl">
            Connect with students who share your goals, subjects, and learning interests. Match, message, and grow together.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-12 bg-[image:var(--gradient-hero)] px-6 text-base text-primary-foreground shadow-[var(--shadow-lg)] transition-all hover:translate-y-[-1px] hover:shadow-[var(--shadow-glow)]">
              <Link to="/auth">Get Started <ArrowRight className="ml-1 h-4 w-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
              <a href="#features">Learn More</a>
            </Button>
          </div>

          <div className="mt-10 flex items-center gap-6 text-sm text-muted-foreground">
            <div className="flex -space-x-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-8 w-8 rounded-full border-2 border-background bg-[image:var(--gradient-hero)]" style={{ opacity: 0.6 + i * 0.1 }} />
              ))}
            </div>
            <span><strong className="text-foreground">10,000+</strong> students learning together</span>
          </div>
        </div>

        <div className="relative">
          <div className="absolute -inset-4 -z-10 rounded-3xl bg-[image:var(--gradient-hero)] opacity-20 blur-2xl" />
          <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-[var(--shadow-lg)]">
            <img
              src={heroImg}
              alt="Two students studying together with shared notes and books"
              width={1280}
              height={960}
              className="h-auto w-full"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
