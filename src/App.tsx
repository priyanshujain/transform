import { useEffect, type ComponentType } from "react";
import { listen } from "@tauri-apps/api/event";
import { Sidebar } from "./components/Sidebar";
import { Topbar } from "./components/Topbar";
import { Home } from "./components/Home";
import { Settings } from "./components/Settings";
import { Toast } from "./components/Toast";
import { useNav } from "./store/useNav";
import { isDesktop } from "./ipc";
import { checkForUpdates } from "./updater";
import { Convert } from "./tools/photo/Convert";
import { Grayscale } from "./tools/photo/Grayscale";
import { Resize } from "./tools/photo/Resize";
import { Crop } from "./tools/photo/Crop";
import { RemoveBg } from "./tools/photo/RemoveBg";
import { Ocr } from "./tools/docs/Ocr";
import { CombinePdf } from "./tools/docs/CombinePdf";
import { ImagePdf } from "./tools/docs/ImagePdf";
import { PdfToImage } from "./tools/docs/PdfToImage";
import { TextPdf } from "./tools/docs/TextPdf";
import { PdfToText } from "./tools/docs/PdfToText";
import { Redact } from "./tools/docs/Redact";
import { MergeSheets } from "./tools/sheets/MergeSheets";
import { SheetConvert } from "./tools/sheets/SheetConvert";
import { Qr } from "./tools/generate/Qr";
import type { ToolId } from "./tools";

const VIEWS: Record<ToolId, ComponentType> = {
  convert: Convert,
  grayscale: Grayscale,
  resize: Resize,
  crop: Crop,
  "remove-bg": RemoveBg,
  ocr: Ocr,
  "combine-pdf": CombinePdf,
  "image-pdf": ImagePdf,
  "pdf-image": PdfToImage,
  "text-pdf": TextPdf,
  "pdf-text": PdfToText,
  redact: Redact,
  "merge-sheets": MergeSheets,
  "sheet-convert": SheetConvert,
  qr: Qr,
};

function App() {
  const view = useNav((s) => s.view);

  useEffect(() => {
    if (!isDesktop) return;
    checkForUpdates(true);
    const unlisten = listen<string>("menu-action", (event) => {
      if (event.payload === "check-updates") checkForUpdates(false);
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const Active = view === "home" ? null : VIEWS[view];

  return (
    <div className="app">
      <Sidebar />
      <div className="main">
        <Topbar />
        <div className="main-scroll">{Active ? <Active /> : <Home />}</div>
      </div>
      <Settings />
      <Toast />
    </div>
  );
}

export default App;
