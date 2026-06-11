import { Sparkles } from "lucide-react";

export function ComingSoon({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <div className="rounded-3xl border border-border bg-card p-12 text-center shadow-[var(--shadow-sm)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[image:var(--gradient-hero)] shadow-[var(--shadow-md)]">
          <Sparkles className="h-6 w-6 text-primary-foreground" />
        </div>
        <h1 className="mt-6 text-3xl font-bold tracking-tight text-secondary">{title}</h1>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">{description}</p>
        <p className="mt-6 text-sm font-medium text-primary">Coming soon</p>
      </div>
    </div>
  );
}
