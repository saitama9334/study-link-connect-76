import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Upload, Link as LinkIcon, Tag, Share2, Folder, MessageSquare, Trash2, Activity } from "lucide-react";

type Event = {
  id: string;
  user_id: string;
  type: string;
  metadata: Record<string, unknown>;
  item_id: string | null;
  folder_id: string | null;
  recipient_id: string | null;
  created_at: string;
};
type Profile = { id: string; display_name: string | null };

export const Route = createFileRoute("/_authenticated/_app/activity")({
  head: () => ({
    meta: [
      { title: "Activity feed — StudyLink" },
      { name: "description", content: "See recent activity from your study partners: new sessions, shared resources, goal updates, and milestones." },
      { property: "og:title", content: "Activity feed — StudyLink" },
      { property: "og:description", content: "Recent activity from you and your study partners." },
      { property: "og:url", content: "/activity" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/activity" }],
  }),
  component: ActivityPage,
});

function ActivityPage() {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  const eventsQ = useQuery({
    queryKey: ["activity-events"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("activity_events")
        .select("id,user_id,type,metadata,item_id,folder_id,recipient_id,created_at")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as Event[];
    },
  });
  const events = eventsQ.data ?? [];

  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel("activity-stream")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "activity_events" },
        () => qc.invalidateQueries({ queryKey: ["activity-events"] }),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc, userId]);

  const actorIds = useMemo(
    () => Array.from(new Set(events.flatMap((e) => [e.user_id, e.recipient_id].filter(Boolean) as string[]))),
    [events],
  );
  const profilesQ = useQuery({
    queryKey: ["activity-profiles", actorIds.sort().join(",")],
    enabled: actorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_directory")
        .select("id,display_name")
        .in("id", actorIds);
      if (error) throw error;
      return data as Profile[];
    },
  });
  const nameMap = new Map((profilesQ.data ?? []).map((p) => [p.id, p.display_name ?? "Someone"]));

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-secondary md:text-3xl">Activity</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Recent uploads, tags, and shares — yours and from study partners who've shared with you.
        </p>
      </header>

      <Card className="overflow-hidden">
        {eventsQ.isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-12 text-center">
            <Activity className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No activity yet. Upload a PDF or share a folder to get started.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {events.map((e) => {
              const actor = e.user_id === userId ? "You" : nameMap.get(e.user_id) ?? "Someone";
              const recipient = e.recipient_id === userId ? "you" : (e.recipient_id ? nameMap.get(e.recipient_id) ?? "a partner" : "");
              const { icon, line, tone } = describe(e, actor, recipient);
              return (
                <li key={e.id} className="flex items-start gap-3 px-4 py-3">
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`}>
                    {icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{line}</p>
                    <p className="text-xs text-muted-foreground">{formatRelative(e.created_at)}</p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px] uppercase">{e.type.replace(/_/g, " ")}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function describe(e: Event, actor: string, recipient: string) {
  const meta = e.metadata ?? {};
  const title = typeof meta.title === "string" ? meta.title : "an item";
  const name = typeof meta.name === "string" ? meta.name : "an item";
  const permission = typeof meta.permission === "string" ? meta.permission : "";
  switch (e.type) {
    case "upload_pdf":
      return { icon: <Upload className="h-4 w-4" />, tone: "bg-red-100 text-red-700",
        line: <><b>{actor}</b> uploaded PDF <i>"{title}"</i></> };
    case "save_link":
      return { icon: <LinkIcon className="h-4 w-4" />, tone: "bg-blue-100 text-blue-700",
        line: <><b>{actor}</b> saved a link <i>"{title}"</i></> };
    case "tag_item": {
      const added = Array.isArray(meta.added) ? (meta.added as string[]) : [];
      const removed = Array.isArray(meta.removed) ? (meta.removed as string[]) : [];
      return { icon: <Tag className="h-4 w-4" />, tone: "bg-emerald-100 text-emerald-700",
        line: <>
          <b>{actor}</b> updated tags on <i>"{title}"</i>
          {added.length > 0 && <> · added {added.map((t) => `#${t}`).join(", ")}</>}
          {removed.length > 0 && <> · removed {removed.map((t) => `#${t}`).join(", ")}</>}
        </> };
    }
    case "share_folder":
      return { icon: <Share2 className="h-4 w-4" />, tone: "bg-violet-100 text-violet-700",
        line: <><b>{actor}</b> shared folder <i>"{name}"</i> with <b>{recipient}</b> ({permission || "view"})</> };
    case "share_item":
      return { icon: <Share2 className="h-4 w-4" />, tone: "bg-violet-100 text-violet-700",
        line: <><b>{actor}</b> shared <i>"{name}"</i> with <b>{recipient}</b> ({permission || "view"})</> };
    case "update_share":
      return { icon: <Share2 className="h-4 w-4" />, tone: "bg-violet-100 text-violet-700",
        line: <><b>{actor}</b> changed <b>{recipient}</b>'s access to <i>"{name}"</i> → {permission}</> };
    case "unshare":
      return { icon: <Share2 className="h-4 w-4" />, tone: "bg-muted text-muted-foreground",
        line: <><b>{actor}</b> removed <b>{recipient}</b>'s access to <i>"{name}"</i></> };
    case "create_folder":
      return { icon: <Folder className="h-4 w-4" />, tone: "bg-amber-100 text-amber-700",
        line: <><b>{actor}</b> created folder <i>"{name}"</i></> };
    case "post_note":
      return { icon: <MessageSquare className="h-4 w-4" />, tone: "bg-primary/10 text-primary",
        line: <><b>{actor}</b> added a note</> };
    case "delete_item":
      return { icon: <Trash2 className="h-4 w-4" />, tone: "bg-muted text-muted-foreground",
        line: <><b>{actor}</b> deleted <i>"{title}"</i></> };
    default:
      return { icon: <Activity className="h-4 w-4" />, tone: "bg-muted text-muted-foreground",
        line: <><b>{actor}</b> · {e.type}</> };
  }
}

function formatRelative(iso: string): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h ago`;
  return d.toLocaleString();
}
