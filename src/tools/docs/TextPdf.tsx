import { useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { Button } from "../../components/Button";
import { readFileBytes, textToPdf } from "../../ipc";
import { revealOutputs } from "../../process";
import { toast } from "../../store/useToast";

const ACCEPT = ["txt", "md", "log", "csv", "json"];

export function TextPdf() {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadFile(paths: string[]) {
    const p = paths[0];
    if (!p) return;
    try {
      const b64 = await readFileBytes(p);
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      setText(new TextDecoder().decode(bytes));
    } catch (e) {
      toast.error(String(e));
    }
  }

  async function exportPdf() {
    if (!text.trim() || saving) return;
    const out = await save({
      defaultPath: "document.pdf",
      filters: [{ name: "PDF document", extensions: ["pdf"] }],
    });
    if (!out) return;
    setSaving(true);
    const minVisible = new Promise<void>((r) => setTimeout(r, 450));
    try {
      const r = await textToPdf(text, out);
      await minVisible;
      toast.success(`Created a ${r.pages}-page PDF.`);
      revealOutputs(null, out);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSaving(false);
    }
  }

  const lines = text ? text.split("\n").length : 0;

  return (
    <ToolShell id="text-pdf" lede="Paste or load plain text, then lay it out into a paged PDF.">
      <div className="panel">
        <div className="panel-title">Text</div>
        <textarea
          className="input doc-textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type or paste your text here, or drop a .txt file below."
          spellCheck={false}
        />
        <div style={{ marginTop: 14 }}>
          <DropZone accept={ACCEPT} onAdd={loadFile} multiple={false} compact />
        </div>
      </div>

      <div className="action-bar">
        <span className="bar-summary">
          {text.trim() ? (
            <>
              <b>{lines}</b> line{lines > 1 ? "s" : ""} · {text.length} chars
            </>
          ) : (
            "Nothing to convert yet"
          )}
        </span>
        <div className="bar-actions">
          <Button variant="ghost" onClick={() => setText("")} disabled={saving || !text}>
            Clear
          </Button>
          <Button variant="primary" onClick={exportPdf} disabled={saving || !text.trim()}>
            {saving ? (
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
    </ToolShell>
  );
}
