import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { SUBJECTS } from "@/lib/constants";
import { toast } from "sonner";
import { Award, Calendar as CalendarIcon, CheckCircle2, Flame, Loader2, Plus, Target, Trash2, TrendingUp } from "lucide-react";
import { logActivity } from "@/lib/activity";
import { Scheduler } from "@/components/progress/Scheduler";

export const Route = createFileRoute("/_authenticated/_app/progress")({
  head: () => ({
    meta: [
      { title: "Progress & goals — StudyLink" },
      { name: "description", content: "Track your study streak, weekly hours, active goals, and milestones on StudyLink to stay accountable to your learning plan." },
      { property: "og:title", content: "Progress & goals — StudyLink" },
      { property: "og:description", content: "Study streak, weekly hours, goals, and milestones in one view." },
      { property: "og:url", content: "/progress" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/progress" }],
  }),
  component: ProgressPage,
});

type Goal = { id: string; title: string; subject: string | null; target_minutes: number; target_date: string | null; status: string; created_at: string };
type Session = { id: string; goal_id: string | null; subject: string | null; duration_minutes: number; notes: string | null; started_at: string };
type Milestone = { id: string; title: string; description: string | null; icon: string | null; achieved_at: string };

function ProgressPage() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);

  async function load() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const [g, s, m] = await Promise.all([
      supabase.from("study_goals").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("study_sessions").select("*").eq("user_id", user.id).order("started_at", { ascending: false }).limit(100),
      supabase.from("milestones").select("*").eq("user_id", user.id).order("achieved_at", { ascending: false }),
    ]);
    setGoals((g.data ?? []) as Goal[]);
    setSessions((s.data ?? []) as Session[]);
    setMilestones((m.data ?? []) as Milestone[]);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const totals = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86400000);
    const todayKey = now.toDateString();
    const weekMins = sessions.filter((s) => new Date(s.started_at) >= weekAgo).reduce((a, b) => a + b.duration_minutes, 0);
    const totalMins = sessions.reduce((a, b) => a + b.duration_minutes, 0);
    const todayMins = sessions.filter((s) => new Date(s.started_at).toDateString() === todayKey).reduce((a, b) => a + b.duration_minutes, 0);
    const dates = new Set(sessions.map((s) => new Date(s.started_at).toDateString()));
    let streak = 0;
    const cursor = new Date();
    while (dates.has(cursor.toDateString())) { streak++; cursor.setDate(cursor.getDate() - 1); }
    return { weekMins, totalMins, todayMins, streak };
  }, [sessions]);

  async function checkMilestones(newSessions: Session[], newGoals: Goal[]) {
    if (!userId) return;
    const existing = new Set(milestones.map((m) => m.title));
    const toAdd: { title: string; description: string; icon: string }[] = [];
    const total = newSessions.reduce((a, b) => a + b.duration_minutes, 0);
    [{ mins: 60, t: "First hour" }, { mins: 600, t: "10 hours strong" }, { mins: 3000, t: "50-hour scholar" }].forEach(({ mins, t }) => {
      if (total >= mins && !existing.has(t)) toAdd.push({ title: t, description: `Logged ${mins} minutes total.`, icon: "trophy" });
    });
    if (newSessions.length >= 1 && !existing.has("First session")) toAdd.push({ title: "First session", description: "You logged your first study session.", icon: "star" });
    newGoals.filter((g) => g.status === "completed").forEach((g) => {
      const t = `Goal: ${g.title}`;
      if (!existing.has(t)) toAdd.push({ title: t, description: "Goal completed!", icon: "target" });
    });
    if (toAdd.length === 0) return;
    const rows = toAdd.map((m) => ({ ...m, user_id: userId }));
    const { data } = await supabase.from("milestones").insert(rows).select();
    if (data) setMilestones((prev) => [...(data as Milestone[]), ...prev]);
  }

  async function deleteGoal(id: string) {
    await supabase.from("study_goals").delete().eq("id", id);
    setGoals((g) => g.filter((x) => x.id !== id));
  }
  async function deleteSession(id: string) {
    await supabase.from("study_sessions").delete().eq("id", id);
    setSessions((s) => s.filter((x) => x.id !== id));
  }
  async function toggleGoalComplete(g: Goal) {
    const next = g.status === "completed" ? "active" : "completed";
    await supabase.from("study_goals").update({ status: next }).eq("id", g.id);
    const updated = goals.map((x) => x.id === g.id ? { ...x, status: next } : x);
    setGoals(updated);
    if (next === "completed") await checkMilestones(sessions, updated);
  }

  if (loading) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-secondary">Your progress</h1>
          <p className="mt-2 text-muted-foreground">Set goals, log study sessions, and watch your milestones stack up.</p>
        </div>
        <div className="flex gap-2">
          <NewGoalDialog onCreated={(g) => setGoals((arr) => [g, ...arr])} />
          <LogSessionDialog goals={goals} onLogged={(s) => { const ns = [s, ...sessions]; setSessions(ns); checkMilestones(ns, goals); }} />
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-4">
        <StatCard icon={<Flame className="h-4 w-4" />} label="Day streak" value={`${totals.streak}`} />
        <StatCard icon={<CalendarIcon className="h-4 w-4" />} label="Today" value={`${totals.todayMins}m`} />
        <StatCard icon={<TrendingUp className="h-4 w-4" />} label="Last 7 days" value={`${Math.round(totals.weekMins / 60 * 10) / 10}h`} />
        <StatCard icon={<Award className="h-4 w-4" />} label="All-time" value={`${Math.round(totals.totalMins / 60 * 10) / 10}h`} />
      </div>

      <Tabs defaultValue="goals" className="mt-10">
        <TabsList>
          <TabsTrigger value="goals">Goals</TabsTrigger>
          <TabsTrigger value="schedule">Schedule</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
          <TabsTrigger value="milestones">Milestones</TabsTrigger>
        </TabsList>

        <TabsContent value="schedule" className="mt-6">
          <Scheduler goals={goals.map((g) => ({ id: g.id, title: g.title, status: g.status }))} />
        </TabsContent>

        <TabsContent value="goals" className="mt-6 space-y-3">
          {goals.length === 0 && <EmptyState icon={<Target className="h-6 w-6 text-primary" />} title="No goals yet" hint="Create one to start tracking." />}
          {goals.map((g) => {
            const logged = sessions.filter((s) => s.goal_id === g.id).reduce((a, b) => a + b.duration_minutes, 0);
            const pct = g.target_minutes > 0 ? Math.min(100, Math.round((logged / g.target_minutes) * 100)) : 0;
            return (
              <div key={g.id} className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-sm)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={`text-base font-semibold text-secondary ${g.status === "completed" ? "line-through opacity-70" : ""}`}>{g.title}</h3>
                      {g.subject && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{g.subject}</span>}
                      {g.target_date && <span className="text-xs text-muted-foreground">by {new Date(g.target_date).toLocaleDateString()}</span>}
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <Progress value={pct} className="h-2 w-48" />
                      <span className="text-xs text-muted-foreground">{logged}m / {g.target_minutes}m · {pct}%</span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => toggleGoalComplete(g)}>
                      <CheckCircle2 className={`h-4 w-4 ${g.status === "completed" ? "text-primary" : ""}`} />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteGoal(g.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              </div>
            );
          })}
        </TabsContent>

        <TabsContent value="sessions" className="mt-6 space-y-2">
          {sessions.length === 0 && <EmptyState icon={<CalendarIcon className="h-6 w-6 text-primary" />} title="No sessions logged" hint="Log your first session to start a streak." />}
          {sessions.map((s) => {
            const g = goals.find((x) => x.id === s.goal_id);
            return (
              <div key={s.id} className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-secondary">{s.duration_minutes} min</span>
                    {s.subject && <span className="rounded-full bg-secondary/10 px-2 py-0.5 text-xs text-secondary">{s.subject}</span>}
                    {g && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{g.title}</span>}
                    <span className="text-xs text-muted-foreground">{new Date(s.started_at).toLocaleString()}</span>
                  </div>
                  {s.notes && <p className="mt-1 text-sm text-muted-foreground">{s.notes}</p>}
                </div>
                <Button size="sm" variant="ghost" onClick={() => deleteSession(s.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            );
          })}
        </TabsContent>

        <TabsContent value="milestones" className="mt-6 grid gap-3 sm:grid-cols-2">
          {milestones.length === 0 && <EmptyState icon={<Award className="h-6 w-6 text-primary" />} title="No milestones yet" hint="Log sessions and complete goals to unlock them." />}
          {milestones.map((m) => (
            <div key={m.id} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-hero)] text-primary-foreground">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <h4 className="font-semibold text-secondary">{m.title}</h4>
                {m.description && <p className="text-sm text-muted-foreground">{m.description}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{new Date(m.achieved_at).toLocaleDateString()}</p>
              </div>
            </div>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-sm)]">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">{icon}{label}</div>
      <div className="mt-2 text-2xl font-bold text-secondary">{value}</div>
    </div>
  );
}

function EmptyState({ icon, title, hint }: { icon: React.ReactNode; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">{icon}</div>
      <h3 className="font-semibold text-secondary">{title}</h3>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}

function NewGoalDialog({ onCreated }: { onCreated: (g: Goal) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState<string>("");
  const [targetMinutes, setTargetMinutes] = useState(600);
  const [targetDate, setTargetDate] = useState("");
  const [saving, setSaving] = useState(false);

  async function create() {
    if (!title.trim()) return;
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const { data, error } = await supabase.from("study_goals").insert({
      user_id: user.id, title: title.trim(), subject: subject || null,
      target_minutes: targetMinutes, target_date: targetDate || null,
    }).select().single();
    setSaving(false);
    if (error || !data) { toast.error(error?.message ?? "Failed"); return; }
    onCreated(data as Goal);
    setOpen(false); setTitle(""); setSubject(""); setTargetMinutes(600); setTargetDate("");
    toast.success("Goal created");
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><Plus className="mr-1 h-4 w-4" /> Goal</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>New goal</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2"><Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Finish calculus II" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Subject</Label>
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger>
                <SelectContent>{SUBJECTS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>Target date</Label>
              <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2"><Label>Target minutes</Label>
            <Input type="number" min={1} value={targetMinutes} onChange={(e) => setTargetMinutes(parseInt(e.target.value) || 0)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={create} disabled={saving || !title.trim()}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LogSessionDialog({ goals, onLogged }: { goals: Goal[]; onLogged: (s: Session) => void }) {
  const [open, setOpen] = useState(false);
  const [duration, setDuration] = useState(30);
  const [subject, setSubject] = useState<string>("");
  const [goalId, setGoalId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function log() {
    if (duration <= 0) return;
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const { data, error } = await supabase.from("study_sessions").insert({
      user_id: user.id, duration_minutes: duration,
      subject: subject || null, goal_id: goalId || null, notes: notes.trim() || null,
    }).select().single();
    setSaving(false);
    if (error || !data) { toast.error(error?.message ?? "Failed"); return; }
    onLogged(data as Session);
    logActivity("session.logged", { metadata: { duration_minutes: duration, subject } });
    setOpen(false); setDuration(30); setSubject(""); setGoalId(""); setNotes("");
    toast.success("Session logged");
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-[image:var(--gradient-hero)] text-primary-foreground"><Plus className="mr-1 h-4 w-4" /> Log session</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Log a study session</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Duration (minutes)</Label>
              <Input type="number" min={1} value={duration} onChange={(e) => setDuration(parseInt(e.target.value) || 0)} />
            </div>
            <div className="space-y-2"><Label>Subject</Label>
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger>
                <SelectContent>{SUBJECTS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          {goals.length > 0 && (
            <div className="space-y-2"><Label>Link to goal (optional)</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger><SelectValue placeholder="No goal" /></SelectTrigger>
                <SelectContent>{goals.filter((g) => g.status !== "archived").map((g) => <SelectItem key={g.id} value={g.id}>{g.title}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-2"><Label>Notes</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What did you cover?" />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={log} disabled={saving || duration <= 0}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Log session"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
