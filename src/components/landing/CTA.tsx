import { ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";

export function CTA() {
  return (
    <section className="px-6 pb-24">
      <Reveal
        direction="scale"
        className="container mx-auto max-w-6xl"
      >
        <div className="animate-gradient relative overflow-hidden rounded-3xl bg-[image:var(--gradient-hero)] p-12 text-center shadow-[var(--shadow-lg)] md:p-20">
          <div className="animate-float-slow pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div
            className="animate-float-slow pointer-events-none absolute -bottom-20 -right-20 h-64 w-64 rounded-full bg-white/10 blur-3xl"
            style={{ animationDelay: "-4s" }}
          />
          <h2 className="text-balance text-4xl font-bold tracking-tight text-primary-foreground md:text-5xl">
            Your next study partner is one click away.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-primary-foreground/85">
            Join thousands of students learning together on StudyLink. Free to start.
          </p>
          <div className="mt-8">
            <Button
              asChild
              size="lg"
              className="press-scale group h-12 bg-background px-7 text-base text-primary shadow-lg transition-all hover:scale-105 hover:bg-background/90"
            >
              <Link to="/auth">
                Get Started Free{" "}
                <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
