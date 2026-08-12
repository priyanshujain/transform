import { useState } from "react";
import { ToolShell } from "./ToolShell";
import { DropZone } from "./DropZone";
import { FileList } from "./FileList";
import { FormatPicker } from "./FormatPicker";
import { DestinationBar } from "./DestinationBar";
import { ActionBar } from "./ActionBar";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { usePhotoFiles } from "../usePhotoFiles";
import type { OutputFormat, ProcessResult } from "../ipc";
import { extFor, IMAGE_EXTS, poolSize, resolveOut, revealOutputs, runPool } from "../process";
import { useOutputDir } from "../store/useOutputDir";
import { toast } from "../store/useToast";
import type { ToolId } from "../tools";

interface BatchPhotoToolProps {
  id: ToolId;
  lede: string;
  dropTitle: string;
  dropHint: string;
  suffix: string;
  defaultFormat: OutputFormat;
  formats?: OutputFormat[];
  label: (format: OutputFormat) => string;
  process: (path: string, format: OutputFormat, out: string) => Promise<ProcessResult>;
}

export function BatchPhotoTool(props: BatchPhotoToolProps) {
  const { files, add, remove, clear, update, setFiles } = usePhotoFiles();
  const [format, setFormat] = useState<OutputFormat>(props.defaultFormat);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const dir = useOutputDir((s) => s.dir);

  const running = progress !== null;
  const count = files.length;
  const anyDone = files.some((f) => f.status === "done");

  async function run() {
    if (!count || running) return;
    const targets = [...files];
    setFiles((cur) => cur.map((f) => ({ ...f, status: "working", error: null })));
    setProgress({ done: 0, total: targets.length });
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));

    let done = 0;
    let ok = 0;
    await runPool(targets, poolSize(), async (f) => {
      const out = resolveOut(f.path, dir, props.suffix, extFor(format));
      try {
        const result = await props.process(f.path, format, out);
        update(f.id, { status: "done", result, error: null });
        ok += 1;
      } catch (e) {
        update(f.id, { status: "error", error: String(e) });
      } finally {
        done += 1;
        setProgress({ done, total: targets.length });
      }
    });

    await minVisible;
    setProgress(null);
    if (ok) toast.success(`Saved ${ok} file${ok > 1 ? "s" : ""}.`);
    if (ok < targets.length) toast.error(`${targets.length - ok} file(s) couldn't be processed.`);
  }

  function reveal() {
    const sample = files.find((f) => f.result)?.result?.path ?? files[0]?.path;
    if (sample) revealOutputs(dir, sample);
  }

  return (
    <ToolShell id={props.id} lede={props.lede}>
      {count === 0 ? (
        <DropZone accept={IMAGE_EXTS} onAdd={add} title={props.dropTitle} hint={props.dropHint} />
      ) : (
        <div className="stack">
          <div className="panel">
            <div className="panel-title">Output</div>
            <div className="toggle-row">
              <span className="field-label">Format</span>
              <FormatPicker value={format} onChange={setFormat} formats={props.formats} />
            </div>
            <div style={{ marginTop: 14 }}>
              <DestinationBar />
            </div>
          </div>

          <div className="panel">
            <div className="panel-title">
              {count} file{count > 1 ? "s" : ""}
            </div>
            <FileList files={files} onRemove={remove} />
            <div style={{ marginTop: 14 }}>
              <DropZone accept={IMAGE_EXTS} onAdd={add} compact />
            </div>
          </div>
        </div>
      )}

      {count > 0 && (
        <ActionBar
          progress={progress}
          summary={
            <>
              <b>{count}</b> file{count > 1 ? "s" : ""} ready
            </>
          }
        >
          {anyDone && !running && (
            <Button variant="secondary" onClick={reveal}>
              <Icon d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" size={15} />
              Show in Finder
            </Button>
          )}
          <Button variant="ghost" onClick={clear} disabled={running}>
            Clear
          </Button>
          <Button variant="primary" onClick={run} disabled={running}>
            {running ? (
              <>
                <span className="spinner-btn" />
                Working…
              </>
            ) : (
              props.label(format)
            )}
          </Button>
        </ActionBar>
      )}
    </ToolShell>
  );
}
