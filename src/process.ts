import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import type { OutputFormat } from "./ipc";
import { baseName, dirName, outPath } from "./files";

export const IMAGE_EXTS = ["heic", "heif", "jpg", "jpeg", "png", "svg", "svgz"];
export const RASTER_EXTS = ["jpg", "jpeg", "png", "heic", "heif", "svg", "svgz"];

export function extFor(format: OutputFormat): string {
  switch (format) {
    case "jpeg":
      return "jpg";
    case "tiff":
      return "tiff";
    default:
      return format;
  }
}

export async function chooseDir(): Promise<string | null> {
  const dir = await open({ directory: true, multiple: false });
  return typeof dir === "string" ? dir : null;
}

/** Resolve an output path next to the source (dir = null) or in a chosen folder,
 *  never clobbering the source file itself. */
export function resolveOut(sourcePath: string, dir: string | null, suffix: string, ext: string): string {
  const base = baseName(sourcePath);
  const outDir = dir ?? dirName(sourcePath);
  const out = outPath(outDir, base, suffix, ext);
  if (out === sourcePath) return outPath(outDir, base, suffix ? `${suffix}-1` : "1", ext);
  return out;
}

/** A sensible concurrency for on-device batch work. */
export function poolSize(): number {
  const n = (navigator as Navigator & { hardwareConcurrency?: number }).hardwareConcurrency || 4;
  return Math.max(2, Math.min(6, n - 1));
}

/** Run `fn` over items with bounded concurrency, preserving result order. */
export async function runPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) break;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Reveal a produced output file in Finder (opens its folder with the file selected). */
export async function revealOutputs(_dir: string | null, samplePath: string): Promise<void> {
  try {
    await revealItemInDir(samplePath);
  } catch {
    /* best effort */
  }
}
