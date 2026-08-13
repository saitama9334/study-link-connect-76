import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useRef } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Folder, FolderPlus, FileText, Link as LinkIcon, Upload, Trash2, ExternalLink, Inbox, Loader2,
  Search, X, Tag as TagIcon, Share2, Eye, Users, MessageSquare, MessagesSquare,
} from "lucide-react";
import { SUBJECTS } from "@/lib/constants";
import { PdfPreview } from "@/components/library/PdfPreview";
import { ItemNotes } from "@/components/library/ItemNotes";
import { extractPdfText } from "@/lib/pdfExtract";
import { logActivity } from "@/lib/activity";
import { Link as RouterLink } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/_app/library")({
  head: () => ({
    meta: [
      { title: "My Library — StudyLink" },
      { name: "description", content: "Organize notes, PDFs, links, and shared resources in your StudyLink library so every study session starts prepared." },
      { property: "og:title", content: "My Library — StudyLink" },
      { property: "og:description", content: "Notes, PDFs, and shared resources for every subject you study." },
      { property: "og:url", content: "/library" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/library" }],
  }),
  component: LibraryPage,
});

type Folder = { id: string; name: string; color: string | null; user_id: string };
type Item = {
  id: string;
  user_id: string;
  folder_id: string | null;
  type: "pdf" | "link";
  title: string;
  description: string | null;
  url: string | null;
  storage_path: string | null;
  file_size: number | null;
  mime_type: string | null;
  tags: string[];
  pdf_text: string | null;
  created_at: string;
};
type Share = {
  id: string;
  owner_id: string;
  recipient_id: string;
  folder_id: string | null;
  item_id: string | null;
  permission: "view" | "comment";
};
type Profile = { id: string; display_name: string | null; avatar_url: string | null };

function LibraryPage() {
  const qc = useQueryClient();
  const [activeFolder, setActiveFolder] = useState<string | "all" | "unfiled" | "shared">("all");
  const [userId, setUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "pdf" | "link">("all");
  const [tagFilter, setTagFilter] = useState<string>("all");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  const foldersQ = useQuery({
    queryKey: ["library-folders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library_folders")
        .select("id,name,color,user_id")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as Folder[];
    },
  });

  const itemsQ = useQuery({
    queryKey: ["library-items"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library_items")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Item[];
    },
  });

  const sharesQ = useQuery({
    queryKey: ["library-shares"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library_shares")
        .select("*");
      if (error) throw error;
      return data as Share[];
    },
  });

  const items = itemsQ.data ?? [];
  const folders = foldersQ.data ?? [];
  const shares = sharesQ.data ?? [];

  const ownFolders = folders.filter((f) => f.user_id === userId);
  const sharedFolderIds = new Set(
    shares.filter((s) => s.recipient_id === userId && s.folder_id).map((s) => s.folder_id!),
  );
  const sharedItemIds = new Set(
    shares.filter((s) => s.recipient_id === userId && s.item_id).map((s) => s.item_id!),
  );

  const allTags = useMemo(
    () => Array.from(new Set(items.flatMap((i) => i.tags ?? []))).sort(),
    [items],
  );

  const filtered = items.filter((it) => {
    // Folder scope
    if (activeFolder === "all") {
      if (it.user_id !== userId) return false;
    } else if (activeFolder === "unfiled") {
      if (it.user_id !== userId || it.folder_id !== null) return false;
    } else if (activeFolder === "shared") {
      const isShared = sharedItemIds.has(it.id) || (it.folder_id && sharedFolderIds.has(it.folder_id));
      if (!isShared) return false;
    } else {
      if (it.folder_id !== activeFolder) return false;
    }
    if (typeFilter !== "all" && it.type !== typeFilter) return false;
    if (tagFilter !== "all" && !(it.tags ?? []).includes(tagFilter)) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = [
        it.title, it.description ?? "", it.url ?? "",
        ...(it.tags ?? []), it.pdf_text ?? "",
      ].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const targetFolderId =
    activeFolder === "all" || activeFolder === "unfiled" || activeFolder === "shared"
      ? null
      : activeFolder;

  const sharedCount = items.filter(
    (it) => sharedItemIds.has(it.id) || (it.folder_id && sharedFolderIds.has(it.folder_id)),
  ).length;

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <header className="mb-6 flex flex-col items-start justify-between gap-4 md:flex-row">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-secondary md:text-3xl">My Library</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Organize PDFs and links with tags, notes, and share them with study partners.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AddLinkDialog userId={userId} folderId={targetFolderId} onDone={() => qc.invalidateQueries({ queryKey: ["library-items"] })} />
          <UploadPdfDialog userId={userId} folderId={targetFolderId} onDone={() => qc.invalidateQueries({ queryKey: ["library-items"] })} />
        </div>
      </header>

      {/* Search + filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, notes, tags, URL, PDF contents…"
            className="pl-9"
          />
          {search && (
            <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
          <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="pdf">PDFs</SelectItem>
            <SelectItem value="link">Links</SelectItem>
          </SelectContent>
        </Select>
        <Select value={tagFilter} onValueChange={setTagFilter}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Tag" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tags</SelectItem>
            {allTags.map((t) => <SelectItem key={t} value={t}>#{t}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        <aside className="space-y-1">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Folders</span>
            <NewFolderDialog userId={userId} onDone={() => qc.invalidateQueries({ queryKey: ["library-folders"] })} />
          </div>
          <FolderButton active={activeFolder === "all"} onClick={() => setActiveFolder("all")} icon={<Inbox className="h-4 w-4" />} label="All items" count={items.filter(i => i.user_id === userId).length} />
          <FolderButton active={activeFolder === "unfiled"} onClick={() => setActiveFolder("unfiled")} icon={<Folder className="h-4 w-4" />} label="Unfiled" count={items.filter(i => i.user_id === userId && !i.folder_id).length} />
          <FolderButton active={activeFolder === "shared"} onClick={() => setActiveFolder("shared")} icon={<Users className="h-4 w-4" />} label="Shared with me" count={sharedCount} />
          <div className="my-2 h-px bg-border" />
          {ownFolders.map((f) => (
            <FolderRow
              key={f.id}
              folder={f}
              active={activeFolder === f.id}
              count={items.filter((i) => i.folder_id === f.id).length}
              onSelect={() => setActiveFolder(f.id)}
              onDeleted={() => {
                if (activeFolder === f.id) setActiveFolder("all");
                qc.invalidateQueries({ queryKey: ["library-folders"] });
                qc.invalidateQueries({ queryKey: ["library-items"] });
              }}
              userId={userId}
            />
          ))}
        </aside>

        <section>
          {itemsQ.isLoading ? (
            <div className="flex items-center justify-center py-20 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
              <div className="rounded-full bg-muted p-3">
                <Inbox className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="font-medium text-secondary">Nothing matches</h3>
              <p className="max-w-sm text-sm text-muted-foreground">
                Try a different search, clear filters, or add a new item.
              </p>
            </Card>
          ) : (
            <ul className="space-y-2">
              {filtered.map((it, idx) => {
                const itemShare = shares.find((s) => s.recipient_id === userId && s.item_id === it.id);
                const folderShare = shares.find((s) => s.recipient_id === userId && s.folder_id === it.folder_id);
                const isOwner = it.user_id === userId;
                const canComment = isOwner ||
                  itemShare?.permission === "comment" ||
                  folderShare?.permission === "comment";
                return (
                  <li
                    key={it.id}
                    className="animate-fade-in-up"
                    style={{ animationDelay: `${Math.min(idx * 40, 400)}ms` }}
                  >
                    <ItemRow
                      item={it}
                      folders={ownFolders}
                      isOwner={isOwner}
                      canComment={canComment}
                      onChanged={() => qc.invalidateQueries({ queryKey: ["library-items"] })}
                      userId={userId}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function FolderButton({
  active, onClick, icon, label, count,
}: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; count: number }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
        active ? "bg-primary/10 text-primary font-medium" : "text-foreground hover:bg-accent"
      }`}
    >
      <span className="flex min-w-0 items-center gap-2 truncate">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">{count}</span>
    </button>
  );
}

function FolderRow({
  folder, active, count, onSelect, onDeleted, userId,
}: {
  folder: Folder; active: boolean; count: number;
  onSelect: () => void; onDeleted: () => void; userId: string | null;
}) {
  return (
    <div className="group flex items-center gap-1">
      <FolderButton
        active={active}
        onClick={onSelect}
        icon={<Folder className="h-4 w-4" style={{ color: folder.color ?? undefined }} />}
        label={folder.name}
        count={count}
      />
      <RouterLink
        to="/messages"
        search={{ folder: folder.id } as never}
        className="shrink-0 opacity-0 group-hover:opacity-100"
        title="Folder chat"
      >
        <Button size="icon" variant="ghost" className="h-8 w-8">
          <MessagesSquare className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </RouterLink>
      <ShareDialog scope={{ kind: "folder", id: folder.id, name: folder.name }} userId={userId}>
        <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 opacity-0 group-hover:opacity-100" title="Share folder">
          <Share2 className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </ShareDialog>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8 shrink-0 opacity-0 group-hover:opacity-100"
        onClick={async () => {
          if (!confirm(`Delete folder "${folder.name}"? Items will become unfiled.`)) return;
          const { error } = await supabase.from("library_folders").delete().eq("id", folder.id);
          if (error) toast.error(error.message); else onDeleted();
        }}
      >
        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
      </Button>
    </div>
  );
}

function ItemRow({
  item, folders, isOwner, canComment, onChanged, userId,
}: {
  item: Item; folders: Folder[]; isOwner: boolean; canComment: boolean;
  onChanged: () => void; userId: string | null;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function openPreview() {
    if (item.type === "link" && item.url) {
      window.open(item.url, "_blank", "noopener");
      return;
    }
    if (item.type === "pdf" && item.storage_path) {
      setBusy(true);
      const { data, error } = await supabase.storage.from("library").createSignedUrl(item.storage_path, 3600);
      setBusy(false);
      if (error || !data) return toast.error(error?.message ?? "Could not open");
      setPreviewUrl(data.signedUrl);
      setPreviewOpen(true);
    }
  }

  async function moveTo(folderId: string | null) {
    const { error } = await supabase.from("library_items").update({ folder_id: folderId }).eq("id", item.id);
    if (error) toast.error(error.message); else onChanged();
  }

  async function remove() {
    if (!confirm(`Delete "${item.title}"?`)) return;
    if (item.storage_path) await supabase.storage.from("library").remove([item.storage_path]);
    const { error } = await supabase.from("library_items").delete().eq("id", item.id);
    if (error) toast.error(error.message);
    else { onChanged(); logActivity("delete_item", { itemId: item.id, metadata: { title: item.title } }); }
  }

  return (
    <>
      <Card className="p-3 transition-shadow hover:shadow-md">
        <div className="flex items-start gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.type === "pdf" ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"}`}>
            {item.type === "pdf" ? <FileText className="h-5 w-5" /> : <LinkIcon className="h-5 w-5" />}
          </div>
          <button onClick={openPreview} className="min-w-0 flex-1 text-left" disabled={busy}>
            <div className="flex items-center gap-2">
              <span className="truncate font-medium text-secondary">{item.title}</span>
              <Badge variant="secondary" className="shrink-0 text-xs uppercase">{item.type}</Badge>
              {!isOwner && <Badge variant="outline" className="shrink-0 text-xs"><Users className="mr-1 h-3 w-3" />shared</Badge>}
            </div>
            {item.description && (
              <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
            )}
            {item.url && item.type === "link" && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.url}</p>
            )}
            {item.tags?.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {item.tags.map((t) => (
                  <span key={t} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">#{t}</span>
                ))}
              </div>
            )}
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {isOwner && (
              <Select value={item.folder_id ?? "none"} onValueChange={(v) => moveTo(v === "none" ? null : v)}>
                <SelectTrigger className="hidden h-8 w-32 text-xs md:flex"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unfiled</SelectItem>
                  {folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Button size="icon" variant="ghost" onClick={openPreview} disabled={busy} className="h-8 w-8" title={item.type === "pdf" ? "Preview" : "Open link"}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : item.type === "pdf" ? <Eye className="h-4 w-4" /> : <ExternalLink className="h-4 w-4" />}
            </Button>
            <Button size="icon" variant="ghost" onClick={() => setNotesOpen(true)} className="h-8 w-8" title="Collaborative notes">
              <MessageSquare className="h-4 w-4" />
            </Button>
            {isOwner && (
              <>
                <Button size="icon" variant="ghost" onClick={() => setEditOpen(true)} className="h-8 w-8" title="Edit tags & notes">
                  <TagIcon className="h-4 w-4" />
                </Button>
                <ShareDialog scope={{ kind: "item", id: item.id, name: item.title }} userId={userId}>
                  <Button size="icon" variant="ghost" className="h-8 w-8" title="Share item"><Share2 className="h-4 w-4" /></Button>
                </ShareDialog>
                <Button size="icon" variant="ghost" onClick={remove} className="h-8 w-8 text-muted-foreground hover:text-destructive" title="Delete">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      </Card>

      {isOwner && <EditItemDialog open={editOpen} onOpenChange={setEditOpen} item={item} onDone={onChanged} />}

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-6xl p-4">
          <DialogHeader>
            <DialogTitle className="truncate pr-6">{item.title}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 md:grid-cols-[1fr_320px]">
            <div>{previewUrl && <PdfPreview url={previewUrl} />}</div>
            <div className="hidden h-[80vh] overflow-hidden rounded-lg border md:block">
              <ItemNotes itemId={item.id} userId={userId} canComment={canComment} />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={notesOpen} onOpenChange={setNotesOpen}>
        <DialogContent className="max-w-lg p-0">
          <DialogHeader className="px-4 pt-4">
            <DialogTitle className="truncate pr-6">{item.title}</DialogTitle>
            <DialogDescription>Collaborative notes with attribution and timestamps.</DialogDescription>
          </DialogHeader>
          <div className="h-[60vh] overflow-hidden border-t">
            <ItemNotes itemId={item.id} userId={userId} canComment={canComment} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function EditItemDialog({
  open, onOpenChange, item, onDone,
}: { open: boolean; onOpenChange: (b: boolean) => void; item: Item; onDone: () => void }) {
  const [title, setTitle] = useState(item.title);
  const [notes, setNotes] = useState(item.description ?? "");
  const [tags, setTags] = useState<string[]>(item.tags ?? []);
  const [tagInput, setTagInput] = useState("");

  useEffect(() => {
    if (open) {
      setTitle(item.title);
      setNotes(item.description ?? "");
      setTags(item.tags ?? []);
      setTagInput("");
    }
  }, [open, item]);

  function addTag(raw: string) {
    const t = raw.trim().replace(/^#/, "").toLowerCase().slice(0, 30);
    if (!t || tags.includes(t) || tags.length >= 10) return;
    setTags([...tags, t]);
    setTagInput("");
  }

  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("library_items").update({
        title: title.trim().slice(0, 200) || item.title,
        description: notes.trim().slice(0, 1000) || null,
        tags,
      }).eq("id", item.id);
      if (error) throw error;
      const before = new Set(item.tags ?? []);
      const after = new Set(tags);
      const added = tags.filter((t) => !before.has(t));
      const removed = (item.tags ?? []).filter((t) => !after.has(t));
      if (added.length || removed.length) {
        await logActivity("tag_item", { itemId: item.id, metadata: { added, removed, title: item.title } });
      }
    },
    onSuccess: () => { toast.success("Saved"); onOpenChange(false); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit item</DialogTitle>
          <DialogDescription>Update the title, personal notes, and tags.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </div>
          <div className="space-y-2">
            <Label>Personal notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={4} placeholder="What's this about? Key takeaways…" />
          </div>
          <div className="space-y-2">
            <Label>Tags</Label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span key={t} className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  #{t}
                  <button onClick={() => setTags(tags.filter((x) => x !== t))} className="hover:text-destructive"><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
            <Input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagInput); }
              }}
              onBlur={() => tagInput && addTag(tagInput)}
              placeholder="Add a tag and press Enter"
              maxLength={30}
            />
            {SUBJECTS.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {SUBJECTS.slice(0, 8).map((s) => {
                  const t = s.toLowerCase();
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addTag(t)}
                      disabled={tags.includes(t)}
                      className="rounded-full border border-dashed border-border px-2 py-0.5 text-xs text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40"
                    >
                      +{s}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => m.mutate()} disabled={m.isPending}>
            {m.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ShareDialog({
  scope, userId, children,
}: {
  scope: { kind: "folder" | "item"; id: string; name: string };
  userId: string | null;
  children: React.ReactNode;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const peopleQ = useQuery({
    queryKey: ["share-people", query],
    enabled: open,
    queryFn: async () => {
      let q = supabase.from("profile_directory").select("id,display_name,avatar_url").neq("id", userId ?? "").limit(20);
      if (query.trim()) q = q.ilike("display_name", `%${query.trim()}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data as Profile[];
    },
  });

  const sharesQ = useQuery({
    queryKey: ["shares-for", scope.kind, scope.id],
    enabled: open,
    queryFn: async () => {
      const col = scope.kind === "folder" ? "folder_id" : "item_id";
      const { data, error } = await supabase.from("library_shares").select("*").eq(col, scope.id);
      if (error) throw error;
      return data as Share[];
    },
  });

  const shared = sharesQ.data ?? [];
  

  async function shareWith(recipientId: string, permission: "view" | "comment") {
    const { error } = await supabase.from("library_shares").insert({
      owner_id: userId!,
      recipient_id: recipientId,
      folder_id: scope.kind === "folder" ? scope.id : null,
      item_id: scope.kind === "item" ? scope.id : null,
      permission,
    });
    if (error) return toast.error(error.message);
    toast.success("Shared");
    await logActivity(scope.kind === "folder" ? "share_folder" : "share_item", {
      folderId: scope.kind === "folder" ? scope.id : null,
      itemId: scope.kind === "item" ? scope.id : null,
      recipientId,
      metadata: { name: scope.name, permission },
    });
    qc.invalidateQueries({ queryKey: ["shares-for", scope.kind, scope.id] });
    qc.invalidateQueries({ queryKey: ["library-shares"] });
  }

  async function updatePermission(shareId: string, permission: "view" | "comment", recipientId: string) {
    const { error } = await supabase.from("library_shares").update({ permission }).eq("id", shareId);
    if (error) return toast.error(error.message);
    await logActivity("update_share", {
      folderId: scope.kind === "folder" ? scope.id : null,
      itemId: scope.kind === "item" ? scope.id : null,
      recipientId,
      metadata: { name: scope.name, permission },
    });
    qc.invalidateQueries({ queryKey: ["shares-for", scope.kind, scope.id] });
    qc.invalidateQueries({ queryKey: ["library-shares"] });
  }

  async function removeShare(shareId: string, recipientId: string) {
    const { error } = await supabase.from("library_shares").delete().eq("id", shareId);
    if (error) return toast.error(error.message);
    toast.success("Removed access");
    await logActivity("unshare", {
      folderId: scope.kind === "folder" ? scope.id : null,
      itemId: scope.kind === "item" ? scope.id : null,
      recipientId,
      metadata: { name: scope.name },
    });
    qc.invalidateQueries({ queryKey: ["shares-for", scope.kind, scope.id] });
    qc.invalidateQueries({ queryKey: ["library-shares"] });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share {scope.kind}</DialogTitle>
          <DialogDescription className="truncate">"{scope.name}"</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search students by name…" className="pl-9" />
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {peopleQ.isLoading ? (
              <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
            ) : (peopleQ.data ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No students found</p>
            ) : (
              (peopleQ.data ?? []).map((p) => {
                const existing = shared.find((s) => s.recipient_id === p.id);
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-accent">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
                        {(p.display_name ?? "?").charAt(0).toUpperCase()}
                      </div>
                      <span className="truncate text-sm">{p.display_name ?? "Unnamed"}</span>
                    </div>
                    {existing ? (
                      <div className="flex items-center gap-1">
                        <Select value={existing.permission} onValueChange={(v) => updatePermission(existing.id, v as "view" | "comment", p.id)}>
                          <SelectTrigger className="h-8 w-[120px] text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="view">Can view</SelectItem>
                            <SelectItem value="comment">Can add notes</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => removeShare(existing.id, p.id)} title="Remove access">
                          <X className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="outline" onClick={() => shareWith(p.id, "view")}>View</Button>
                        <Button size="sm" onClick={() => shareWith(p.id, "comment")}>+ Notes</Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
          {shared.length > 0 && (
            <p className="text-xs text-muted-foreground">Shared with {shared.length} {shared.length === 1 ? "person" : "people"}.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NewFolderDialog({ userId, onDone }: { userId: string | null; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6366f1");
  const m = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Not signed in");
      if (!name.trim()) throw new Error("Name required");
      const { data: inserted, error } = await supabase.from("library_folders").insert({ user_id: userId, name: name.trim(), color }).select("id").single();
      if (error) throw error;
      if (inserted?.id) await logActivity("create_folder", { folderId: inserted.id, metadata: { name: name.trim() } });
    },
    onSuccess: () => { toast.success("Folder created"); setName(""); setOpen(false); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="h-6 w-6"><FolderPlus className="h-4 w-4" /></Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>New folder</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Calculus II" maxLength={60} /></div>
          <div className="space-y-2"><Label>Color</Label><Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-20" /></div>
        </div>
        <DialogFooter>
          <Button onClick={() => m.mutate()} disabled={m.isPending}>
            {m.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddLinkDialog({ userId, folderId, onDone }: { userId: string | null; folderId: string | null; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const m = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Not signed in");
      const t = title.trim(), u = url.trim();
      if (!t) throw new Error("Title required");
      try { new URL(u); } catch { throw new Error("Enter a valid URL"); }
      const { data: inserted, error } = await supabase.from("library_items").insert({
        user_id: userId, folder_id: folderId, type: "link",
        title: t.slice(0, 200), url: u.slice(0, 2000),
        description: description.trim().slice(0, 1000) || null,
      }).select("id").single();
      if (error) throw error;
      if (inserted?.id) await logActivity("save_link", { itemId: inserted.id, folderId, metadata: { title: t, url: u } });
    },
    onSuccess: () => {
      toast.success("Link saved");
      setTitle(""); setUrl(""); setDescription(""); setOpen(false); onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><LinkIcon className="mr-2 h-4 w-4" />Save link</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Save a learning link</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></div>
          <div className="space-y-2"><Label>URL</Label><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." /></div>
          <div className="space-y-2"><Label>Notes (optional)</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} /></div>
        </div>
        <DialogFooter>
          <Button onClick={() => m.mutate()} disabled={m.isPending}>
            {m.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const MAX_PDF = 20 * 1024 * 1024;

function UploadPdfDialog({ userId, folderId, onDone }: { userId: string | null; folderId: string | null; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const m = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Not signed in");
      if (!file) throw new Error("Choose a PDF");
      if (file.type !== "application/pdf") throw new Error("Only PDF files supported");
      if (file.size > MAX_PDF) throw new Error("Max 20MB");
      const t = (title.trim() || file.name.replace(/\.pdf$/i, "")).slice(0, 200);
      const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
      const up = await supabase.storage.from("library").upload(path, file, { contentType: "application/pdf" });
      if (up.error) throw up.error;
      // Extract searchable text from the PDF on the client
      const pdfText = await extractPdfText(file);
      const { data: inserted, error } = await supabase.from("library_items").insert({
        user_id: userId, folder_id: folderId, type: "pdf",
        title: t, storage_path: path, file_size: file.size, mime_type: file.type,
        description: description.trim().slice(0, 1000) || null,
        pdf_text: pdfText || null,
      }).select("id").single();
      if (error) {
        await supabase.storage.from("library").remove([path]);
        throw error;
      }
      if (inserted?.id) {
        await logActivity("upload_pdf", { itemId: inserted.id, folderId, metadata: { title: t, size: file.size } });
      }
    },
    onSuccess: () => {
      toast.success("PDF uploaded");
      setTitle(""); setFile(null); setDescription(""); setOpen(false); onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Upload className="mr-2 h-4 w-4" />Upload PDF</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Upload a PDF</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>File</Label>
            <input ref={inputRef} type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="hidden" />
            <button type="button" onClick={() => inputRef.current?.click()} className="flex w-full items-center gap-3 rounded-lg border border-dashed border-input bg-muted/30 p-4 text-left hover:bg-muted/60">
              <Upload className="h-5 w-5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file ? file.name : "Choose a PDF file"}</p>
                <p className="text-xs text-muted-foreground">{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : "Max 20 MB"}</p>
              </div>
            </button>
          </div>
          <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Defaults to file name" maxLength={200} /></div>
          <div className="space-y-2"><Label>Notes (optional)</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} /></div>
        </div>
        <DialogFooter>
          <Button onClick={() => m.mutate()} disabled={m.isPending}>
            {m.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
