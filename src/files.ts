import type { ImageInfo, ProcessResult } from "./ipc";

export type FileStatus = "idle" | "working" | "done" | "error";

export interface PickedFile {
  id: string;
  path: string;
  name: string;
  ext: string;
  preview: string | null;
  info: ImageInfo | null;
  status: FileStatus;
  result: ProcessResult | null;
  error: string | null;
  note: string | null;
}

let counter = 0;
export function nextId(): string {
  return `f${++counter}`;
}

export function extOf(path: string): string {
  const m = path.match(/\.([^.\\/]+)$/);
  return m ? m[1].toLowerCase() : "";
}

export function baseName(path: string): string {
  const file = path.split(/[\\/]/).pop() ?? path;
  return file.replace(/\.[^.]+$/, "");
}

export function dirName(path: string): string {
  const i = path.lastIndexOf("/");
  return i >= 0 ? path.slice(0, i) : "";
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function joinPath(dir: string, name: string): string {
  return dir.endsWith("/") ? `${dir}${name}` : `${dir}/${name}`;
}

export function outPath(dir: string, base: string, suffix: string, ext: string): string {
  const name = suffix ? `${base}-${suffix}.${ext}` : `${base}.${ext}`;
  return joinPath(dir, name);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function makePicked(path: string): PickedFile {
  return {
    id: nextId(),
    path,
    name: fileName(path),
    ext: extOf(path),
    preview: null,
    info: null,
    status: "idle",
    result: null,
    error: null,
    note: null,
  };
}
