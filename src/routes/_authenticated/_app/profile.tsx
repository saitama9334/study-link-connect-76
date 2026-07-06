import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SUBJECTS, LEARNING_GOALS, AVAILABILITY, SKILL_LEVELS } from "@/lib/constants";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { AvatarUpload } from "@/components/app/AvatarUpload";

export const Route = createFileRoute("/_authenticated/_app/profile")({
  head: () => ({
    meta: [
      { title: "Your profile — StudyLink" },
      { name: "description", content: "Edit your StudyLink profile: subjects, learning goals, skill level, availability, and the bio partners see when matching." },
      { property: "og:title", content: "Your profile — StudyLink" },
      { property: "og:description", content: "Manage the profile study partners see when matching with you." },
      { property: "og:url", content: "/profile" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/profile" }],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [school, setSchool] = useState("");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [goals, setGoals] = useState<string[]>([]);
  const [skill, setSkill] = useState<string>("");
  const [availability, setAvailability] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      setEmail(user.email ?? "");
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (data) {
        setDisplayName(data.display_name ?? ""); setBio(data.bio ?? ""); setSchool(data.school ?? "");
        setSubjects(data.subjects ?? []); setGoals(data.learning_goals ?? []);
        setSkill(data.skill_level ?? ""); setAvailability(data.availability ?? []);
      }
      setLoading(false);
    })();
  }, []);

  const toggle = (arr: string[], setArr: (a: string[]) => void, v: string) =>
    setArr(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  async function save() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from("profiles").update({
      display_name: displayName.trim() || null,
      bio: bio.trim() || null,
      school: school.trim() || null,
      subjects, learning_goals: goals, availability,
      skill_level: (skill || null) as "beginner" | "intermediate" | "advanced" | null,
    }).eq("id", user.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Profile updated");
  }

  if (loading) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-3xl font-bold tracking-tight text-secondary">Your profile</h1>
      <p className="mt-2 text-muted-foreground">Keep this fresh so we can find you the best partners.</p>

      <div className="mt-8 space-y-6 rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-sm)]">
        {userId && (
          <div className="space-y-2">
            <Label>Profile picture</Label>
            <AvatarUpload userId={userId} name={displayName || email} />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label>Email</Label><Input value={email} disabled /></div>
          <div className="space-y-2"><Label>Display name</Label>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
          </div>
        </div>
        <div className="space-y-2"><Label>School / University</Label>
          <Input value={school} onChange={(e) => setSchool(e.target.value)} maxLength={120} />
        </div>
        <div className="space-y-2"><Label>Bio</Label>
          <Textarea rows={3} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>

        <Section title="Subjects">
          <Chips options={[...SUBJECTS]} selected={subjects} onToggle={(v) => toggle(subjects, setSubjects, v)} />
        </Section>
        <Section title="Learning goals">
          <Chips options={[...LEARNING_GOALS]} selected={goals} onToggle={(v) => toggle(goals, setGoals, v)} />
        </Section>
        <Section title="Skill level">
          <div className="flex flex-wrap gap-2">
            {SKILL_LEVELS.map((s) => (
              <button key={s.value} onClick={() => setSkill(s.value)}
                className={`rounded-full border px-4 py-2 text-sm font-medium ${skill === s.value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"}`}>
                {s.label}
              </button>
            ))}
          </div>
        </Section>
        <Section title="Availability">
          <Chips options={[...AVAILABILITY]} selected={availability} onToggle={(v) => toggle(availability, setAvailability, v)} />
        </Section>

        <div className="flex justify-end">
          <Button onClick={save} disabled={saving} className="bg-[image:var(--gradient-hero)] text-primary-foreground">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (<div className="space-y-2"><Label>{title}</Label>{children}</div>);
}
function Chips({ options, selected, onToggle }: { options: string[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const a = selected.includes(o);
        return <button key={o} onClick={() => onToggle(o)}
          className={`rounded-full border px-3 py-1.5 text-sm transition-all ${a ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary/40"}`}>
          {o}
        </button>;
      })}
    </div>
  );
}
