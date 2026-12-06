import { getCurrentTheme, getTheme } from "./themes";

type Rgb = [number, number, number];

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let grainPattern: CanvasPattern | null = null;
let resizeObs: ResizeObserver | null = null;

let cssW = 0;
let cssH = 0;
let atmosphere = 5;
let motion = true;
let rafId: number | null = null;
let lastDraw = 0;
let phase = 0;

let fromColors: { bg: Rgb; accent: Rgb; ping: Rgb } | null = null;
let toColors: { bg: Rgb; accent: Rgb; ping: Rgb } | null = null;
let currentColors: { bg: Rgb; accent: Rgb; ping: Rgb } | null = null;
let fadeStart = 0;
const FADE_MS = 300;
const FRAME_MS = 1000 / 30;

function parseHex(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [30, 30, 46];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function readThemeColors(): { bg: Rgb; accent: Rgb; ping: Rgb } {
  const t = getTheme(getCurrentTheme());
  return {
    bg: parseHex(t?.bg ?? "#1e1e2e"),
    accent: parseHex(t?.accent ?? "#b4befe"),
    ping: parseHex(t?.ping ?? "#b4befe"),
  };
}

function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function ensureGrainPattern(context: CanvasRenderingContext2D): CanvasPattern | null {
  if (grainPattern) return grainPattern;
  const tile = document.createElement("canvas");
  tile.width = 128;
  tile.height = 128;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;
  const img = tctx.createImageData(128, 128);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const v = Math.floor(Math.random() * 256);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  tctx.putImageData(img, 0, 0);
  grainPattern = context.createPattern(tile, "repeat");
  return grainPattern;
}

function drawBlob(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rgb: Rgb,
  alpha: number
): void {
  const g = context.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`);
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = g;
  context.fillRect(0, 0, cssW, cssH);
}

function drawFrame(now: number): void {
  if (!canvas || !ctx || cssW === 0 || cssH === 0) return;

  let colors = currentColors ?? readThemeColors();
  if (fromColors && toColors) {
    const t = Math.min(1, (now - fadeStart) / FADE_MS);
    colors = {
      bg: lerpRgb(fromColors.bg, toColors.bg, t),
      accent: lerpRgb(fromColors.accent, toColors.accent, t),
      ping: lerpRgb(fromColors.ping, toColors.ping, t),
    };
    currentColors = colors;
    if (t >= 1) {
      fromColors = null;
      toColors = null;
    }
  } else {
    currentColors = colors;
  }

  // Solid opaque theme base layer.
  ctx.fillStyle = `rgb(${colors.bg[0]}, ${colors.bg[1]}, ${colors.bg[2]})`;
  ctx.fillRect(0, 0, cssW, cssH);

  if (atmosphere <= 0) return;

  const strength = atmosphere / 10;
  const maxR = Math.max(cssW, cssH) * 0.7;

  // 4 slow, low-contrast aurora blobs so terminal text stays readable.
  drawBlob(
    ctx,
    cssW * (0.24 + 0.16 * Math.sin(phase * 0.65)),
    cssH * (0.28 + 0.16 * Math.cos(phase * 0.50)),
    maxR,
    colors.accent,
    0.14 * strength
  );
  drawBlob(
    ctx,
    cssW * (0.76 + 0.15 * Math.cos(phase * 0.55)),
    cssH * (0.72 + 0.15 * Math.sin(phase * 0.75)),
    maxR * 0.9,
    colors.ping,
    0.12 * strength
  );
  drawBlob(
    ctx,
    cssW * (0.68 + 0.18 * Math.sin(phase * 0.42 + 1.4)),
    cssH * (0.22 + 0.14 * Math.cos(phase * 0.60 + 0.8)),
    maxR * 0.75,
    colors.accent,
    0.09 * strength
  );
  drawBlob(
    ctx,
    cssW * (0.22 + 0.14 * Math.cos(phase * 0.48 + 2.1)),
    cssH * (0.78 + 0.14 * Math.sin(phase * 0.52 + 1.1)),
    maxR * 0.7,
    colors.ping,
    0.08 * strength
  );

  const pattern = ensureGrainPattern(ctx);
  if (pattern) {
    ctx.save();
    ctx.globalAlpha = 0.026 * strength;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.restore();
  }
}

function shouldAnimate(): boolean {
  if (fromColors !== null && toColors !== null) return true;
  if (atmosphere <= 0 || !motion) return false;
  return document.hasFocus() && !document.hidden;
}

function tick(now: number): void {
  rafId = null;
  if (!shouldAnimate()) return;
  if (now - lastDraw >= FRAME_MS) {
    const dt = lastDraw === 0 ? 0.033 : Math.min(0.1, (now - lastDraw) / 1000);
    lastDraw = now;
    if (motion && atmosphere > 0 && document.hasFocus() && !document.hidden) {
      phase += dt * 0.28;
    }
    drawFrame(now);
  }
  if (shouldAnimate()) {
    rafId = window.requestAnimationFrame(tick);
  }
}

function ensureLoop(): void {
  if (shouldAnimate()) {
    if (rafId === null) {
      lastDraw = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  } else if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function syncSize(): void {
  if (!canvas || !canvas.parentElement || !ctx) return;
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cssW = Math.max(1, Math.floor(rect.width));
  cssH = Math.max(1, Math.floor(rect.height));
  const pw = Math.floor(cssW * dpr);
  const ph = Math.floor(cssH * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFrame(performance.now());
  }
}

export function initBackdrop(initialAtmosphere: number, initialMotion: boolean): void {
  const app = document.getElementById("app");
  if (!app) return;

  atmosphere = Math.max(0, Math.min(10, Math.round(initialAtmosphere)));
  motion = initialMotion;
  currentColors = readThemeColors();

  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.id = "ink-backdrop";
    Object.assign(canvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      zIndex: "0",
      pointerEvents: "none",
    });
    app.insertBefore(canvas, app.firstChild);
    ctx = canvas.getContext("2d");

    resizeObs = new ResizeObserver(() => syncSize());
    resizeObs.observe(app);

    window.addEventListener("focus", ensureLoop);
    window.addEventListener("blur", ensureLoop);
    document.addEventListener("visibilitychange", ensureLoop);
  }

  syncSize();
  drawFrame(performance.now());
  ensureLoop();
}

export function setBackdropOptions(nextAtmosphere: number, nextMotion: boolean): void {
  atmosphere = Math.max(0, Math.min(10, Math.round(nextAtmosphere)));
  motion = nextMotion;
  drawFrame(performance.now());
  ensureLoop();
}

export function notifyBackdropThemeChange(): void {
  const next = readThemeColors();
  if (!motion) {
    fromColors = null;
    toColors = null;
    currentColors = next;
    drawFrame(performance.now());
    return;
  }
  fromColors = currentColors ?? next;
  toColors = next;
  fadeStart = performance.now();
  ensureLoop();
}
