import { type PointerEvent as ReactPointerEvent, useRef, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { convertFileSrc, imagesToPdf } from "../../ipc";
import { revealOutputs } from "../../process";
import { dirName, fileName, joinPath, nextId } from "../../files";
import { toast } from "../../store/useToast";

const ACCEPT = ["jpg", "jpeg", "png"];

interface ImgItem {
  id: string;
  path: string;
  name: string;
  src: string;
  dims: string | null;
}

export function ImagePdf() {
  const [items, setItems] = useState<ImgItem[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

  function add(paths: string[]) {
    setItems((cur) => {
      const have = new Set(cur.map((i) => i.path));
      const fresh = paths
        .filter((p) => !have.has(p))
        .map((p) => ({ id: nextId(), path: p, name: fileName(p), src: convertFileSrc(p), dims: null }));
      return [...cur, ...fresh];
    });
  }

  function remove(id: string) {
    setItems((cur) => cur.filter((i) => i.id !== id));
  }

  function setDims(id: string, dims: string) {
    setItems((cur) => cur.map((it) => (it.id === id ? { ...it, dims } : it)));
  }

  // Pointer-based reordering. Tauri's window-level file drag-drop interception
  // breaks HTML5 drag events in the macOS webview, so we hit-test card rects.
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

  async function create() {
    if (!items.length || running) return;
    const out = await save({
      defaultPath: joinPath(dirName(items[0].path), "images.pdf"),
      filters: [{ name: "PDF document", extensions: ["pdf"] }],
    });
    if (!out) return;
    setRunning(true);
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));
    try {
      const result = await imagesToPdf(items.map((i) => i.path), out);
      await minVisible;
      toast.success(`Created a ${result.pages}-page PDF.`);
      revealOutputs(null, result.path);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setRunning(false);
    }
  }

  return (
    <ToolShell id="image-pdf" lede="Drag the cards to set the page order, then save one PDF.">
      {items.length === 0 ? (
        <DropZone accept={ACCEPT} onAdd={add} title="Drop images to turn into a PDF" hint="JPEG or PNG, or click to browse" />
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
                  <img
                    src={it.src}
                    alt=""
                    draggable={false}
                    onLoad={(e) => setDims(it.id, `${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`)}
                  />
                </div>
                <div className="pdf-name" title={it.name}>
                  {it.name}
                </div>
                <div className="pdf-pages">{it.dims ?? "Loading…"}</div>
              </div>
            ))}
          </div>
          <DropZone accept={ACCEPT} onAdd={add} compact />
        </div>
      )}

      {items.length > 0 && (
        <div className="action-bar">
          <span className="bar-summary">
            <b>{items.length}</b> image{items.length > 1 ? "s" : ""}
          </span>
          <div className="bar-actions">
            <Button variant="ghost" onClick={() => setItems([])} disabled={running}>
              Clear
            </Button>
            <Button variant="primary" onClick={create} disabled={running}>
              {running ? (
                <>
                  <span className="spinner-btn" />
                  Creating…
                </>
              ) : (
                "Create PDF"
              )}
            </Button>
          </div>
        </div>
      )}
    </ToolShell>
  );
}
