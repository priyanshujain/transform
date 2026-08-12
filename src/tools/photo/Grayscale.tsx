import { BatchPhotoTool } from "../../components/BatchPhotoTool";
import { grayscaleImage } from "../../ipc";

export function Grayscale() {
  return (
    <BatchPhotoTool
      id="grayscale"
      lede="Make photos black and white with a luma-weighted grayscale."
      dropTitle="Drop images to convert to black and white"
      dropHint="HEIC, SVG, PNG or JPEG, or click to browse"
      suffix="bw"
      defaultFormat="jpeg"
      label={() => "Convert to B&W"}
      process={(path, format, out) => grayscaleImage(path, format, out)}
    />
  );
}
