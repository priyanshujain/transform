import type { PickedFile } from "../files";
import { formatBytes } from "../files";
import { Icon } from "./Icon";

interface FileListProps {
  files: PickedFile[];
  onRemove: (id: string) => void;
}

export function FileList({ files, onRemove }: FileListProps) {
  return (
    <ul className="file-list">
      {files.map((f) => (
        <li key={f.id} className="file-row" data-status={f.status}>
          <div className="file-thumb">
            {f.preview ? (
              <img src={f.preview} alt="" />
            ) : f.status === "error" ? (
              <span className="thumb-ph">{f.ext.toUpperCase() || "?"}</span>
            ) : (
              <span className="spinner" />
            )}
          </div>
          <div className="file-meta">
            <div className="file-name" title={f.path}>
              {f.name}
            </div>
            <div className="file-sub">
              {f.info ? (
                <span>
                  {f.info.width}×{f.info.height} · {formatBytes(f.info.bytes)}
                </span>
              ) : (
                <span className="muted">reading…</span>
              )}
              {f.status === "done" && f.result && (
                <span className="file-out">
                  {" → "}
                  {f.result.width}×{f.result.height} · {formatBytes(f.result.bytes)}
                </span>
              )}
              {f.note && <span className="file-note"> · {f.note}</span>}
              {f.error && <span className="file-err"> · {f.error}</span>}
            </div>
          </div>
          <div className="file-status">
            {f.status === "working" && <span className="spinner" aria-label="Working" />}
            {f.status === "done" && (
              <span className="status-ok">
                <Icon d="M20 6 9 17l-5-5" size={15} />
              </span>
            )}
            {f.status === "error" && (
              <span className="status-err">
                <Icon d="M12 8v5m0 3h.01" size={15} />
              </span>
            )}
          </div>
          <button className="file-remove" onClick={() => onRemove(f.id)} aria-label="Remove">
            <Icon d="M18 6 6 18M6 6l12 12" size={15} />
          </button>
        </li>
      ))}
    </ul>
  );
}
