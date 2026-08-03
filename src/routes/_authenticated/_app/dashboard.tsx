import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Compass, Library, MessageSquare, Sparkles, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — StudyLink" },
      { name: "description", content: "Your StudyLink dashboard: recent partners, active goals, upcoming sessions, and shortcuts to your library and messages." },
      { property: "og:title", content: "Dashboard — StudyLink" },
      { property: "og:description", content: "Recent partners, goals, and sessions — all in one place." },
      { property: "og:url", content: "/dashboard" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/dashboard" }],
  }),
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();
  const [name, setName] = useState<string>("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("profiles").select("display_name, onboarding_completed").eq("id", user.id).maybeSingle();
      if (!data?.onboarding_completed) { navigate({ to: "/onboarding" }); return; }
      setName(data.display_name ?? "there");
      setLoaded(true);
    })();
  }, [navigate]);

  if (!loaded) return null;

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-8">
        <p className="text-sm text-muted-foreground">Welcome back, {name}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-secondary">Your Study Dashboard</h1>
        <p className="mt-2 text-muted-foreground">Ready to find your next study partner?</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={Sparkles} label="Recommended partners" value="12" tint="from-primary/15 to-primary/5" />
        <StatCard icon={TrendingUp} label="Study streak" value="0 days" tint="from-success/15 to-success/5" />
        <StatCard icon={Library} label="Resources saved" value="0" tint="from-secondary/10 to-secondary/0" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Link to="/discover" className="group rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-sm)] transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-lg)]">
          <Compass className="h-6 w-6 text-primary" />
          <h2 className="mt-4 text-lg font-semibold text-secondary">Find study partners</h2>
          <p className="mt-1 text-sm text-muted-foreground">Browse students matched to your goals and subjects.</p>
          <Button variant="link" className="mt-3 h-auto p-0 text-primary">Discover →</Button>
        </Link>
        <Link to="/library" className="group rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-sm)] transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-lg)]">
          <Library className="h-6 w-6 text-primary" />
          <h2 className="mt-4 text-lg font-semibold text-secondary">Organize resources</h2>
          <p className="mt-1 text-sm text-muted-foreground">Upload PDFs, notes, and save useful links.</p>
          <Button variant="link" className="mt-3 h-auto p-0 text-primary">Open library →</Button>
        </Link>
        <Link to="/messages" className="group rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-sm)] transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-lg)]">
          <MessageSquare className="h-6 w-6 text-primary" />
          <h2 className="mt-4 text-lg font-semibold text-secondary">Conversations</h2>
          <p className="mt-1 text-sm text-muted-foreground">Stay in touch with your study partners.</p>
          <Button variant="link" className="mt-3 h-auto p-0 text-primary">Open messages →</Button>
        </Link>
      </div>

      <div className="mt-10 rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-sm)]">
        <h2 className="text-lg font-semibold text-secondary">Recent activity</h2>
        <p className="mt-2 text-sm text-muted-foreground">Your matches, messages, and progress milestones will show up here.</p>
        <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Nothing yet — head over to <Link to="/discover" className="font-medium text-primary hover:underline">Discover</Link> to find your first partner.
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, tint }: { icon: typeof Compass; label: string; value: string; tint: string }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br ${tint} p-6 shadow-[var(--shadow-sm)]`}>
      <Icon className="h-5 w-5 text-primary" />
      <div className="mt-4 text-3xl font-bold tracking-tight text-secondary">{value}</div>
      <div className="mt-1 text-sm text-muted-foreground">{label}</div>
    </div>
  );
}
