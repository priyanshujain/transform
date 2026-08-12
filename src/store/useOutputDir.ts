import { create } from "zustand";

const KEY = "transform-output-dir";

function load(): string | null {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

interface OutputDirState {
  /** null means "save next to each source file". */
  dir: string | null;
  setDir: (dir: string | null) => void;
}

export const useOutputDir = create<OutputDirState>((set) => ({
  dir: load(),
  setDir: (dir) => {
    try {
      if (dir) localStorage.setItem(KEY, dir);
      else localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    set({ dir });
  },
}));
