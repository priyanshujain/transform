import { useRef, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { DestinationBar } from "../../components/DestinationBar";
import { FormatPicker } from "../../components/FormatPicker";
import { ActionBar } from "../../components/ActionBar";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { writeBase64, type OutputFormat } from "../../ipc";
import { loadPdf, renderPageCanvas, type PdfDoc } from "../../pdfjs";
import { revealOutputs } from "../../process";
import { baseName, dirName, fileName, joinPath, nextId } from "../../files";
import { useOutputDir } from "../../store/useOutputDir";
import { toast } from "../../store/useToast";

type Status = "loading" | "ready" | "error";

interface PdfItem {
  id: string;
  path: string;
  name: string;
  pages: number | null;
  status: Status;
}

const DPIS = [72, 150, 300];

function stripDataUrl(url: string): string {
  const i = url.indexOf(",");
  return i >= 0 ? url.slice(i + 1) : url;
}

export function PdfToImage() {
  const [items, setItems] = useState<PdfItem[]>([]);
  const [format, setFormat] = useState<OutputFormat>("png");
  const [dpi, setDpi] = useState(150);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [lastOut, setLastOut] = useState<string | null>(null);
  const docs = useRef(new Map<string, PdfDoc>());
  const dir = useOutputDir((s) => s.dir);

  const running = progress !== null;

  function update(id: string, patch: Partial<PdfItem>) {
    setItems((cur) => cur.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  async function load(item: PdfItem) {
    try {
      const doc = await loadPdf(item.path);
      docs.current.set(item.id, doc);
      update(item.id, { pages: doc.numPages, status: "ready" });
    } catch {
      update(item.id, { status: "error" });
    }
  }

  function add(paths: string[]) {
    setItems((cur) => {
      const have = new Set(cur.map((i) => i.path));
      const fresh = paths
        .filter((p) => !have.has(p))
        .map((p) => ({ id: nextId(), path: p, name: fileName(p), pages: null, status: "loading" as Status }));
      if (fresh.length) queueMicrotask(() => fresh.forEach(load));
      return [...cur, ...fresh];
    });
  }

  function remove(id: string) {
    docs.current.delete(id);
    setItems((cur) => cur.filter((i) => i.id !== id));
  }

  function clear() {
    docs.current.clear();
    setItems([]);
  }

  const ext = format === "jpeg" ? "jpg" : "png";
  const ready = items.filter((i) => i.status === "ready" && i.pages);
  const totalPages = ready.reduce((n, i) => n + (i.pages ?? 0), 0);

  async function run() {
    if (!ready.length || running) return;
    setProgress({ done: 0, total: totalPages });
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));
    let done = 0;
    let ok = 0;
    let sample: string | null = null;

    for (const item of ready) {
      const doc = docs.current.get(item.id);
      if (!doc) continue;
      const outDir = dir ?? dirName(item.path);
      const pad = String(item.pages).length;
      for (let n = 1; n <= (item.pages ?? 0); n += 1) {
        try {
          const canvas = await renderPageCanvas(doc, n, dpi / 72);
          const url =
            format === "jpeg" ? canvas.toDataURL("image/jpeg", 0.9) : canvas.toDataURL("image/png");
          const out = joinPath(outDir, `${baseName(item.path)}-p${String(n).padStart(pad, "0")}.${ext}`);
          await writeBase64(stripDataUrl(url), out);
          sample = out;
          ok += 1;
        } catch {
          /* skip the page, keep going */
        } finally {
          done += 1;
          setProgress({ done, total: totalPages });
        }
      }
    }

    await minVisible;
    setProgress(null);
    setLastOut(sample);
    if (ok) toast.success(`Saved ${ok} image${ok > 1 ? "s" : ""}.`);
    if (ok < totalPages) toast.error(`${totalPages - ok} page(s) couldn't be rendered.`);
  }

  return (
    <ToolShell id="pdf-image" lede="Render every page of a PDF to a PNG or JPEG image.">
      {items.length === 0 ? (
        <DropZone accept={["pdf"]} onAdd={add} title="Drop PDFs to export as images" hint="or click to browse" />
      ) : (
        <div className="stack">
          <div className="panel">
            <div className="panel-title">Output</div>
            <div className="toggle-row">
              <span className="field-label">Format</span>
              <FormatPicker value={format} onChange={setFormat} formats={["png", "jpeg"]} />
            </div>
            <div className="toggle-row" style={{ marginTop: 14 }}>
              <span className="field-label">Resolution</span>
              <div className="segmented">
                {DPIS.map((d) => (
                  <button key={d} data-on={dpi === d} onClick={() => setDpi(d)}>
                    {d} dpi
                  </button>
                ))}
              </div>
            </div>
            <div style={{ marginTop: 14 }}>
              <DestinationBar />
            </div>
          </div>

          <div className="panel">
            <div className="panel-title">
              {items.length} PDF{items.length > 1 ? "s" : ""}
            </div>
            <ul className="file-list">
              {items.map((it) => (
                <li key={it.id} className="file-row" data-status={it.status === "error" ? "error" : ""}>
                  <div className="file-thumb">
                    {it.status === "loading" ? (
                      <span className="spinner" />
                    ) : (
                      <span className="thumb-ph">PDF</span>
                    )}
                  </div>
                  <div className="file-meta">
                    <div className="file-name" title={it.path}>
                      {it.name}
                    </div>
                    <div className="file-sub">
                      {it.status === "loading" ? (
                        <span className="muted">reading…</span>
                      ) : it.status === "error" ? (
                        <span className="file-err">couldn't read this PDF</span>
                      ) : (
                        <span>
                          {it.pages} page{(it.pages ?? 0) > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  </div>
                  <button className="file-remove" onClick={() => remove(it.id)} aria-label="Remove">
                    <Icon d="M18 6 6 18M6 6l12 12" size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <div style={{ marginTop: 14 }}>
              <DropZone accept={["pdf"]} onAdd={add} compact />
            </div>
          </div>
        </div>
      )}

      {items.length > 0 && (
        <ActionBar
          progress={progress}
          summary={
            <>
              <b>{totalPages}</b> page{totalPages > 1 ? "s" : ""} ready
            </>
          }
        >
          {lastOut && !running && (
            <Button variant="secondary" onClick={() => revealOutputs(dir, lastOut)}>
              <Icon d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" size={15} />
              Show in Finder
            </Button>
          )}
          <Button variant="ghost" onClick={clear} disabled={running}>
            Clear
          </Button>
          <Button variant="primary" onClick={run} disabled={running || !ready.length}>
            {running ? (
              <>
                <span className="spinner-btn" />
                Rendering…
              </>
            ) : (
              `Export ${format.toUpperCase()}`
            )}
          </Button>
        </ActionBar>
      )}
    </ToolShell>
  );
}
