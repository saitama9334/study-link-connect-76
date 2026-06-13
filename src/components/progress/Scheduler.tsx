import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SUBJECTS } from "@/lib/constants";
import { Bell, BellOff, CalendarPlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

export type Scheduled = {
  id: string;
  title: string;
  subject: string | null;
  goal_id: string | null;
  starts_at: string;
  ends_at: string;
  time_zone: string;
  reminder_minutes: number | null;
  notes: string | null;
  status: string;
};

type Goal = { id: string; title: string; status: string };

const REMINDER_OPTIONS = [
  { value: "0", label: "No reminder" },
  { value: "5", label: "5 min before" },
  { value: "15", label: "15 min before" },
  { value: "30", label: "30 min before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

// Common IANA zones; user's own zone is always prepended.
const COMMON_ZONES = [
  "UTC", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "Europe/London", "Europe/Berlin", "Europe/Paris", "Asia/Dubai", "Asia/Kolkata",
  "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney",
];

export function Scheduler({ goals }: { goals: Goal[] }) {
  const [items, setItems] = useState<Scheduled[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Date>(new Date());

  async function load() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase.from("scheduled_sessions")
      .select("*").eq("user_id", user.id).order("starts_at");
    setItems((data ?? []) as Scheduled[]);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  // In-app reminders: fire a browser notification when an upcoming session reaches its reminder window.
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const fired = new Set<string>();
    const tick = () => {
      const now = Date.now();
      items.forEach((it) => {
        if (it.reminder_minutes == null || it.reminder_minutes <= 0) return;
        const start = new Date(it.starts_at).getTime();
        const fireAt = start - it.reminder_minutes * 60_000;
        if (now >= fireAt && now < start && !fired.has(it.id)) {
          fired.add(it.id);
          if (Notification.permission === "granted") {
            new Notification("Study session reminder", {
              body: `${it.title} starts at ${new Date(it.starts_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
            });
          } else {
            toast(`Reminder: ${it.title} starts soon`);
          }
        }
      });
    };
    const id = window.setInterval(tick, 30_000);
    tick();
    return () => window.clearInterval(id);
  }, [items]);

  const byDay = useMemo(() => {
    const m = new Map<string, Scheduled[]>();
    items.forEach((it) => {
      const key = new Date(it.starts_at).toDateString();
      const arr = m.get(key) ?? [];
      arr.push(it);
      m.set(key, arr);
    });
    return m;
  }, [items]);

  const daysWithEvents = useMemo(() => Array.from(byDay.keys()).map((k) => new Date(k)), [byDay]);
  const dayItems = byDay.get(selected.toDateString()) ?? [];

  async function remove(id: string) {
    await supabase.from("scheduled_sessions").delete().eq("id", id);
    setItems((arr) => arr.filter((x) => x.id !== id));
  }

  async function requestNotif() {
    if (!("Notification" in window)) return toast.error("Notifications not supported in this browser.");
    const p = await Notification.requestPermission();
    if (p === "granted") toast.success("Reminders enabled");
    else toast("Reminders will show as in-app toasts.");
  }

  if (loading) return <div className="flex h-40 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;

  const notifGranted = typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted";

  return (
    <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
      <div className="rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-sm)]">
        <Calendar
          mode="single"
          selected={selected}
          onSelect={(d) => d && setSelected(d)}
          modifiers={{ hasEvent: daysWithEvents }}
          modifiersClassNames={{ hasEvent: "relative after:absolute after:bottom-1 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-primary" }}
          className="pointer-events-auto"
        />
        <div className="mt-3 flex items-center justify-between gap-2 px-2">
          <Button size="sm" variant="ghost" onClick={requestNotif} className="text-xs">
            {notifGranted ? <Bell className="mr-1 h-3.5 w-3.5" /> : <BellOff className="mr-1 h-3.5 w-3.5" />}
            {notifGranted ? "Reminders on" : "Enable reminders"}
          </Button>
          <NewScheduledDialog defaultDate={selected} goals={goals} onCreated={(s) => setItems((arr) => [...arr, s].sort((a, b) => a.starts_at.localeCompare(b.starts_at)))} />
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-lg font-semibold text-secondary">{selected.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>
          <span className="text-xs text-muted-foreground">{dayItems.length} session{dayItems.length === 1 ? "" : "s"}</span>
        </div>
        {dayItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center text-sm text-muted-foreground">
            Nothing scheduled. Plan a session to keep your streak.
          </div>
        ) : (
          <div className="space-y-2">
            {dayItems.map((it) => {
              const start = new Date(it.starts_at);
              const end = new Date(it.ends_at);
              const fmt = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
              return (
                <div key={it.id} className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-secondary">{it.title}</span>
                      {it.subject && <span className="rounded-full bg-secondary/10 px-2 py-0.5 text-xs text-secondary">{it.subject}</span>}
                      {it.reminder_minutes ? <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"><Bell className="h-3 w-3" />{it.reminder_minutes}m</span> : null}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{fmt(start)} – {fmt(end)} · {it.time_zone}</div>
                    {it.notes && <p className="mt-1 text-sm text-muted-foreground">{it.notes}</p>}
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => remove(it.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              );
            })}
          </div>
        )}

        <h4 className="mt-8 mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Upcoming</h4>
        <div className="space-y-1.5">
          {items.filter((i) => new Date(i.starts_at) >= new Date()).slice(0, 5).map((i) => (
            <button key={i.id} onClick={() => setSelected(new Date(i.starts_at))}
              className="flex w-full items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-left text-sm hover:border-primary/40">
              <span className="truncate">{i.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{new Date(i.starts_at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
            </button>
          ))}
          {items.filter((i) => new Date(i.starts_at) >= new Date()).length === 0 && (
            <p className="text-xs text-muted-foreground">No upcoming sessions.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function NewScheduledDialog({ defaultDate, goals, onCreated }: { defaultDate: Date; goals: Goal[]; onCreated: (s: Scheduled) => void }) {
  const userTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const tzOptions = useMemo(() => Array.from(new Set([userTz, ...COMMON_ZONES])), [userTz]);

  const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState<string>("");
  const [goalId, setGoalId] = useState<string>("");
  const [date, setDate] = useState(isoDay(defaultDate));
  const [startTime, setStartTime] = useState("19:00");
  const [endTime, setEndTime] = useState("20:00");
  const [tz, setTz] = useState(userTz);
  const [reminder, setReminder] = useState("15");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) setDate(isoDay(defaultDate)); }, [open, defaultDate]);

  function localToUtcIso(d: string, t: string, zone: string) {
    // Build the local time interpreted in `zone`, return UTC ISO.
    // Heuristic that works for fixed-offset and IANA zones via Intl.
    const [y, mo, da] = d.split("-").map(Number);
    const [h, mi] = t.split(":").map(Number);
    // Construct as if UTC, then adjust by the zone's offset at that wall time.
    const asUtc = Date.UTC(y, mo - 1, da, h, mi);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
    }).formatToParts(new Date(asUtc));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const zoned = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    const offset = zoned - asUtc;
    return new Date(asUtc - offset).toISOString();
  }

  async function create() {
    if (!title.trim()) { toast.error("Title is required"); return; }
    if (endTime <= startTime) { toast.error("End time must be after start time"); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const starts = localToUtcIso(date, startTime, tz);
    const ends = localToUtcIso(date, endTime, tz);
    const { data, error } = await supabase.from("scheduled_sessions").insert({
      user_id: user.id, title: title.trim(),
      subject: subject || null, goal_id: goalId || null,
      starts_at: starts, ends_at: ends, time_zone: tz,
      reminder_minutes: Number(reminder) || null,
      notes: notes.trim() || null,
    }).select().single();
    setSaving(false);
    if (error || !data) { toast.error(error?.message ?? "Failed"); return; }
    onCreated(data as Scheduled);
    setOpen(false);
    setTitle(""); setSubject(""); setGoalId(""); setNotes("");
    toast.success("Session scheduled");
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="bg-[image:var(--gradient-hero)] text-primary-foreground"><CalendarPlus className="mr-1 h-4 w-4" /> Schedule</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Schedule a study session</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2"><Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Differential equations review" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2"><Label>Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-2"><Label>Start</Label>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div className="space-y-2"><Label>End</Label>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Time zone</Label>
              <Select value={tz} onValueChange={setTz}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{tzOptions.map((z) => <SelectItem key={z} value={z}>{z}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>Reminder</Label>
              <Select value={reminder} onValueChange={setReminder}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{REMINDER_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Subject</Label>
              <Select value={subject} onValueChange={setSubject}>
                <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger>
                <SelectContent>{SUBJECTS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {goals.length > 0 && (
              <div className="space-y-2"><Label>Goal (optional)</Label>
                <Select value={goalId} onValueChange={setGoalId}>
                  <SelectTrigger><SelectValue placeholder="No goal" /></SelectTrigger>
                  <SelectContent>{goals.filter((g) => g.status !== "archived").map((g) => <SelectItem key={g.id} value={g.id}>{g.title}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
          </div>
          <div className="space-y-2"><Label>Notes</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What will you cover?" />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={create} disabled={saving || !title.trim()}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Schedule"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
