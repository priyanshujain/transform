import { type PointerEvent as ReactPointerEvent, useCallback, useRef, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { combinePdfs, readFileBytes } from "../../ipc";
import { dirName, fileName, joinPath, nextId } from "../../files";
import { toast } from "../../store/useToast";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

type Status = "loading" | "ready" | "error";

interface PdfItem {
  id: string;
  path: string;
  name: string;
  pages: number | null;
  thumb: string | null;
  status: Status;
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return arr;
}

export function CombinePdf() {
  const [items, setItems] = useState<PdfItem[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

  const update = (id: string, patch: Partial<PdfItem>) =>
    setItems((cur) => cur.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const load = useCallback(async (item: PdfItem) => {
    try {
      const bytes = b64ToBytes(await readFileBytes(item.path));
      const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
      const page = await doc.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 220 / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas context");
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      update(item.id, { pages: doc.numPages, thumb: canvas.toDataURL("image/png"), status: "ready" });
    } catch {
      update(item.id, { status: "error" });
    }
  }, []);

  const add = useCallback(
    (paths: string[]) => {
      setItems((cur) => {
        const have = new Set(cur.map((i) => i.path));
        const fresh: PdfItem[] = paths
          .filter((p) => !have.has(p))
          .map((p) => ({ id: nextId(), path: p, name: fileName(p), pages: null, thumb: null, status: "loading" }));
        if (fresh.length) queueMicrotask(() => fresh.forEach(load));
        return [...cur, ...fresh];
      });
    },
    [load],
  );

  // Pointer-based reordering. Tauri's window-level file drag-drop interception
  // breaks in-page HTML5 drag events in the macOS webview, so we reorder with raw
  // pointer events instead, which the OS drag system never touches.
  function startDrag(e: ReactPointerEvent, id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    setDraggingId(id);

    const onMove = (ev: PointerEvent) => {
      const grid = gridRef.current;
      if (!grid) return;
      const cards = Array.from(grid.querySelectorAll<HTMLElement>(".pdf-card"));
      let target = -1;
      for (let k = 0; k < cards.length; k += 1) {
        const r = cards[k].getBoundingClientRect();
        if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
          target = k;
          break;
        }
      }
      if (target < 0) return;
      setItems((cur) => {
        const from = cur.findIndex((it) => it.id === id);
        if (from < 0 || from === target) return cur;
        const a = [...cur];
        const [x] = a.splice(from, 1);
        a.splice(target, 0, x);
        return a;
      });
    };

    const onUp = () => {
      setDraggingId(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function remove(id: string) {
    setItems((cur) => cur.filter((i) => i.id !== id));
  }

  async function combine() {
    if (items.length < 2) {
      toast.info("Add at least two PDFs to combine.");
      return;
    }
    const out = await save({
      defaultPath: joinPath(dirName(items[0].path), "combined.pdf"),
      filters: [{ name: "PDF document", extensions: ["pdf"] }],
    });
    if (!out) return;
    setRunning(true);
    try {
      const result = await combinePdfs(items.map((i) => i.path), out);
      toast.success(`Combined ${items.length} PDFs into ${result.pages} pages.`);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setRunning(false);
    }
  }

  const totalPages = items.reduce((n, i) => n + (i.pages ?? 0), 0);

  return (
    <ToolShell
      id="combine-pdf"
      lede="Drag the cards to set the order, then merge into one document."
    >
      {items.length === 0 ? (
        <DropZone
          accept={["pdf"]}
          onAdd={add}
          title="Drop PDFs to combine"
          hint="or click to browse"
        />
      ) : (
        <div className="stack">
          <div className="pdf-grid" ref={gridRef}>
            {items.map((it, i) => (
              <div
                key={it.id}
                className="pdf-card"
                data-dragging={draggingId === it.id}
                onPointerDown={(e) => startDrag(e, it.id)}
              >
                <span className="pdf-order">{i + 1}</span>
                <button
                  className="pdf-remove"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => remove(it.id)}
                  aria-label="Remove"
                >
                  <Icon d="M18 6 6 18M6 6l12 12" size={14} />
                </button>
                <div className="pdf-thumb">
                  {it.thumb ? (
                    <img src={it.thumb} alt="" draggable={false} />
                  ) : it.status === "error" ? (
                    <span className="pdf-thumb-err">
                      <Icon d="M12 8v5m0 3h.01" size={18} />
                    </span>
                  ) : (
                    <span className="spinner" />
                  )}
                </div>
                <div className="pdf-name" title={it.name}>
                  {it.name}
                </div>
                <div className="pdf-pages">
                  {it.status === "error"
                    ? "Couldn't read"
                    : it.pages == null
                      ? "Reading…"
                      : `${it.pages} page${it.pages > 1 ? "s" : ""}`}
                </div>
              </div>
            ))}
          </div>
          <DropZone accept={["pdf"]} onAdd={add} compact />
        </div>
      )}

      {items.length > 0 && (
        <div className="action-bar">
          <span className="bar-summary">
            <b>{items.length}</b> PDFs{totalPages > 0 ? ` · ${totalPages} pages` : ""}
          </span>
          <div className="bar-actions">
            <Button variant="ghost" onClick={() => setItems([])} disabled={running}>
              Clear
            </Button>
            <Button variant="primary" onClick={combine} disabled={running || items.length < 2}>
              {running ? (
                <>
                  <span className="spinner-btn" />
                  Combining…
                </>
              ) : (
                "Combine PDFs"
              )}
            </Button>
          </div>
        </div>
      )}
    </ToolShell>
  );
}
