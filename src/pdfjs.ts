import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { readFileBytes } from "./ipc";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfDoc = PDFDocumentProxy;

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return arr;
}

export async function loadPdf(path: string): Promise<PdfDoc> {
  const bytes = b64ToBytes(await readFileBytes(path));
  return pdfjsLib.getDocument({ data: bytes }).promise;
}

/** Render one page to a fresh canvas at the given scale (1 = 72 DPI). */
export async function renderPageCanvas(
  doc: PdfDoc,
  pageNum: number,
  scale: number,
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas context");
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return canvas;
}

/** Page size in PDF points (1 point = 1/72 inch). */
export async function pagePoints(doc: PdfDoc, pageNum: number): Promise<{ width: number; height: number }> {
  const page = await doc.getPage(pageNum);
  const vp = page.getViewport({ scale: 1 });
  return { width: vp.width, height: vp.height };
}

/** Extract text from every page, using pdf.js end-of-line hints for line breaks. */
export async function extractText(doc: PdfDoc): Promise<string> {
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let line = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line);
        line = "";
      }
    }
    if (line) lines.push(line);
    pages.push(lines.join("\n"));
  }
  return pages.join("\n\n");
}
