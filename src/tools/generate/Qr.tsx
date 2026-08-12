import { useEffect, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { ToolShell } from "../../components/ToolShell";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { generateQr, qrPreview, type QrLevel, type QrPreview } from "../../ipc";
import { revealOutputs } from "../../process";
import { toast } from "../../store/useToast";

const PREVIEW_SCALE = 8;
const QUIET = 4;

const LEVELS: { id: QrLevel; label: string }[] = [
  { id: "L", label: "Low" },
  { id: "M", label: "Medium" },
  { id: "Q", label: "Quartile" },
  { id: "H", label: "High" },
];

const SIZES: { id: number; label: string }[] = [
  { id: 6, label: "Small" },
  { id: 10, label: "Medium" },
  { id: 20, label: "Large" },
];

export function Qr() {
  const [data, setData] = useState("");
  const [ec, setEc] = useState<QrLevel>("M");
  const [scale, setScale] = useState(10);
  const [preview, setPreview] = useState<QrPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const text = data.trim();

  useEffect(() => {
    if (!text) {
      setPreview(null);
      setError(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      qrPreview(text, ec, PREVIEW_SCALE)
        .then((p) => !cancelled && (setPreview(p), setError(null)))
        .catch((e) => !cancelled && (setPreview(null), setError(String(e))));
    }, 160);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [text, ec]);

  const exportPx = preview ? (preview.modules + QUIET * 2) * scale : 0;

  async function exportPng() {
    if (!text || saving) return;
    const out = await save({
      defaultPath: "qr-code.png",
      filters: [{ name: "PNG image", extensions: ["png"] }],
    });
    if (!out) return;
    setSaving(true);
    try {
      await generateQr(text, ec, scale, out);
      toast.success("Saved QR code.");
      revealOutputs(null, out);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ToolShell id="qr" lede="Encode a link, text, or any data as a crisp QR image.">
      <div className="qr-layout">
        <div className="panel">
          <div className="panel-title">Content</div>
          <textarea
            className="input qr-text"
            value={data}
            onChange={(e) => setData(e.target.value)}
            placeholder="https://example.com"
            spellCheck={false}
          />

          <div className="qr-field">
            <span className="field-label">Error correction</span>
            <div className="segmented">
              {LEVELS.map((l) => (
                <button key={l.id} data-on={ec === l.id} onClick={() => setEc(l.id)} title={`${l.label} redundancy`}>
                  {l.id}
                </button>
              ))}
            </div>
          </div>

          <div className="qr-field">
            <span className="field-label">Size</span>
            <div className="segmented">
              {SIZES.map((s) => (
                <button key={s.id} data-on={scale === s.id} onClick={() => setScale(s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="panel qr-preview-panel">
          <div className="qr-stage">
            {preview ? (
              <img className="qr-img" src={preview.url} alt="QR code preview" />
            ) : (
              <div className="qr-empty">
                <Icon d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3M20 14v6h-6" size={30} strokeWidth={1.4} />
                <span>{error ? "Too much data for one QR" : "Your QR code shows up here"}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="action-bar">
        <span className="bar-summary">
          {preview ? (
            <>
              PNG · <b>{exportPx}</b> × {exportPx} px
            </>
          ) : (
            "Enter content to generate"
          )}
        </span>
        <div className="bar-actions">
          <Button variant="primary" onClick={exportPng} disabled={!preview || saving}>
            {saving ? (
              <>
                <span className="spinner-btn" />
                Saving…
              </>
            ) : (
              "Export PNG"
            )}
          </Button>
        </div>
      </div>
    </ToolShell>
  );
}
