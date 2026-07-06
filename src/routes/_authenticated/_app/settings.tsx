import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { SUBJECTS, AVAILABILITY, SKILL_LEVELS } from "@/lib/constants";
import { toast } from "sonner";
import { Loader2, LogOut } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/_app/settings")({
  head: () => ({
    meta: [
      { title: "Settings — StudyLink" },
      { name: "description", content: "Configure your StudyLink matching preferences, sharing defaults, partner visibility, and account options." },
      { property: "og:title", content: "Settings — StudyLink" },
      { property: "og:description", content: "Matching, sharing, and account preferences for your StudyLink workspace." },
      { property: "og:url", content: "/settings" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/settings" }],
  }),
  component: SettingsPage,
});

type Prefs = {
  preferred_subjects: string[];
  preferred_skill_levels: string[];
  preferred_availability: string[];
  open_to_matches: boolean;
  default_share_permission: "view" | "comment";
  allow_partner_notes: boolean;
  public_profile: boolean;
  share_milestones: boolean;
  share_streak: boolean;
  share_weekly_hours: boolean;
  share_total_hours: boolean;
  share_goals: boolean;
  share_session_details: boolean;
};

const DEFAULTS: Prefs = {
  preferred_subjects: [],
  preferred_skill_levels: [],
  preferred_availability: [],
  open_to_matches: true,
  default_share_permission: "view",
  allow_partner_notes: true,
  public_profile: true,
  share_milestones: true,
  share_streak: true,
  share_weekly_hours: true,
  share_total_hours: false,
  share_goals: true,
  share_session_details: false,
};

function SettingsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email ?? "");
      const { data } = await supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle();
      if (data) setPrefs({ ...DEFAULTS, ...data } as Prefs);
      setLoading(false);
    })();
  }, []);

  const toggle = (key: "preferred_subjects" | "preferred_skill_levels" | "preferred_availability", v: string) =>
    setPrefs((p) => ({ ...p, [key]: p[key].includes(v) ? p[key].filter((x) => x !== v) : [...p[key], v] }));

  async function save() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }
    const { error } = await supabase.from("user_preferences").upsert({ user_id: user.id, ...prefs });
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Preferences saved");
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  if (loading) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-3xl font-bold tracking-tight text-secondary">Settings</h1>
      <p className="mt-2 text-muted-foreground">Tune how we match you and what you share by default.</p>

      <Tabs defaultValue="matching" className="mt-8">
        <TabsList>
          <TabsTrigger value="matching">Matching</TabsTrigger>
          <TabsTrigger value="sharing">Sharing</TabsTrigger>
          <TabsTrigger value="visibility">Partner visibility</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
        </TabsList>

        <TabsContent value="matching" className="mt-6 space-y-6 rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-sm)]">
          <Row label="Open to new partner matches" hint="Turn off to pause Discover from suggesting you.">
            <Switch checked={prefs.open_to_matches} onCheckedChange={(v) => setPrefs({ ...prefs, open_to_matches: v })} />
          </Row>
          <Section title="Preferred subjects" hint="Leave empty to match across your profile subjects.">
            <Chips options={[...SUBJECTS]} selected={prefs.preferred_subjects} onToggle={(v) => toggle("preferred_subjects", v)} />
          </Section>
          <Section title="Preferred skill levels">
            <Chips options={SKILL_LEVELS.map((s) => s.value)} labels={SKILL_LEVELS.map((s) => s.label)} selected={prefs.preferred_skill_levels} onToggle={(v) => toggle("preferred_skill_levels", v)} />
          </Section>
          <Section title="Preferred availability">
            <Chips options={[...AVAILABILITY]} selected={prefs.preferred_availability} onToggle={(v) => toggle("preferred_availability", v)} />
          </Section>
        </TabsContent>
        <TabsContent value="visibility" className="mt-6 space-y-6 rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-sm)]">
          <p className="text-sm text-muted-foreground">Choose which stats and milestones your study partners can see on your profile.</p>
          <Row label="Milestones & badges" hint="Award badges you've unlocked.">
            <Switch checked={prefs.share_milestones} onCheckedChange={(v) => setPrefs({ ...prefs, share_milestones: v })} />
          </Row>
          <Row label="Day streak" hint="Consecutive days you've studied.">
            <Switch checked={prefs.share_streak} onCheckedChange={(v) => setPrefs({ ...prefs, share_streak: v })} />
          </Row>
          <Row label="Weekly hours" hint="Total hours studied in the last 7 days.">
            <Switch checked={prefs.share_weekly_hours} onCheckedChange={(v) => setPrefs({ ...prefs, share_weekly_hours: v })} />
          </Row>
          <Row label="All-time hours" hint="Cumulative time logged.">
            <Switch checked={prefs.share_total_hours} onCheckedChange={(v) => setPrefs({ ...prefs, share_total_hours: v })} />
          </Row>
          <Row label="Active goals" hint="Goal titles and progress.">
            <Switch checked={prefs.share_goals} onCheckedChange={(v) => setPrefs({ ...prefs, share_goals: v })} />
          </Row>
          <Row label="Session details" hint="Subjects, notes, and timestamps of individual sessions.">
            <Switch checked={prefs.share_session_details} onCheckedChange={(v) => setPrefs({ ...prefs, share_session_details: v })} />
          </Row>
        </TabsContent>


        <TabsContent value="sharing" className="mt-6 space-y-6 rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-sm)]">
          <Row label="Default share permission" hint="Used when you share a folder or item without choosing.">
            <div className="flex gap-2">
              {(["view", "comment"] as const).map((p) => (
                <button key={p} onClick={() => setPrefs({ ...prefs, default_share_permission: p })}
                  className={`rounded-full border px-4 py-1.5 text-sm font-medium ${prefs.default_share_permission === p ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"}`}>
                  {p === "view" ? "Can view" : "Can add notes"}
                </button>
              ))}
            </div>
          </Row>
          <Row label="Allow partners to leave notes on shared items" hint="Affects items you've shared as comment.">
            <Switch checked={prefs.allow_partner_notes} onCheckedChange={(v) => setPrefs({ ...prefs, allow_partner_notes: v })} />
          </Row>
          <Row label="Public profile" hint="Show in Discover for potential partners.">
            <Switch checked={prefs.public_profile} onCheckedChange={(v) => setPrefs({ ...prefs, public_profile: v })} />
          </Row>
        </TabsContent>

        <TabsContent value="account" className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-sm)]">
          <Row label="Email" hint="Sign-in email for this account.">
            <span className="text-sm text-muted-foreground">{email}</span>
          </Row>
          <Row label="Sign out" hint="End your session on this device.">
            <Button variant="outline" onClick={signOut}><LogOut className="mr-1 h-4 w-4" /> Sign out</Button>
          </Row>
        </TabsContent>
      </Tabs>

      <div className="mt-6 flex justify-end">
        <Button onClick={save} disabled={saving} className="bg-[image:var(--gradient-hero)] text-primary-foreground">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}
        </Button>
      </div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div>
        <div className="text-sm font-medium text-secondary">{label}</div>
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      </div>
      <div>{children}</div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{title}</Label>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

function Chips({ options, labels, selected, onToggle }: { options: string[]; labels?: string[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o, i) => {
        const a = selected.includes(o);
        return (
          <button key={o} onClick={() => onToggle(o)}
            className={`rounded-full border px-3 py-1.5 text-sm transition-all ${a ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary/40"}`}>
            {labels?.[i] ?? o}
          </button>
        );
      })}
    </div>
  );
}
