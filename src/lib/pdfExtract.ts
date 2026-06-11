import { pdfjs } from "react-pdf";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

if (typeof window !== "undefined" && !pdfjs.GlobalWorkerOptions.workerSrc) {
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
}

/** Extract concatenated text from a PDF File for full-text indexing. */
export async function extractPdfText(file: File, maxPages = 50): Promise<string> {
  try {
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const pages: string[] = [];
    const n = Math.min(doc.numPages, maxPages);
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const text = (content.items as Array<{ str?: string }>)
        .map((it) => it.str ?? "")
        .join(" ");
      pages.push(text);
    }
    return pages.join("\n\n").replace(/\s+/g, " ").slice(0, 500_000);
  } catch {
    return "";
  }
}
