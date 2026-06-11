import { ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function CTA() {
  return (
    <section className="px-6 pb-24">
      <div className="container mx-auto max-w-6xl overflow-hidden rounded-3xl bg-[image:var(--gradient-hero)] p-12 text-center shadow-[var(--shadow-lg)] md:p-20">
        <h2 className="text-balance text-4xl font-bold tracking-tight text-primary-foreground md:text-5xl">
          Your next study partner is one click away.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-primary-foreground/85">
          Join thousands of students learning together on StudyLink. Free to start.
        </p>
        <div className="mt-8">
          <Button asChild size="lg" className="h-12 bg-background px-7 text-base text-primary hover:bg-background/90">
            <Link to="/auth">Get Started Free <ArrowRight className="ml-1 h-4 w-4" /></Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
