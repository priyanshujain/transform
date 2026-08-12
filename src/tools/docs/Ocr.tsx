import { useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { FileList } from "../../components/FileList";
import { DestinationBar } from "../../components/DestinationBar";
import { ActionBar } from "../../components/ActionBar";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { usePhotoFiles } from "../../usePhotoFiles";
import { recognizeText, writeTextFile } from "../../ipc";
import { IMAGE_EXTS, poolSize, resolveOut, revealOutputs, runPool } from "../../process";
import { fileName } from "../../files";
import { useOutputDir } from "../../store/useOutputDir";
import { toast } from "../../store/useToast";

export function Ocr() {
  const { files, add, remove, clear, update, setFiles } = usePhotoFiles();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [lastOut, setLastOut] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const dir = useOutputDir((s) => s.dir);

  const running = progress !== null;
  const count = files.length;

  async function run() {
    if (!count || running) return;
    const targets = [...files];
    setFiles((cur) => cur.map((f) => ({ ...f, status: "working", error: null, note: null })));
    setProgress({ done: 0, total: targets.length });
    setText(null);
    setCopied(false);
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));

    let done = 0;
    let ok = 0;
    let sample: string | null = null;
    let firstText = "";

    await runPool(targets, poolSize(), async (f, index) => {
      const out = resolveOut(f.path, dir, "", "txt");
      try {
        const recognized = await recognizeText(f.path);
        await writeTextFile(recognized, out);
        if (index === 0) firstText = recognized;
        sample = out;
        update(f.id, { status: "done", note: fileName(out), error: null });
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
    setLastOut(sample);
    if (targets.length === 1 && ok === 1) setText(firstText);
    if (ok) toast.success(`Saved ${ok} text file${ok > 1 ? "s" : ""}.`);
    if (ok < targets.length) toast.error(`${targets.length - ok} image(s) couldn't be read.`);
  }

  async function copy() {
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy to the clipboard.");
    }
  }

  return (
    <ToolShell id="ocr" lede="Read the text out of screenshots and photos into plain .txt files, fully on device.">
      {count === 0 ? (
        <DropZone
          accept={IMAGE_EXTS}
          onAdd={add}
          title="Drop images to read their text"
          hint="HEIC, PNG or JPEG, or click to browse"
        />
      ) : (
        <div className="stack">
          <div className="panel">
            <div className="panel-title">Output</div>
            <DestinationBar />
            <p className="hint-line" style={{ marginTop: 12 }}>
              Writes one .txt next to each image. Drop a single image to copy its text here.
            </p>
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

          {text !== null && (
            <div className="panel">
              <div className="ocr-result-head">
                <div className="panel-title" style={{ marginBottom: 0 }}>
                  Recognized text
                </div>
                <button className="link-btn" onClick={copy} disabled={!text}>
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              {text ? (
                <pre className="ocr-text">{text}</pre>
              ) : (
                <p className="hint-line" style={{ marginTop: 12 }}>
                  No text was found in this image.
                </p>
              )}
            </div>
          )}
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
          {lastOut && !running && (
            <Button variant="secondary" onClick={() => revealOutputs(dir, lastOut)}>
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
                Reading…
              </>
            ) : (
              "Read Text"
            )}
          </Button>
        </ActionBar>
      )}
    </ToolShell>
  );
}
