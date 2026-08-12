import { useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { DestinationBar } from "../../components/DestinationBar";
import { ActionBar } from "../../components/ActionBar";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { convertSheet, type SheetFormat } from "../../ipc";
import { resolveOut, revealOutputs } from "../../process";
import { extOf, fileName, nextId } from "../../files";
import { useOutputDir } from "../../store/useOutputDir";
import { toast } from "../../store/useToast";

const ACCEPT = ["csv", "xlsx", "xls", "ods"];

interface SheetItem {
  id: string;
  path: string;
  name: string;
  ext: string;
}

export function SheetConvert() {
  const [items, setItems] = useState<SheetItem[]>([]);
  const [format, setFormat] = useState<SheetFormat>("xlsx");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [lastOut, setLastOut] = useState<string | null>(null);
  const dir = useOutputDir((s) => s.dir);

  const running = progress !== null;

  function add(paths: string[]) {
    setItems((cur) => {
      const have = new Set(cur.map((i) => i.path));
      const fresh = paths
        .filter((p) => !have.has(p))
        .map((p) => ({ id: nextId(), path: p, name: fileName(p), ext: extOf(p) }));
      return [...cur, ...fresh];
    });
  }

  function remove(id: string) {
    setItems((cur) => cur.filter((i) => i.id !== id));
  }

  async function run() {
    if (!items.length || running) return;
    const targets = [...items];
    setProgress({ done: 0, total: targets.length });
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));
    let done = 0;
    let ok = 0;
    let sample: string | null = null;

    for (const item of targets) {
      try {
        const out = resolveOut(item.path, dir, "", format);
        await convertSheet(item.path, format, out);
        sample = out;
        ok += 1;
      } catch {
        /* keep going */
      } finally {
        done += 1;
        setProgress({ done, total: targets.length });
      }
    }

    await minVisible;
    setProgress(null);
    setLastOut(sample);
    if (ok) toast.success(`Converted ${ok} file${ok > 1 ? "s" : ""}.`);
    if (ok < targets.length) toast.error(`${targets.length - ok} file(s) couldn't be converted.`);
  }

  return (
    <ToolShell id="sheet-convert" lede="Convert spreadsheets between CSV and Excel.">
      {items.length === 0 ? (
        <DropZone accept={ACCEPT} onAdd={add} title="Drop CSV or Excel files" hint="CSV, XLSX, XLS or ODS" />
      ) : (
        <div className="stack">
          <div className="panel">
            <div className="panel-title">Output</div>
            <div className="toggle-row">
              <span className="field-label">Convert to</span>
              <div className="segmented">
                <button data-on={format === "xlsx"} onClick={() => setFormat("xlsx")}>
                  Excel
                </button>
                <button data-on={format === "csv"} onClick={() => setFormat("csv")}>
                  CSV
                </button>
              </div>
            </div>
            <div style={{ marginTop: 14 }}>
              <DestinationBar />
            </div>
          </div>

          <div className="panel">
            <div className="panel-title">
              {items.length} file{items.length > 1 ? "s" : ""}
            </div>
            <ul className="file-list">
              {items.map((it) => (
                <li key={it.id} className="file-row">
                  <div className="file-thumb">
                    <span className="thumb-ph">{it.ext.toUpperCase()}</span>
                  </div>
                  <div className="file-meta">
                    <div className="file-name" title={it.path}>
                      {it.name}
                    </div>
                    <div className="file-sub">
                      <span className="muted">{fileName(resolveOut(it.path, dir, "", format))}</span>
                    </div>
                  </div>
                  <button className="file-remove" onClick={() => remove(it.id)} aria-label="Remove">
                    <Icon d="M18 6 6 18M6 6l12 12" size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <div style={{ marginTop: 14 }}>
              <DropZone accept={ACCEPT} onAdd={add} compact />
            </div>
          </div>
        </div>
      )}

      {items.length > 0 && (
        <ActionBar
          progress={progress}
          summary={
            <>
              <b>{items.length}</b> file{items.length > 1 ? "s" : ""} ready
            </>
          }
        >
          {lastOut && !running && (
            <Button variant="secondary" onClick={() => revealOutputs(dir, lastOut)}>
              <Icon d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" size={15} />
              Show in Finder
            </Button>
          )}
          <Button variant="ghost" onClick={() => setItems([])} disabled={running}>
            Clear
          </Button>
          <Button variant="primary" onClick={run} disabled={running}>
            {running ? (
              <>
                <span className="spinner-btn" />
                Converting…
              </>
            ) : (
              `Convert to ${format === "xlsx" ? "Excel" : "CSV"}`
            )}
          </Button>
        </ActionBar>
      )}
    </ToolShell>
  );
}
