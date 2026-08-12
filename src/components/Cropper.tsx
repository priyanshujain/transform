import { useEffect, useRef, useState } from "react";

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Rect {
  fx: number;
  fy: number;
  fw: number;
  fh: number;
}

interface CropperProps {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  /** Natural-pixel aspect ratio (w/h). null = freeform. */
  aspect: number | null;
  onChange: (rect: CropRect) => void;
}

const MIN = 0.06;
const HANDLES = ["nw", "ne", "sw", "se"] as const;
type Handle = (typeof HANDLES)[number];

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

function initRect(fAspect: number | null): Rect {
  if (fAspect == null) {
    return { fx: 0.1, fy: 0.1, fw: 0.8, fh: 0.8 };
  }
  let fw = 0.9;
  let fh = fw / fAspect;
  if (fh > 0.9) {
    fh = 0.9;
    fw = fh * fAspect;
  }
  return { fx: (1 - fw) / 2, fy: (1 - fh) / 2, fw, fh };
}

export function Cropper({ src, naturalWidth, naturalHeight, aspect, onChange }: CropperProps) {
  const fAspect = aspect == null ? null : (aspect * naturalHeight) / naturalWidth;
  const ref = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<Rect>(() => initRect(fAspect));
  const drag = useRef<{
    mode: "move" | Handle;
    startX: number;
    startY: number;
    start: Rect;
    box: DOMRect;
  } | null>(null);

  useEffect(() => {
    setRect(initRect(fAspect));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect, naturalWidth, naturalHeight]);

  useEffect(() => {
    onChange({
      x: Math.round(rect.fx * naturalWidth),
      y: Math.round(rect.fy * naturalHeight),
      width: Math.max(1, Math.round(rect.fw * naturalWidth)),
      height: Math.max(1, Math.round(rect.fh * naturalHeight)),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rect, naturalWidth, naturalHeight]);

  function onPointerDown(mode: "move" | Handle, e: React.PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, startX: e.clientX, startY: e.clientY, start: rect, box };
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / d.box.width;
    const dy = (e.clientY - d.startY) / d.box.height;

    if (d.mode === "move") {
      const fx = clamp(d.start.fx + dx, 0, 1 - d.start.fw);
      const fy = clamp(d.start.fy + dy, 0, 1 - d.start.fh);
      setRect({ ...d.start, fx, fy });
      return;
    }

    const handle = d.mode;
    const dirX = handle === "ne" || handle === "se" ? 1 : -1;
    const dirY = handle === "sw" || handle === "se" ? 1 : -1;
    const ax = dirX > 0 ? d.start.fx : d.start.fx + d.start.fw;
    const ay = dirY > 0 ? d.start.fy : d.start.fy + d.start.fh;

    const px = clamp(d.start.fx + (dirX > 0 ? 0 : d.start.fw) + dx, 0, 1);
    const py = clamp(d.start.fy + (dirY > 0 ? 0 : d.start.fh) + dy, 0, 1);

    let fw = dirX > 0 ? px - ax : ax - px;
    let fh = dirY > 0 ? py - ay : ay - py;
    const maxFw = dirX > 0 ? 1 - ax : ax;
    const maxFh = dirY > 0 ? 1 - ay : ay;

    if (fAspect != null) {
      fw = Math.max(fw, fh * fAspect);
      fw = Math.min(fw, maxFw, maxFh * fAspect);
      fw = Math.max(fw, MIN);
      fh = fw / fAspect;
    } else {
      fw = clamp(fw, MIN, maxFw);
      fh = clamp(fh, MIN, maxFh);
    }

    const fx = dirX > 0 ? ax : ax - fw;
    const fy = dirY > 0 ? ay : ay - fh;
    setRect({ fx, fy, fw, fh });
  }

  function endDrag(e: React.PointerEvent) {
    if (drag.current) {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
      drag.current = null;
    }
  }

  const pct = (v: number) => `${v * 100}%`;

  return (
    <div className="cropper" ref={ref} onPointerMove={onPointerMove} onPointerUp={endDrag}>
      <img src={src} draggable={false} alt="" />
      <div
        className="crop-box"
        style={{ left: pct(rect.fx), top: pct(rect.fy), width: pct(rect.fw), height: pct(rect.fh) }}
        onPointerDown={(e) => onPointerDown("move", e)}
      >
        <span className="crop-thirds" />
        {HANDLES.map((h) => (
          <span
            key={h}
            className={`crop-handle crop-${h}`}
            onPointerDown={(e) => onPointerDown(h, e)}
          />
        ))}
      </div>
    </div>
  );
}
