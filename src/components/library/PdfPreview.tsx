import { useEffect, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ZoomIn, ZoomOut, Loader2, ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export function PdfPreview({ url }: { url: string }) {
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => { setPage(1); }, [url]);

  return (
    <div className="flex h-[80vh] flex-col overflow-hidden rounded-lg border bg-muted/20">
      <div className="flex items-center justify-between gap-2 border-b bg-background/80 px-3 py-2 backdrop-blur">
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

      <Document
        file={url}
        onLoadSuccess={({ numPages }) => setNumPages(numPages)}
        loading={<div className="flex flex-1 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>}
        error={<div className="flex flex-1 items-center justify-center text-sm text-destructive">Could not load PDF</div>}
        className="flex min-h-0 flex-1"
      >
        <div className="flex min-h-0 flex-1">
          {/* Thumbnails */}
          <ScrollArea className="hidden w-32 shrink-0 border-r bg-background/40 md:block">
            <div className="space-y-2 p-2">
              {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  onClick={() => setPage(n)}
                  className={`block w-full overflow-hidden rounded border transition ${n === page ? "border-primary ring-2 ring-primary/40" : "border-border hover:border-foreground/40"}`}
                >
                  <Page pageNumber={n} width={104} renderAnnotationLayer={false} renderTextLayer={false} />
                  <div className="bg-background/80 py-0.5 text-center text-[10px] text-muted-foreground">{n}</div>
                </button>
              ))}
            </div>
          </ScrollArea>

          {/* Main page */}
          <ScrollArea
            className="flex-1"
            ref={(el) => {
              if (el && containerWidth === 0) setContainerWidth(el.clientWidth - 32);
            }}
          >
            <div className="flex justify-center p-4">
              <Page
                pageNumber={page}
                scale={scale}
                renderAnnotationLayer={false}
                renderTextLayer={false}
                className="shadow-lg"
              />
            </div>
          </ScrollArea>
        </div>
      </Document>
    </div>
  );
}
