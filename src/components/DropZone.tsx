import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { isDesktop } from "../ipc";
import { extOf } from "../files";
import { Icon } from "./Icon";

interface DropZoneProps {
  accept: string[];
  multiple?: boolean;
  onAdd: (paths: string[]) => void;
  compact?: boolean;
  title?: string;
  hint?: string;
}

function filterAccepted(paths: string[], accept: string[]): string[] {
  const set = new Set(accept.map((e) => e.toLowerCase()));
  return paths.filter((p) => set.has(extOf(p)));
}

export function DropZone({ accept, multiple = true, onAdd, compact, title, hint }: DropZoneProps) {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;
    let dispose: (() => void) | undefined;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        const p = event.payload;
        if (p.type === "enter" || p.type === "over") {
          setDragging(true);
        } else if (p.type === "leave") {
          setDragging(false);
        } else if (p.type === "drop") {
          setDragging(false);
          const accepted = filterAccepted(p.paths, accept);
          if (accepted.length) onAdd(accepted);
        }
      })
      .then((fn) => {
        dispose = fn;
      });
    return () => dispose?.();
  }, [accept, onAdd]);

  async function pick() {
    const selection = await open({
      multiple,
      directory: false,
      filters: [{ name: "Supported files", extensions: accept }],
    });
    if (!selection) return;
    const paths = Array.isArray(selection) ? selection : [selection];
    onAdd(paths);
  }

  if (compact) {
    return (
      <button className="dropzone-add" data-dragging={dragging} onClick={pick}>
        <Icon d="M12 5v14M5 12h14" size={16} />
        Add more files
      </button>
    );
  }

  return (
    <button className="dropzone" data-dragging={dragging} onClick={pick}>
      <span className="dropzone-glyph">
        <Icon d="M12 16V4m0 0L7 9m5-5 5 5M5 20h14" size={28} strokeWidth={1.5} />
      </span>
      <span className="dropzone-title">{title ?? "Drop files here"}</span>
      <span className="dropzone-hint">{hint ?? "or click to browse"}</span>
    </button>
  );
}
