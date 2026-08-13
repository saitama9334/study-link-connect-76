import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, MessageSquarePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { logActivity } from "@/lib/activity";

type Note = {
  id: string;
  item_id: string;
  author_id: string;
  body: string;
  created_at: string;
  updated_at: string;
};

type Profile = { id: string; display_name: string | null; avatar_url: string | null };

export function ItemNotes({
  itemId,
  userId,
  canComment,
}: {
  itemId: string;
  userId: string | null;
  canComment: boolean;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");

  const notesQ = useQuery({
    queryKey: ["item-notes", itemId],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("item_notes") as unknown as {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            order: (c: string, o: { ascending: boolean }) => Promise<{ data: Note[] | null; error: { message: string } | null }>;
          };
        };
      })
        .select("id,item_id,author_id,body,created_at,updated_at")
        .eq("item_id", itemId)
        .order("created_at", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as Note[];
    },
  });

  const notes = notesQ.data ?? [];
  const authorIds = Array.from(new Set(notes.map((n) => n.author_id)));

  const authorsQ = useQuery({
    queryKey: ["note-authors", authorIds.sort().join(",")],
    enabled: authorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_directory")
        .select("id,display_name,avatar_url")
        .in("id", authorIds);
      if (error) throw error;
      return data as Profile[];
    },
  });
  const authors = new Map((authorsQ.data ?? []).map((p) => [p.id, p]));

  // Realtime updates
  useEffect(() => {
    const ch = supabase
      .channel(`notes-${itemId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "item_notes", filter: `item_id=eq.${itemId}` },
        () => qc.invalidateQueries({ queryKey: ["item-notes", itemId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [itemId, qc]);

  const post = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Sign in required");
      const body = draft.trim().slice(0, 2000);
      if (!body) throw new Error("Note is empty");
      const { error } = await (supabase.from("item_notes") as unknown as {
        insert: (r: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
      }).insert({ item_id: itemId, author_id: userId, body });
      if (error) throw new Error(error.message);
      await logActivity("post_note", { itemId });
    },
    onSuccess: () => {
      setDraft("");
      qc.invalidateQueries({ queryKey: ["item-notes", itemId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function remove(id: string) {
    if (!confirm("Delete this note?")) return;
    const { error } = await supabase.from("item_notes").delete().eq("id", id);
    if (error) toast.error(error.message);
    else qc.invalidateQueries({ queryKey: ["item-notes", itemId] });
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <MessageSquarePlus className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-medium">Collaborative notes</h3>
        <span className="ml-auto text-xs text-muted-foreground">{notes.length}</span>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {notesQ.isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : notes.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No notes yet. {canComment ? "Be the first to add one." : "Owner hasn't enabled comments for you."}
          </p>
        ) : (
          notes.map((n) => {
            const a = authors.get(n.author_id);
            const initial = (a?.display_name ?? "?").charAt(0).toUpperCase();
            const isMine = n.author_id === userId;
            return (
              <div key={n.id} className="flex gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
                  {initial}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium text-secondary">{a?.display_name ?? "Unknown"}</span>
                    <span className="text-muted-foreground">{formatTime(n.created_at)}</span>
                    {isMine && (
                      <button onClick={() => remove(n.id)} className="ml-auto text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-1.5 text-sm">{n.body}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
      {canComment ? (
        <div className="space-y-2 border-t p-3">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Share a thought, question, or insight…"
            rows={2}
            maxLength={2000}
          />
          <div className="flex justify-end">
            <Button size="sm" onClick={() => post.mutate()} disabled={post.isPending || !draft.trim()}>
              {post.isPending && <Loader2 className="mr-2 h-3 w-3 animate-spin" />} Post note
            </Button>
          </div>
        </div>
      ) : (
        <div className="border-t p-3 text-center text-xs text-muted-foreground">View-only access</div>
      )}
    </div>
  );
}

function formatTime(iso: string) {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h ago`;
  return d.toLocaleDateString();
}
