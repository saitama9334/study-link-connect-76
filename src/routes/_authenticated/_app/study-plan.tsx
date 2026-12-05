import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { generatePlanAssistant, type AiPlan } from "@/lib/studyPlan.functions";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { extractionScore, sourcePercent, planPercent } from "@/lib/studyPlanProgress";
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
    refetchInterval: 4000,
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
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-6 p-4 md:p-8">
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
    <section className="min-w-0 space-y-5 border-t pt-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-lg font-semibold text-secondary">{p.title}</h2>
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
                <Button size="icon" variant="ghost" className="h-5 w-5 shrink-0" aria-label={`Remove ${t}`} onClick={() => onPatch({ topics: p.topics.filter((x) => x !== t) })}><X className="h-3 w-3" /></Button>
              </Badge>
            ))}
          </div>
        </div>
        <Button size="icon" variant="ghost" onClick={onDelete} aria-label="Delete plan"><Trash2 className="h-4 w-4" /></Button>
      </div>

      <div>
        <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Overall progress</span><span>{pct}%</span></div>
        <Progress value={pct} />
        
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-secondary">Sources</h3>
        {Object.keys(p.source_progress).length === 0 && <p className="text-xs text-muted-foreground">No sources yet — add some from My Library below.</p>}
        {Object.entries(p.source_progress).map(([sid]) => {
          const s = sourceMap.get(sid);
          const st = statusLabel(s);
          return (
            <div key={sid} className="min-w-0 rounded-lg border p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="break-words text-sm font-medium text-secondary">{s?.title ?? "Removed source"}</div>
                  <div className={`flex items-center gap-1 text-[11px] ${st.cls}`}>
                    {s?.ingestion_status === "processing" && <Loader2 className="h-3 w-3 animate-spin" />}{st.text}
                  </div>
                </div>
                <Button size="icon" variant="ghost" aria-label="Remove source" onClick={() => {
                  const next = { ...p.source_progress }; delete next[sid]; onPatch({ source_progress: next });
                }}><X className="h-4 w-4" /></Button>
              </div>
              <div className="mt-3 min-w-0 space-y-3 text-xs text-muted-foreground">
                <div>
                  <div className="mb-2 flex justify-between gap-2"><span>Extracted</span><span className="tabular-nums">{extractionScore(s)}%</span></div>
                  <Progress value={extractionScore(s)} className="h-1.5" />
                </div>
                <SourceSlider value={sourcePercent(p, sid, s)} title={s?.title ?? "Removed source"}
                  onCommit={(value) => setProgress(sid, value)} />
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

      <div className="min-w-0 space-y-4 border-t pt-5">
        <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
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
            <p className="break-words text-sm text-secondary">{ai.summary}</p>
            {ai.topics.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">Suggested topics</div>
                <div className="flex flex-wrap gap-1.5">
                  {ai.topics.map((t) => {
                    const has = p.topics.includes(t);
                    return (
                      <Button variant="outline" key={t} disabled={has} onClick={() => onPatch({ topics: [...p.topics, t].slice(0, 20) })}
                        className="h-auto max-w-full whitespace-normal break-words px-2.5 py-1 text-left text-xs">
                        {has ? <Check className="h-3 w-3 shrink-0" /> : <Plus className="h-3 w-3 shrink-0" />}{t}
                      </Button>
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
                      <li key={r.sourceId} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 text-sm">
                        <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="min-w-0 break-words"><span className="font-medium text-secondary">{sourceMap.get(r.sourceId)?.title ?? "Source"}</span> <span className="text-xs text-muted-foreground">— {r.reason}</span></span>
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
                  <div className="mb-3 grid min-w-0 gap-1 text-xs sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-3">
                    <span className="min-w-0 break-words font-semibold text-secondary">Day {d.day} · {d.focus}</span>
                    <span className="text-muted-foreground">{d.date === todayStr ? "Today" : new Date(d.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                  </div>
                  <ul className="space-y-1">
                    {d.tasks.map((t) => {
                      const isDone = done.has(t.id);
                      return (
                        <li key={t.id}>
                          <label className="grid grid-cols-[auto_minmax(0,1fr)] cursor-pointer items-start gap-3 text-sm">
                            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" checked={isDone}
                              onChange={() => onPatch({ completed_tasks: isDone ? [...done].filter((x) => x !== t.id) : [...done, t.id] })} />
                            <span className={`min-w-0 break-words ${isDone ? "text-muted-foreground line-through" : "text-secondary"}`}>
                              {t.text} <span className="text-xs text-muted-foreground">· {t.minutes} min{t.sourceId && sourceMap.get(t.sourceId) ? ` · ${sourceMap.get(t.sourceId)?.title}` : ""}</span>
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
    </section>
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
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <Input placeholder="Plan name, e.g. Biology final" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Deadline" />
      <Textarea placeholder="Goal, e.g. Score 80%+ on the final" value={goal} onChange={(e) => setGoal(e.target.value)} rows={2} className="sm:col-span-2" />
      <Input placeholder="Topics, comma separated" value={topics} onChange={(e) => setTopics(e.target.value)} className="sm:col-span-2" />
      {sources.length > 0 && (
        <div className="sm:col-span-2">
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">Sources from My Library</div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            {sources.map((s) => {
              const on = picked.includes(s.id);
              return (
                <Button key={s.id} type="button" variant="outline" aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])}
                  className={`h-auto min-h-11 w-full min-w-0 justify-start whitespace-normal text-left text-xs ${on ? "border-primary bg-primary/10 text-primary" : ""}`}>
                  {on ? <Check className="h-4 w-4 shrink-0" /> : <Plus className="h-4 w-4 shrink-0" />}<span className="min-w-0 break-words">{s.title}</span>
                </Button>
              );
            })}
          </div>
        </div>
      )}
      <Button onClick={create} disabled={busy || !title.trim()} className="sm:col-span-2 sm:justify-self-end">
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />} Create plan
      </Button>
    </div>
  );
}

function SourceSlider({ value, title, onCommit }: { value: number; title: string; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  return (
    <div className="min-w-0">
      <div className="flex justify-between gap-2"><span>Source progress</span><span className="tabular-nums">{draft ?? value}%</span></div>
      <Slider aria-label={`Progress for ${title}`} min={0} max={100} step={1} value={[draft ?? value]} className="h-10"
        onValueChange={(values) => setDraft(values[0] ?? value)}
        onValueCommit={(values) => { onCommit(values[0] ?? value); setDraft(null); }} />
    </div>
  );
}
