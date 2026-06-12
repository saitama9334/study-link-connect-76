import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, GraduationCap, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { SUBJECTS, LEARNING_GOALS, AVAILABILITY, SKILL_LEVELS } from "@/lib/constants";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({ meta: [{ title: "Welcome — StudyLink" }] }),
  component: Onboarding,
});

type Step = 0 | 1 | 2 | 3 | 4 | 5;
const TOTAL_STEPS = 6;

function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(0);
  const [loading, setLoading] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [school, setSchool] = useState("");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [goals, setGoals] = useState<string[]>([]);
  const [skill, setSkill] = useState<"beginner" | "intermediate" | "advanced" | "">("");
  const [availability, setAvailability] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (data) {
        setDisplayName(data.display_name ?? "");
        setBio(data.bio ?? "");
        setSchool(data.school ?? "");
        setSubjects(data.subjects ?? []);
        setGoals(data.learning_goals ?? []);
        setSkill((data.skill_level as typeof skill) ?? "");
        setAvailability(data.availability ?? []);
      }
    })();
  }, []);

  const toggle = (arr: string[], setArr: (a: string[]) => void, v: string) =>
    setArr(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  async function save(final = false) {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const { error } = await supabase.from("profiles").update({
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
        school: school.trim() || null,
        subjects, learning_goals: goals, availability,
        skill_level: skill || null,
        time_zone: tz,
        onboarding_completed: final,
      }).eq("id", user.id);
      if (error) throw error;
      if (final) { toast.success("You're all set!"); navigate({ to: "/dashboard" }); }
      else setStep((s) => Math.min(5, s + 1) as Step);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally { setLoading(false); }
  }

  const canNext =
    (step === 0 && displayName.trim().length > 0) ||
    (step === 1 && subjects.length > 0) ||
    (step === 2 && goals.length > 0) ||
    (step === 3 && skill !== "") ||
    (step === 4 && availability.length > 0) ||
    step === 5;

  return (
    <div className="min-h-screen bg-[image:var(--gradient-subtle)] px-6 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[image:var(--gradient-hero)]">
              <GraduationCap className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-semibold text-secondary">StudyLink</span>
          </div>
          <span className="text-sm text-muted-foreground">Step {step + 1} of {TOTAL_STEPS}</span>
        </div>
        <Progress value={((step + 1) / TOTAL_STEPS) * 100} className="mb-8 h-1.5" />

        <div className="rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-md)]">
          {step === 0 && (
            <Step title="Tell us about you" subtitle="Your profile helps us match you with the right partners.">
              <div className="space-y-4">
                <div className="space-y-2"><Label>Display name *</Label>
                  <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} placeholder="Jane Doe" />
                </div>
                <div className="space-y-2"><Label>School / University</Label>
                  <Input value={school} onChange={(e) => setSchool(e.target.value)} maxLength={120} placeholder="MIT, self-taught, ..." />
                </div>
                <div className="space-y-2"><Label>Short bio</Label>
                  <Textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} rows={3} placeholder="What are you learning right now?" />
                </div>
              </div>
            </Step>
          )}
          {step === 1 && (
            <Step title="What subjects?" subtitle="Pick everything you're learning. You can change this later.">
              <Chips options={[...SUBJECTS]} selected={subjects} onToggle={(v) => toggle(subjects, setSubjects, v)} />
            </Step>
          )}
          {step === 2 && (
            <Step title="What's your goal?" subtitle="We'll prioritize matches with similar ambitions.">
              <Chips options={[...LEARNING_GOALS]} selected={goals} onToggle={(v) => toggle(goals, setGoals, v)} />
            </Step>
          )}
          {step === 3 && (
            <Step title="Your current level" subtitle="Honest answers lead to better partners.">
              <div className="grid gap-3">
                {SKILL_LEVELS.map((opt) => (
                  <button key={opt.value} type="button" onClick={() => setSkill(opt.value)}
                    className={`flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
                      skill === opt.value ? "border-primary bg-primary/5 shadow-[var(--shadow-md)]" : "border-border hover:border-primary/40"
                    }`}>
                    <div>
                      <div className="font-semibold text-secondary">{opt.label}</div>
                      <div className="text-sm text-muted-foreground">{opt.desc}</div>
                    </div>
                    {skill === opt.value && <Check className="h-5 w-5 text-primary" />}
                  </button>
                ))}
              </div>
            </Step>
          )}
          {step === 4 && (
            <Step title="When can you study?" subtitle="Pick the slots that usually work for you.">
              <Chips options={[...AVAILABILITY]} selected={availability} onToggle={(v) => toggle(availability, setAvailability, v)} />
            </Step>
          )}
          {step === 5 && (
            <Step title="You're ready" subtitle="Review your profile, then jump in.">
              <div className="space-y-4 rounded-xl border border-border bg-background/60 p-5 text-sm">
                <Review label="Name" value={displayName || "—"} />
                {school && <Review label="School" value={school} />}
                {bio && <Review label="Bio" value={bio} />}
                <Review label="Subjects" value={subjects.join(", ") || "—"} />
                <Review label="Goals" value={goals.join(", ") || "—"} />
                <Review label="Skill level" value={SKILL_LEVELS.find((s) => s.value === skill)?.label ?? "—"} />
                <Review label="Availability" value={availability.join(", ") || "—"} />
              </div>
              <p className="mt-4 text-xs text-muted-foreground">You can edit everything later in Profile and Settings.</p>
            </Step>
          )}

          <div className="mt-8 flex items-center justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1) as Step)} disabled={step === 0 || loading}>
              <ArrowLeft className="mr-1 h-4 w-4" /> Back
            </Button>
            <Button onClick={() => save(step === 5)} disabled={!canNext || loading}
              className="bg-[image:var(--gradient-hero)] text-primary-foreground shadow-[var(--shadow-md)]">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : step === 5 ? "Enter StudyLink" : <>Continue <ArrowRight className="ml-1 h-4 w-4" /></>}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-secondary">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function Chips({ options, selected, onToggle }: { options: string[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = selected.includes(o);
        return (
          <button key={o} type="button" onClick={() => onToggle(o)}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-all ${
              active ? "border-primary bg-primary text-primary-foreground shadow-[var(--shadow-md)]"
                     : "border-border bg-background text-foreground hover:border-primary/40"
            }`}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

function Review({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border/60 pb-2 last:border-0 last:pb-0">
      <span className="font-medium text-muted-foreground">{label}</span>
      <span className="text-right text-secondary">{value}</span>
    </div>
  );
}
