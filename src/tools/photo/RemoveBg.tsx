import { useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { FileList } from "../../components/FileList";
import { DestinationBar } from "../../components/DestinationBar";
import { ActionBar } from "../../components/ActionBar";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { usePhotoFiles } from "../../usePhotoFiles";
import { convertFileSrc, removeBackground } from "../../ipc";
import { IMAGE_EXTS, poolSize, resolveOut, revealOutputs, runPool } from "../../process";
import { useOutputDir } from "../../store/useOutputDir";
import { toast } from "../../store/useToast";

type Background = "transparent" | "white";

const BACKGROUNDS: { id: Background; label: string }[] = [
  { id: "transparent", label: "Transparent" },
  { id: "white", label: "White" },
];

export function RemoveBg() {
  const { files, add, remove, clear, update, setFiles } = usePhotoFiles();
  const [background, setBackground] = useState<Background>("transparent");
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
      const out = resolveOut(f.path, dir, "cutout", "png");
      try {
        const result = await removeBackground(f.path, out, background);
        update(f.id, {
          status: "done",
          result,
          error: null,
          preview: `${convertFileSrc(out)}?t=${Date.now()}`,
        });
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
    if (ok) toast.success(`Saved ${ok} cutout${ok > 1 ? "s" : ""}.`);
    if (ok < targets.length) {
      toast.error(`${targets.length - ok} image(s) had no subject to cut out.`);
    }
  }

  function reveal() {
    const sample = files.find((f) => f.result)?.result?.path ?? files[0]?.path;
    if (sample) revealOutputs(dir, sample);
  }

  return (
    <ToolShell id="remove-bg" lede="Cut the subject out of a photo and save a transparent PNG, fully on device.">
      {count === 0 ? (
        <DropZone
          accept={IMAGE_EXTS}
          onAdd={add}
          title="Drop photos to remove the background"
          hint="HEIC, PNG or JPEG, or click to browse"
        />
      ) : (
        <div className="stack">
          <div className="panel">
            <div className="panel-title">Output</div>
            <div className="toggle-row">
              <span className="field-label">Background</span>
              <div className="segmented">
                {BACKGROUNDS.map((b) => (
                  <button key={b.id} data-on={background === b.id} onClick={() => setBackground(b.id)}>
                    {b.label}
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
                Removing…
              </>
            ) : (
              "Remove Background"
            )}
          </Button>
        </ActionBar>
      )}
    </ToolShell>
  );
}
