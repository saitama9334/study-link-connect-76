import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  ZoomIn, ZoomOut, Loader2, ChevronLeft, ChevronRight, Maximize2, Search, X, Lock, AlertTriangle,
} from "lucide-react";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Hit = { page: number; snippet: string };

// Cap thumbnail rendering for huge PDFs to keep the viewer responsive.
const THUMB_CAP = 30;

export function PdfPreview({ url }: { url: string }) {
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasText, setHasText] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Password handling: pdfjs invokes onPassword(callback, reason) when needed.
  const [passwordPrompt, setPasswordPrompt] = useState<{
    reason: "needed" | "incorrect";
    submit: (pw: string) => void;
  } | null>(null);
  const [password, setPassword] = useState("");
  const [pwInput, setPwInput] = useState("");

  const docRef = useRef<pdfjs.PDFDocumentProxy | null>(null);
  const pagesCacheRef = useRef<string[]>([]);

  useEffect(() => {
    setPage(1);
    setQuery("");
    setHits([]);
    setLoadError(null);
    setPasswordPrompt(null);
    setPassword("");
    setPwInput("");
    setHasText(true);
    pagesCacheRef.current = [];
  }, [url]);

  // Memoize options + file so react-pdf doesn't reload on every render.
  // disableAutoFetch/Stream keeps memory bounded for large files (range requests).
  const documentOptions = useMemo(
    () => ({
      cMapUrl: "https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.296/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.296/standard_fonts/",
      disableAutoFetch: true,
      disableStream: false,
      password: password || undefined,
    }),
    [password],
  );

  const fileProp = useMemo(() => ({ url }), [url]);

  const onPassword = useCallback((callback: (pw: string) => void, reason: number) => {
    // 1 = NEED_PASSWORD, 2 = INCORRECT_PASSWORD
    setPasswordPrompt({ reason: reason === 2 ? "incorrect" : "needed", submit: callback });
  }, []);

  async function runSearch(q: string) {
    if (!docRef.current || !q.trim()) {
      setHits([]);
      return;
    }
    setSearching(true);
    try {
      const doc = docRef.current;
      if (pagesCacheRef.current.length !== doc.numPages) {
        pagesCacheRef.current = new Array(doc.numPages).fill("");
        let totalChars = 0;
        for (let i = 1; i <= doc.numPages; i++) {
          const p = await doc.getPage(i);
          const tc = await p.getTextContent();
          const text = (tc.items as Array<{ str?: string }>).map((it) => it.str ?? "").join(" ");
          pagesCacheRef.current[i - 1] = text;
          totalChars += text.length;
        }
        // Heuristic: scanned/image PDFs return ~0 chars across all pages.
        setHasText(totalChars > 20);
      }
      const lower = q.toLowerCase();
      const found: Hit[] = [];
      pagesCacheRef.current.forEach((text, idx) => {
        const i = text.toLowerCase().indexOf(lower);
        if (i >= 0) {
          const start = Math.max(0, i - 40);
          const end = Math.min(text.length, i + q.length + 40);
          found.push({ page: idx + 1, snippet: text.slice(start, end) });
        }
      });
      setHits(found);
      if (found.length > 0) setPage(found[0].page);
    } finally {
      setSearching(false);
    }
  }

  const highlightedSnippet = useMemo(
    () => (s: string) => {
      if (!query) return s;
      const idx = s.toLowerCase().indexOf(query.toLowerCase());
      if (idx < 0) return s;
      return (
        <>
          {s.slice(0, idx)}
          <mark className="rounded bg-primary/30 px-0.5">{s.slice(idx, idx + query.length)}</mark>
          {s.slice(idx + query.length)}
        </>
      );
    },
    [query],
  );

  return (
    <div className="flex h-[80vh] flex-col overflow-hidden rounded-lg border bg-muted/20">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background/80 px-3 py-2 backdrop-blur">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-8 w-8" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[60px] text-center text-sm tabular-nums">
            {page} / {numPages || "—"}
          </span>
          <Button size="icon" variant="ghost" className="h-8 w-8" disabled={page >= numPages} onClick={() => setPage((p) => Math.min(numPages, p + 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); runSearch(query); }}
          className="relative min-w-[200px] flex-1 sm:max-w-xs"
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={hasText ? "Find in document…" : "No text layer (scanned)"}
            disabled={!hasText}
            className="h-8 pl-8 pr-7 text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(""); setHits([]); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </form>

        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setScale((s) => Math.max(0.5, s - 0.2))}>
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="min-w-[48px] text-center text-xs tabular-nums">{Math.round(scale * 100)}%</span>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setScale((s) => Math.min(3, s + 0.2))}>
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setScale(1.1)} title="Reset zoom">
            <Maximize2 className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.open(url, "_blank", "noopener")}>Open</Button>
        </div>
      </div>

      {/* Password prompt for encrypted PDFs */}
      {passwordPrompt && (
        <div className="flex flex-1 items-center justify-center p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPassword(pwInput);
              passwordPrompt.submit(pwInput);
              setPasswordPrompt(null);
            }}
            className="w-full max-w-sm space-y-3 rounded-lg border bg-background p-5 shadow-sm"
          >
            <div className="flex items-center gap-2 text-secondary">
              <Lock className="h-4 w-4" />
              <h3 className="font-semibold">Password required</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              {passwordPrompt.reason === "incorrect"
                ? "That password didn't work. Try again."
                : "This PDF is encrypted. Enter the password to view it."}
            </p>
            <Input
              type="password"
              autoFocus
              value={pwInput}
              onChange={(e) => setPwInput(e.target.value)}
              placeholder="Document password"
            />
            <Button type="submit" className="w-full">Unlock</Button>
          </form>
        </div>
      )}

      {loadError && !passwordPrompt && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-sm text-destructive">
          <AlertTriangle className="h-5 w-5" />
          <div>{loadError}</div>
          <Button size="sm" variant="outline" onClick={() => window.open(url, "_blank", "noopener")}>
            Open in new tab
          </Button>
        </div>
      )}

      {!passwordPrompt && !loadError && (
        <Document
          file={fileProp}
          options={documentOptions}
          onPassword={onPassword}
          onLoadSuccess={(doc) => {
            setNumPages(doc.numPages);
            setLoadError(null);
            docRef.current = doc as unknown as pdfjs.PDFDocumentProxy;
          }}
          onLoadError={(err) => {
            // Suppress password errors — handled by onPassword UI.
            const msg = String(err?.message ?? err ?? "");
            if (/password/i.test(msg)) return;
            setLoadError("Could not load this PDF. It may be corrupted or unsupported.");
          }}
          loading={<div className="flex flex-1 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>}
          error={<div className="flex flex-1 items-center justify-center text-sm text-destructive">Could not load PDF</div>}
          className="flex min-h-0 flex-1"
        >
          <div className="flex min-h-0 flex-1">
            <ScrollArea className="hidden w-44 shrink-0 border-r bg-background/40 md:block">
              <div className="space-y-2 p-2">
                {query && (
                  <div className="rounded-md border bg-background p-2 text-xs">
                    {searching ? (
                      <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Searching…</span>
                    ) : (
                      <>
                        <div className="mb-1 font-medium text-secondary">{hits.length} match{hits.length === 1 ? "" : "es"}</div>
                        <div className="space-y-1">
                          {hits.map((h, i) => (
                            <button
                              key={i}
                              onClick={() => setPage(h.page)}
                              className={`block w-full rounded px-1.5 py-1 text-left text-[11px] leading-snug transition-colors ${h.page === page ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-accent"}`}
                            >
                              <div className="font-medium text-primary">Page {h.page}</div>
                              <div className="line-clamp-2">…{highlightedSnippet(h.snippet)}…</div>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
                {!query && Array.from({ length: Math.min(numPages, THUMB_CAP) }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    onClick={() => setPage(n)}
                    className={`block w-full overflow-hidden rounded border transition ${n === page ? "border-primary ring-2 ring-primary/40" : "border-border hover:border-foreground/40"}`}
                  >
                    <Page pageNumber={n} width={120} renderAnnotationLayer={false} renderTextLayer={false} />
                    <div className="bg-background/80 py-0.5 text-center text-[10px] text-muted-foreground">{n}</div>
                  </button>
                ))}
                {!query && numPages > THUMB_CAP && (
                  <div className="rounded-md border bg-background/60 p-2 text-center text-[11px] text-muted-foreground">
                    Showing first {THUMB_CAP} thumbnails of {numPages}.
                    <div className="mt-2 flex items-center gap-1">
                      <Input
                        type="number"
                        min={1}
                        max={numPages}
                        placeholder="Page"
                        className="h-7 text-xs"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const n = Number((e.target as HTMLInputElement).value);
                            if (n >= 1 && n <= numPages) setPage(n);
                          }
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>

            <ScrollArea className="flex-1">
              <div className="flex justify-center p-4">
                <Page
                  key={page}
                  pageNumber={page}
                  scale={scale}
                  renderAnnotationLayer={false}
                  renderTextLayer
                  customTextRenderer={query ? ({ str }) => {
                    if (!query) return str;
                    const lower = str.toLowerCase();
                    const q = query.toLowerCase();
                    const i = lower.indexOf(q);
                    if (i < 0) return str;
                    return `${escapeHtml(str.slice(0, i))}<mark style="background:rgba(99,102,241,.35);padding:0 1px;border-radius:2px">${escapeHtml(str.slice(i, i + query.length))}</mark>${escapeHtml(str.slice(i + query.length))}`;
                  } : undefined}
                  className="shadow-lg"
                />
              </div>
            </ScrollArea>
          </div>
        </Document>
      )}
    </div>
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
