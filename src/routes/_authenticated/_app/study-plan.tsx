import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CalendarDays, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

type Plan = {
  id: string;
  title: string;
  goal: string | null;
  deadline: string | null;
  topics: string[];
  source_progress: Record<string, number>;
};
type Source = { id: string; title: string; type: string };

export const Route = createFileRoute("/_authenticated/_app/study-plan")({
  head: () => ({
    meta: [
      { title: "Study Plan — StudyLink" },
      { name: "description", content: "Set study goals, deadlines and topics, and track your progress through each source." },
      { property: "og:title", content: "Study Plan — StudyLink" },
      { property: "og:description", content: "Plan goals and deadlines, then track progress per source." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: StudyPlanPage,
});

export function planPercent(plan: Pick<Plan, "source_progress">): number {
  const vals = Object.values(plan.source_progress ?? {});
  if (vals.length === 0) return 0;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

function StudyPlanPage() {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null)); }, []);

  const plansQ = useQuery({
    queryKey: ["study-plans", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("study_plans").select("*").order("deadline", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data as unknown as Plan[];
    },
  });
  const sourcesQ = useQuery({
    queryKey: ["plan-sources", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("library_items").select("id,title,type").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Source[];
    },
  });
  const sources = sourcesQ.data ?? [];
  const sourceMap = new Map(sources.map((s) => [s.id, s]));

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Plan> }) => {
      const { error } = await supabase.from("study_plans").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["study-plans", userId] }),
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("study_plans").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["study-plans", userId] }),
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-secondary">Study Plan</h1>
        <p className="mt-1 text-sm text-muted-foreground">Set a goal, a deadline and topics, then track how far you are through each source.</p>
      </div>

      <NewPlan userId={userId} onCreated={() => qc.invalidateQueries({ queryKey: ["study-plans", userId] })} />

      {plansQ.isLoading || !userId ? (
        <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (plansQ.data ?? []).length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No plans yet. Create your first one above.</p>
      ) : (
        (plansQ.data ?? []).map((p) => {
          const pct = planPercent(p);
          const daysLeft = p.deadline ? Math.ceil((new Date(p.deadline).getTime() - Date.now()) / 86400000) : null;
          const unused = sources.filter((s) => !(s.id in p.source_progress));
          return (
            <Card key={p.id} className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-secondary">{p.title}</h2>
                  {p.goal && <p className="mt-1 text-sm text-muted-foreground">{p.goal}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {p.deadline && (
                      <Badge variant={daysLeft !== null && daysLeft < 0 ? "destructive" : "secondary"}>
                        <CalendarDays className="mr-1 h-3 w-3" />
                        {new Date(p.deadline).toLocaleDateString()} · {daysLeft !== null && daysLeft < 0 ? "overdue" : `${daysLeft} days left`}
                      </Badge>
                    )}
                    {p.topics.map((t) => <Badge key={t} variant="outline">{t}</Badge>)}
                  </div>
                </div>
                <Button size="icon" variant="ghost" onClick={() => remove.mutate(p.id)} aria-label="Delete plan"><Trash2 className="h-4 w-4" /></Button>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Overall progress</span><span>{pct}%</span></div>
                <Progress value={pct} />
              </div>

              <div className="space-y-3">
                {Object.entries(p.source_progress).map(([sid, val]) => (
                  <div key={sid} className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-secondary">{sourceMap.get(sid)?.title ?? "Removed source"}</div>
                      <input
                        type="range" min={0} max={100} step={5} defaultValue={val}
                        className="w-full accent-[hsl(var(--primary))]"
                        aria-label="Progress"
                        onMouseUp={(e) => update.mutate({ id: p.id, patch: { source_progress: { ...p.source_progress, [sid]: Number((e.target as HTMLInputElement).value) } } })}
                        onTouchEnd={(e) => update.mutate({ id: p.id, patch: { source_progress: { ...p.source_progress, [sid]: Number((e.target as HTMLInputElement).value) } } })}
                        onKeyUp={(e) => update.mutate({ id: p.id, patch: { source_progress: { ...p.source_progress, [sid]: Number((e.target as HTMLInputElement).value) } } })}
                      />
                    </div>
                    <span className="w-10 text-right text-sm tabular-nums">{val}%</span>
                    <Button size="icon" variant="ghost" aria-label="Remove source" onClick={() => {
                      const next = { ...p.source_progress }; delete next[sid];
                      update.mutate({ id: p.id, patch: { source_progress: next } });
                    }}><X className="h-4 w-4" /></Button>
                  </div>
                ))}
                {unused.length > 0 && (
                  <select
                    className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                    value=""
                    onChange={(e) => e.target.value && update.mutate({ id: p.id, patch: { source_progress: { ...p.source_progress, [e.target.value]: 0 } } })}
                  >
                    <option value="">+ Track a source from your library…</option>
                    {unused.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                  </select>
                )}
              </div>
            </Card>
          );
        })
      )}
    </div>
  );
}

function NewPlan({ userId, onCreated }: { userId: string | null; onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [deadline, setDeadline] = useState("");
  const [topics, setTopics] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!userId || !title.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("study_plans").insert({
      user_id: userId,
      title: title.trim().slice(0, 120),
      goal: goal.trim() || null,
      deadline: deadline || null,
      topics: topics.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20),
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    setTitle(""); setGoal(""); setDeadline(""); setTopics("");
    toast.success("Plan created");
    onCreated();
  }

  return (
    <Card className="grid gap-3 p-5 md:grid-cols-2">
      <Input placeholder="Plan name, e.g. Biology final" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Deadline" />
      <Textarea placeholder="Goal, e.g. Score 80%+ on the final" value={goal} onChange={(e) => setGoal(e.target.value)} rows={2} className="md:col-span-2" />
      <Input placeholder="Topics, comma separated" value={topics} onChange={(e) => setTopics(e.target.value)} className="md:col-span-2" />
      <Button onClick={create} disabled={busy || !title.trim()} className="md:col-span-2 md:justify-self-end">
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />} Create plan
      </Button>
    </Card>
  );
}
