import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Loader2, MessageSquare, Globe, Clock } from "lucide-react";
import { toast } from "sonner";

const SLOTS = ["Weekday mornings", "Weekday afternoons", "Weekday evenings", "Weekend mornings", "Weekend afternoons", "Weekend evenings"];

type Buddy = {
  id: string;
  display_name: string | null;
  buddy_listed: boolean;
  buddy_subjects: string[];
  buddy_availability: string[];
  buddy_time_zone: string | null;
  buddy_note: string | null;
};

export const Route = createFileRoute("/_authenticated/_app/study-buddy")({
  head: () => ({
    meta: [
      { title: "Study Buddy — StudyLink" },
      { name: "description", content: "List your subjects, availability and time zone so other students can connect with you." },
      { property: "og:title", content: "Study Buddy — StudyLink" },
      { property: "og:description", content: "Share what you study and when, and find students to connect with." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: StudyBuddyPage,
});

const COLS = "id,display_name,buddy_listed,buddy_subjects,buddy_availability,buddy_time_zone,buddy_note";

function StudyBuddyPage() {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null)); }, []);

  const meQ = useQuery({
    queryKey: ["buddy-me", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("profile_directory").select(COLS).eq("id", userId!).maybeSingle();
      if (error) throw error;
      return data as Buddy | null;
    },
  });
  const othersQ = useQuery({
    queryKey: ["buddy-others", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("profile_directory").select(COLS).eq("buddy_listed", true).neq("id", userId!).limit(200);
      if (error) throw error;
      return data as Buddy[];
    },
  });

  const [listed, setListed] = useState(false);
  const [subjects, setSubjects] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [tz, setTz] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const m = meQ.data;
    if (!m) { setTz(Intl.DateTimeFormat().resolvedOptions().timeZone); return; }
    setListed(m.buddy_listed);
    setSubjects(m.buddy_subjects.join(", "));
    setSlots(m.buddy_availability);
    setTz(m.buddy_time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
    setNote(m.buddy_note ?? "");
  }, [meQ.data]);

  async function save() {
    if (!userId) return;
    const subs = subjects.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 15);
    if (listed && subs.length === 0) return toast.error("Add at least one subject to be listed.");
    setSaving(true);
    const { error } = await supabase.from("profile_directory").update({
      buddy_listed: listed,
      buddy_subjects: subs,
      buddy_availability: slots,
      buddy_time_zone: tz.trim() || null,
      buddy_note: note.trim().slice(0, 300) || null,
    }).eq("id", userId);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(listed ? "You're listed as a study buddy" : "Saved");
    qc.invalidateQueries({ queryKey: ["buddy-me", userId] });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 md:p-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-secondary">Study Buddy</h1>
        <p className="mt-1 text-sm text-muted-foreground">Tell others what you study and when you're free so they can connect with you.</p>
      </div>

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold text-secondary">Your listing</div>
            <p className="text-xs text-muted-foreground">Only your name and what you add here are shown.</p>
          </div>
          <label className="flex items-center gap-2 text-sm">Show me to others <Switch checked={listed} onCheckedChange={setListed} /></label>
        </div>
        <Input placeholder="Subjects, comma separated (e.g. Calculus, Chemistry)" value={subjects} onChange={(e) => setSubjects(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          {SLOTS.map((s) => {
            const on = slots.includes(s);
            return (
              <button key={s} type="button" onClick={() => setSlots(on ? slots.filter((x) => x !== s) : [...slots, s])}
                className={`rounded-full border px-3 py-1 text-xs transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
                {s}
              </button>
            );
          })}
        </div>
        <Input placeholder="Time zone, e.g. Africa/Lagos" value={tz} onChange={(e) => setTz(e.target.value)} />
        <Textarea placeholder="A short note, e.g. preparing for WAEC, love group quizzes" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />
        <div className="flex justify-end">
          <Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save listing</Button>
        </div>
      </Card>

      <div>
        <h2 className="mb-3 text-lg font-semibold text-secondary">Students looking for buddies</h2>
        {othersQ.isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (othersQ.data ?? []).length === 0 ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">Not available until other students list themselves.</Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(othersQ.data ?? []).map((b) => (
              <Card key={b.id} className="hover-lift flex flex-col gap-3 p-5">
                <div className="font-semibold text-secondary">{b.display_name ?? "Student"}</div>
                <div className="flex flex-wrap gap-1">{b.buddy_subjects.map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}</div>
                {b.buddy_availability.length > 0 && (
                  <div className="flex items-start gap-1.5 text-xs text-muted-foreground"><Clock className="mt-0.5 h-3 w-3" />{b.buddy_availability.join(" · ")}</div>
                )}
                {b.buddy_time_zone && <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Globe className="h-3 w-3" />{b.buddy_time_zone}</div>}
                {b.buddy_note && <p className="text-sm">{b.buddy_note}</p>}
                <Button asChild size="sm" className="mt-auto">
                  <Link to="/messages" search={{ user: b.id }}><MessageSquare className="mr-2 h-4 w-4" />Connect</Link>
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
