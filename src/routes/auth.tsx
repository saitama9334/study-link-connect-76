import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { GraduationCap, Loader2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => {
    const next =
      typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//")
        ? s.next
        : undefined;
    return next ? { next } : {};
  },
  head: () => ({
    meta: [
      { title: "Sign in or create your account — StudyLink" },
      { name: "description", content: "Sign in to StudyLink or create a free account to find compatible study partners, share resources, and track your academic progress together." },
      { property: "og:title", content: "Sign in or create your account — StudyLink" },
      { property: "og:description", content: "Access your StudyLink account or join to start matching with study partners who share your subjects, goals, and schedule." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/auth" },
    ],
    links: [{ rel: "canonical", href: "/auth" }],
  }),
  component: AuthPage,
});

const emailSchema = z.string().trim().email("Enter a valid email").max(255);
const passwordSchema = z.string().min(8, "At least 8 characters").max(72);

function AuthPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  function goAfterAuth(fallback: "/dashboard" | "/onboarding") {
    if (next) {
      window.location.href = next;
      return;
    }
    navigate({ to: fallback });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const e1 = emailSchema.safeParse(email);
      const e2 = passwordSchema.safeParse(password);
      if (!e1.success) { toast.error(e1.error.issues[0].message); return; }
      if (!e2.success) { toast.error(e2.error.issues[0].message); return; }

      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: e1.data,
          password: e2.data,
          options: {
            emailRedirectTo: window.location.origin + (next ?? ""),
            data: { full_name: name.trim() || undefined },
          },
        });
        if (error) throw error;
        toast.success("Account created — welcome!");
        goAfterAuth("/onboarding");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: e1.data, password: e2.data });
        if (error) throw error;
        toast.success("Welcome back!");
        goAfterAuth("/dashboard");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleOAuth(provider: "google" | "apple") {
    setLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin + (next ?? "/dashboard"),
      });
      if (result.error) { toast.error(result.error.message ?? "Sign in failed"); return; }
      if (result.redirected) return;
      goAfterAuth("/dashboard");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset() {
    const e1 = emailSchema.safeParse(email);
    if (!e1.success) { toast.error("Enter your email above first"); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(e1.data, {
      redirectTo: window.location.origin + "/reset-password",
    });
    if (error) toast.error(error.message);
    else toast.success("Password reset email sent");
  }

  return (
    <div className="flex min-h-screen bg-[image:var(--gradient-subtle)]">
      <div className="flex w-full items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-8 flex items-center justify-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[image:var(--gradient-hero)] shadow-[var(--shadow-md)]">
              <GraduationCap className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="text-xl font-semibold tracking-tight text-secondary">StudyLink</span>
          </Link>

          <div className="rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-md)]">
            <Tabs value={mode} onValueChange={(v) => setMode(v as "login" | "signup")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Log in</TabsTrigger>
                <TabsTrigger value="signup">Sign up</TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-6 space-y-4">
                <h2 className="text-2xl font-bold tracking-tight text-secondary">Welcome back</h2>
                <p className="text-sm text-muted-foreground">Pick up right where you left off.</p>
              </TabsContent>
              <TabsContent value="signup" className="mt-6 space-y-4">
                <h2 className="text-2xl font-bold tracking-tight text-secondary">Create your account</h2>
                <p className="text-sm text-muted-foreground">Find your study partner in minutes.</p>
              </TabsContent>
            </Tabs>

            <div className="mt-6 grid gap-2">
              <Button type="button" variant="outline" onClick={() => handleOAuth("google")} disabled={loading} className="h-11">
                <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
                Continue with Google
              </Button>
              <Button type="button" variant="outline" onClick={() => handleOAuth("apple")} disabled={loading} className="h-11">
                <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
                Continue with Apple
              </Button>
            </div>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-border" />
              <span className="text-xs text-muted-foreground">or</span>
              <div className="h-px flex-1 bg-border" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div className="space-y-2">
                  <Label htmlFor="name">Full name</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Doe" maxLength={100} />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu" />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  {mode === "login" && (
                    <button type="button" onClick={handleReset} className="text-xs font-medium text-primary hover:underline">
                      Forgot?
                    </button>
                  )}
                </div>
                <Input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              </div>
              <Button type="submit" disabled={loading} className="h-11 w-full bg-[image:var(--gradient-hero)] text-primary-foreground shadow-[var(--shadow-md)]">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "signup" ? "Create account" : "Log in"}
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            By continuing you agree to StudyLink's Terms and Privacy Policy.
          </p>
        </div>
      </div>
    </div>
  );
}
