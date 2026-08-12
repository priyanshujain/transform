import { invoke, convertFileSrc } from "@tauri-apps/api/core";

export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export { convertFileSrc };

export type OutputFormat = "jpeg" | "png" | "webp" | "tiff" | "bmp" | "gif";

export interface ImageInfo {
  width: number;
  height: number;
  format: string;
  bytes: number;
}

export interface ProcessResult {
  path: string;
  width: number;
  height: number;
  bytes: number;
}

export interface CompressResult extends ProcessResult {
  quality: number;
  under_target: boolean;
}

export interface PdfResult {
  path: string;
  pages: number;
}

export interface Prepared {
  width: number;
  height: number;
  bytes: number;
  format: string;
  /** base64 PNG data URL for HEIC; null for formats the webview renders directly. */
  preview: string | null;
}

export function imageInfo(path: string): Promise<ImageInfo> {
  return invoke<ImageInfo>("image_info", { path });
}

/** One call that returns dimensions, size, and (for HEIC) a preview. */
export function prepareImage(path: string, maxDim = 600): Promise<Prepared> {
  return invoke<Prepared>("prepare_image", { path, maxDim });
}

/** Returns a base64 PNG data URL, used for HEIC (webview can't render it natively). */
export function makePreview(path: string, maxDim = 1400): Promise<string> {
  return invoke<string>("make_preview", { path, maxDim });
}

export function convertImage(path: string, format: OutputFormat, out: string): Promise<ProcessResult> {
  return invoke<ProcessResult>("convert_image", { path, format, out });
}

export function grayscaleImage(path: string, format: OutputFormat, out: string): Promise<ProcessResult> {
  return invoke<ProcessResult>("grayscale_image", { path, format, out });
}

export interface ResizeOptions {
  width?: number;
  height?: number;
  keepAspect: boolean;
  format: OutputFormat;
  quality: number;
  out: string;
}

export function resizeImage(path: string, o: ResizeOptions): Promise<ProcessResult> {
  return invoke<ProcessResult>("resize_image", {
    path,
    width: o.width ?? null,
    height: o.height ?? null,
    keepAspect: o.keepAspect,
    format: o.format,
    quality: o.quality,
    out: o.out,
  });
}

export interface CropOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  outWidth?: number;
  outHeight?: number;
  dpi?: number;
  format: OutputFormat;
  quality: number;
  out: string;
}

export function cropImage(path: string, o: CropOptions): Promise<ProcessResult> {
  return invoke<ProcessResult>("crop_image", {
    path,
    x: o.x,
    y: o.y,
    width: o.width,
    height: o.height,
    outWidth: o.outWidth ?? null,
    outHeight: o.outHeight ?? null,
    dpi: o.dpi ?? null,
    format: o.format,
    quality: o.quality,
    out: o.out,
  });
}

export interface CompressOptions {
  targetBytes: number;
  format: OutputFormat;
  out: string;
}

export function compressToSize(path: string, o: CompressOptions): Promise<CompressResult> {
  return invoke<CompressResult>("compress_to_size", {
    path,
    targetBytes: o.targetBytes,
    format: o.format,
    out: o.out,
  });
}

/** Remove an image's background with Apple Vision, writing a PNG cutout to `out`. */
export function removeBackground(path: string, out: string, background = "transparent"): Promise<ProcessResult> {
  return invoke<ProcessResult>("remove_background", { path, out, background });
}

/** Recognize text in an image with Apple Vision, returning the recognized lines. */
export function recognizeText(path: string): Promise<string> {
  return invoke<string>("recognize_text", { path });
}

export function combinePdfs(paths: string[], out: string): Promise<PdfResult> {
  return invoke<PdfResult>("combine_pdfs", { paths, out });
}

export function imagesToPdf(paths: string[], out: string): Promise<PdfResult> {
  return invoke<PdfResult>("images_to_pdf", { paths, out });
}

export function textToPdf(text: string, out: string): Promise<PdfResult> {
  return invoke<PdfResult>("text_to_pdf", { text, out });
}

export interface FlatPage {
  /** base64 PNG (no data-URL prefix) of the rendered, redacted page. */
  png: string;
  /** Page size in PDF points. */
  width: number;
  height: number;
}

export function flattenToPdf(pages: FlatPage[], out: string): Promise<PdfResult> {
  return invoke<PdfResult>("flatten_to_pdf", { pages, out });
}

export type SheetFormat = "csv" | "xlsx";

export interface SheetResult {
  path: string;
  rows: number;
  cols: number;
}

export function mergeSheets(
  paths: string[],
  hasHeader: boolean,
  format: SheetFormat,
  out: string,
): Promise<SheetResult> {
  return invoke<SheetResult>("merge_sheets", { paths, hasHeader, format, out });
}

export function convertSheet(path: string, format: SheetFormat, out: string): Promise<SheetResult> {
  return invoke<SheetResult>("convert_sheet", { path, format, out });
}

/** Decode base64 (e.g. a canvas data URL payload) and write it to disk. */
export function writeBase64(data: string, out: string): Promise<string> {
  return invoke<string>("write_base64", { data, out });
}

/** Write UTF-8 text to disk. */
export function writeTextFile(text: string, out: string): Promise<string> {
  return invoke<string>("write_text_file", { text, out });
}

export type QrLevel = "L" | "M" | "Q" | "H";

export interface QrPreview {
  url: string;
  modules: number;
}

export function generateQr(data: string, ec: QrLevel, scale: number, out: string): Promise<string> {
  return invoke<string>("generate_qr", { data, ec, scale, out });
}

export function qrPreview(data: string, ec: QrLevel, scale: number): Promise<QrPreview> {
  return invoke<QrPreview>("qr_preview", { data, ec, scale });
}

/** Read any file as base64 (used to hand PDF bytes to pdf.js). */
export function readFileBytes(path: string): Promise<string> {
  return invoke<string>("read_file_bytes", { path });
}
