import { create } from "zustand";
import type { ToolId } from "../tools";

type View = "home" | ToolId;

interface NavState {
  view: View;
  settingsOpen: boolean;
  go: (view: View) => void;
  home: () => void;
  openSettings: () => void;
  closeSettings: () => void;
}

export const useNav = create<NavState>((set) => ({
  view: "home",
  settingsOpen: false,
  go: (view) => set({ view }),
  home: () => set({ view: "home" }),
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
}));
