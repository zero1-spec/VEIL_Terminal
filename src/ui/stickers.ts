// Copyright-safe original Sticker Gallery for veilfetch.
// Zero imports from other src modules — avoids any import cycle.

export type StickerTag = "all" | "minimal" | "cyber" | "ascii" | "custom";
export type StickerTone = "accent" | "ping" | "dim";

export interface StickerPreset {
  id: string;
  name: string;
  tags: Exclude<StickerTag, "all" | "custom">[];
  description: string;
  // Original compact SVG paths rendered in a 64x64 viewBox via safe DOM creation.
  svgShapes: Array<
    | { kind: "path"; d: string; fill?: "current" | "none" | "soft"; stroke?: boolean; sw?: number }
    | { kind: "circle"; cx: number; cy: number; r: number; fill?: "current" | "none" | "soft"; stroke?: boolean; sw?: number }
    | { kind: "rect"; x: number; y: number; w: number; h: number; rx?: number; fill?: "current" | "none" | "soft"; stroke?: boolean; sw?: number }
  >;
  // Fixed 15-char visible-width terminal art lines for veilfetch output.
  ansiLines: [StickerTone, string][];
}

export const DEFAULT_STICKER_ID = "default";
export const CUSTOM_STICKER_ID = "custom";

const STORAGE_KEYS = {
  selectedId: "veil:stickerId",
  customDataUrl: "veil:stickerCustomDataUrl",
  customAnsi: "veil:stickerCustomAnsi",
  customName: "veil:stickerCustomName",
} as const;

// Keep browser localStorage usage well below typical 5 MB quotas.
const MAX_CUSTOM_DATA_URL_BYTES = 250 * 1024;
const MAX_CUSTOM_UPLOAD_BYTES = 4 * 1024 * 1024;

export const STICKER_PRESETS: StickerPreset[] = [
  {
    id: "veil-eye",
    name: "Veil Eye",
    tags: ["minimal", "cyber"],
    description: "Original geometric eye emblem",
    svgShapes: [
      { kind: "path", d: "M6 32 Q32 10 58 32 Q32 54 6 32 Z", fill: "soft", stroke: true, sw: 3 },
      { kind: "circle", cx: 32, cy: 32, r: 10, fill: "none", stroke: true, sw: 3 },
      { kind: "circle", cx: 32, cy: 32, r: 4, fill: "current" },
    ],
    ansiLines: [
      ["accent", "    .-----.    "],
      ["accent", "  .'  ___  '.  "],
      ["ping",   " /   / O \\   \\ "],
      ["accent", "(   | (@) |   )"],
      ["ping",   " \\   \\___/   / "],
      ["accent", "  '.       .'  "],
      ["dim",    "    '-----'    "],
      ["dim",    "   veil eye    "],
    ],
  },
  {
    id: "cyber-cat",
    name: "Cyber Cat",
    tags: ["cyber", "ascii"],
    description: "Visored terminal companion",
    svgShapes: [
      { kind: "path", d: "M14 26 L18 10 L28 20 L36 20 L46 10 L50 26 L52 46 Q32 56 12 46 Z", fill: "soft", stroke: true, sw: 3 },
      { kind: "rect", x: 18, y: 28, w: 28, h: 10, rx: 4, fill: "current" },
      { kind: "path", d: "M29 44 L32 47 L35 44", fill: "none", stroke: true, sw: 2.5 },
    ],
    ansiLines: [
      ["accent", "  /\\_/\\        "],
      ["accent", " ( [■ ■] )     "],
      ["ping",   "  >  ^  <      "],
      ["accent", " /|  -  |\\     "],
      ["accent", "(_|     |_)    "],
      ["dim",    "   \\_~_/       "],
      ["dim",    "  cyber cat    "],
    ],
  },
  {
    id: "pixel-ghost",
    name: "Pixel Ghost",
    tags: ["cyber", "ascii"],
    description: "Retro arcade spirit in block art",
    svgShapes: [
      { kind: "path", d: "M16 52 L16 28 A16 16 0 0 1 48 28 L48 52 L42 46 L36 52 L32 46 L28 52 L22 46 Z", fill: "soft", stroke: true, sw: 3 },
      { kind: "rect", x: 22, y: 24, w: 7, h: 9, rx: 2, fill: "current" },
      { kind: "rect", x: 35, y: 24, w: 7, h: 9, rx: 2, fill: "current" },
    ],
    ansiLines: [
      ["accent", "   ████████    "],
      ["accent", "  ██████████   "],
      ["ping",   "  ██  ██  ██   "],
      ["accent", "  ██████████   "],
      ["accent", "  ██████████   "],
      ["accent", "  ██ ██ ██ █   "],
      ["dim",    "  pixel ghost  "],
    ],
  },
  {
    id: "circuit-cube",
    name: "Circuit Cube",
    tags: ["cyber", "minimal"],
    description: "Isometric node cube",
    svgShapes: [
      { kind: "path", d: "M32 8 L54 20 L54 44 L32 56 L10 44 L10 20 Z", fill: "soft", stroke: true, sw: 3 },
      { kind: "path", d: "M10 20 L32 32 L54 20 M32 32 L32 56", fill: "none", stroke: true, sw: 2.5 },
      { kind: "circle", cx: 32, cy: 32, r: 4, fill: "current" },
    ],
    ansiLines: [
      ["accent", "     _____     "],
      ["accent", "   .'    /'.   "],
      ["ping",   "  /_____/   \\  "],
      ["accent", "  |     | () | "],
      ["accent", "  |     |   /  "],
      ["ping",   "  '-----'-.'   "],
      ["dim",    "  circuit cube "],
    ],
  },
  {
    id: "rocket",
    name: "Rocket",
    tags: ["cyber", "ascii"],
    description: "Launchpad shuttle glyph",
    svgShapes: [
      { kind: "path", d: "M32 8 Q46 22 44 42 L20 42 Q18 22 32 8 Z", fill: "soft", stroke: true, sw: 3 },
      { kind: "path", d: "M20 34 L12 44 L20 42 Z M44 34 L52 44 L44 42 Z", fill: "current" },
      { kind: "circle", cx: 32, cy: 26, r: 5, fill: "current" },
      { kind: "path", d: "M26 46 L32 57 L38 46", fill: "none", stroke: true, sw: 2.5 },
    ],
    ansiLines: [
      ["accent", "       ^       "],
      ["accent", "      / \\      "],
      ["ping",   "     / o \\     "],
      ["accent", "    |     |    "],
      ["accent", "   /|     |\\   "],
      ["ping",   "  / |_____| \\  "],
      ["dim",    "     /^^^\\     "],
      ["dim",    "    rocket     "],
    ],
  },
  {
    id: "terminal-skull",
    name: "Terminal Skull",
    tags: ["ascii", "cyber"],
    description: "Minimal hacker skull motif",
    svgShapes: [
      { kind: "path", d: "M16 32 A16 18 0 0 1 48 32 L46 44 L40 44 L40 54 L24 54 L24 44 L18 44 Z", fill: "soft", stroke: true, sw: 3 },
      { kind: "circle", cx: 25, cy: 31, r: 5, fill: "current" },
      { kind: "circle", cx: 39, cy: 31, r: 5, fill: "current" },
      { kind: "path", d: "M32 37 L29 42 L35 42 Z", fill: "current" },
    ],
    ansiLines: [
      ["accent", "    .-----.    "],
      ["accent", "   /       \\   "],
      ["ping",   "  |  ■   ■  |  "],
      ["accent", "   \\   ^   /   "],
      ["accent", "    |_|_|_|    "],
      ["dim",    "   term skull  "],
    ],
  },
  {
    id: "minimal-moon",
    name: "Minimal Moon",
    tags: ["minimal"],
    description: "Quiet crescent and stars",
    svgShapes: [
      { kind: "path", d: "M38 12 A20 20 0 1 0 50 46 A16 16 0 1 1 38 12 Z", fill: "soft", stroke: true, sw: 3 },
      { kind: "circle", cx: 46, cy: 20, r: 2.5, fill: "current" },
      { kind: "circle", cx: 52, cy: 30, r: 1.8, fill: "current" },
    ],
    ansiLines: [
      ["dim",    "         *     "],
      ["accent", "     .-'''-.   "],
      ["accent", "    /  .-'  *  "],
      ["ping",   "   |  (        "],
      ["accent", "    \\  '-.     "],
      ["accent", "     '-...-'   "],
      ["dim",    "  minimal moon "],
    ],
  },
  {
    id: "wave-crest",
    name: "Wave Crest",
    tags: ["minimal", "ascii"],
    description: "Flowing braille horizon crest",
    svgShapes: [
      { kind: "path", d: "M6 34 Q18 14 32 32 T58 28", fill: "none", stroke: true, sw: 3.5 },
      { kind: "path", d: "M6 44 Q20 28 34 44 T58 40", fill: "none", stroke: true, sw: 2.5 },
      { kind: "circle", cx: 48, cy: 16, r: 4, fill: "current" },
    ],
    ansiLines: [
      ["dim",    "          o    "],
      ["accent", "  ⣀⣤⣶⣿⣶⣤⣀     "],
      ["ping",   " ⣾⣿⣿⣿⣿⣿⣿⣿⣷⡀  "],
      ["accent", " ⠈⠙⠛⠿⠿⠿⠿⠛⠋⠁  "],
      ["dim",    "  ~~  ~~~~  ~~ "],
      ["dim",    "   wave crest  "],
    ],
  },
];

export interface StickerStorageHooks {
  onSelectChange?: (stickerId: string) => void;
  onCustomUpload?: (file: File) => Promise<{ dataUrl?: string; ansi?: string } | null>;
  onCustomClear?: () => Promise<void>;
  onPreviewFetch?: () => void;
  getThemeColors?: () => { accent: string; ping: string; dim: string; fg: string; bg: string };
}

let hooks: StickerStorageHooks = {};
let overlay: HTMLElement | null = null;
let onCloseCb: (() => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

export function setStickerHooks(next: StickerStorageHooks): void {
  hooks = { ...hooks, ...next };
}

export function setStickersOnClose(cb: () => void): void {
  onCloseCb = cb;
}

export function isStickersOpen(): boolean {
  return overlay !== null;
}

export function getSelectedStickerId(): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.selectedId);
    if (!raw) return DEFAULT_STICKER_ID;
    if (raw === DEFAULT_STICKER_ID || raw === CUSTOM_STICKER_ID) return raw;
    if (STICKER_PRESETS.some((p) => p.id === raw)) return raw;
  } catch {
    // Ignore storage errors.
  }
  return DEFAULT_STICKER_ID;
}

export function setSelectedStickerId(id: string): void {
  const valid =
    id === DEFAULT_STICKER_ID ||
    id === CUSTOM_STICKER_ID ||
    STICKER_PRESETS.some((p) => p.id === id);
  const nextId = valid ? id : DEFAULT_STICKER_ID;
  try {
    localStorage.setItem(STORAGE_KEYS.selectedId, nextId);
  } catch {
    // Ignore storage errors.
  }
  hooks.onSelectChange?.(nextId);
}

export function getStickerPreset(id: string): StickerPreset | undefined {
  return STICKER_PRESETS.find((p) => p.id === id);
}

export function getCustomStickerDataUrl(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customDataUrl);
    return raw && raw.startsWith("data:image/") ? raw : null;
  } catch {
    return null;
  }
}

export function getCustomStickerName(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.customName) || "Custom upload";
  } catch {
    return "Custom upload";
  }
}

export function getCustomStickerAnsiLines(): string[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customAnsi);
    if (!raw) return null;
    const lines = raw.split("\n").filter((l) => l.length > 0);
    return lines.length > 0 ? lines : null;
  } catch {
    return null;
  }
}

export function saveCustomStickerLocal(
  dataUrl: string,
  ansi: string,
  name: string
): { saved: boolean; warning?: string } {
  if (dataUrl.length > MAX_CUSTOM_DATA_URL_BYTES) {
    return {
      saved: false,
      warning: "Image too large for browser storage (max ~250 KB after compression).",
    };
  }
  let prevDataUrl: string | null = null;
  let prevAnsi: string | null = null;
  let prevName: string | null = null;
  try {
    prevDataUrl = localStorage.getItem(STORAGE_KEYS.customDataUrl);
    prevAnsi = localStorage.getItem(STORAGE_KEYS.customAnsi);
    prevName = localStorage.getItem(STORAGE_KEYS.customName);
    localStorage.setItem(STORAGE_KEYS.customDataUrl, dataUrl);
    if (ansi.length <= MAX_CUSTOM_DATA_URL_BYTES) {
      localStorage.setItem(STORAGE_KEYS.customAnsi, ansi);
    } else {
      localStorage.removeItem(STORAGE_KEYS.customAnsi);
    }
    localStorage.setItem(STORAGE_KEYS.customName, name.slice(0, 60));
    setSelectedStickerId(CUSTOM_STICKER_ID);
    return { saved: true };
  } catch {
    // Roll back partial writes so image/ansi/name stay consistent.
    try {
      if (prevDataUrl !== null) localStorage.setItem(STORAGE_KEYS.customDataUrl, prevDataUrl);
      else localStorage.removeItem(STORAGE_KEYS.customDataUrl);
      if (prevAnsi !== null) localStorage.setItem(STORAGE_KEYS.customAnsi, prevAnsi);
      else localStorage.removeItem(STORAGE_KEYS.customAnsi);
      if (prevName !== null) localStorage.setItem(STORAGE_KEYS.customName, prevName);
      else localStorage.removeItem(STORAGE_KEYS.customName);
    } catch {
      // Ignore rollback errors.
    }
    return {
      saved: false,
      warning: "Browser storage quota exceeded — sticker could not be saved locally.",
    };
  }
}

export function clearCustomStickerLocal(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.customDataUrl);
    localStorage.removeItem(STORAGE_KEYS.customAnsi);
    localStorage.removeItem(STORAGE_KEYS.customName);
  } catch {
    // Ignore storage errors.
  }
  if (getSelectedStickerId() === CUSTOM_STICKER_ID) {
    setSelectedStickerId(DEFAULT_STICKER_ID);
  }
}

function createPresetSvg(preset: StickerPreset, size = 48): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.style.color = "var(--accent)";
  svg.style.display = "block";

  const applyPaint = (
    el: SVGElement,
    spec: { fill?: "current" | "none" | "soft"; stroke?: boolean; sw?: number }
  ) => {
    if (spec.fill === "current") {
      el.setAttribute("fill", "currentColor");
    } else if (spec.fill === "soft") {
      el.setAttribute("fill", "currentColor");
      el.setAttribute("fill-opacity", "0.14");
    } else {
      el.setAttribute("fill", "none");
    }
    if (spec.stroke) {
      el.setAttribute("stroke", "currentColor");
      el.setAttribute("stroke-width", String(spec.sw ?? 2.5));
      el.setAttribute("stroke-linecap", "round");
      el.setAttribute("stroke-linejoin", "round");
    }
  };

  for (const s of preset.svgShapes) {
    if (s.kind === "path") {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", s.d);
      applyPaint(p, s);
      svg.appendChild(p);
    } else if (s.kind === "circle") {
      const c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", String(s.cx));
      c.setAttribute("cy", String(s.cy));
      c.setAttribute("r", String(s.r));
      applyPaint(c, s);
      svg.appendChild(c);
    } else {
      const r = document.createElementNS(ns, "rect");
      r.setAttribute("x", String(s.x));
      r.setAttribute("y", String(s.y));
      r.setAttribute("width", String(s.w));
      r.setAttribute("height", String(s.h));
      if (s.rx) r.setAttribute("rx", String(s.rx));
      applyPaint(r, s);
      svg.appendChild(r);
    }
  }
  return svg;
}

function createDefaultVeilLogoSvg(size = 48): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.style.color = "var(--accent)";
  const v = document.createElementNS(ns, "path");
  v.setAttribute("d", "M12 14 L32 42 L52 14");
  v.setAttribute("fill", "none");
  v.setAttribute("stroke", "currentColor");
  v.setAttribute("stroke-width", "5");
  v.setAttribute("stroke-linecap", "round");
  v.setAttribute("stroke-linejoin", "round");
  svg.appendChild(v);
  const box = document.createElementNS(ns, "rect");
  box.setAttribute("x", "18");
  box.setAttribute("y", "46");
  box.setAttribute("width", "28");
  box.setAttribute("height", "12");
  box.setAttribute("rx", "2");
  box.setAttribute("fill", "currentColor");
  box.setAttribute("fill-opacity", "0.18");
  box.setAttribute("stroke", "currentColor");
  box.setAttribute("stroke-width", "2.5");
  svg.appendChild(box);
  return svg;
}

export function createStickerSvgElement(id: string, size = 220): SVGSVGElement {
  const preset = getStickerPreset(id);
  return preset ? createPresetSvg(preset, size) : createDefaultVeilLogoSvg(size);
}

export function closeStickers(): void {
  if (!overlay) return;
  if (keydownHandler) {
    window.removeEventListener("keydown", keydownHandler, true);
    keydownHandler = null;
  }
  overlay.remove();
  overlay = null;
  onCloseCb?.();
}

export function toggleStickers(): void {
  if (overlay) {
    closeStickers();
    return;
  }
  openStickers();
}

function readCompressedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 160;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(16, Math.round((img.width || maxDim) * scale));
        const h = Math.max(16, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not create 2D canvas context"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        // Prefer WebP for compact localStorage persistence, fall back to PNG.
        let url = canvas.toDataURL("image/webp", 0.85);
        if (!url.startsWith("data:image/webp") || url.length > MAX_CUSTOM_DATA_URL_BYTES) {
          url = canvas.toDataURL("image/png");
        }
        resolve(url);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image file"));
    };
    img.src = objectUrl;
  });
}

function buildPreviewArt(target: HTMLElement, selectedId: string): void {
  target.replaceChildren();
  const customUrl = getCustomStickerDataUrl();
  if (selectedId === CUSTOM_STICKER_ID && customUrl) {
    const img = document.createElement("img");
    img.src = customUrl;
    img.alt = getCustomStickerName();
    img.className = "sticker-preview-img";
    target.appendChild(img);
    return;
  }
  const preset = getStickerPreset(selectedId);
  if (preset) {
    const wrap = document.createElement("div");
    wrap.className = "sticker-preview-stack";
    wrap.appendChild(createPresetSvg(preset, 54));
    const pre = document.createElement("pre");
    pre.className = "sticker-preview-ascii";
    for (const [tone, text] of preset.ansiLines) {
      const span = document.createElement("span");
      span.style.color =
        tone === "ping" ? "var(--ping)" : tone === "dim" ? "var(--dim)" : "var(--accent)";
      span.textContent = text + "\n";
      pre.appendChild(span);
    }
    wrap.appendChild(pre);
    target.appendChild(wrap);
    return;
  }
  // Default Veil logo
  const wrap = document.createElement("div");
  wrap.className = "sticker-preview-stack";
  wrap.appendChild(createDefaultVeilLogoSvg(54));
  const pre = document.createElement("pre");
  pre.className = "sticker-preview-ascii";
  pre.style.color = "var(--accent)";
  pre.textContent =
    "   \\\\      //  \n    \\\\    //   \n     \\\\  //    \n      \\\\//     \n    ┌──────┐   \n    │ VEIL │   \n    └──────┘   ";
  wrap.appendChild(pre);
  target.appendChild(wrap);
}

export function openStickers(): void {
  if (overlay) {
    closeStickers();
    return;
  }

  let activeTag: StickerTag = "all";
  let query = "";
  let selectedId = getSelectedStickerId();

  const backdrop = document.createElement("div");
  backdrop.className = "sticker-backdrop";

  const dialog = document.createElement("div");
  dialog.className = "sticker-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", "Veilfetch sticker gallery");

  // Header
  const header = document.createElement("div");
  header.className = "sticker-header";
  const titleWrap = document.createElement("div");
  const title = document.createElement("div");
  title.className = "sticker-title";
  title.textContent = "Veilfetch Sticker Gallery";
  const subtitle = document.createElement("div");
  subtitle.className = "sticker-subtitle";
  subtitle.textContent = "100% original built-in emblems & custom image uploads";
  titleWrap.appendChild(title);
  titleWrap.appendChild(subtitle);
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "sticker-btn";
  closeBtn.setAttribute("aria-label", "Close sticker gallery");
  closeBtn.textContent = "Esc";
  closeBtn.addEventListener("click", closeStickers);
  header.appendChild(titleWrap);
  header.appendChild(closeBtn);
  dialog.appendChild(header);

  // Live preview card
  const previewCard = document.createElement("div");
  previewCard.className = "sticker-preview-card";
  const previewArt = document.createElement("div");
  previewArt.className = "sticker-preview-art";
  const previewInfo = document.createElement("div");
  previewInfo.className = "sticker-preview-info";
  const previewTitle = document.createElement("div");
  previewTitle.className = "sticker-preview-name";
  const previewLines = [
    ["OS", "Veil Terminal"],
    ["Shell", "Interactive Shell"],
    ["Sticker", ""],
    ["Engine", "veilfetch"],
  ];
  const previewMetaList = document.createElement("div");
  previewMetaList.className = "sticker-preview-meta";
  const stickerValueSpan = document.createElement("span");
  for (const [k, v] of previewLines) {
    const row = document.createElement("div");
    const kEl = document.createElement("span");
    kEl.style.color = "var(--accent)";
    kEl.textContent = k;
    const sepEl = document.createElement("span");
    sepEl.style.color = "var(--dim)";
    sepEl.textContent = " -> ";
    row.appendChild(kEl);
    row.appendChild(sepEl);
    if (k === "Sticker") {
      row.appendChild(stickerValueSpan);
    } else {
      const vEl = document.createElement("span");
      vEl.textContent = v;
      row.appendChild(vEl);
    }
    previewMetaList.appendChild(row);
  }
  const previewHint = document.createElement("div");
  previewHint.className = "sticker-preview-actions";
  const runBtn = document.createElement("button");
  runBtn.type = "button";
  runBtn.className = "sticker-btn sticker-btn-accent";
  runBtn.textContent = "Preview in terminal";
  runBtn.addEventListener("click", () => {
    closeStickers();
    hooks.onPreviewFetch?.();
  });
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "sticker-btn";
  resetBtn.textContent = "Reset to default";
  resetBtn.addEventListener("click", () => {
    selectedId = DEFAULT_STICKER_ID;
    setSelectedStickerId(DEFAULT_STICKER_ID);
    statusMsg.textContent = "Reset to default Veil logo.";
    refresh();
  });
  previewHint.appendChild(runBtn);
  previewHint.appendChild(resetBtn);
  previewInfo.appendChild(previewTitle);
  previewInfo.appendChild(previewMetaList);
  previewInfo.appendChild(previewHint);
  previewCard.appendChild(previewArt);
  previewCard.appendChild(previewInfo);
  dialog.appendChild(previewCard);

  // Controls: search + tag filter chips + upload
  const controls = document.createElement("div");
  controls.className = "sticker-controls";
  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "sticker-search";
  searchInput.placeholder = "Filter stickers…";
  searchInput.setAttribute("aria-label", "Filter stickers");
  searchInput.addEventListener("input", () => {
    query = searchInput.value.trim().toLowerCase();
    renderGrid();
  });
  controls.appendChild(searchInput);

  const tagRow = document.createElement("div");
  tagRow.className = "sticker-tags";
  const tagButtons: HTMLButtonElement[] = [];
  const TAGS: StickerTag[] = ["all", "minimal", "cyber", "ascii", "custom"];
  for (const tag of TAGS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sticker-tag";
    btn.textContent = tag;
    btn.addEventListener("click", () => {
      activeTag = tag;
      renderGrid();
      syncTags();
    });
    tagRow.appendChild(btn);
    tagButtons.push(btn);
  }
  controls.appendChild(tagRow);
  dialog.appendChild(controls);

  const uploadRow = document.createElement("div");
  uploadRow.className = "sticker-upload-row";
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/png,image/jpeg,image/webp,image/svg+xml";
  fileInput.style.display = "none";
  const uploadBtn = document.createElement("button");
  uploadBtn.type = "button";
  uploadBtn.className = "sticker-btn";
  uploadBtn.textContent = "Upload custom image / SVG";
  uploadBtn.addEventListener("click", () => fileInput.click());
  const clearCustomBtn = document.createElement("button");
  clearCustomBtn.type = "button";
  clearCustomBtn.className = "sticker-btn";
  clearCustomBtn.textContent = "Remove custom";
  clearCustomBtn.addEventListener("click", async () => {
    clearCustomStickerLocal();
    await hooks.onCustomClear?.();
    if (overlay !== backdrop) return;
    selectedId = getSelectedStickerId();
    statusMsg.textContent = "Removed custom sticker.";
    refresh();
  });
  const statusMsg = document.createElement("span");
  statusMsg.className = "sticker-status";
  uploadRow.appendChild(fileInput);
  uploadRow.appendChild(uploadBtn);
  uploadRow.appendChild(clearCustomBtn);
  uploadRow.appendChild(statusMsg);
  dialog.appendChild(uploadRow);

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    if (file.size > MAX_CUSTOM_UPLOAD_BYTES) {
      statusMsg.textContent = "File is too large (max 4 MB).";
      return;
    }
    statusMsg.textContent = "Processing sticker…";
    try {
      const delegated = await hooks.onCustomUpload?.(file);
      if (overlay !== backdrop) return;
      const dataUrl = delegated?.dataUrl ?? (await readCompressedDataUrl(file));
      if (overlay !== backdrop) return;
      const ansi = delegated?.ansi ?? "";
      const result = saveCustomStickerLocal(dataUrl, ansi, file.name);
      if (!result.saved) {
        statusMsg.textContent = result.warning ?? "Could not save custom sticker.";
        return;
      }
      selectedId = CUSTOM_STICKER_ID;
      statusMsg.textContent = `Saved custom sticker: ${file.name}`;
      refresh();
    } catch (err) {
      if (overlay !== backdrop) return;
      statusMsg.textContent = `Upload failed: ${err instanceof Error ? err.message : String(err)}`;
    }
  });

  // Grid
  const grid = document.createElement("div");
  grid.className = "sticker-grid";
  dialog.appendChild(grid);

  const syncTags = () => {
    tagButtons.forEach((btn, i) => {
      btn.classList.toggle("active", TAGS[i] === activeTag);
    });
  };

  const renderPreview = () => {
    buildPreviewArt(previewArt, selectedId);
    const preset = getStickerPreset(selectedId);
    const label =
      selectedId === CUSTOM_STICKER_ID
        ? getCustomStickerName()
        : preset
          ? preset.name
          : "Default Veil Logo";
    previewTitle.textContent = `veil@terminal  ·  ${label}`;
    stickerValueSpan.textContent = label;
    clearCustomBtn.style.display = getCustomStickerDataUrl() ? "inline-block" : "none";
  };

  const renderGrid = () => {
    grid.replaceChildren();
    const items: Array<{ id: string; name: string; tagsText: string; isCustom?: boolean; isDefault?: boolean; preset?: StickerPreset }> = [];

    if (
      (activeTag === "all" || activeTag === "minimal") &&
      ("default veil logo".includes(query) || !query)
    ) {
      items.push({ id: DEFAULT_STICKER_ID, name: "Default Veil", tagsText: "minimal · built-in", isDefault: true });
    }

    for (const p of STICKER_PRESETS) {
      if (activeTag !== "all" && !p.tags.includes(activeTag as Exclude<StickerTag, "all" | "custom">)) {
        continue;
      }
      const hay = `${p.name} ${p.description} ${p.tags.join(" ")}`.toLowerCase();
      if (query && !hay.includes(query)) continue;
      items.push({ id: p.id, name: p.name, tagsText: p.tags.join(" · "), preset: p });
    }

    const customUrl = getCustomStickerDataUrl();
    if (customUrl && (activeTag === "all" || activeTag === "custom")) {
      const customName = getCustomStickerName();
      if (!query || `${customName} custom upload`.toLowerCase().includes(query)) {
        items.push({ id: CUSTOM_STICKER_ID, name: customName, tagsText: "custom · uploaded", isCustom: true });
      }
    }

    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "sticker-empty";
      empty.textContent =
        activeTag === "custom" && !customUrl
          ? "No custom sticker uploaded yet — click 'Upload custom image / SVG' above."
          : "No stickers match your filter.";
      grid.appendChild(empty);
      return;
    }

    for (const item of items) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "sticker-card" + (selectedId === item.id ? " selected" : "");
      card.setAttribute("aria-pressed", String(selectedId === item.id));

      const art = document.createElement("div");
      art.className = "sticker-card-art";
      if (item.isCustom && customUrl) {
        const img = document.createElement("img");
        img.src = customUrl;
        img.alt = item.name;
        img.className = "sticker-card-img";
        art.appendChild(img);
      } else if (item.preset) {
        art.appendChild(createPresetSvg(item.preset, 46));
      } else {
        art.appendChild(createDefaultVeilLogoSvg(46));
      }

      const name = document.createElement("div");
      name.className = "sticker-card-name";
      name.textContent = item.name;
      const meta = document.createElement("div");
      meta.className = "sticker-card-meta";
      meta.textContent = item.tagsText;

      card.appendChild(art);
      card.appendChild(name);
      card.appendChild(meta);

      card.addEventListener("click", () => {
        selectedId = item.id;
        setSelectedStickerId(item.id);
        statusMsg.textContent = `Selected: ${item.name}`;
        refresh();
      });
      grid.appendChild(card);
    }
  };

  const refresh = () => {
    syncTags();
    renderPreview();
    renderGrid();
  };

  refresh();

  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  overlay = backdrop;

  const handler = (e: KeyboardEvent) => {
    if (e.type !== "keydown") return;
    if (e.code === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) closeStickers();
    }
  };
  window.addEventListener("keydown", handler, true);
  keydownHandler = handler;

  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) closeStickers();
  });

  requestAnimationFrame(() => {
    if (overlay === backdrop) searchInput.focus();
  });
}
