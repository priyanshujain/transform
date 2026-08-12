import { useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { FileList } from "../../components/FileList";
import { FormatPicker } from "../../components/FormatPicker";
import { DestinationBar } from "../../components/DestinationBar";
import { ActionBar } from "../../components/ActionBar";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { usePhotoFiles } from "../../usePhotoFiles";
import { compressToSize, resizeImage, type OutputFormat } from "../../ipc";
import { extFor, IMAGE_EXTS, poolSize, resolveOut, revealOutputs, runPool } from "../../process";
import { useOutputDir } from "../../store/useOutputDir";
import { formatBytes } from "../../files";
import { toast } from "../../store/useToast";

type Mode = "dimensions" | "filesize";

export function Resize() {
  const { files, add, remove, clear, update, setFiles } = usePhotoFiles();
  const [mode, setMode] = useState<Mode>("dimensions");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [keepAspect, setKeepAspect] = useState(true);
  const [targetKb, setTargetKb] = useState("200");
  const [format, setFormat] = useState<OutputFormat>("jpeg");
  const [quality, setQuality] = useState(85);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const dir = useOutputDir((s) => s.dir);

  const running = progress !== null;
  const w = parseInt(width, 10);
  const h = parseInt(height, 10);
  const kb = parseInt(targetKb, 10);
  const dimsValid = (Number.isFinite(w) && w > 0) || (Number.isFinite(h) && h > 0);
  const sizeValid = Number.isFinite(kb) && kb > 0;
  const canRun = files.length > 0 && (mode === "dimensions" ? dimsValid : sizeValid);
  const anyDone = files.some((f) => f.status === "done");

  async function run() {
    if (!canRun || running) return;
    const targets = [...files];
    setFiles((cur) => cur.map((f) => ({ ...f, status: "working", error: null, note: null })));
    setProgress({ done: 0, total: targets.length });
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));

    let done = 0;
    let ok = 0;
    await runPool(targets, poolSize(), async (f) => {
      try {
        if (mode === "dimensions") {
          const tw = Number.isFinite(w) && w > 0 ? w : undefined;
          const th = Number.isFinite(h) && h > 0 ? h : undefined;
          const suffix = tw && th ? `${tw}x${th}` : tw ? `${tw}w` : `${th}h`;
          const out = resolveOut(f.path, dir, suffix, extFor(format));
          const result = await resizeImage(f.path, { width: tw, height: th, keepAspect, format, quality, out });
          update(f.id, { status: "done", result, error: null, note: null });
        } else {
          const out = resolveOut(f.path, dir, "compressed", extFor(format));
          const result = await compressToSize(f.path, { targetBytes: kb * 1024, format, out });
          const note = result.under_target
            ? `q${result.quality}`
            : `smallest possible, ${formatBytes(result.bytes)}`;
          update(f.id, { status: "done", result, error: null, note });
        }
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

  const count = files.length;
  const showQuality = format === "jpeg" && mode === "dimensions";

  return (
    <ToolShell id="resize" lede="Resize to exact dimensions, or compress down to a target file size.">
      {count === 0 ? (
        <DropZone
          accept={IMAGE_EXTS}
          onAdd={add}
          title="Drop images to resize or compress"
          hint="HEIC, SVG, PNG or JPEG, or click to browse"
        />
      ) : (
        <div className="stack">
          <div className="panel">
            <div className="panel-title">Mode</div>
            <div className="segmented" style={{ marginBottom: 18 }}>
              <button data-on={mode === "dimensions"} onClick={() => setMode("dimensions")}>
                Dimensions
              </button>
              <button data-on={mode === "filesize"} onClick={() => setMode("filesize")}>
                Target file size
              </button>
            </div>

            {mode === "dimensions" ? (
              <>
                <div className="field-grid">
                  <div className="field">
                    <label className="field-label">Width</label>
                    <div className="input-suffix">
                      <input
                        className="input"
                        inputMode="numeric"
                        placeholder="auto"
                        value={width}
                        onChange={(e) => setWidth(e.target.value.replace(/[^0-9]/g, ""))}
                      />
                      <span>px</span>
                    </div>
                  </div>
                  <div className="field">
                    <label className="field-label">Height</label>
                    <div className="input-suffix">
                      <input
                        className="input"
                        inputMode="numeric"
                        placeholder="auto"
                        value={height}
                        onChange={(e) => setHeight(e.target.value.replace(/[^0-9]/g, ""))}
                      />
                      <span>px</span>
                    </div>
                  </div>
                </div>
                <div className="toggle-row" style={{ marginTop: 18 }}>
                  <div className="setting-label">
                    <span style={{ fontWeight: 550 }}>Keep aspect ratio</span>
                    <span className="setting-hint">Fit within the box without distortion.</span>
                  </div>
                  <button
                    className="switch"
                    data-on={keepAspect}
                    onClick={() => setKeepAspect((v) => !v)}
                    aria-label="Keep aspect ratio"
                  />
                </div>
                <p className="hint-line" style={{ marginTop: 14 }}>
                  Leave one field empty to scale proportionally.
                </p>
              </>
            ) : (
              <div className="field" style={{ maxWidth: 220 }}>
                <label className="field-label">Target size</label>
                <div className="input-suffix">
                  <input
                    className="input"
                    inputMode="numeric"
                    value={targetKb}
                    onChange={(e) => setTargetKb(e.target.value.replace(/[^0-9]/g, ""))}
                  />
                  <span>KB</span>
                </div>
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-title">Output</div>
            <div className="toggle-row">
              <span className="field-label">Format</span>
              <FormatPicker value={format} onChange={setFormat} />
            </div>
            {showQuality && (
              <div style={{ marginTop: 18 }}>
                <div className="toggle-row" style={{ marginBottom: 8 }}>
                  <span className="field-label">JPEG quality</span>
                  <span className="field-label" style={{ color: "var(--ink)" }}>
                    {quality}
                  </span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(parseInt(e.target.value, 10))}
                  style={{ width: "100%", accentColor: "var(--accent)" }}
                />
              </div>
            )}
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
          <Button variant="primary" onClick={run} disabled={running || !canRun}>
            {running ? (
              <>
                <span className="spinner-btn" />
                Working…
              </>
            ) : mode === "filesize" ? (
              "Compress"
            ) : (
              "Resize"
            )}
          </Button>
        </ActionBar>
      )}
    </ToolShell>
  );
}
