export type ToolId =
  | "convert"
  | "grayscale"
  | "resize"
  | "crop"
  | "remove-bg"
  | "ocr"
  | "combine-pdf"
  | "image-pdf"
  | "pdf-image"
  | "text-pdf"
  | "pdf-text"
  | "redact"
  | "merge-sheets"
  | "sheet-convert"
  | "qr";
export type Category = "photo" | "docs";

export interface ToolMeta {
  id: ToolId;
  title: string;
  tagline: string;
  category: Category;
  accent: string;
  icon: string;
}

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "photo", label: "Photo" },
  { id: "docs", label: "Documents" },
];

export const TOOLS: ToolMeta[] = [
  {
    id: "convert",
    title: "Convert",
    tagline: "HEIC, SVG, PNG & JPEG into clean PNG or JPEG.",
    category: "photo",
    accent: "var(--facet-blue)",
    icon: "M21 8a9 9 0 0 0-15-3L3 8m0-5v5h5M3 16a9 9 0 0 0 15 3l3-3m0 5v-5h-5",
  },
  {
    id: "grayscale",
    title: "Black & White",
    tagline: "Elegant luma grayscale in one click.",
    category: "photo",
    accent: "var(--facet-violet)",
    icon: "M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM12 3v18",
  },
  {
    id: "resize",
    title: "Resize & Compress",
    tagline: "Hit exact dimensions or a target file size.",
    category: "photo",
    accent: "var(--facet-teal)",
    icon: "M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7",
  },
  {
    id: "crop",
    title: "Crop & Passport",
    tagline: "Aspect-locked crop with 300-DPI ID presets.",
    category: "photo",
    accent: "var(--facet-coral)",
    icon: "M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14",
  },
  {
    id: "remove-bg",
    title: "Remove Background",
    tagline: "Cut out the subject, save a transparent PNG.",
    category: "photo",
    accent: "var(--facet-violet)",
    icon: "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12",
  },
  {
    id: "combine-pdf",
    title: "Combine PDFs",
    tagline: "Drag to reorder, merge into one document.",
    category: "docs",
    accent: "var(--facet-blue)",
    icon: "M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  },
  {
    id: "image-pdf",
    title: "Images to PDF",
    tagline: "Turn photos into a clean multi-page PDF.",
    category: "docs",
    accent: "var(--facet-violet)",
    icon: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6zM14 3v6h6M8 18l3-3 2 2 2-3 3 4z",
  },
  {
    id: "pdf-image",
    title: "PDF to Images",
    tagline: "Export every page as a PNG or JPEG.",
    category: "docs",
    accent: "var(--facet-teal)",
    icon: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6zM14 3v6h6M8 17l2.5-3 2 2.5L15 13l3 4z",
  },
  {
    id: "text-pdf",
    title: "Text to PDF",
    tagline: "Lay out plain text into a paged PDF.",
    category: "docs",
    accent: "var(--facet-coral)",
    icon: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6zM14 3v6h6M8 13h8M8 17h6M8 9h2",
  },
  {
    id: "pdf-text",
    title: "PDF to Text",
    tagline: "Pull selectable text out of any PDF.",
    category: "docs",
    accent: "var(--facet-blue)",
    icon: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6zM14 3v6h6M9 13h6M9 17h4",
  },
  {
    id: "ocr",
    title: "Image to Text",
    tagline: "Pull the words out of any screenshot or photo.",
    category: "docs",
    accent: "var(--facet-teal)",
    icon: "M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2M17 21h2a2 2 0 0 0 2-2v-2M8 9h8M8 13h5",
  },
  {
    id: "redact",
    title: "Redact PDF",
    tagline: "Black out text, flattened so it is truly gone.",
    category: "docs",
    accent: "var(--facet-violet)",
    icon: "M4 6h16M4 18h16M4 12h6M13 10h7v4h-7z",
  },
  {
    id: "merge-sheets",
    title: "Combine Sheets",
    tagline: "Stack CSV or Excel files into one.",
    category: "docs",
    accent: "var(--facet-teal)",
    icon: "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 9h18M3 15h18M9 3v18",
  },
  {
    id: "sheet-convert",
    title: "Convert Sheets",
    tagline: "CSV to Excel, or Excel to CSV.",
    category: "docs",
    accent: "var(--facet-coral)",
    icon: "M4 7h11M4 7l3-3M4 7l3 3M20 17H9M20 17l-3-3M20 17l-3 3",
  },
  {
    id: "qr",
    title: "QR Code",
    tagline: "Encode any link or text as a sharp QR image.",
    category: "docs",
    accent: "var(--facet-teal)",
    icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3M20 14v6h-6",
  },
];

export function toolById(id: ToolId): ToolMeta {
  return TOOLS.find((t) => t.id === id)!;
}
