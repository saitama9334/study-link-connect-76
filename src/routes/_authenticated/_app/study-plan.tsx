import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { generatePlanAssistant, type AiPlan } from "@/lib/studyPlan.functions";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { BookOpen, CalendarDays, Check, Loader2, Plus, Trash2, Wand2, X } from "lucide-react";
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

type Src = Source & { ingestion_status: string; chars: number };

export function extractionScore(s: Pick<Src, "ingestion_status" | "chars"> | undefined): number {
  if (!s) return 0;
  if (s.ingestion_status === "completed") return s.chars > 0 ? 100 : 80;
  if (s.ingestion_status === "processing") return 50;
  if (s.ingestion_status === "queued") return 20;
  return 0;
}

export function planPercent(
  plan: Pick<Plan, "source_progress"> & { ai_plan?: AiPlan | null; completed_tasks?: string[] },
  srcMap?: Map<string, Pick<Src, "ingestion_status" | "chars">>,
): number {
  const ids = Object.keys(plan.source_progress ?? {});
  const parts: number[] = [];
  if (ids.length) {
    const studied = ids.reduce((a, id) => a + (plan.source_progress[id] ?? 0), 0) / ids.length;
    parts.push(studied);
    if (srcMap) parts.push(ids.reduce((a, id) => a + extractionScore(srcMap.get(id)), 0) / ids.length);
  }
  const total = plan.ai_plan?.days.reduce((a, d) => a + d.tasks.length, 0) ?? 0;
  if (total) parts.push(((plan.completed_tasks?.length ?? 0) / total) * 100);
  if (!parts.length) return 0;
  return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
}

function StudyPlanPage() {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null)); }, []);

  const plansQ = useQuery({
    queryKey: ["study-plans", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("study_plans").select("*").order("deadline", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data as unknown as FullPlan[];
    },
  });
  const sourcesQ = useQuery({
    queryKey: ["plan-sources", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("library_items").select("id,title,type,ingestion_status,pdf_text").order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((d) => ({ id: d.id, title: d.title, type: d.type, ingestion_status: d.ingestion_status, chars: d.pdf_text?.length ?? 0 })) as Src[];
    },
    // Keep progress live while any source is still extracting
    refetchInterval: (q) => ((q.state.data as Src[] | undefined)?.some((s) => s.ingestion_status === "queued" || s.ingestion_status === "processing") ? 4000 : false),
  });
  const sources = sourcesQ.data ?? [];
  const sourceMap = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);

  const key = ["study-plans", userId];
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<FullPlan> }) => {
      const { error } = await supabase.from("study_plans").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<FullPlan[]>(key);
      qc.setQueryData<FullPlan[]>(key, (old) => old?.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      return { prev };
    },
    onError: (e: Error, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); toast.error(e.message); },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("study_plans").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-secondary">Study Plan</h1>
        <p className="mt-1 text-sm text-muted-foreground">Set a goal and deadline, pick sources from My Library, and let the assistant split it into daily chunks.</p>
      </div>

      <NewPlan userId={userId} sources={sources} onCreated={() => qc.invalidateQueries({ queryKey: key })} />

      {plansQ.isLoading || !userId ? (
        <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (plansQ.data ?? []).length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No plans yet. Create your first one above.</p>
      ) : (
        (plansQ.data ?? []).map((p) => (
          <PlanCard key={p.id} plan={p} sources={sources} sourceMap={sourceMap}
            onPatch={(patch) => update.mutate({ id: p.id, patch })}
            onDelete={() => remove.mutate(p.id)}
            onRefresh={() => qc.invalidateQueries({ queryKey: key })} />
        ))
      )}
    </div>
  );
}

type FullPlan = Plan & { ai_plan: AiPlan | null; completed_tasks: string[] };

function statusLabel(s?: Src) {
  if (!s) return { text: "Removed", cls: "text-muted-foreground" };
  if (s.ingestion_status === "completed") return { text: s.chars ? `Extracted · ${s.chars.toLocaleString()} chars` : "Ready", cls: "text-primary" };
  if (s.ingestion_status === "processing") return { text: "Extracting…", cls: "text-muted-foreground" };
  if (s.ingestion_status === "queued") return { text: "Queued", cls: "text-muted-foreground" };
  return { text: "Extraction failed", cls: "text-destructive" };
}

function PlanCard({ plan: p, sources, sourceMap, onPatch, onDelete, onRefresh }: {
  plan: FullPlan; sources: Src[]; sourceMap: Map<string, Src>;
  onPatch: (patch: Partial<FullPlan>) => void; onDelete: () => void; onRefresh: () => void;
}) {
  const runAi = useServerFn(generatePlanAssistant);
  const [aiBusy, setAiBusy] = useState(false);
  const pct = planPercent(p, sourceMap);
  const daysLeft = p.deadline ? Math.ceil((new Date(p.deadline).getTime() - Date.now()) / 86400000) : null;
  const unused = sources.filter((s) => !(s.id in p.source_progress));
  const ai = p.ai_plan;
  const done = new Set(p.completed_tasks ?? []);
  const todayStr = new Date().toISOString().slice(0, 10);

  async function askAi() {
    setAiBusy(true);
    try { await runAi({ data: { planId: p.id } }); toast.success("Daily plan ready"); onRefresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Assistant failed"); }
    finally { setAiBusy(false); }
  }
  const setProgress = (sid: string, v: number) => onPatch({ source_progress: { ...p.source_progress, [sid]: v } });

  return (
    <Card className="space-y-5 p-5">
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
            {p.topics.map((t) => (
              <Badge key={t} variant="outline" className="gap-1">{t}
                <button aria-label={`Remove ${t}`} onClick={() => onPatch({ topics: p.topics.filter((x) => x !== t) })}><X className="h-3 w-3" /></button>
              </Badge>
            ))}
          </div>
        </div>
        <Button size="icon" variant="ghost" onClick={onDelete} aria-label="Delete plan"><Trash2 className="h-4 w-4" /></Button>
      </div>

      <div>
        <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Overall progress</span><span>{pct}%</span></div>
        <Progress value={pct} />
        <p className="mt-1 text-[11px] text-muted-foreground">Combines text extracted from your sources, how far you've studied each one, and daily tasks ticked off.</p>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-secondary">Sources</h3>
        {Object.keys(p.source_progress).length === 0 && <p className="text-xs text-muted-foreground">No sources yet — add some from My Library below.</p>}
        {Object.entries(p.source_progress).map(([sid, val]) => {
          const s = sourceMap.get(sid);
          const st = statusLabel(s);
          return (
            <div key={sid} className="rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-secondary">{s?.title ?? "Removed source"}</div>
                  <div className={`flex items-center gap-1 text-[11px] ${st.cls}`}>
                    {s?.ingestion_status === "processing" && <Loader2 className="h-3 w-3 animate-spin" />}{st.text}
                  </div>
                </div>
                <Button size="icon" variant="ghost" aria-label="Remove source" onClick={() => {
                  const next = { ...p.source_progress }; delete next[sid]; onPatch({ source_progress: next });
                }}><X className="h-4 w-4" /></Button>
              </div>
              <div className="mt-2 grid grid-cols-[70px_1fr_40px] items-center gap-2 text-[11px] text-muted-foreground">
                <span>Extracted</span><Progress value={extractionScore(s)} className="h-1.5" /><span className="text-right tabular-nums">{extractionScore(s)}%</span>
                <span>Studied</span>
                <input type="range" min={0} max={100} step={5} defaultValue={val} className="w-full accent-[hsl(var(--primary))]" aria-label="Studied"
                  onPointerUp={(e) => setProgress(sid, Number((e.target as HTMLInputElement).value))}
                  onKeyUp={(e) => setProgress(sid, Number((e.target as HTMLInputElement).value))} />
                <span className="text-right tabular-nums">{val}%</span>
              </div>
            </div>
          );
        })}
        {unused.length > 0 && (
          <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value=""
            onChange={(e) => e.target.value && setProgress(e.target.value, 0)}>
            <option value="">+ Add a source from My Library…</option>
            {unused.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        )}
      </div>

      <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-secondary"><Wand2 className="h-4 w-4 text-primary" /> Plan assistant</h3>
          <Button size="sm" onClick={askAi} disabled={aiBusy}>
            {aiBusy ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Wand2 className="mr-2 h-3.5 w-3.5" />}
            {ai ? "Regenerate" : "Build my daily plan"}
          </Button>
        </div>
        {!ai && !aiBusy && <p className="text-xs text-muted-foreground">Suggests topics, splits them into daily chunks up to your deadline, and picks the best sources from My Library.</p>}
        {aiBusy && <p className="text-xs text-muted-foreground">Reading your library and planning… this can take up to a minute.</p>}
        {ai && (
          <>
            <p className="text-sm text-secondary">{ai.summary}</p>
            {ai.topics.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">Suggested topics</div>
                <div className="flex flex-wrap gap-1.5">
                  {ai.topics.map((t) => {
                    const has = p.topics.includes(t);
                    return (
                      <button key={t} disabled={has} onClick={() => onPatch({ topics: [...p.topics, t].slice(0, 20) })}
                        className="rounded-full border px-2.5 py-0.5 text-xs transition-colors hover:border-primary disabled:opacity-50">
                        {has ? <Check className="mr-1 inline h-3 w-3" /> : <Plus className="mr-1 inline h-3 w-3" />}{t}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {ai.recommended.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">Recommended from My Library</div>
                <ul className="space-y-1.5">
                  {ai.recommended.map((r) => {
                    const tracked = r.sourceId in p.source_progress;
                    return (
                      <li key={r.sourceId} className="flex items-center gap-2 text-sm">
                        <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1"><span className="font-medium text-secondary">{sourceMap.get(r.sourceId)?.title ?? "Source"}</span> <span className="text-xs text-muted-foreground">— {r.reason}</span></span>
                        <Button size="sm" variant="outline" disabled={tracked} onClick={() => setProgress(r.sourceId, 0)}>{tracked ? "Added" : "Add"}</Button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground">Daily chunks</div>
              {ai.days.map((d) => (
                <div key={d.day} className={`rounded-lg border bg-background p-3 ${d.date === todayStr ? "border-primary" : ""}`}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-secondary">Day {d.day} · {d.focus}</span>
                    <span className="text-muted-foreground">{d.date === todayStr ? "Today" : new Date(d.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                  </div>
                  <ul className="space-y-1">
                    {d.tasks.map((t) => {
                      const isDone = done.has(t.id);
                      return (
                        <li key={t.id}>
                          <label className="flex cursor-pointer items-start gap-2 text-sm">
                            <input type="checkbox" className="mt-1 accent-[hsl(var(--primary))]" checked={isDone}
                              onChange={() => onPatch({ completed_tasks: isDone ? [...done].filter((x) => x !== t.id) : [...done, t.id] })} />
                            <span className={isDone ? "text-muted-foreground line-through" : "text-secondary"}>
                              {t.text} <span className="text-xs text-muted-foreground">· {t.minutes} min{t.sourceId && sourceMap.get(t.sourceId) ? ` · ${sourceMap.get(t.sourceId)!.title}` : ""}</span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function NewPlan({ userId, sources, onCreated }: { userId: string | null; sources: Src[]; onCreated: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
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
      source_progress: Object.fromEntries(picked.map((id) => [id, 0])),
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    setTitle(""); setGoal(""); setDeadline(""); setTopics(""); setPicked([]);
    toast.success("Plan created");
    onCreated();
  }

  return (
    <Card className="grid gap-3 p-5 md:grid-cols-2">
      <Input placeholder="Plan name, e.g. Biology final" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Deadline" />
      <Textarea placeholder="Goal, e.g. Score 80%+ on the final" value={goal} onChange={(e) => setGoal(e.target.value)} rows={2} className="md:col-span-2" />
      <Input placeholder="Topics, comma separated" value={topics} onChange={(e) => setTopics(e.target.value)} className="md:col-span-2" />
      {sources.length > 0 && (
        <div className="md:col-span-2">
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">Sources from My Library</div>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {sources.map((s) => {
              const on = picked.includes(s.id);
              return (
                <button key={s.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])}
                  className={`max-w-[220px] truncate rounded-full border px-2.5 py-0.5 text-xs transition-colors ${on ? "border-primary bg-primary/10 text-primary" : "hover:border-primary"}`}>
                  {s.title}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <Button onClick={create} disabled={busy || !title.trim()} className="md:col-span-2 md:justify-self-end">
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />} Create plan
      </Button>
    </Card>
  );
}
