import { Link } from "@tanstack/react-router";
import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Navbar() {
  return (
    <header className="animate-fade-in-down sticky top-0 z-50 w-full border-b border-border/60 bg-background/80 backdrop-blur-lg">
      <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link to="/" className="group flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[image:var(--gradient-hero)] shadow-[var(--shadow-md)] transition-transform group-hover:rotate-6 group-hover:scale-110">
            <GraduationCap className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-secondary">StudyLink</span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          <a href="#features" className="story-link text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Features</a>
          <a href="#how" className="story-link text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">How it works</a>
          <a href="#testimonials" className="story-link text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Students</a>
        </nav>

        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="press-scale hidden sm:inline-flex">
            <Link to="/auth">Log in</Link>
          </Button>
          <Button asChild size="sm" className="press-scale hover-glow bg-[image:var(--gradient-hero)] text-primary-foreground shadow-[var(--shadow-md)]">
            <Link to="/auth">Get Started</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
