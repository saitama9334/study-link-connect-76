import { createFileRoute, Link, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { Bot, Plus, MessageSquare, Trash2, Pencil, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { listChatThreads, createChatThread, deleteChatThread, renameChatThread } from "@/lib/chat.functions";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

const chatSearchSchema = z.object({
  source: z.string().uuid().optional(),
  title: z.string().optional(),
  fresh: z.number().optional(),
});

export const Route = createFileRoute("/_authenticated/_app/chat")({
  validateSearch: chatSearchSchema,
  head: () => ({
    meta: [
      { title: "AI chat — StudyLink" },
      { name: "description", content: "Chat with your StudyLink AI tutor about any source in your library — ask questions, get explanations, and generate practice problems." },
      { property: "og:title", content: "AI chat — StudyLink" },
      { property: "og:description", content: "Ask questions and get explanations grounded in your study sources." },
      { property: "og:url", content: "/chat" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/chat" }],
  }),
  component: ChatLayout,
});

function ChatLayout() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const currentId = (useParams({ strict: false }) as { threadId?: string }).threadId;

  const { data: threads = [], isLoading } = useQuery({
    queryKey: ["chat-threads"],
    queryFn: () => listChatThreads(),
  });

  const createMut = useMutation({
    mutationFn: () => createChatThread(),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ["chat-threads"] });
      navigate({ to: "/chat/$threadId", params: { threadId: t.id } });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteChatThread({ data: { id } }),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ["chat-threads"] });
      if (currentId === id) navigate({ to: "/chat" });
      toast.success("Chat deleted");
    },
  });

  const renameMut = useMutation({
    mutationFn: (v: { id: string; title: string }) => renameChatThread({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["chat-threads"] }),
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  return (
    <div className="flex h-[calc(100vh-3.5rem)] md:h-screen">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-border bg-card md:flex">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <span className="font-semibold text-secondary">AI Chats</span>
          </div>
          <Button size="sm" onClick={() => createMut.mutate()} disabled={createMut.isPending}>
            <Plus className="mr-1 h-4 w-4" /> New
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <div className="space-y-1 p-2">
            {isLoading && <p className="p-3 text-xs text-muted-foreground">Loading…</p>}
            {!isLoading && threads.length === 0 && (
              <p className="p-3 text-xs text-muted-foreground">No chats yet. Start one!</p>
            )}
            {threads.map((t) => {
              const active = currentId === t.id;
              const isEditing = editingId === t.id;
              return (
                <div
                  key={t.id}
                  className={`group flex items-center gap-1 rounded-lg px-2 py-2 text-sm transition-colors ${
                    active ? "bg-primary/10 text-primary" : "hover:bg-accent"
                  }`}
                >
                  <MessageSquare className="h-4 w-4 shrink-0 opacity-70" />
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-1">
                      <Input
                        autoFocus
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            renameMut.mutate({ id: t.id, title: editTitle });
                            setEditingId(null);
                          } else if (e.key === "Escape") setEditingId(null);
                        }}
                        className="h-7 text-xs"
                      />
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { renameMut.mutate({ id: t.id, title: editTitle }); setEditingId(null); }}>
                        <Check className="h-3 w-3" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setEditingId(null)}>
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Link
                        to="/chat/$threadId"
                        params={{ threadId: t.id }}
                        className="flex min-w-0 flex-1 flex-col"
                      >
                        <span className="truncate">{t.title}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {formatDistanceToNow(new Date(t.updated_at), { addSuffix: true })}
                        </span>
                      </Link>
                      <Button size="icon" variant="ghost" className="h-6 w-6 opacity-0 group-hover:opacity-100" onClick={(e) => { e.stopPropagation(); setEditingId(t.id); setEditTitle(t.title); }}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6 opacity-0 group-hover:opacity-100" onClick={(e) => { e.stopPropagation(); if (confirm("Delete this chat?")) deleteMut.mutate(t.id); }}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </aside>

      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-border bg-card px-4 py-2 md:hidden">
          <span className="text-sm font-medium">AI Chats</span>
          <Button size="sm" onClick={() => createMut.mutate()}><Plus className="h-4 w-4" /> New</Button>
        </div>
        <Outlet />
      </div>
    </div>
  );
}
