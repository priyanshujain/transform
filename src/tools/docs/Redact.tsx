import { type PointerEvent as ReactPointerEvent, useRef, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { ActionBar } from "../../components/ActionBar";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { flattenToPdf, type FlatPage } from "../../ipc";
import { loadPdf, pagePoints, renderPageCanvas, type PdfDoc } from "../../pdfjs";
import { revealOutputs } from "../../process";
import { baseName, dirName, joinPath } from "../../files";
import { toast } from "../../store/useToast";

const DISPLAY_SCALE = 1.4;
const EXPORT_SCALE = 2;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Page {
  num: number;
  src: string;
  wpt: number;
  hpt: number;
}

function stripDataUrl(url: string): string {
  const i = url.indexOf(",");
  return i >= 0 ? url.slice(i + 1) : url;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function Redact() {
  const [path, setPath] = useState<string | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [boxes, setBoxes] = useState<Rect[][]>([]);
  const [draft, setDraft] = useState<{ page: number; rect: Rect } | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const docRef = useRef<PdfDoc | null>(null);

  async function open(paths: string[]) {
    const p = paths[0];
    if (!p) return;
    setLoading(true);
    setPath(p);
    try {
      const doc = await loadPdf(p);
      docRef.current = doc;
      const next: Page[] = [];
      for (let n = 1; n <= doc.numPages; n += 1) {
        const canvas = await renderPageCanvas(doc, n, DISPLAY_SCALE);
        const pts = await pagePoints(doc, n);
        next.push({ num: n, src: canvas.toDataURL("image/png"), wpt: pts.width, hpt: pts.height });
      }
      setPages(next);
      setBoxes(next.map(() => []));
    } catch (e) {
      toast.error(String(e));
      reset();
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    docRef.current = null;
    setPath(null);
    setPages([]);
    setBoxes([]);
    setDraft(null);
  }

  const boxCount = boxes.reduce((n, b) => n + b.length, 0);

  function startDraw(e: ReactPointerEvent, pageIdx: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    const surface = e.currentTarget as HTMLElement;
    const rect = surface.getBoundingClientRect();
    surface.setPointerCapture(e.pointerId);
    const sx = clamp01((e.clientX - rect.left) / rect.width);
    const sy = clamp01((e.clientY - rect.top) / rect.height);
    let cur: Rect = { x: sx, y: sy, w: 0, h: 0 };

    const move = (ev: PointerEvent) => {
      const px = clamp01((ev.clientX - rect.left) / rect.width);
      const py = clamp01((ev.clientY - rect.top) / rect.height);
      cur = { x: Math.min(sx, px), y: Math.min(sy, py), w: Math.abs(px - sx), h: Math.abs(py - sy) };
      setDraft({ page: pageIdx, rect: cur });
    };
    const up = () => {
      surface.removeEventListener("pointermove", move);
      surface.removeEventListener("pointerup", up);
      setDraft(null);
      if (cur.w > 0.012 && cur.h > 0.008) {
        setBoxes((prev) => prev.map((b, i) => (i === pageIdx ? [...b, cur] : b)));
      }
    };
    surface.addEventListener("pointermove", move);
    surface.addEventListener("pointerup", up);
  }

  function removeBox(pageIdx: number, boxIdx: number) {
    setBoxes((prev) => prev.map((b, i) => (i === pageIdx ? b.filter((_, k) => k !== boxIdx) : b)));
  }

  async function exportPdf() {
    const doc = docRef.current;
    if (!path || !doc || exporting) return;
    const out = await save({
      defaultPath: joinPath(dirName(path), `${baseName(path)}-redacted.pdf`),
      filters: [{ name: "PDF document", extensions: ["pdf"] }],
    });
    if (!out) return;
    setExporting(true);
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));
    try {
      const flat: FlatPage[] = [];
      for (let i = 0; i < pages.length; i += 1) {
        const canvas = await renderPageCanvas(doc, pages[i].num, EXPORT_SCALE);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no canvas context");
        ctx.fillStyle = "#000";
        for (const b of boxes[i]) {
          ctx.fillRect(b.x * canvas.width, b.y * canvas.height, b.w * canvas.width, b.h * canvas.height);
        }
        flat.push({ png: stripDataUrl(canvas.toDataURL("image/png")), width: pages[i].wpt, height: pages[i].hpt });
      }
      const r = await flattenToPdf(flat, out);
      await minVisible;
      toast.success(`Saved a ${r.pages}-page redacted PDF.`);
      revealOutputs(null, out);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setExporting(false);
    }
  }

  return (
    <ToolShell id="redact" lede="Drag to cover anything sensitive. On export each page is flattened, so the hidden text is gone for good.">
      {!path ? (
        <DropZone accept={["pdf"]} onAdd={open} multiple={false} title="Drop a PDF to redact" hint="or click to browse" />
      ) : loading ? (
        <div className="cropper-loading">
          <span className="spinner" />
          Rendering pages…
        </div>
      ) : (
        <div className="redact-stack">
          {pages.map((page, i) => (
            <div className="redact-page" key={page.num}>
              <img src={page.src} alt={`Page ${page.num}`} draggable={false} />
              <div className="redact-surface" onPointerDown={(e) => startDraw(e, i)}>
                {boxes[i].map((b, k) => (
                  <div
                    key={k}
                    className="redact-box"
                    style={{
                      left: `${b.x * 100}%`,
                      top: `${b.y * 100}%`,
                      width: `${b.w * 100}%`,
                      height: `${b.h * 100}%`,
                    }}
                  >
                    <button
                      className="redact-remove"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => removeBox(i, k)}
                      aria-label="Remove box"
                    >
                      <Icon d="M18 6 6 18M6 6l12 12" size={12} />
                    </button>
                  </div>
                ))}
                {draft && draft.page === i && (
                  <div
                    className="redact-box redact-draft"
                    style={{
                      left: `${draft.rect.x * 100}%`,
                      top: `${draft.rect.y * 100}%`,
                      width: `${draft.rect.w * 100}%`,
                      height: `${draft.rect.h * 100}%`,
                    }}
                  />
                )}
              </div>
              <span className="redact-pagenum">{page.num}</span>
            </div>
          ))}
        </div>
      )}

      {path && !loading && (
        <ActionBar
          summary={
            <>
              <b>{boxCount}</b> redaction{boxCount === 1 ? "" : "s"} on {pages.length} page{pages.length > 1 ? "s" : ""}
            </>
          }
        >
          <Button variant="ghost" onClick={reset} disabled={exporting}>
            Clear
          </Button>
          <Button variant="primary" onClick={exportPdf} disabled={exporting}>
            {exporting ? (
              <>
                <span className="spinner-btn" />
                Exporting…
              </>
            ) : (
              "Export redacted PDF"
            )}
          </Button>
        </ActionBar>
      )}
    </ToolShell>
  );
}
