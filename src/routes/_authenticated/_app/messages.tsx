import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send, MessageSquare, Folder, Search, Users } from "lucide-react";
import { toast } from "sonner";

type Conversation = {
  id: string;
  kind: "dm" | "folder";
  folder_id: string | null;
  created_by: string;
  updated_at: string;
};
type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
type Profile = { id: string; display_name: string | null; avatar_url: string | null };
type Member = { conversation_id: string; user_id: string };

type SearchParams = { folder?: string; user?: string };

export const Route = createFileRoute("/_authenticated/_app/messages")({
  head: () => ({
    meta: [
      { title: "Messages — StudyLink" },
      { name: "description", content: "Chat with your study partners on StudyLink, plan sessions, and share resources without leaving your workspace." },
      { property: "og:title", content: "Messages — StudyLink" },
      { property: "og:description", content: "Direct messages with your study partners." },
      { property: "og:url", content: "/messages" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/messages" }],
  }),
  validateSearch: (s: Record<string, unknown>): SearchParams => ({
    folder: typeof s.folder === "string" ? s.folder : undefined,
    user: typeof s.user === "string" ? s.user : undefined,
  }),
  component: MessagesPage,
});

function MessagesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  // Load my conversations (via membership OR folder access). We pull membership rows + folder convs separately.
  const conversationsQ = useQuery({
    queryKey: ["conversations", userId],
    enabled: !!userId,
    queryFn: async () => {
      // Convs where I'm an explicit member
      const memQ = await supabase
        .from("conversation_members")
        .select("conversation_id")
        .eq("user_id", userId!);
      if (memQ.error) throw memQ.error;
      const ids = (memQ.data ?? []).map((r: { conversation_id: string }) => r.conversation_id);

      // Folder convs I have access to (owner or share recipient) — RLS will filter
      const folderQ = await supabase
        .from("conversations")
        .select("id,kind,folder_id,created_by,updated_at")
        .eq("kind", "folder");
      if (folderQ.error) throw folderQ.error;

      const dmQ = ids.length
        ? await supabase
            .from("conversations")
            .select("id,kind,folder_id,created_by,updated_at")
            .in("id", ids)
            .eq("kind", "dm")
        : { data: [], error: null };
      if (dmQ.error) throw dmQ.error;

      const all = [...(dmQ.data ?? []), ...(folderQ.data ?? [])] as Conversation[];
      const dedup = new Map(all.map((c) => [c.id, c]));
      return Array.from(dedup.values()).sort((a, b) =>
        b.updated_at.localeCompare(a.updated_at),
      );
    },
  });
  const conversations = conversationsQ.data ?? [];

  // Folder names for folder convs
  const folderIds = conversations.filter((c) => c.folder_id).map((c) => c.folder_id!) as string[];
  const foldersQ = useQuery({
    queryKey: ["msg-folders", folderIds.sort().join(",")],
    enabled: folderIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library_folders")
        .select("id,name,color")
        .in("id", folderIds);
      if (error) throw error;
      return data as Array<{ id: string; name: string; color: string | null }>;
    },
  });
  const folderMap = new Map((foldersQ.data ?? []).map((f) => [f.id, f]));

  // DM peer ids: for each dm conv, look up the other member
  const dmIds = conversations.filter((c) => c.kind === "dm").map((c) => c.id);
  const membersQ = useQuery({
    queryKey: ["dm-members", dmIds.sort().join(",")],
    enabled: dmIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversation_members")
        .select("conversation_id,user_id")
        .in("conversation_id", dmIds);
      if (error) throw error;
      return data as Member[];
    },
  });
  const peers: Record<string, string> = {};
  for (const m of membersQ.data ?? []) {
    if (m.user_id !== userId) peers[m.conversation_id] = m.user_id;
  }
  const peerIds = Array.from(new Set(Object.values(peers)));

  const profilesQ = useQuery({
    queryKey: ["msg-profiles", peerIds.sort().join(",")],
    enabled: peerIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_directory")
        .select("id,display_name,avatar_url")
        .in("id", peerIds);
      if (error) throw error;
      return data as Profile[];
    },
  });
  const profileMap = new Map((profilesQ.data ?? []).map((p) => [p.id, p]));

  // Auto-open / create conversation from URL params
  const opening = useRef(false);
  useEffect(() => {
    if (!userId || opening.current) return;
    if (search.folder) {
      opening.current = true;
      ensureFolderConversation(search.folder, userId)
        .then((id) => {
          setActiveId(id);
          navigate({ to: "/messages", search: {}, replace: true });
          qc.invalidateQueries({ queryKey: ["conversations", userId] });
        })
        .catch((e: Error) => toast.error(e.message))
        .finally(() => { opening.current = false; });
    } else if (search.user) {
      opening.current = true;
      ensureDmConversation(search.user, userId)
        .then((id) => {
          setActiveId(id);
          navigate({ to: "/messages", search: {}, replace: true });
          qc.invalidateQueries({ queryKey: ["conversations", userId] });
        })
        .catch((e: Error) => toast.error(e.message))
        .finally(() => { opening.current = false; });
    }
  }, [search.folder, search.user, userId, navigate, qc]);

  // Realtime: refresh conversation list when any new message arrives
  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel("conv-bump")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => {
        qc.invalidateQueries({ queryKey: ["conversations", userId] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc, userId]);

  const active = conversations.find((c) => c.id === activeId) ?? null;

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-7xl flex-col p-2 md:p-4">
      <div className="mb-3 flex items-start justify-between gap-4 px-2 md:px-0">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-secondary md:text-3xl">Messages</h1>
          <p className="mt-1 text-sm text-muted-foreground">Realtime chat with partners and shared folders.</p>
        </div>
        <NewDmDialog userId={userId} onCreated={(id) => { setActiveId(id); qc.invalidateQueries({ queryKey: ["conversations", userId] }); }} />
      </div>

      <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[280px_1fr]">
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <div className="border-b p-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Conversations
          </div>
          <div className="flex-1 overflow-y-auto">
            {conversationsQ.isLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
            ) : conversations.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                No conversations yet. Start a DM or share a folder to begin.
              </p>
            ) : (
              conversations.map((c) => {
                const isFolder = c.kind === "folder";
                const folder = isFolder && c.folder_id ? folderMap.get(c.folder_id) : null;
                const peer = !isFolder ? profileMap.get(peers[c.id] ?? "") : null;
                const label = isFolder ? (folder?.name ?? "Folder") : (peer?.display_name ?? "Direct message");
                return (
                  <button
                    key={c.id}
                    onClick={() => setActiveId(c.id)}
                    className={`flex w-full items-center gap-2 border-b px-3 py-2 text-left text-sm transition-colors ${activeId === c.id ? "bg-primary/10" : "hover:bg-accent"}`}
                  >
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${isFolder ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"}`}>
                      {isFolder ? <Folder className="h-4 w-4" /> : (peer?.display_name ?? "?").charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium text-secondary">{label}</span>
                        {isFolder && <Badge variant="secondary" className="shrink-0 text-[10px]">folder</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">{formatRelative(c.updated_at)}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        <Card className="flex min-h-0 flex-col overflow-hidden">
          {active ? (
            <ConversationView
              conversation={active}
              userId={userId}
              peerName={active.kind === "dm" ? profileMap.get(peers[active.id] ?? "")?.display_name ?? "Direct message" : null}
              folderName={active.kind === "folder" && active.folder_id ? folderMap.get(active.folder_id)?.name ?? "Folder chat" : null}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
              <MessageSquare className="h-10 w-10" />
              <p className="text-sm">Pick a conversation to start chatting.</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function ConversationView({
  conversation, userId, peerName, folderName,
}: {
  conversation: Conversation;
  userId: string | null;
  peerName: string | null;
  folderName: string | null;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const messagesQ = useQuery({
    queryKey: ["messages", conversation.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("id,conversation_id,sender_id,body,created_at")
        .eq("conversation_id", conversation.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Message[];
    },
  });
  const messages = messagesQ.data ?? [];

  // Sender profiles
  const senderIds = useMemo(() => Array.from(new Set(messages.map((m) => m.sender_id))), [messages]);
  const senderProfilesQ = useQuery({
    queryKey: ["msg-senders", senderIds.sort().join(",")],
    enabled: senderIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_directory")
        .select("id,display_name,avatar_url")
        .in("id", senderIds);
      if (error) throw error;
      return data as Profile[];
    },
  });
  const senderMap = new Map((senderProfilesQ.data ?? []).map((p) => [p.id, p]));

  useEffect(() => {
    const ch = supabase
      .channel(`conv-${conversation.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversation.id}` },
        () => qc.invalidateQueries({ queryKey: ["messages", conversation.id] }),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [conversation.id, qc]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const send = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Sign in required");
      const body = draft.trim().slice(0, 4000);
      if (!body) return;
      const { error } = await supabase.from("messages").insert({
        conversation_id: conversation.id,
        sender_id: userId,
        body,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setDraft("");
      qc.invalidateQueries({ queryKey: ["messages", conversation.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <div className={`flex h-9 w-9 items-center justify-center rounded-full ${conversation.kind === "folder" ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"}`}>
          {conversation.kind === "folder" ? <Folder className="h-4 w-4" /> : <Users className="h-4 w-4" />}
        </div>
        <div className="min-w-0">
          <h2 className="truncate font-medium text-secondary">{conversation.kind === "folder" ? folderName : peerName}</h2>
          <p className="text-xs text-muted-foreground">
            {conversation.kind === "folder" ? "Anyone with folder access can chat" : "Direct message"}
          </p>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messagesQ.isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
        ) : messages.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No messages yet. Say hi 👋</p>
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === userId;
            const profile = senderMap.get(m.sender_id);
            return (
              <div key={m.id} className={`flex gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
                  {(profile?.display_name ?? "?").charAt(0).toUpperCase()}
                </div>
                <div className={`max-w-[75%] ${mine ? "text-right" : ""}`}>
                  <div className={`text-xs text-muted-foreground ${mine ? "" : ""}`}>
                    <span className="font-medium text-secondary">{profile?.display_name ?? "Unknown"}</span>
                    <span className="ml-2">{formatRelative(m.created_at)}</span>
                  </div>
                  <div className={`mt-1 inline-block whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                    {m.body}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form
        className="flex gap-2 border-t p-3"
        onSubmit={(e) => { e.preventDefault(); send.mutate(); }}
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message…"
          rows={1}
          maxLength={4000}
          className="min-h-[40px] resize-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send.mutate(); }
          }}
        />
        <Button type="submit" disabled={send.isPending || !draft.trim()}>
          {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
    </>
  );
}

function NewDmDialog({ userId, onCreated }: { userId: string | null; onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  const peopleQ = useQuery({
    queryKey: ["dm-people", q],
    enabled: open && !!userId,
    queryFn: async () => {
      let qry = supabase.from("profile_directory").select("id,display_name,avatar_url").neq("id", userId!).limit(20);
      if (q.trim()) qry = qry.ilike("display_name", `%${q.trim()}%`);
      const { data, error } = await qry;
      if (error) throw error;
      return data as Profile[];
    },
  });

  async function start(otherId: string) {
    if (!userId) return;
    try {
      const id = await ensureDmConversation(otherId, userId);
      onCreated(id);
      setOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <MessageSquare className="mr-2 h-4 w-4" /> New DM
      </Button>
    );
  }
  return (
    <div className="absolute right-4 top-20 z-20 w-80 rounded-lg border bg-background p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium">Start a direct message</span>
        <button onClick={() => setOpen(false)} className="text-xs text-muted-foreground hover:text-foreground">Close</button>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students…" className="pl-8" />
      </div>
      <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
        {(peopleQ.data ?? []).map((p) => (
          <button key={p.id} onClick={() => start(p.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
              {(p.display_name ?? "?").charAt(0).toUpperCase()}
            </div>
            <span className="truncate">{p.display_name ?? "Unnamed"}</span>
          </button>
        ))}
        {!peopleQ.isLoading && (peopleQ.data ?? []).length === 0 && (
          <p className="py-4 text-center text-xs text-muted-foreground">No matches</p>
        )}
      </div>
    </div>
  );
}

async function ensureFolderConversation(folderId: string, userId: string): Promise<string> {
  const existing = await supabase
    .from("conversations")
    .select("id")
    .eq("folder_id", folderId)
    .eq("kind", "folder")
    .maybeSingle();
  if (existing.data?.id) return existing.data.id;
  const created = await supabase
    .from("conversations")
    .insert({ kind: "folder", folder_id: folderId, created_by: userId })
    .select("id")
    .single();
  if (created.error) throw created.error;
  return created.data.id as string;
}

async function ensureDmConversation(otherId: string, userId: string): Promise<string> {
  // My DM conversation ids
  const mine = await supabase
    .from("conversation_members")
    .select("conversation_id")
    .eq("user_id", userId);
  if (mine.error) throw mine.error;
  const ids = (mine.data ?? []).map((r: { conversation_id: string }) => r.conversation_id);
  if (ids.length > 0) {
    const dms = await supabase
      .from("conversations")
      .select("id,kind")
      .in("id", ids)
      .eq("kind", "dm");
    if (dms.error) throw dms.error;
    const dmIds = (dms.data ?? []).map((c: { id: string }) => c.id);
    if (dmIds.length > 0) {
      const peers = await supabase
        .from("conversation_members")
        .select("conversation_id,user_id")
        .in("conversation_id", dmIds)
        .eq("user_id", otherId);
      if (peers.error) throw peers.error;
      const hit = (peers.data ?? [])[0] as { conversation_id: string } | undefined;
      if (hit) return hit.conversation_id;
    }
  }

  const created = await supabase
    .from("conversations")
    .insert({ kind: "dm", created_by: userId })
    .select("id")
    .single();
  if (created.error) throw created.error;
  const convId = created.data.id as string;
  const mem = await supabase.from("conversation_members").insert([
    { conversation_id: convId, user_id: userId },
    { conversation_id: convId, user_id: otherId },
  ]);
  if (mem.error) throw mem.error;
  return convId;
}

function formatRelative(iso: string): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  return d.toLocaleDateString();
}
