# Transform

A fast, fully-local office utility for macOS — the everyday photo and PDF tools you
actually need, with no subscription and no cloud. Everything runs on-device.

- **Photo** — resize / compress to a target file size, crop with passport & visa presets
  (300 DPI), black & white, and convert (HEIC / JPEG / PNG / SVG → JPEG / PNG).
- **Docs** — combine PDFs with drag-to-reorder.

Built with Tauri 2 (Rust) + React 19 + TypeScript + Vite.

## Develop

```sh
pnpm install
pnpm tauri dev
```

## Build

```sh
pnpm build            # tsc + vite
pnpm tauri build --bundles dmg
```
