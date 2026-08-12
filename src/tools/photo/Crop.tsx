import { useEffect, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { ToolShell } from "../../components/ToolShell";
import { DropZone } from "../../components/DropZone";
import { Cropper, type CropRect } from "../../components/Cropper";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import {
  convertFileSrc,
  cropImage,
  imageInfo,
  makePreview,
  type ImageInfo,
} from "../../ipc";
import { IMAGE_EXTS, revealOutputs } from "../../process";
import { baseName, dirName, extOf, joinPath } from "../../files";
import { customPreset, DPI, PHOTO_PRESETS, type CustomUnit } from "../../presets";
import { toast } from "../../store/useToast";

const HEIC = new Set(["heic", "heif"]);

interface ActivePreset {
  aspect: number | null;
  outW?: number;
  outH?: number;
  dpi?: number;
  suffix: string;
}

export function Crop() {
  const [path, setPath] = useState<string | null>(null);
  const [info, setInfo] = useState<ImageInfo | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<string>("us");
  const [customW, setCustomW] = useState("35");
  const [customH, setCustomH] = useState("45");
  const [unit, setUnit] = useState<CustomUnit>("mm");
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!path) return;
    setInfo(null);
    setPreview(null);
    imageInfo(path).then(setInfo).catch((e) => toast.error(String(e)));
    const ext = extOf(path);
    if (HEIC.has(ext)) {
      makePreview(path, 1600).then(setPreview).catch(() => {});
    } else {
      setPreview(convertFileSrc(path));
    }
  }, [path]);

  function onAdd(paths: string[]) {
    if (paths[0]) setPath(paths[0]);
  }

  function active(): ActivePreset {
    if (presetId === "freeform") return { aspect: null, suffix: "crop" };
    if (presetId === "custom") {
      const w = parseFloat(customW);
      const h = parseFloat(customH);
      if (!(w > 0) || !(h > 0)) return { aspect: null, suffix: "crop" };
      const { widthPx, heightPx } = customPreset(w, h, unit);
      return { aspect: widthPx / heightPx, outW: widthPx, outH: heightPx, dpi: DPI, suffix: "id" };
    }
    const p = PHOTO_PRESETS.find((x) => x.id === presetId)!;
    return { aspect: p.widthPx / p.heightPx, outW: p.widthPx, outH: p.heightPx, dpi: DPI, suffix: p.id };
  }

  async function exportCrop() {
    if (!path || !crop) return;
    const a = active();
    const defaultPath = joinPath(dirName(path), `${baseName(path)}-${a.suffix}.jpg`);
    const out = await save({
      defaultPath,
      filters: [{ name: "JPEG image", extensions: ["jpg", "jpeg"] }],
    });
    if (!out) return;
    setRunning(true);
    try {
      const result = await cropImage(path, {
        x: crop.x,
        y: crop.y,
        width: crop.width,
        height: crop.height,
        outWidth: a.outW,
        outHeight: a.outH,
        dpi: a.dpi,
        format: "jpeg",
        quality: 92,
        out,
      });
      const dpiNote = a.dpi ? ` at ${a.dpi} DPI` : "";
      toast.success(`Saved ${result.width}×${result.height}px${dpiNote}.`);
      revealOutputs(null, result.path);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setRunning(false);
    }
  }

  if (!path) {
    return (
      <ToolShell
        id="crop"
        lede="Crop with an aspect-locked frame and export passport and visa sizes at 300 DPI."
      >
        <DropZone
          accept={IMAGE_EXTS}
          onAdd={onAdd}
          multiple={false}
          title="Drop a photo to crop"
          hint="HEIC, PNG or JPEG, or click to browse"
        />
      </ToolShell>
    );
  }

  const a = active();

  return (
    <ToolShell
      id="crop"
      lede="Drag the corners to frame the crop. Presets lock the aspect ratio and export the exact pixel size at 300 DPI."
    >
      <div className="stack">
        <div className="panel">
          <div className="panel-title">Preset</div>
          <div className="choice-row">
            {PHOTO_PRESETS.map((p) => (
              <button
                key={p.id}
                className="chip"
                data-on={presetId === p.id}
                onClick={() => setPresetId(p.id)}
                title={p.note}
              >
                {p.label}
              </button>
            ))}
            <button className="chip" data-on={presetId === "custom"} onClick={() => setPresetId("custom")}>
              Custom
            </button>
            <button
              className="chip"
              data-on={presetId === "freeform"}
              onClick={() => setPresetId("freeform")}
            >
              Freeform
            </button>
          </div>

          {presetId === "custom" && (
            <div className="field-grid" style={{ marginTop: 16, maxWidth: 420 }}>
              <div className="field">
                <label className="field-label">Width</label>
                <input
                  className="input"
                  inputMode="decimal"
                  value={customW}
                  onChange={(e) => setCustomW(e.target.value.replace(/[^0-9.]/g, ""))}
                />
              </div>
              <div className="field">
                <label className="field-label">Height</label>
                <input
                  className="input"
                  inputMode="decimal"
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value.replace(/[^0-9.]/g, ""))}
                />
              </div>
              <div className="field">
                <label className="field-label">Unit</label>
                <div className="segmented">
                  <button data-on={unit === "mm"} onClick={() => setUnit("mm")}>
                    mm
                  </button>
                  <button data-on={unit === "in"} onClick={() => setUnit("in")}>
                    inch
                  </button>
                </div>
              </div>
            </div>
          )}

          {a.outW && a.outH && (
            <p className="hint-line" style={{ marginTop: 14 }}>
              Output: <b style={{ color: "var(--ink)" }}>{a.outW}×{a.outH}px</b> at {a.dpi} DPI
            </p>
          )}
        </div>

        <div className="panel cropper-panel" style={{ padding: 14 }}>
          {info && preview ? (
            <Cropper
              src={preview}
              naturalWidth={info.width}
              naturalHeight={info.height}
              aspect={a.aspect}
              onChange={setCrop}
            />
          ) : (
            <div className="cropper-loading">
              <span className="spinner" /> Loading photo…
            </div>
          )}
        </div>
      </div>

      <div className="action-bar">
        <span className="bar-summary">
          {crop ? (
            <>
              Crop <b>{crop.width}×{crop.height}px</b>
            </>
          ) : (
            "Adjust the frame"
          )}
        </span>
        <div className="bar-actions">
          <Button variant="ghost" onClick={() => setPath(null)} disabled={running}>
            <Icon d="M18 6 6 18M6 6l12 12" size={15} />
            Change
          </Button>
          <Button variant="primary" onClick={exportCrop} disabled={running || !crop}>
            {running ? (
              <>
                <span className="spinner-btn" />
                Saving…
              </>
            ) : (
              "Export"
            )}
          </Button>
        </div>
      </div>
    </ToolShell>
  );
}
