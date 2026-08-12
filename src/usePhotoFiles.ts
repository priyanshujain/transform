import { useCallback, useState } from "react";
import { convertFileSrc, prepareImage } from "./ipc";
import { makePicked, type FileStatus, type PickedFile } from "./files";
import { poolSize, runPool } from "./process";

export function usePhotoFiles() {
  const [files, setFiles] = useState<PickedFile[]>([]);

  const update = useCallback((id: string, patch: Partial<PickedFile>) => {
    setFiles((cur) => cur.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }, []);

  const loadMeta = useCallback(
    async (f: PickedFile) => {
      try {
        const p = await prepareImage(f.path, 600);
        update(f.id, {
          info: { width: p.width, height: p.height, format: p.format, bytes: p.bytes },
          preview: p.preview ?? convertFileSrc(f.path),
        });
      } catch (e) {
        update(f.id, { status: "error", error: String(e) });
      }
    },
    [update],
  );

  const add = useCallback(
    (paths: string[]) => {
      setFiles((cur) => {
        const have = new Set(cur.map((f) => f.path));
        const fresh = paths.filter((p) => !have.has(p)).map(makePicked);
        if (fresh.length) {
          // Load metadata/previews with bounded concurrency so a big drop doesn't
          // kick off dozens of simultaneous decodes.
          void runPool(fresh, poolSize(), loadMeta);
        }
        return [...cur, ...fresh];
      });
    },
    [loadMeta],
  );

  const remove = useCallback((id: string) => {
    setFiles((cur) => cur.filter((f) => f.id !== id));
  }, []);

  const clear = useCallback(() => setFiles([]), []);

  const setStatus = useCallback(
    (id: string, status: FileStatus) => update(id, { status }),
    [update],
  );

  return { files, setFiles, add, remove, clear, update, setStatus };
}
