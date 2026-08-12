// Single source of truth for the site. Change the content here.

export const site = {
  name: "Transform",
  tagline: "Local photo & PDF tools for Mac.",
  description:
    "Transform is a fast, private, on-device Mac app for everyday photo and PDF tasks. Convert, resize, compress, crop, and combine PDFs, no subscription, no cloud, no account.",
  domain: "https://transform.73ai.org",

  supportEmail: "pj@73ai.org",

  // Repo that hosts the release files. Used only to resolve the right download
  // at runtime. It is never shown to the reader.
  repo: "priyanshujain/transform",
  get repoUrl() {
    return `https://github.com/${this.repo}`;
  },
  get releasesUrl() {
    return `https://github.com/${this.repo}/releases/latest`;
  },
};

export type Platform = {
  id: "mac" | "windows" | "linux";
  label: string;
  logo: string;
  // Filename suffix used to pick the right file from a release.
  match: string[];
};

// macOS only for now. Windows & Linux are coming soon.
export const platforms: Platform[] = [
  { id: "mac", label: "macOS", logo: "macos.svg", match: [".dmg"] },
];

// The five focused tools, each rendered as a card with its own icon path.
export const tools = [
  {
    title: "Convert",
    body: "Turn HEIC, SVG, PNG & JPEG into clean JPEG or PNG.",
    icon: "M21 8a9 9 0 0 0-15-3L3 8m0-5v5h5M3 16a9 9 0 0 0 15 3l3-3m0 5v-5h-5",
  },
  {
    title: "Black & White",
    body: "Elegant luma grayscale in one click.",
    icon: "M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM12 3v18",
  },
  {
    title: "Resize & Compress",
    body: "Resize to exact dimensions, or compress down to a target file size, perfect for upload limits.",
    icon: "M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7",
  },
  {
    title: "Crop & Passport",
    body: "Aspect-locked crop with passport & visa presets at exactly the right pixels and 300 DPI.",
    icon: "M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14",
  },
  {
    title: "Combine PDFs",
    body: "Drop PDFs, drag to reorder, and merge into one document.",
    icon: "M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  },
];

export const faqs = [
  {
    q: "Is Transform really free?",
    a: "Yes, completely. There is no subscription, no trial, and no upgrade to unlock. Download it, open it, and use every tool with nothing to pay and nothing to sign up for.",
  },
  {
    q: "Does Transform work offline?",
    a: "Yes. Every tool (convert, black & white, resize, compress, crop, and combine PDFs) runs entirely on your Mac. You can do all of it with the internet switched off.",
  },
  {
    q: "Is my data private?",
    a: "Your files never leave your Mac. Nothing is uploaded to a cloud, there is no telemetry or analytics, and there is no account to create. Everything you open is processed on your own device and stays there.",
  },
  {
    q: "Which formats can it handle?",
    a: "For images, it reads HEIC, SVG, PNG, and JPEG and writes clean JPEG or PNG. For documents, it merges multiple PDFs into a single file. The black & white tool applies an elegant luma grayscale in one click.",
  },
  {
    q: "Can it hit an exact size or file weight?",
    a: "Yes. Resize to exact pixel dimensions, or compress an image down to a target file size, ideal when a form or upload has a strict limit you need to come in under.",
  },
  {
    q: "Does it have passport and visa presets?",
    a: "Yes. The crop tool is aspect-locked and includes passport and visa presets that output at exactly the right pixel dimensions and 300 DPI, ready to print or upload.",
  },
  {
    q: "Which platforms are supported?",
    a: "macOS 12 and later today, shipped as a standard .dmg. Windows and Linux are coming soon.",
  },
  {
    q: "Do I need an account or sign-in?",
    a: "No. There is no account, no sign-in, and no email required. Transform opens straight to its tools.",
  },
];
