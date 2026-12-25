export type CustomLogoStyle = "colour" | "ascii" | "mono";

export interface CustomLogoOptions {
  width: number;
  style: CustomLogoStyle;
  removeBg: boolean;
  brightness: number;
  contrast: number;
  invert: boolean;
}

export const DEFAULT_CUSTOM_LOGO: CustomLogoOptions = {
  width: 32,
  style: "colour",
  removeBg: true,
  brightness: 0,
  contrast: 0,
  invert: false,
};

const RAMP = " .:-=+*#%@";

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function adjustChannel(v: number, brightness: number, contrast: number, invert: boolean): number {
  const safeContrast = Math.max(-100, Math.min(100, contrast));
  let c = v + brightness * 2.55;
  const factor = (259 * (safeContrast * 2.55 + 255)) / (255 * (259 - safeContrast * 2.55));
  c = factor * (c - 128) + 128;
  c = clampByte(c);
  return invert ? 255 - c : c;
}

function parseCssAccent(): [number, number, number] {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  const m = /^#?([0-9a-f]{6})$/i.exec(raw);
  if (!m) return [180, 190, 254];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image"));
    };
    img.src = url;
  });
}

export interface RenderedLogo {
  ansi: string;
  renderPreview: (target: HTMLElement) => void;
}

export function convertImageToLogo(img: HTMLImageElement, opts: CustomLogoOptions): RenderedLogo {
  const cols = Math.max(16, Math.min(60, Math.round(opts.width)));
  const isHalfBlock = opts.style === "colour";
  const rows = Math.max(1, Math.round((img.height / Math.max(1, img.width)) * cols * 0.5));
  const pxW = cols;
  const pxH = isHalfBlock ? rows * 2 : rows;

  const canvas = document.createElement("canvas");
  canvas.width = pxW;
  canvas.height = pxH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create 2D canvas context for logo conversion");
  }
  ctx.drawImage(img, 0, 0, pxW, pxH);
  const data = ctx.getImageData(0, 0, pxW, pxH).data;

  // Corner colour for opaque background removal
  const cornerR = data[0];
  const cornerG = data[1];
  const cornerB = data[2];
  const cornerOpaque = data[3] >= 128;

  const readPx = (x: number, y: number): [number, number, number] | null => {
    if (y >= pxH) return null;
    const idx = (y * pxW + x) * 4;
    const a = data[idx + 3];
    if (a < 128) return null;
    const r0 = data[idx];
    const g0 = data[idx + 1];
    const b0 = data[idx + 2];
    if (opts.removeBg && cornerOpaque) {
      const dist = Math.hypot(r0 - cornerR, g0 - cornerG, b0 - cornerB);
      if (dist < 42) return null;
    }
    return [
      adjustChannel(r0, opts.brightness, opts.contrast, opts.invert),
      adjustChannel(g0, opts.brightness, opts.contrast, opts.invert),
      adjustChannel(b0, opts.brightness, opts.contrast, opts.invert),
    ];
  };

  const accent = parseCssAccent();
  const lines: string[] = [];
  const previewRows: { ch: string; fg?: string; bg?: string }[][] = [];

  if (isHalfBlock) {
    for (let y = 0; y < pxH; y += 2) {
      let line = "";
      const pRow: { ch: string; fg?: string; bg?: string }[] = [];
      for (let x = 0; x < pxW; x++) {
        const top = readPx(x, y);
        const bot = readPx(x, y + 1);
        if (!top && !bot) {
          line += " ";
          pRow.push({ ch: " " });
        } else if (top && !bot) {
          line += `\x1b[38;2;${top[0]};${top[1]};${top[2]}m▀\x1b[0m`;
          pRow.push({ ch: "▀", fg: `rgb(${top[0]},${top[1]},${top[2]})` });
        } else if (!top && bot) {
          line += `\x1b[38;2;${bot[0]};${bot[1]};${bot[2]}m▄\x1b[0m`;
          pRow.push({ ch: "▄", fg: `rgb(${bot[0]},${bot[1]},${bot[2]})` });
        } else if (top && bot) {
          line += `\x1b[38;2;${top[0]};${top[1]};${top[2]};48;2;${bot[0]};${bot[1]};${bot[2]}m▀\x1b[0m`;
          pRow.push({
            ch: "▀",
            fg: `rgb(${top[0]},${top[1]},${top[2]})`,
            bg: `rgb(${bot[0]},${bot[1]},${bot[2]})`,
          });
        }
      }
      lines.push(line);
      previewRows.push(pRow);
    }
  } else {
    for (let y = 0; y < pxH; y++) {
      let line = "";
      const pRow: { ch: string; fg?: string }[] = [];
      for (let x = 0; x < pxW; x++) {
        const px = readPx(x, y);
        if (!px) {
          line += " ";
          pRow.push({ ch: " " });
          continue;
        }
        const lum = (0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2]) / 255;
        const rIdx = Math.min(RAMP.length - 1, Math.max(1, Math.round(lum * (RAMP.length - 1))));
        const ch = RAMP[rIdx];
        const col = opts.style === "mono" ? accent : px;
        line += `\x1b[38;2;${col[0]};${col[1]};${col[2]}m${ch}\x1b[0m`;
        pRow.push({ ch, fg: `rgb(${col[0]},${col[1]},${col[2]})` });
      }
      lines.push(line);
      previewRows.push(pRow);
    }
  }

  const ansi = lines.join("\n");

  const renderPreview = (target: HTMLElement) => {
    const pre = document.createElement("pre");
    Object.assign(pre.style, {
      margin: "0",
      padding: "6px",
      background: "var(--bg)",
      border: "1px solid var(--selection)",
      borderRadius: "4px",
      fontFamily: "inherit",
      fontSize: "7px",
      lineHeight: "1.0",
      overflowX: "auto",
      maxHeight: "160px",
    });
    for (const row of previewRows) {
      const lineDiv = document.createElement("div");
      for (const cell of row) {
        const span = document.createElement("span");
        span.textContent = cell.ch;
        if (cell.fg) span.style.color = cell.fg;
        if (cell.bg) span.style.backgroundColor = cell.bg;
        lineDiv.appendChild(span);
      }
      pre.appendChild(lineDiv);
    }
    target.replaceChildren(pre);
  };

  return { ansi, renderPreview };
}

export interface RealImageResult {
  pngBytes: Uint8Array;
  cols: number;
  rows: number;
  previewUrl: string;
}

export async function convertImageToPng(
  img: HTMLImageElement,
  opts: {
    width: number;
    cropX: number;
    cropY: number;
    rounded: boolean;
    cellAspect?: number;
  }
): Promise<RealImageResult> {
  const cols = Math.max(16, Math.min(60, Math.round(opts.width)));
  const cellAspect = opts.cellAspect ?? 0.5;
  const imgAspect = img.width / Math.max(1, img.height);
  const rows = Math.max(4, Math.min(28, Math.round((cols * cellAspect) / imgAspect)));

  const rawW = cols * 16;
  const rawH = rows * 32;
  const scale = Math.min(1, 512 / Math.max(rawW, rawH));
  const outW = Math.max(16, Math.round(rawW * scale));
  const outH = Math.max(16, Math.round(rawH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create 2D canvas context for PNG logo");
  }

  if (opts.rounded) {
    const r = Math.round(Math.min(outW, outH) * 0.12);
    ctx.beginPath();
    ctx.roundRect(0, 0, outW, outH, r);
    ctx.clip();
  }

  // Cover crop with cropX/cropY (0..100%) focus
  const outAspect = outW / outH;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgAspect > outAspect) {
    sw = img.height * outAspect;
    sx = ((img.width - sw) * Math.max(0, Math.min(100, opts.cropX))) / 100;
  } else {
    sh = img.width / outAspect;
    sy = ((img.height - sh) * Math.max(0, Math.min(100, opts.cropY))) / 100;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))), "image/png");
  });
  const buf = await blob.arrayBuffer();
  const previewUrl = URL.createObjectURL(blob);
  return {
    pngBytes: new Uint8Array(buf),
    cols,
    rows,
    previewUrl,
  };
}
