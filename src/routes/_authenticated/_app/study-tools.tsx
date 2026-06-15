import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { generateStudyContent } from "@/lib/aiStudy.functions";
import { extractPdfText } from "@/lib/pdfExtract";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import {
  BookOpen, ListChecks, Layers, PencilLine, FileText, Sparkles, Mic,
  StickyNote, Loader2, ChevronLeft, ChevronRight, FileQuestion,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/_app/study-tools")({
  head: () => ({ meta: [{ title: "AI Study Tools — StudyLink" }] }),
  component: StudyToolsPage,
});

type Mode = "study_guide" | "quiz" | "flashcards" | "notes" | "summary";
type Item = {
  id: string;
  title: string;
  type: "pdf" | "link";
  storage_path: string | null;
  pdf_text: string | null;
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
  const [result, setResult] = useState<{ mode: Mode; title: string; content: unknown } | null>(null);
  const generate = useServerFn(generateStudyContent);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("library_items")
        .select("id,title,type,storage_path,pdf_text")
        .order("created_at", { ascending: false });
      setItems((data ?? []) as Item[]);
      setLoadingItems(false);
    })();
  }, []);

  const selected = useMemo(() => items.find((i) => i.id === selectedId) ?? null, [items, selectedId]);

  async function ensureText(item: Item): Promise<string> {
    if (item.pdf_text && item.pdf_text.length > 200) return item.pdf_text;
    if (item.type !== "pdf" || !item.storage_path) {
      throw new Error("This item has no extractable text yet.");
    }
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

  async function run(mode: Mode) {
    if (!selected) {
      toast.error("Pick a source from your library first.");
      return;
    }
    setActiveMode(mode);
    setBusy(true);
    try {
      const text = await ensureText(selected);
      if (!text || text.length < 100) {
        toast.error("Couldn't extract enough text from this PDF.");
        return;
      }
      const saved = await generate({ data: { itemId: selected.id, mode, title: selected.title, text } });
      setResult({ mode, title: selected.title, content: saved.content });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusy(false);
      setActiveMode(null);
    }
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
          <p className="mt-1 text-muted-foreground">Turn any PDF in your library into a study guide, quiz, flashcards, or notes.</p>
        </div>
      </div>

      <Card className="mt-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <FileText className="h-5 w-5 text-primary" />
        <div className="flex-1">
          <div className="text-xs font-medium uppercase text-muted-foreground">Source</div>
          <Select value={selectedId} onValueChange={setSelectedId} disabled={loadingItems}>
            <SelectTrigger className="mt-1">
              <SelectValue placeholder={loadingItems ? "Loading library…" : "Choose a PDF from your library"} />
            </SelectTrigger>
            <SelectContent>
              {items.filter((i) => i.type === "pdf").map((i) => (
                <SelectItem key={i.id} value={i.id}>{i.title}</SelectItem>
              ))}
              {items.filter((i) => i.type === "pdf").length === 0 && (
                <div className="p-3 text-sm text-muted-foreground">No PDFs yet. Upload one in My Library.</div>
              )}
            </SelectContent>
          </Select>
        </div>
        {extracting && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Extracting text…
          </div>
        )}
      </Card>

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
            {/* Coming soon */}
            <div className="relative overflow-hidden rounded-2xl border border-dashed border-border p-5 opacity-60">
              <div className="flex flex-col gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-background/70"><Mic className="h-4 w-4" /></div>
                <div>
                  <div className="font-semibold text-secondary">Recording <Badge variant="secondary" className="ml-1 text-[10px]">soon</Badge></div>
                  <div className="text-xs text-muted-foreground">Auto-transcribe lectures</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      ))}

      <ResultDialog open={!!result} onClose={() => setResult(null)} result={result} />
    </div>
  );
}

function ResultDialog({ open, onClose, result }: { open: boolean; onClose: () => void; result: { mode: Mode; title: string; content: unknown } | null }) {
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
  const c = content as Record<string, unknown>;
  if (mode === "study_guide") {
    const sections = (c.sections as Array<{ heading: string; summary: string; key_points: string[] }>) ?? [];
    return (
      <div className="space-y-5">
        {sections.map((s, i) => (
          <div key={i} className="rounded-lg border bg-card p-4">
            <h3 className="font-semibold text-secondary">{s.heading}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{s.summary}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {s.key_points?.map((p, j) => <li key={j}>{p}</li>)}
            </ul>
          </div>
        ))}
      </div>
    );
  }
  if (mode === "summary") {
    return (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed">{String(c.summary ?? "")}</p>
        <div>
          <div className="text-xs font-semibold uppercase text-muted-foreground">Takeaways</div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {((c.takeaways as string[]) ?? []).map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </div>
      </div>
    );
  }
  if (mode === "notes") {
    return <pre className="whitespace-pre-wrap text-sm leading-relaxed">{String(c.markdown ?? "")}</pre>;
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
