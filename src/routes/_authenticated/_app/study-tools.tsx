import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { generateStudyContent } from "@/lib/aiStudy.functions";
import { retryIngestion } from "@/lib/sources.functions";
import { enhanceTextForReading } from "@/lib/readingView.functions";
import { MarkdownMessage } from "@/components/chat/MarkdownMessage";
import { extractPdfText } from "@/lib/pdfExtract";
import { exportStudyToPdf, exportStudyToDoc } from "@/lib/exportStudy";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetDescription } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  BookOpen, ListChecks, Layers, PencilLine, FileText, Sparkles,
  StickyNote, Loader2, ChevronLeft, ChevronRight, FileQuestion, History, Pencil,
  Trash2, RefreshCw, Download, FileType2, Check, Bot, ArrowRight,
  Youtube, Link as LinkIcon, Image as ImageIcon, Music, Video, Mic,
  Eye, AlertCircle, CheckCircle2, Clock,
} from "lucide-react";
import { AddSource } from "@/components/study/AddSource";

export const Route = createFileRoute("/_authenticated/_app/study-tools")({
  head: () => ({
    meta: [
      { title: "AI Study Tools — StudyLink" },
      { name: "description", content: "Turn PDFs, links, YouTube videos, images, and live lectures into AI-generated summaries, flashcards, and study guides on StudyLink." },
      { property: "og:title", content: "AI Study Tools — StudyLink" },
      { property: "og:description", content: "AI-powered summaries, flashcards, and study guides from any source." },
      { property: "og:url", content: "/study-tools" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: "/study-tools" }],
  }),
  component: StudyToolsPage,
});

type Mode = "study_guide" | "quiz" | "flashcards" | "notes" | "summary";
type SourceKind = "pdf" | "link" | "website" | "youtube" | "image" | "audio" | "video" | "recording";
type IngestionStatus = "queued" | "processing" | "completed" | "failed";
type ReadingStyle = "default" | "fun_story" | "study_notes" | "exam_prep" | "eli5";

const READING_STYLES: { value: ReadingStyle; label: string; hint: string }[] = [
  { value: "default",     label: "Engaging article", hint: "Balanced, easy to read" },
  { value: "fun_story",   label: "Fun story",        hint: "Narrative & analogies" },
  { value: "study_notes", label: "Study notes",      hint: "Tight bullet points" },
  { value: "exam_prep",   label: "Exam prep",        hint: "Q&A, mnemonics, recap" },
  { value: "eli5",        label: "Explain simply",   hint: "Plain language, ELI5" },
];
type Item = {
  id: string;
  title: string;
  type: SourceKind;
  storage_path: string | null;
  pdf_text: string | null;
  ingestion_status: IngestionStatus;
  ingestion_error: string | null;
};
type HistoryRow = {
  id: string;
  item_id: string | null;
  mode: Mode;
  title: string | null;
  content: unknown;
  created_at: string;
};

const TOOLS: { mode: Mode; icon: typeof BookOpen; title: string; sub: string; group: string; accent: string }[] = [
  { mode: "study_guide", icon: BookOpen,    title: "Study guide", sub: "Prepare for a test",          group: "Studying", accent: "from-violet-500/20 to-fuchsia-500/10" },
  { mode: "quiz",        icon: ListChecks,  title: "Quiz",        sub: "Test your knowledge",         group: "Studying", accent: "from-amber-500/20 to-rose-500/10" },
  { mode: "flashcards",  icon: Layers,      title: "Flashcards",  sub: "Bite-sized studying",         group: "Studying", accent: "from-emerald-500/20 to-cyan-500/10" },
  { mode: "summary",     icon: PencilLine,  title: "Summarize",   sub: "Get the gist fast",           group: "Homework", accent: "from-sky-500/20 to-indigo-500/10" },
  { mode: "notes",       icon: StickyNote,  title: "Notes",       sub: "Detailed notes for any resource", group: "Notes", accent: "from-pink-500/20 to-purple-500/10" },
];

function StudyToolsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [selectedId, setSelectedId] = useState<string>("");
  const [extracting, setExtracting] = useState(false);
  const [activeMode, setActiveMode] = useState<Mode | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ id?: string; mode: Mode; title: string; content: unknown } | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const generate = useServerFn(generateStudyContent);
  const retryFn = useServerFn(retryIngestion);
  const navigate = useNavigate();
  const [openingChat, setOpeningChat] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  async function openChatWithSource() {
    if (!selected) {
      navigate({ to: "/chat" });
      return;
    }
    setOpeningChat(true);
    try {
      if (selected.type === "pdf") {
        try { await ensureText(selected); } catch {
          toast.message("Opening chat without document context (couldn't read this PDF).");
        }
      }
      navigate({
        to: "/chat",
        search: { source: selected.id, title: selected.title, fresh: 1 },
      });
    } finally {
      setOpeningChat(false);
    }
  }

  async function refreshItems() {
    const { data } = await supabase
      .from("library_items")
      .select("id,title,type,storage_path,pdf_text,ingestion_status,ingestion_error")
      .order("created_at", { ascending: false });
    setItems((data ?? []) as unknown as Item[]);
    setLoadingItems(false);
  }


  useEffect(() => { refreshItems(); }, []);

  // Toast when a source finishes (transition from processing/queued -> completed/failed)
  const prevStatusRef = useRef<Map<string, IngestionStatus>>(new Map());
  useEffect(() => {
    const prev = prevStatusRef.current;
    for (const it of items) {
      const before = prev.get(it.id);
      const now = it.ingestion_status;
      if (before && before !== now && (before === "processing" || before === "queued")) {
        if (now === "completed") {
          toast.success(`"${it.title}" is ready`, {
            description: "Preview text or start a chat.",
            action: { label: "Preview", onClick: () => { setSelectedId(it.id); setPreviewOpen(true); } },
          });
        } else if (now === "failed") {
          toast.error(`"${it.title}" failed to process`, {
            description: it.ingestion_error ?? "Extraction failed.",
          });
        }
      }
      prev.set(it.id, now);
    }
  }, [items]);

  // Poll while any item is processing/queued so status + preview refresh live
  useEffect(() => {
    const pending = items.some((i) => i.ingestion_status === "processing" || i.ingestion_status === "queued");
    if (!pending) return;
    const t = setInterval(refreshItems, 2500);
    return () => clearInterval(t);
  }, [items]);

  const refreshHistory = useCallback(async () => {
    setLoadingHistory(true);
    const { data } = await supabase
      .from("ai_study_outputs")
      .select("id,item_id,mode,title,content,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    setHistory((data ?? []) as HistoryRow[]);
    setLoadingHistory(false);
  }, []);

  useEffect(() => { refreshHistory(); }, [refreshHistory]);

  const selected = useMemo(() => items.find((i) => i.id === selectedId) ?? null, [items, selectedId]);

  // Ensure we have plain text for an item — PDFs extract client-side; other kinds already have server-extracted text.
  async function ensureText(item: Item): Promise<string> {
    if (item.pdf_text && item.pdf_text.length > 100) return item.pdf_text;
    if (item.type === "pdf" && item.storage_path) {
      setExtracting(true);
      try {
        const { data, error } = await supabase.storage.from("library").createSignedUrl(item.storage_path, 600);
        if (error || !data) throw new Error(error?.message ?? "Could not download PDF");
        const buf = await (await fetch(data.signedUrl)).blob();
        const file = new File([buf], `${item.title}.pdf`, { type: "application/pdf" });
        const text = await extractPdfText(file);
        if (text.length > 200) {
          await supabase.from("library_items").update({ pdf_text: text }).eq("id", item.id);
        }
        return text;
      } finally {
        setExtracting(false);
      }
    }
    throw new Error("This source has no extractable text yet. Try re-adding it.");
  }

  async function run(mode: Mode) {
    if (!selected) {
      toast.error("Pick a source first.");
      return;
    }
    setActiveMode(mode);
    setBusy(true);
    try {
      const text = await ensureText(selected);
      if (!text || text.length < 100) {
        toast.error("Couldn't extract enough text from this source.");
        return;
      }
      const saved = await generate({ data: { itemId: selected.id, mode, title: selected.title, text } });
      setResult({ id: saved.id, mode, title: selected.title, content: saved.content });
      refreshHistory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusy(false);
      setActiveMode(null);
    }
  }

  // Regenerate from a history row using the same source + mode.
  async function regenerateFromHistory(row: HistoryRow) {
    const item = items.find((i) => i.id === row.item_id);
    if (!item) {
      toast.error("Original source is no longer in your library.");
      return;
    }
    setBusy(true);
    try {
      const text = await ensureText(item);
      const saved = await generate({ data: { itemId: item.id, mode: row.mode, title: row.title ?? item.title, text } });
      setResult({ id: saved.id, mode: row.mode, title: saved.title ?? item.title, content: saved.content });
      refreshHistory();
      toast.success("Regenerated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Regeneration failed");
    } finally {
      setBusy(false);
    }
  }

  async function renameHistory(row: HistoryRow, newTitle: string) {
    const title = newTitle.trim();
    if (!title || title === row.title) return;
    const { error } = await supabase.from("ai_study_outputs").update({ title }).eq("id", row.id);
    if (error) { toast.error(error.message); return; }
    setHistory((h) => h.map((r) => (r.id === row.id ? { ...r, title } : r)));
    if (result?.id === row.id) setResult({ ...result, title });
    toast.success("Renamed");
  }

  async function deleteHistory(row: HistoryRow) {
    const { error } = await supabase.from("ai_study_outputs").delete().eq("id", row.id);
    if (error) { toast.error(error.message); return; }
    setHistory((h) => h.filter((r) => r.id !== row.id));
    if (result?.id === row.id) setResult(null);
  }

  const grouped = useMemo(() => {
    const out: Record<string, typeof TOOLS> = {};
    for (const t of TOOLS) (out[t.group] ??= []).push(t);
    return out;
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <Sparkles className="h-3 w-3" /> AI-powered
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-secondary">Study Tools</h1>
          <p className="mt-1 text-muted-foreground">Turn any source — PDF, website, YouTube, image, audio, video, or a live lecture — into a study guide, quiz, flashcards, or notes.</p>
        </div>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" className="gap-2">
              <History className="h-4 w-4" /> History
              {history.length > 0 && <Badge variant="secondary">{history.length}</Badge>}
            </Button>
          </SheetTrigger>
          <SheetContent className="w-full sm:max-w-md">
            <SheetHeader>
              <SheetTitle>Generated materials</SheetTitle>
              <SheetDescription>Revisit, rename, regenerate, or delete past outputs.</SheetDescription>
            </SheetHeader>
            <ScrollArea className="mt-4 h-[calc(100vh-8rem)] pr-3">
              {loadingHistory ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              ) : history.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Nothing here yet. Generate your first study material to see it listed.
                </div>
              ) : (
                <ul className="space-y-2">
                  {history.map((row) => (
                    <HistoryRowItem
                      key={row.id}
                      row={row}
                      onOpen={() => setResult({ id: row.id, mode: row.mode, title: row.title ?? "Untitled", content: row.content })}
                      onRename={(t) => renameHistory(row, t)}
                      onRegenerate={() => regenerateFromHistory(row)}
                      onDelete={() => deleteHistory(row)}
                      busy={busy}
                    />
                  ))}
                </ul>
              )}
            </ScrollArea>
          </SheetContent>
        </Sheet>
      </div>

      <button
        type="button"
        onClick={openChatWithSource}
        disabled={openingChat}
        className="group mt-6 flex w-full items-center gap-4 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-5 text-left transition-all hover-lift press-scale disabled:opacity-70"
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          {openingChat ? <Loader2 className="h-5 w-5 animate-spin" /> : <Bot className="h-5 w-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="font-semibold text-secondary">Chat with StudyLink AI</div>
            <Badge variant="secondary" className="text-[10px]">New</Badge>
          </div>
          <div className="text-xs text-muted-foreground">
            {selected
              ? <>Ask questions about <span className="font-medium text-secondary">{selected.title}</span> — chat with this source as context.</>
              : "Ask questions, get explanations, brainstorm — your personal study coach."}
          </div>
        </div>
        <ArrowRight className="h-4 w-4 text-primary opacity-0 transition-opacity group-hover:opacity-100" />
      </button>


      <Card className="mt-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <FileText className="h-5 w-5 text-primary" />
        <div className="flex-1">
          <div className="text-xs font-medium uppercase text-muted-foreground">Source</div>
          <Select value={selectedId} onValueChange={setSelectedId} disabled={loadingItems}>
            <SelectTrigger className="mt-1">
              <SelectValue placeholder={loadingItems ? "Loading library…" : "Choose a source — PDF, web page, video, audio…"} />
            </SelectTrigger>
            <SelectContent>
              {items.filter((i) => i.type !== "link").map((i) => (
                <SelectItem key={i.id} value={i.id}>
                  <span className="inline-flex items-center gap-2">
                    <SourceIcon kind={i.type} />
                    <span className="truncate">{i.title}</span>
                    <Badge variant="outline" className="ml-1 text-[9px] uppercase">{i.type}</Badge>
                    <StatusPill status={i.ingestion_status} />
                  </span>
                </SelectItem>
              ))}
              {items.filter((i) => i.type !== "link").length === 0 && (
                <div className="p-3 text-sm text-muted-foreground">No sources yet — add one below.</div>
              )}
            </SelectContent>
          </Select>
        </div>
        <AddSource onCreated={(id) => { setSelectedId(id); refreshItems(); }} />
        {extracting && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Extracting text…
          </div>
        )}
      </Card>

      {selected && (
        <Card className="mt-3 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <StatusPill status={selected.ingestion_status} />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-secondary">{selected.title}</div>
              <div className="truncate text-xs text-muted-foreground">
                {selected.ingestion_status === "failed" && selected.ingestion_error
                  ? selected.ingestion_error
                  : selected.ingestion_status === "processing" || selected.ingestion_status === "queued"
                    ? "Extracting text from this source…"
                    : selected.pdf_text
                      ? `${selected.pdf_text.length.toLocaleString()} characters extracted`
                      : "No extracted text yet."}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPreviewOpen(true)}
              disabled={!selected.pdf_text || selected.pdf_text.length < 20}
            >
              <Eye className="mr-1 h-3.5 w-3.5" /> Preview text
            </Button>
            {(selected.ingestion_status === "failed" || (!selected.pdf_text && selected.type !== "pdf")) && (
              <Button
                size="sm"
                variant="outline"
                disabled={retrying || selected.type === "pdf"}
                onClick={async () => {
                  setRetrying(true);
                  try {
                    await retryFn({ data: { itemId: selected.id } });
                    toast.success("Extraction succeeded");
                    refreshItems();
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Retry failed");
                    refreshItems();
                  } finally {
                    setRetrying(false);
                  }
                }}
              >
                {retrying ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />}
                Retry extraction
              </Button>
            )}
          </div>
        </Card>
      )}

      {Object.entries(grouped).map(([group, tools]) => (
        <section key={group} className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{group}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map((t) => (
              <button
                key={t.mode}
                onClick={() => run(t.mode)}
                disabled={busy || !selected}
                className={`group relative overflow-hidden rounded-2xl border border-border bg-card p-5 text-left transition-all hover-lift press-scale disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <div className={`absolute inset-0 bg-gradient-to-br ${t.accent} opacity-60 transition-opacity group-hover:opacity-100`} />
                <div className="relative flex flex-col gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-background/70 backdrop-blur">
                    <t.icon className="h-4 w-4 text-secondary" />
                  </div>
                  <div>
                    <div className="font-semibold text-secondary">{t.title}</div>
                    <div className="text-xs text-muted-foreground">{t.sub}</div>
                  </div>
                  {busy && activeMode === t.mode && (
                    <div className="absolute right-3 top-3"><Loader2 className="h-4 w-4 animate-spin text-primary" /></div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      ))}

      <ResultDialog open={!!result} onClose={() => setResult(null)} result={result} />

      <SourcePreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        item={selected}
      />

    </div>
  );
}

function StatusPill({ status }: { status: IngestionStatus }) {
  const map: Record<IngestionStatus, { label: string; Icon: typeof Clock; cls: string }> = {
    queued:     { label: "Queued",     Icon: Clock,        cls: "bg-muted text-muted-foreground border-border" },
    processing: { label: "Processing", Icon: Loader2,      cls: "bg-primary/10 text-primary border-primary/30" },
    completed:  { label: "Ready",      Icon: CheckCircle2, cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30" },
    failed:     { label: "Failed",     Icon: AlertCircle,  cls: "bg-destructive/10 text-destructive border-destructive/30" },
  };
  const { label, Icon, cls } = map[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${cls}`}>
      <Icon className={`h-3 w-3 ${status === "processing" ? "animate-spin" : ""}`} />
      {label}
    </span>
  );
}

type IngestionRun = {
  id: string;
  item_id: string;
  status: IngestionStatus;
  extracted_text: string | null;
  char_count: number | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
  item?: { title: string; type: SourceKind } | null;
};

const PAGE_SIZE = 4000;

function escapeRegExp(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function SourcePreviewDialog({
  open, onOpenChange, item,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  item: Item | null;
}) {
  const [runs, setRuns] = useState<IngestionRun[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  // Search state
  const [query, setQuery] = useState("");
  const [matchIdx, setMatchIdx] = useState(0);

  // Reading view state (AI enhanced)
  const enhance = useServerFn(enhanceTextForReading);
  const [readingByItem, setReadingByItem] = useState<Record<string, string>>({});
  const [enhancing, setEnhancing] = useState(false);
  const [readingStyle, setReadingStyle] = useState<ReadingStyle>("default");
  const [readingQuery, setReadingQuery] = useState("");
  const [readingMatchIdx, setReadingMatchIdx] = useState(0);
  const [readingMatchCount, setReadingMatchCount] = useState(0);
  const readingRef = useRef<HTMLDivElement>(null);

  // Runs filters
  const [runStatus, setRunStatus] = useState<"all" | IngestionStatus>("all");
  const [runRange, setRunRange] = useState<"all" | "today" | "7d" | "30d">("all");
  const [runType, setRunType] = useState<"all" | SourceKind>("all");
  const [runSort, setRunSort] = useState<"newest" | "longest">("newest");

  useEffect(() => { setPage(0); setQuery(""); setMatchIdx(0); setReadingQuery(""); setReadingMatchIdx(0); }, [item?.id, selectedRunId]);

  useEffect(() => {
    if (!open || !item) return;
    setLoadingRuns(true);
    setSelectedRunId(null);
    (async () => {
      const { data } = await supabase
        .from("library_ingestion_runs")
        .select("id,item_id,status,extracted_text,char_count,error,started_at,finished_at,item:library_items(title,type)")
        .order("created_at", { ascending: false })
        .limit(200);
      setRuns((data ?? []) as unknown as IngestionRun[]);
      setLoadingRuns(false);
    })();
  }, [open, item?.id]);

  const activeText = useMemo(() => {
    if (selectedRunId) {
      const r = runs.find((x) => x.id === selectedRunId);
      return r?.extracted_text ?? "";
    }
    return item?.pdf_text ?? "";
  }, [selectedRunId, runs, item]);

  const total = activeText.length;

  // All match indices across full text
  const matches = useMemo(() => {
    const q = query.trim();
    if (!q || !total) return [] as number[];
    const re = new RegExp(escapeRegExp(q), "gi");
    const out: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(activeText)) !== null) {
      out.push(m.index);
      if (out.length > 5000) break;
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    return out;
  }, [query, activeText, total]);

  useEffect(() => { setMatchIdx(0); }, [query, selectedRunId, item?.id]);

  // When a match is picked, flip to its page
  useEffect(() => {
    if (!matches.length) return;
    const pos = matches[Math.min(matchIdx, matches.length - 1)];
    setPage(Math.floor(pos / PAGE_SIZE));
  }, [matches, matchIdx]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const chunkStart = safePage * PAGE_SIZE;
  const chunkEnd = Math.min(total, chunkStart + PAGE_SIZE);
  const chunk = total ? activeText.slice(chunkStart, chunkEnd) : "";

  const currentPos = matches.length ? matches[Math.min(matchIdx, matches.length - 1)] : -1;

  // Build highlighted segments for current chunk
  const highlighted = useMemo(() => {
    if (!chunk) return null;
    if (!query.trim()) return <>{chunk}</>;
    const q = query.trim();
    const re = new RegExp(escapeRegExp(q), "gi");
    const parts: React.ReactNode[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(chunk)) !== null) {
      const absStart = chunkStart + m.index;
      if (m.index > last) parts.push(chunk.slice(last, m.index));
      const isCurrent = absStart === currentPos;
      parts.push(
        <mark
          key={absStart}
          id={isCurrent ? "current-match" : undefined}
          className={isCurrent ? "rounded bg-primary px-0.5 text-primary-foreground" : "rounded bg-yellow-300/60 px-0.5 text-secondary"}
        >
          {m[0]}
        </mark>,
      );
      last = m.index + m[0].length;
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    if (last < chunk.length) parts.push(chunk.slice(last));
    return <>{parts}</>;
  }, [chunk, query, currentPos, chunkStart]);

  useEffect(() => {
    if (currentPos < 0) return;
    const el = document.getElementById("current-match");
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [currentPos, safePage]);

  // Runs filtering
  const filteredRuns = useMemo(() => {
    const now = Date.now();
    const cutoff = runRange === "today" ? now - 86_400_000
      : runRange === "7d" ? now - 7 * 86_400_000
      : runRange === "30d" ? now - 30 * 86_400_000
      : 0;
    const list = runs.filter((r) => {
      if (runStatus !== "all" && r.status !== runStatus) return false;
      if (runType !== "all" && r.item?.type !== runType) return false;
      if (cutoff && new Date(r.started_at).getTime() < cutoff) return false;
      return true;
    });
    list.sort((a, b) => {
      if (runSort === "newest") return new Date(b.started_at).getTime() - new Date(a.started_at).getTime();
      const durA = (a.finished_at ? new Date(a.finished_at).getTime() : Date.now()) - new Date(a.started_at).getTime();
      const durB = (b.finished_at ? new Date(b.finished_at).getTime() : Date.now()) - new Date(b.started_at).getTime();
      return durB - durA;
    });
    return list;
  }, [runs, runStatus, runRange, runType, runSort]);

  const reading = item ? readingByItem[item.id] : undefined;

  async function generateReading(style: ReadingStyle = readingStyle) {
    if (!item) return;
    setEnhancing(true);
    try {
      const { markdown } = await enhance({ data: { itemId: item.id, style } });
      setReadingByItem((s) => ({ ...s, [item.id]: markdown }));
      setReadingStyle(style);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't generate reading view");
    } finally {
      setEnhancing(false);
    }
  }

  // Highlight matches inside the rendered reading markdown
  useEffect(() => {
    const root = readingRef.current;
    if (!root) return;
    // Unwrap prior marks
    root.querySelectorAll("mark[data-search='1']").forEach((m) => {
      const parent = m.parentNode;
      if (!parent) return;
      while (m.firstChild) parent.insertBefore(m.firstChild, m);
      parent.removeChild(m);
    });
    const q = readingQuery.trim();
    if (!q) { setReadingMatchCount(0); return; }
    const re = new RegExp(escapeRegExp(q), "gi");
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let cur: Node | null;
    while ((cur = walker.nextNode())) {
      const t = cur as Text;
      if (t.nodeValue && t.parentElement?.tagName !== "SCRIPT") nodes.push(t);
    }
    let counter = 0;
    for (const node of nodes) {
      const text = node.nodeValue ?? "";
      re.lastIndex = 0;
      if (!re.test(text)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      let m2: RegExpExecArray | null;
      while ((m2 = re.exec(text)) !== null) {
        if (m2.index > last) frag.appendChild(document.createTextNode(text.slice(last, m2.index)));
        const mark = document.createElement("mark");
        mark.dataset.search = "1";
        mark.dataset.idx = String(counter);
        mark.className = "rounded bg-yellow-300/60 px-0.5 text-secondary";
        mark.textContent = m2[0];
        frag.appendChild(mark);
        last = m2.index + m2[0].length;
        counter++;
        if (m2.index === re.lastIndex) re.lastIndex++;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode?.replaceChild(frag, node);
    }
    setReadingMatchCount(counter);
  }, [readingQuery, reading]);

  // Style current match & scroll to it
  useEffect(() => {
    const root = readingRef.current;
    if (!root) return;
    root.querySelectorAll("mark[data-search='1']").forEach((m) => {
      const el = m as HTMLElement;
      const isCurrent = Number(el.dataset.idx) === readingMatchIdx;
      el.className = isCurrent
        ? "rounded bg-primary px-0.5 text-primary-foreground"
        : "rounded bg-yellow-300/60 px-0.5 text-secondary";
      if (isCurrent) el.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }, [readingMatchIdx, readingMatchCount, reading]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-primary" /> Source preview
          </DialogTitle>
          <DialogDescription className="truncate">
            {item?.title} · {total.toLocaleString()} characters
            {selectedRunId ? " · viewing past run" : " · latest"}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="reading" className="mt-1">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="reading" className="gap-1"><Sparkles className="h-3.5 w-3.5" /> Reading</TabsTrigger>
            <TabsTrigger value="text">Raw text</TabsTrigger>
            <TabsTrigger value="runs" className="gap-1">
              <History className="h-3.5 w-3.5" /> Runs {runs.length ? <Badge variant="secondary" className="ml-1">{runs.length}</Badge> : null}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="reading" className="mt-3">
            {total === 0 ? (
              <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                No text extracted yet.
              </div>
            ) : reading ? (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Select
                    value={readingStyle}
                    onValueChange={(v) => generateReading(v as ReadingStyle)}
                    disabled={enhancing}
                  >
                    <SelectTrigger className="h-8 w-[180px] text-xs">
                      <SelectValue placeholder="Reading style" />
                    </SelectTrigger>
                    <SelectContent>
                      {READING_STYLES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          <div className="flex flex-col">
                            <span>{s.label}</span>
                            <span className="text-[10px] text-muted-foreground">{s.hint}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Input
                    placeholder="Search reading…"
                    value={readingQuery}
                    onChange={(e) => { setReadingQuery(e.target.value); setReadingMatchIdx(0); }}
                    className="h-8 max-w-[200px] text-sm"
                  />
                  {readingQuery.trim() && (
                    <>
                      <span className="text-xs text-muted-foreground">
                        {readingMatchCount ? `${Math.min(readingMatchIdx + 1, readingMatchCount)} / ${readingMatchCount}` : "No matches"}
                      </span>
                      <Button size="icon" variant="outline" className="h-7 w-7"
                        disabled={!readingMatchCount}
                        onClick={() => setReadingMatchIdx((i) => (i - 1 + readingMatchCount) % readingMatchCount)}>
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="outline" className="h-7 w-7"
                        disabled={!readingMatchCount}
                        onClick={() => setReadingMatchIdx((i) => (i + 1) % readingMatchCount)}>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}

                  <div className="ml-auto">
                    <Button size="sm" variant="ghost" disabled={enhancing} onClick={() => generateReading()}>
                      {enhancing ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />}
                      Regenerate
                    </Button>
                  </div>
                </div>
                <ScrollArea className="h-[55vh] rounded-md border bg-card p-4">
                  <div ref={readingRef}>
                    <MarkdownMessage text={reading} />
                  </div>
                </ScrollArea>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-md border border-dashed p-8 text-center">
                <Sparkles className="h-6 w-6 text-primary" />
                <div>
                  <div className="font-medium text-secondary">Turn this into an engaging read</div>
                  <div className="text-xs text-muted-foreground">Pick a style — a lively article, fun story, tight study notes, exam prep or ELI5.</div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Select value={readingStyle} onValueChange={(v) => setReadingStyle(v as ReadingStyle)}>
                    <SelectTrigger className="h-8 w-[180px] text-xs">
                      <SelectValue placeholder="Reading style" />
                    </SelectTrigger>
                    <SelectContent>
                      {READING_STYLES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button size="sm" onClick={() => generateReading()} disabled={enhancing}>
                    {enhancing ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1 h-3.5 w-3.5" />}
                    Generate reading view
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>


          <TabsContent value="text" className="mt-3">
            {total === 0 ? (
              <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                No text extracted yet.
              </div>
            ) : (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Input
                    placeholder="Search in text…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="h-8 max-w-xs text-sm"
                  />
                  {query.trim() && (
                    <>
                      <span className="text-xs text-muted-foreground">
                        {matches.length ? `${Math.min(matchIdx + 1, matches.length)} / ${matches.length}` : "No matches"}
                      </span>
                      <Button size="icon" variant="outline" className="h-7 w-7"
                        disabled={!matches.length}
                        onClick={() => setMatchIdx((i) => (i - 1 + matches.length) % matches.length)}>
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="outline" className="h-7 w-7"
                        disabled={!matches.length}
                        onClick={() => setMatchIdx((i) => (i + 1) % matches.length)}>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
                <ScrollArea className="h-[50vh] rounded-md border bg-muted/30 p-3">
                  <pre className="whitespace-pre-wrap break-words text-xs leading-relaxed text-secondary">
                    {highlighted}
                  </pre>
                </ScrollArea>
                <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Page {safePage + 1} / {totalPages} · {(chunkStart + 1).toLocaleString()}–{chunkEnd.toLocaleString()} of {total.toLocaleString()}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="outline" className="h-7 w-7"
                      disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="outline" className="h-7 w-7"
                      disabled={safePage >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="runs" className="mt-3">
            <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Select value={runStatus} onValueChange={(v) => setRunStatus(v as typeof runStatus)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="queued">Queued</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
              <Select value={runRange} onValueChange={(v) => setRunRange(v as typeof runRange)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Date" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any time</SelectItem>
                  <SelectItem value="today">Last 24h</SelectItem>
                  <SelectItem value="7d">Last 7 days</SelectItem>
                  <SelectItem value="30d">Last 30 days</SelectItem>
                </SelectContent>
              </Select>
              <Select value={runType} onValueChange={(v) => setRunType(v as typeof runType)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Source type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All source types</SelectItem>
                  <SelectItem value="pdf">PDF</SelectItem>
                  <SelectItem value="website">Website</SelectItem>
                  <SelectItem value="youtube">YouTube</SelectItem>
                  <SelectItem value="image">Image</SelectItem>
                  <SelectItem value="audio">Audio</SelectItem>
                  <SelectItem value="video">Video</SelectItem>
                  <SelectItem value="recording">Recording</SelectItem>
                </SelectContent>
              </Select>
              <Select value={runSort} onValueChange={(v) => setRunSort(v as typeof runSort)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Sort" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="longest">Longest processing</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {loadingRuns ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            ) : filteredRuns.length === 0 ? (
              <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                No runs match these filters.
              </div>
            ) : (
              <ScrollArea className="h-[50vh] pr-3">
                <ul className="space-y-2">
                  {filteredRuns.map((r) => {
                    const active = r.id === selectedRunId;
                    const durationMs = (r.finished_at ? new Date(r.finished_at).getTime() : Date.now()) - new Date(r.started_at).getTime();
                    const isCurrentItem = item && r.item_id === item.id;
                    return (
                      <li key={r.id}>
                        <button
                          onClick={() => isCurrentItem && setSelectedRunId(active ? null : r.id)}
                          disabled={!isCurrentItem}
                          className={`w-full rounded-lg border p-3 text-left transition-colors ${active ? "border-primary/50 bg-primary/5" : "bg-card hover:bg-accent/30"} ${!isCurrentItem ? "opacity-80 cursor-default" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <StatusPill status={r.status} />
                              {r.item && (
                                <span className="inline-flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                                  <SourceIcon kind={r.item.type} />
                                  <span className="truncate">{r.item.title}</span>
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 text-[11px] text-muted-foreground">
                              {new Date(r.started_at).toLocaleString()}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                            <span>
                              {r.status === "failed"
                                ? (r.error ?? "Failed")
                                : `${(r.char_count ?? r.extracted_text?.length ?? 0).toLocaleString()} characters extracted`}
                            </span>
                            <span>{Math.max(0, Math.round(durationMs / 100) / 10)}s</span>
                          </div>
                          {active && r.extracted_text && (
                            <div className="mt-2 text-[11px] text-primary">Showing this run in Raw text tab</div>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </ScrollArea>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}




function SourceIcon({ kind }: { kind: SourceKind }) {
  const C =
    kind === "pdf" ? FileText :
    kind === "website" ? LinkIcon :
    kind === "youtube" ? Youtube :
    kind === "image" ? ImageIcon :
    kind === "audio" ? Music :
    kind === "video" ? Video :
    kind === "recording" ? Mic :
    FileText;
  return <C className="h-3.5 w-3.5 text-muted-foreground" />;
}

function HistoryRowItem({
  row, onOpen, onRename, onRegenerate, onDelete, busy,
}: {
  row: HistoryRow;
  onOpen: () => void;
  onRename: (newTitle: string) => void | Promise<void>;
  onRegenerate: () => void | Promise<void>;
  onDelete: () => void | Promise<void>;
  busy: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(row.title ?? "");
  return (
    <li className="group rounded-lg border bg-card p-3 transition-colors hover:bg-accent/30">
      <div className="flex items-start gap-2">
        <div className="mt-0.5 rounded-md bg-primary/10 p-1.5 text-primary">
          <ModeIcon mode={row.mode} />
        </div>
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              onSubmit={(e) => { e.preventDefault(); onRename(val); setEditing(false); }}
              className="flex items-center gap-1"
            >
              <Input value={val} onChange={(e) => setVal(e.target.value)} autoFocus className="h-7 text-sm" />
              <Button type="submit" size="icon" variant="ghost" className="h-7 w-7"><Check className="h-3.5 w-3.5" /></Button>
            </form>
          ) : (
            <button onClick={onOpen} className="block w-full truncate text-left text-sm font-medium text-secondary hover:underline">
              {row.title ?? "Untitled"}
            </button>
          )}
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="capitalize">{row.mode.replace("_", " ")}</span>
            <span>·</span>
            <span>{new Date(row.created_at).toLocaleDateString()}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setVal(row.title ?? ""); setEditing(true); }} title="Rename">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onRegenerate()} disabled={busy} title="Regenerate">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="Delete">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this study material?</AlertDialogTitle>
                <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => onDelete()}>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </li>
  );
}

function ModeIcon({ mode }: { mode: Mode }) {
  const I = { study_guide: BookOpen, quiz: ListChecks, flashcards: Layers, summary: PencilLine, notes: StickyNote }[mode];
  return <I className="h-3.5 w-3.5" />;
}

function ResultDialog({ open, onClose, result }: { open: boolean; onClose: () => void; result: { id?: string; mode: Mode; title: string; content: unknown } | null }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            {result ? labelFor(result.mode) : ""}
          </DialogTitle>
          <DialogDescription className="truncate">{result?.title}</DialogDescription>
        </DialogHeader>
        {result && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => exportStudyToPdf(result)}>
              <Download className="mr-1 h-3.5 w-3.5" /> Export PDF
            </Button>
            <Button size="sm" variant="outline" onClick={() => exportStudyToDoc(result)}>
              <FileType2 className="mr-1 h-3.5 w-3.5" /> Export Word (.doc)
            </Button>
          </div>
        )}
        <ScrollArea className="max-h-[70vh] pr-4">
          {result && <RenderResult mode={result.mode} content={result.content} />}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function labelFor(m: Mode) {
  return { study_guide: "Study Guide", quiz: "Quiz", flashcards: "Flashcards", notes: "Notes", summary: "Summary" }[m];
}

function RenderResult({ mode, content }: { mode: Mode; content: unknown }) {
  const c = (content ?? {}) as Record<string, unknown>;
  const toList = (v: unknown): string[] =>
    Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))) : typeof v === "string" && v ? [v] : [];
  if (typeof c.raw === "string") {
    return <MarkdownMessage text={c.raw} />;
  }
  if (mode === "study_guide") {
    const rawSections = Array.isArray(c.sections) ? c.sections : [];
    const sections = rawSections.map((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      return {
        heading: String(o.heading ?? o.title ?? "Section"),
        summary: String(o.summary ?? o.content ?? o.overview ?? ""),
        points: toList(o.key_points ?? o.keyPoints ?? o.points),
      };
    });
    if (sections.length === 0) {
      return <p className="text-sm text-muted-foreground">The study guide came back empty. Try regenerating it.</p>;
    }
    return (
      <div className="space-y-4">
        {typeof c.title === "string" && <h2 className="text-xl font-semibold tracking-tight text-secondary">{c.title}</h2>}
        <nav className="rounded-lg border bg-muted/40 p-3 text-sm">
          <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Contents</div>
          <ol className="list-decimal space-y-0.5 pl-5">
            {sections.map((s, i) => <li key={i}><a href={`#sg-${i}`} className="hover:text-primary">{s.heading}</a></li>)}
          </ol>
        </nav>
        {sections.map((s, i) => (
          <section id={`sg-${i}`} key={i} className="rounded-lg border bg-card p-4">
            <h3 className="flex items-center gap-2 text-base font-semibold text-secondary">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs text-primary">{i + 1}</span>
              {s.heading}
            </h3>
            {s.summary && <p className="mt-2 text-[15px] leading-7 text-foreground/90">{s.summary}</p>}
            {s.points.length > 0 && (
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-7">
                {s.points.map((p, j) => <li key={j}>{p}</li>)}
              </ul>
            )}
          </section>
        ))}
      </div>
    );
  }
  if (mode === "summary") {
    return (
      <div className="space-y-4">
        <p className="text-[15px] leading-7">{String(c.summary ?? "")}</p>
        <div>
          <div className="text-xs font-semibold uppercase text-muted-foreground">Takeaways</div>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-7">
            {toList(c.takeaways).map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </div>
      </div>
    );
  }
  if (mode === "notes") {
    return (
      <div className="text-[15px] leading-7 [&_.prose]:text-[15px]">
        <MarkdownMessage text={String(c.markdown ?? c.notes ?? "")} />
      </div>
    );
  }
  if (mode === "quiz") {
    const qs = (c.questions as Array<{ q: string; type: string; choices?: string[]; answer: string; explanation: string }>) ?? [];
    return <Quiz questions={qs} />;
  }
  if (mode === "flashcards") {
    const cards = (c.cards as Array<{ front: string; back: string }>) ?? [];
    return <Flashcards cards={cards} />;
  }
  return <pre className="text-xs">{JSON.stringify(content, null, 2)}</pre>;
}

function Quiz({ questions }: { questions: Array<{ q: string; type: string; choices?: string[]; answer: string; explanation: string }> }) {
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  return (
    <ol className="space-y-4">
      {questions.map((q, i) => (
        <li key={i} className="rounded-lg border bg-card p-4">
          <div className="flex items-start gap-2">
            <FileQuestion className="mt-0.5 h-4 w-4 text-primary" />
            <div className="flex-1">
              <div className="font-medium text-secondary">{i + 1}. {q.q}</div>
              {q.choices && (
                <ul className="mt-2 space-y-1 text-sm">
                  {q.choices.map((c, j) => <li key={j} className="rounded border px-2 py-1">{c}</li>)}
                </ul>
              )}
              <Button size="sm" variant="outline" className="mt-2" onClick={() => setRevealed((r) => ({ ...r, [i]: !r[i] }))}>
                {revealed[i] ? "Hide" : "Reveal"} answer
              </Button>
              {revealed[i] && (
                <div className="mt-2 rounded-md bg-primary/5 p-2 text-sm">
                  <div><span className="font-semibold">Answer:</span> {q.answer}</div>
                  <div className="mt-1 text-muted-foreground">{q.explanation}</div>
                </div>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Flashcards({ cards }: { cards: Array<{ front: string; back: string }> }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  if (cards.length === 0) return <div className="text-sm text-muted-foreground">No cards.</div>;
  const card = cards[Math.min(i, cards.length - 1)];
  return (
    <div className="flex flex-col items-center gap-4">
      <button
        onClick={() => setFlipped((f) => !f)}
        className="flex h-56 w-full max-w-md flex-col items-center justify-center rounded-2xl border bg-gradient-to-br from-primary/10 to-fuchsia-500/10 p-6 text-center text-lg font-medium shadow-sm transition-transform hover:scale-[1.01]"
      >
        {flipped ? card.back : card.front}
        <div className="mt-3 text-xs font-normal text-muted-foreground">Tap to flip</div>
      </button>
      <div className="flex items-center gap-3">
        <Button size="icon" variant="outline" onClick={() => { setI((x) => Math.max(0, x - 1)); setFlipped(false); }} disabled={i === 0}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm tabular-nums text-muted-foreground">{i + 1} / {cards.length}</span>
        <Button size="icon" variant="outline" onClick={() => { setI((x) => Math.min(cards.length - 1, x + 1)); setFlipped(false); }} disabled={i >= cards.length - 1}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
