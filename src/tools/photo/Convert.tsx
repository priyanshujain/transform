import { BatchPhotoTool } from "../../components/BatchPhotoTool";
import { convertImage } from "../../ipc";

export function Convert() {
  return (
    <BatchPhotoTool
      id="convert"
      lede="Convert HEIC, SVG, PNG and JPEG into PNG, JPEG, WebP, TIFF, BMP or GIF."
      dropTitle="Drop images to convert"
      dropHint="HEIC, SVG, PNG or JPEG, or click to browse"
      suffix=""
      defaultFormat="png"
      formats={["png", "jpeg", "webp", "tiff", "bmp", "gif"]}
      label={(f) => `Convert to ${f.toUpperCase()}`}
      process={(path, format, out) => convertImage(path, format, out)}
    />
  );
}
