/** Passport / visa photo presets. Pixel dimensions are computed for 300 DPI output. */
export interface PhotoPreset {
  id: string;
  label: string;
  region: string;
  widthPx: number;
  heightPx: number;
  note: string;
}

export const DPI = 300;

const mm = (millimeters: number) => Math.round((millimeters / 25.4) * DPI);

export const PHOTO_PRESETS: PhotoPreset[] = [
  {
    id: "us",
    label: "US Passport / Visa",
    region: "United States",
    widthPx: 600,
    heightPx: 600,
    note: '2 × 2 in (51 × 51 mm)',
  },
  {
    id: "india",
    label: "India Passport / Visa",
    region: "India",
    widthPx: 630,
    heightPx: 810,
    note: '51 × 51 mm photo, 2 × 2.5 in print',
  },
  {
    id: "schengen",
    label: "Schengen / EU Visa",
    region: "European Union",
    widthPx: mm(35),
    heightPx: mm(45),
    note: '35 × 45 mm',
  },
  {
    id: "uk",
    label: "UK Passport / Visa",
    region: "United Kingdom",
    widthPx: mm(35),
    heightPx: mm(45),
    note: '35 × 45 mm',
  },
];

export type CustomUnit = "mm" | "in";

export function customPreset(width: number, height: number, unit: CustomUnit): { widthPx: number; heightPx: number } {
  const toPx = (v: number) => (unit === "mm" ? Math.round((v / 25.4) * DPI) : Math.round(v * DPI));
  return { widthPx: toPx(width), heightPx: toPx(height) };
}
