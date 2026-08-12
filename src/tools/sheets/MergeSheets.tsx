import { useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { ActionBar } from "../../components/ActionBar";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { mergeSheets, type SheetFormat } from "../../ipc";
import { revealOutputs } from "../../process";
import { dirName, extOf, fileName, joinPath, nextId } from "../../files";
import { toast } from "../../store/useToast";

const ACCEPT = ["csv", "xlsx", "xls", "ods"];

interface SheetItem {
  id: string;
  path: string;
  name: string;
  ext: string;
}

export function MergeSheets() {
  const [items, setItems] = useState<SheetItem[]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [format, setFormat] = useState<SheetFormat>("xlsx");
  const [running, setRunning] = useState(false);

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

  async function combine() {
    if (!items.length || running) return;
    const out = await save({
      defaultPath: joinPath(dirName(items[0].path), `combined.${format}`),
      filters: [
        format === "xlsx"
          ? { name: "Excel workbook", extensions: ["xlsx"] }
          : { name: "CSV file", extensions: ["csv"] },
      ],
    });
    if (!out) return;
    setRunning(true);
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));
    try {
      const r = await mergeSheets(items.map((i) => i.path), hasHeader, format, out);
      await minVisible;
      toast.success(`Combined ${r.rows} rows into one file.`);
      revealOutputs(null, out);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setRunning(false);
    }
  }

  return (
    <ToolShell id="merge-sheets" lede="Stack several CSV or Excel files into a single sheet.">
      {items.length === 0 ? (
        <DropZone accept={ACCEPT} onAdd={add} title="Drop CSV or Excel files" hint="CSV, XLSX, XLS or ODS" />
      ) : (
        <div className="stack">
          <div className="panel">
            <div className="panel-title">Output</div>
            <div className="toggle-row">
              <span className="field-label">First row is a header</span>
              <button
                className="switch"
                data-on={hasHeader}
                role="switch"
                aria-checked={hasHeader}
                aria-label="First row is a header"
                onClick={() => setHasHeader((v) => !v)}
              />
            </div>
            <div className="toggle-row" style={{ marginTop: 14 }}>
              <span className="field-label">Save as</span>
              <div className="segmented">
                <button data-on={format === "xlsx"} onClick={() => setFormat("xlsx")}>
                  Excel
                </button>
                <button data-on={format === "csv"} onClick={() => setFormat("csv")}>
                  CSV
                </button>
              </div>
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
                  </div>
                  <button className="file-remove" onClick={() => remove(it.id)} aria-label="Remove">
                    <Icon d="M18 6 6 18M6 6l12 12" size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <p className="hint-line" style={{ marginTop: 12 }}>
              Files are stacked in the order shown. They should share the same columns.
            </p>
            <div style={{ marginTop: 14 }}>
              <DropZone accept={ACCEPT} onAdd={add} compact />
            </div>
          </div>
        </div>
      )}

      {items.length > 0 && (
        <ActionBar
          summary={
            <>
              <b>{items.length}</b> file{items.length > 1 ? "s" : ""} ready
            </>
          }
        >
          <Button variant="ghost" onClick={() => setItems([])} disabled={running}>
            Clear
          </Button>
          <Button variant="primary" onClick={combine} disabled={running || !items.length}>
            {running ? (
              <>
                <span className="spinner-btn" />
                Combining…
              </>
            ) : (
              "Combine files"
            )}
          </Button>
        </ActionBar>
      )}
    </ToolShell>
  );
}
