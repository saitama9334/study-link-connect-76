import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Folder, FolderPlus, FileText, Link as LinkIcon, Upload, Plus, Trash2, ExternalLink, Inbox, Loader2,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/_app/library")({
  head: () => ({ meta: [{ title: "My Library — StudyLink" }] }),
  component: LibraryPage,
});

type Folder = { id: string; name: string; color: string | null };
type Item = {
  id: string;
  folder_id: string | null;
  type: "pdf" | "link";
  title: string;
  description: string | null;
  url: string | null;
  storage_path: string | null;
  file_size: number | null;
  mime_type: string | null;
  created_at: string;
};

function LibraryPage() {
  const qc = useQueryClient();
  const [activeFolder, setActiveFolder] = useState<string | "all" | "unfiled">("all");
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  const foldersQ = useQuery({
    queryKey: ["library-folders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library_folders")
        .select("id,name,color")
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

  const items = itemsQ.data ?? [];
  const folders = foldersQ.data ?? [];
  const filtered = items.filter((it) => {
    if (activeFolder === "all") return true;
    if (activeFolder === "unfiled") return it.folder_id === null;
    return it.folder_id === activeFolder;
  });

  const targetFolderId =
    activeFolder === "all" || activeFolder === "unfiled" ? null : activeFolder;

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-secondary md:text-3xl">My Library</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Organize PDFs and learning links into folders you can revisit anytime.
          </p>
        </div>
        <div className="flex gap-2">
          <AddLinkDialog userId={userId} folderId={targetFolderId} onDone={() => qc.invalidateQueries({ queryKey: ["library-items"] })} />
          <UploadPdfDialog userId={userId} folderId={targetFolderId} onDone={() => qc.invalidateQueries({ queryKey: ["library-items"] })} />
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        <aside className="space-y-1">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Folders</span>
            <NewFolderDialog userId={userId} onDone={() => qc.invalidateQueries({ queryKey: ["library-folders"] })} />
          </div>
          <FolderButton active={activeFolder === "all"} onClick={() => setActiveFolder("all")} icon={<Inbox className="h-4 w-4" />} label="All items" count={items.length} />
          <FolderButton active={activeFolder === "unfiled"} onClick={() => setActiveFolder("unfiled")} icon={<Folder className="h-4 w-4" />} label="Unfiled" count={items.filter(i => !i.folder_id).length} />
          <div className="my-2 h-px bg-border" />
          {folders.map((f) => (
            <div key={f.id} className="group flex items-center gap-1">
              <FolderButton
                active={activeFolder === f.id}
                onClick={() => setActiveFolder(f.id)}
                icon={<Folder className="h-4 w-4" style={{ color: f.color ?? undefined }} />}
                label={f.name}
                count={items.filter(i => i.folder_id === f.id).length}
              />
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 shrink-0 opacity-0 group-hover:opacity-100"
                onClick={async () => {
                  if (!confirm(`Delete folder "${f.name}"? Items will become unfiled.`)) return;
                  const { error } = await supabase.from("library_folders").delete().eq("id", f.id);
                  if (error) toast.error(error.message);
                  else {
                    qc.invalidateQueries({ queryKey: ["library-folders"] });
                    qc.invalidateQueries({ queryKey: ["library-items"] });
                    if (activeFolder === f.id) setActiveFolder("all");
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </div>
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
              <h3 className="font-medium text-secondary">Nothing here yet</h3>
              <p className="max-w-sm text-sm text-muted-foreground">
                Upload a PDF or save a learning link to start building your library.
              </p>
            </Card>
          ) : (
            <ul className="space-y-2">
              {filtered.map((it) => (
                <ItemRow key={it.id} item={it} folders={folders} onChanged={() => qc.invalidateQueries({ queryKey: ["library-items"] })} />
              ))}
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

function ItemRow({ item, folders, onChanged }: { item: Item; folders: Folder[]; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);

  async function openItem() {
    if (item.type === "link" && item.url) {
      window.open(item.url, "_blank", "noopener");
      return;
    }
    if (item.type === "pdf" && item.storage_path) {
      setBusy(true);
      const { data, error } = await supabase.storage.from("library").createSignedUrl(item.storage_path, 3600);
      setBusy(false);
      if (error || !data) return toast.error(error?.message ?? "Could not open");
      window.open(data.signedUrl, "_blank", "noopener");
    }
  }

  async function moveTo(folderId: string | null) {
    const { error } = await supabase.from("library_items").update({ folder_id: folderId }).eq("id", item.id);
    if (error) toast.error(error.message); else onChanged();
  }

  async function remove() {
    if (!confirm(`Delete "${item.title}"?`)) return;
    if (item.storage_path) {
      await supabase.storage.from("library").remove([item.storage_path]);
    }
    const { error } = await supabase.from("library_items").delete().eq("id", item.id);
    if (error) toast.error(error.message); else onChanged();
  }

  return (
    <Card className="flex items-center gap-3 p-3 transition-shadow hover:shadow-md">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.type === "pdf" ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"}`}>
        {item.type === "pdf" ? <FileText className="h-5 w-5" /> : <LinkIcon className="h-5 w-5" />}
      </div>
      <button onClick={openItem} className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium text-secondary">{item.title}</span>
          <Badge variant="secondary" className="shrink-0 text-xs uppercase">{item.type}</Badge>
        </div>
        {item.description && (
          <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{item.description}</p>
        )}
        {item.url && item.type === "link" && (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.url}</p>
        )}
      </button>

      <Select value={item.folder_id ?? "none"} onValueChange={(v) => moveTo(v === "none" ? null : v)}>
        <SelectTrigger className="hidden h-8 w-36 text-xs md:flex">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Unfiled</SelectItem>
          {folders.map((f) => (
            <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button size="icon" variant="ghost" onClick={openItem} disabled={busy} className="h-8 w-8">
        <ExternalLink className="h-4 w-4" />
      </Button>
      <Button size="icon" variant="ghost" onClick={remove} className="h-8 w-8 text-muted-foreground hover:text-destructive">
        <Trash2 className="h-4 w-4" />
      </Button>
    </Card>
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
      const { error } = await supabase.from("library_folders").insert({ user_id: userId, name: name.trim(), color });
      if (error) throw error;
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
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Calculus II" maxLength={60} />
          </div>
          <div className="space-y-2">
            <Label>Color</Label>
            <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-20" />
          </div>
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
      const { error } = await supabase.from("library_items").insert({
        user_id: userId, folder_id: folderId, type: "link",
        title: t.slice(0, 200), url: u.slice(0, 2000),
        description: description.trim().slice(0, 500) || null,
      });
      if (error) throw error;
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
          <div className="space-y-2"><Label>Notes (optional)</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} /></div>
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
      const { error } = await supabase.from("library_items").insert({
        user_id: userId, folder_id: folderId, type: "pdf",
        title: t, storage_path: path, file_size: file.size, mime_type: file.type,
        description: description.trim().slice(0, 500) || null,
      });
      if (error) {
        await supabase.storage.from("library").remove([path]);
        throw error;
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
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex w-full items-center gap-3 rounded-lg border border-dashed border-input bg-muted/30 p-4 text-left hover:bg-muted/60"
            >
              <Upload className="h-5 w-5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file ? file.name : "Choose a PDF file"}</p>
                <p className="text-xs text-muted-foreground">{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : "Max 20 MB"}</p>
              </div>
            </button>
          </div>
          <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Defaults to file name" maxLength={200} /></div>
          <div className="space-y-2"><Label>Notes (optional)</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} /></div>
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
