import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Loader2, MessageSquare, Search, Users } from "lucide-react";

type Person = { id: string; display_name: string | null; avatar_url: string | null; created_at: string };

export const Route = createFileRoute("/_authenticated/_app/discover")({
  head: () => ({
    meta: [
      { title: "Discover study partners — StudyLink" },
      { name: "description", content: "Browse students on StudyLink and start a conversation with a potential study partner." },
      { property: "og:title", content: "Discover study partners — StudyLink" },
      { property: "og:description", content: "Find students on StudyLink and message them directly." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: DiscoverPage,
});

function Avatar({ p }: { p: Person }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const v = p.avatar_url;
    if (!v) return;
    if (v.startsWith("http")) { setUrl(v); return; }
    supabase.storage.from("avatars").createSignedUrl(v, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [p.avatar_url]);
  const initial = (p.display_name ?? "?").charAt(0).toUpperCase();
  return url ? (
    <img src={url} alt={p.display_name ?? "Student"} className="h-16 w-16 rounded-full object-cover" />
  ) : (
    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-xl font-semibold text-primary">{initial}</div>
  );
}

function DiscoverPage() {
  const [q, setQ] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null)); }, []);

  const peopleQ = useQuery({
    queryKey: ["discover-people", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_directory")
        .select("id,display_name,avatar_url,created_at")
        .neq("id", userId!)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as Person[];
    },
  });
  const people = (peopleQ.data ?? []).filter((p) =>
    (p.display_name ?? "").toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-secondary">Discover study partners</h1>
          <p className="mt-1 text-sm text-muted-foreground">Students on StudyLink. Say hi and start studying together.</p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name…" className="pl-8" />
        </div>
      </div>

      {peopleQ.isLoading || !userId ? (
        <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (peopleQ.data ?? []).length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-12 text-center">
          <Users className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium text-secondary">Not available until we get more users</p>
          <p className="text-sm text-muted-foreground">Once other students join, they'll show up here.</p>
        </Card>
      ) : people.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">No students match "{q}".</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((p) => (
            <Card key={p.id} className="hover-lift flex flex-col items-center gap-3 p-6 text-center">
              <Avatar p={p} />
              <div>
                <div className="font-semibold text-secondary">{p.display_name ?? "Unnamed student"}</div>
                <div className="text-xs text-muted-foreground">Joined {new Date(p.created_at).toLocaleDateString()}</div>
              </div>
              <Button asChild size="sm" className="w-full">
                <Link to="/messages" search={{ user: p.id }}>
                  <MessageSquare className="mr-2 h-4 w-4" /> Message
                </Link>
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
