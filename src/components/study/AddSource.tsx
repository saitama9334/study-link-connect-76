import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Loader2, Link as LinkIcon, Youtube, Image as ImageIcon, Music, Video, Mic, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ingestWebsite, ingestYoutube, createMediaItem, processMediaItem } from "@/lib/sources.functions";
import { LiveRecorder } from "./LiveRecorder";

type Props = { onCreated: (itemId: string, title: string) => void };

export function AddSource({ onCreated }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [yt, setYt] = useState("");
  const [dropActive, setDropActive] = useState(false);
  const [tab, setTab] = useState<string>("website");
  const fileRef = useRef<HTMLInputElement>(null);
  const ingestSite = useServerFn(ingestWebsite);
  const ingestYt = useServerFn(ingestYoutube);
  const createItem = useServerFn(createMediaItem);
  const processItem = useServerFn(processMediaItem);

  async function submitWebsite() {
    if (!url.trim()) return;
    setBusy(true);
    try {
      const r = await ingestSite({ data: { url: url.trim() } });
      toast.success(`Added "${r.title}"`);
      onCreated(r.id, r.title);
      setUrl(""); setOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to fetch page");
    } finally { setBusy(false); }
  }

  async function submitYoutube() {
    if (!yt.trim()) return;
    setBusy(true);
    try {
      const r = await ingestYt({ data: { url: yt.trim() } });
      toast.success(`Added "${r.title}"`);
      onCreated(r.id, r.title);
      setYt(""); setOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to fetch transcript");
    } finally { setBusy(false); }
  }

  async function uploadMedia(file: File) {
    setBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Not signed in");
      const kind: "image" | "audio" | "video" = file.type.startsWith("image/")
        ? "image"
        : file.type.startsWith("audio/")
        ? "audio"
        : file.type.startsWith("video/")
        ? "video"
        : (() => { throw new Error("Unsupported file type"); })();
      const ext = file.name.split(".").pop() || "bin";
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("library").upload(path, file, {
        contentType: file.type, upsert: false,
      });
      if (upErr) throw new Error(upErr.message);
      const created = await createItem({
        data: { type: kind, title: file.name, storagePath: path, mimeType: file.type },
      });
      toast.message(`Uploaded — extracting ${kind === "image" ? "text" : "transcript"}…`);
      try {
        await processItem({ data: { itemId: created.id } });
        toast.success(`"${created.title}" ready`);
      } catch (e: any) {
        toast.warning(`Uploaded, but processing failed: ${e?.message ?? "error"}`);
      }
      onCreated(created.id, created.title);
      setOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Upload failed");
    } finally { setBusy(false); }
  }

  async function saveRecording(blob: Blob, mimeType: string, duration: number) {
    setBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Not signed in");
      const ext = mimeType.includes("mp4") ? "m4a" : "webm";
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("library").upload(path, blob, {
        contentType: mimeType, upsert: false,
      });
      if (upErr) throw new Error(upErr.message);
      const title = `Lecture — ${new Date().toLocaleString()}`;
      const created = await createItem({
        data: { type: "recording", title, storagePath: path, mimeType, durationSeconds: duration },
      });
      toast.message("Transcribing recording…");
      try {
        await processItem({ data: { itemId: created.id } });
        toast.success(`"${created.title}" ready`);
      } catch (e: any) {
        toast.warning(`Saved, but transcription failed: ${e?.message ?? "error"}`);
      }
      onCreated(created.id, created.title);
      setOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Recording save failed");
    } finally { setBusy(false); }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDropActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    setTab("upload");
    uploadMedia(file);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Plus className="h-4 w-4" /> Add source
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-w-lg"
        onDragOver={(e) => { e.preventDefault(); if (!dropActive) setDropActive(true); }}
        onDragLeave={(e) => {
          // Only clear when leaving the dialog itself
          if (e.currentTarget === e.target) setDropActive(false);
        }}
        onDrop={handleDrop}
      >
        <DialogHeader>
          <DialogTitle>Add a study source</DialogTitle>
          <DialogDescription>
            Paste a link, upload media, or record a lecture — or just drag and drop a file anywhere here.
          </DialogDescription>
        </DialogHeader>

        {dropActive && (
          <div className="pointer-events-none absolute inset-0 z-10 m-2 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/10 backdrop-blur-sm">
            <UploadCloud className="h-8 w-8 text-primary" />
            <p className="mt-2 text-sm font-medium text-primary">Drop to upload</p>
            <p className="text-xs text-muted-foreground">Images, audio or video</p>
          </div>
        )}

        <Tabs value={tab} onValueChange={setTab} className="mt-2">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="website" className="gap-1"><LinkIcon className="h-3.5 w-3.5" />Web</TabsTrigger>
            <TabsTrigger value="youtube" className="gap-1"><Youtube className="h-3.5 w-3.5" />YouTube</TabsTrigger>
            <TabsTrigger value="upload" className="gap-1"><ImageIcon className="h-3.5 w-3.5" />Upload</TabsTrigger>
            <TabsTrigger value="record" className="gap-1"><Mic className="h-3.5 w-3.5" />Record</TabsTrigger>
          </TabsList>

          <TabsContent value="website" className="space-y-3 pt-4">
            <Label>Website URL</Label>
            <Input placeholder="https://example.com/article" value={url} onChange={(e) => setUrl(e.target.value)} />
            <p className="text-xs text-muted-foreground">We'll fetch the readable text and add it as a source.</p>
            <DialogFooter>
              <Button onClick={submitWebsite} disabled={busy || !url.trim()}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null} Fetch page
              </Button>
            </DialogFooter>
          </TabsContent>

          <TabsContent value="youtube" className="space-y-3 pt-4">
            <Label>YouTube URL</Label>
            <Input
              placeholder="youtube.com/watch, youtu.be, /shorts, /live, /embed…"
              value={yt}
              onChange={(e) => setYt(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Accepts watch, share, shorts, live and embed URLs. The video must have captions or auto-captions enabled.
            </p>
            <DialogFooter>
              <Button onClick={submitYoutube} disabled={busy || !yt.trim()}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null} Fetch transcript
              </Button>
            </DialogFooter>
          </TabsContent>

          <TabsContent value="upload" className="space-y-3 pt-4">
            <Label>Image, audio, or video</Label>
            <input
              ref={fileRef} type="file" hidden
              accept="image/*,audio/*,video/*"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadMedia(f); }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center transition-colors hover:border-primary hover:bg-primary/5 disabled:opacity-60"
            >
              <UploadCloud className="h-8 w-8 text-muted-foreground" />
              <div className="text-sm font-medium text-secondary">Drag &amp; drop a file here</div>
              <div className="text-xs text-muted-foreground">or click to browse — images, audio, video</div>
            </button>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 gap-2" onClick={() => fileRef.current?.click()} disabled={busy}>
                <ImageIcon className="h-4 w-4" /> Image
              </Button>
              <Button variant="outline" className="flex-1 gap-2" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Music className="h-4 w-4" /> Audio
              </Button>
              <Button variant="outline" className="flex-1 gap-2" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Video className="h-4 w-4" /> Video
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Images use vision extraction. Audio/video are transcribed with Lovable AI.
            </p>
            {busy && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Working…</div>}
          </TabsContent>

          <TabsContent value="record" className="space-y-3 pt-4">
            <Label>Live lecture</Label>
            <p className="text-xs text-muted-foreground">
              Click record, capture your lecture, then stop — we'll transcribe and add it as a source.
            </p>
            <div className="flex justify-center py-3">
              <LiveRecorder disabled={busy} onRecorded={saveRecording} />
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

