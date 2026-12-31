// Interactive Matrix digital rain overlay for Veil.
// 100% original canvas implementation following the veilwave.ts tool architecture.

type MatrixColorMode = "accent" | "green" | "cyan" | "amber" | "rainbow";
type MatrixCharset = "katakana" | "ascii" | "binary" | "hex";

const COLOR_MODES: MatrixColorMode[] = ["accent", "green", "cyan", "amber", "rainbow"];
const CHARSETS: MatrixCharset[] = ["katakana", "ascii", "binary", "hex"];

const CHAR_POOLS: Record<MatrixCharset, string> = {
  katakana:
    "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789",
  ascii:
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$%&*+=-:/<>?",
  binary: "01",
  hex: "0123456789ABCDEF",
};

interface Drop {
  y: number;
  speed: number;
  len: number;
  chars: string[];
  hueOffset: number;
}

function pickChar(pool: string): string {
  return pool[Math.floor(Math.random() * pool.length)];
}

export function openVeilMatrix(
  container: HTMLElement,
  motionEnabled: () => boolean,
  onClose: () => void
): () => void {
  const overlay = document.createElement("div");
  overlay.className = "veil-tool-overlay";
  overlay.tabIndex = 0;

  const header = document.createElement("div");
  header.className = "vt-header";

  const canvasWrap = document.createElement("div");
  canvasWrap.className = "vm-wrap";

  const canvas = document.createElement("canvas");
  canvas.className = "vm-canvas";
  const ctx = canvas.getContext("2d");

  const pausedBadge = document.createElement("div");
  pausedBadge.className = "vm-paused";
  pausedBadge.textContent = "PAUSED  ·  press Space to resume";
  pausedBadge.style.display = "none";

  canvasWrap.appendChild(canvas);
  canvasWrap.appendChild(pausedBadge);

  const footer = document.createElement("div");
  footer.className = "vt-footer";
  footer.textContent =
    "q/Esc quit  ·  c color  ·  m charset  ·  ↑/↓ speed  ·  ←/→ density & trail  ·  b bold glow  ·  Space pause";

  overlay.appendChild(header);
  overlay.appendChild(canvasWrap);
  overlay.appendChild(footer);
  container.appendChild(overlay);

  let colorMode: MatrixColorMode = "accent";
  let charset: MatrixCharset = "katakana";
  let speedMult = 1.0; // 0.3 .. 2.5
  let density = 1.0; // 0.4 .. 1.6 (affects active column count & trail length)
  let boldGlow = true;
  let paused = false;
  let closed = false;
  let rafId: number | null = null;
  let lastTs = 0;
  let viewW = 1;
  let viewH = 1;
  let fontSize = 15;
  let colStep = 16;
  let rowStep = 18;
  let cols = 1;
  let drops: Drop[] = [];

  const updateHeader = () => {
    const state = paused ? "paused" : "live";
    const glow = boldGlow ? "glow on" : "glow off";
    header.textContent =
      `veilmatrix  ·  ${colorMode}  ·  ${charset}  ·  speed ${speedMult.toFixed(1)}x  ·  density ${Math.round(density * 100)}%  ·  ${glow}  ·  ${state}`;
  };
  updateHeader();

  const readCss = (name: string, fallback: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  let cachedAccent = readCss("--accent", "#b4befe");
  let cachedBg = readCss("--bg", "#1e1e2e");
  let cachedFg = readCss("--fg", "#cdd6f4");

  const themeObs = new MutationObserver(() => {
    cachedAccent = readCss("--accent", "#b4befe");
    cachedBg = readCss("--bg", "#1e1e2e");
    cachedFg = readCss("--fg", "#cdd6f4");
    if (!closed && (paused || !motionEnabled())) renderFrame(0);
  });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });

  const makeDrop = (randomStart: boolean): Drop => {
    const pool = CHAR_POOLS[charset];
    const maxRows = Math.max(8, Math.ceil(viewH / rowStep));
    const baseLen = Math.round((8 + Math.random() * 14) * density);
    const len = Math.max(4, Math.min(maxRows + 8, baseLen));
    const chars: string[] = [];
    for (let i = 0; i < len; i++) chars.push(pickChar(pool));
    return {
      y: randomStart ? Math.random() * maxRows : -Math.random() * (maxRows * 0.6),
      speed: 0.38 + Math.random() * 0.62,
      len,
      chars,
      hueOffset: Math.random() * 360,
    };
  };

  const rebuildDrops = (preserveExisting: boolean) => {
    cols = Math.max(1, Math.floor(viewW / colStep));
    const next: Drop[] = [];
    for (let i = 0; i < cols; i++) {
      if (preserveExisting && drops[i]) {
        const d = drops[i];
        const targetLen = Math.max(4, Math.min(48, Math.round((8 + ((i * 7) % 14)) * density)));
        const pool = CHAR_POOLS[charset];
        while (d.chars.length < targetLen) d.chars.push(pickChar(pool));
        if (d.chars.length > targetLen) d.chars.length = targetLen;
        d.len = targetLen;
        next.push(d);
      } else {
        next.push(makeDrop(true));
      }
    }
    drops = next;
  };

  const refreshCharsets = () => {
    const pool = CHAR_POOLS[charset];
    for (const d of drops) {
      for (let i = 0; i < d.chars.length; i++) {
        d.chars[i] = pickChar(pool);
      }
    }
  };

  const syncSize = () => {
    const rect = canvasWrap.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const resized =
      w !== viewW ||
      h !== viewH ||
      canvas.width !== Math.floor(w * dpr) ||
      canvas.height !== Math.floor(h * dpr);
    if (resized) {
      viewW = w;
      viewH = h;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      fontSize = w < 420 ? 12 : 15;
      colStep = fontSize + 1;
      rowStep = fontSize + 3;
      rebuildDrops(drops.length > 0);
    }
    return { w, h };
  };

  const resizeObs = new ResizeObserver(() => {
    if (closed) return;
    syncSize();
    if (paused || !motionEnabled()) renderFrame(0);
  });
  resizeObs.observe(canvasWrap);

  const getColor = (colIdx: number, rowIdx: number, t: number, totalCols: number): string => {
    switch (colorMode) {
      case "green":
        return "#4ade80";
      case "cyan":
        return "#22d3ee";
      case "amber":
        return "#fbbf24";
      case "rainbow": {
        const hue = (colIdx / Math.max(1, totalCols) * 280 + rowIdx * 6 + t * 40) % 360;
        return `hsl(${Math.round(hue)}, 86%, 66%)`;
      }
      case "accent":
      default:
        return cachedAccent;
    }
  };

  const isColumnActive = (colIdx: number): boolean => {
    if (density >= 1.0) return true;
    // Deterministic hash so toggling density smoothly adds/removes columns.
    const hash = ((colIdx * 2654435761) >>> 0) / 4294967295;
    return hash <= Math.max(0.25, density);
  };

  const renderFrame = (dtSec: number) => {
    if (!ctx) return;
    const { w, h } = syncSize();
    const t = performance.now() / 1000;
    const pool = CHAR_POOLS[charset];
    const motion = motionEnabled();

    ctx.fillStyle = cachedBg;
    ctx.fillRect(0, 0, w, h);

    ctx.textBaseline = "top";
    ctx.textAlign = "center";
    const fontFamily = '"JetBrains Mono", "Cascadia Mono", Consolas, monospace';

    const maxRows = Math.ceil(h / rowStep) + 2;
    const advance = motion && !paused ? dtSec * 14 * speedMult : 0;

    for (let c = 0; c < cols; c++) {
      if (!isColumnActive(c)) continue;
      const d = drops[c];
      const x = c * colStep + colStep / 2;

      if (advance > 0) {
        d.y += d.speed * advance;
        // Subtly mutate a character inside the stream for shimmer.
        if (Math.random() < 0.08 * speedMult && d.chars.length > 0) {
          const mutIdx = Math.floor(Math.random() * d.chars.length);
          d.chars[mutIdx] = pickChar(pool);
        }
        if (d.y - d.len > maxRows) {
          drops[c] = makeDrop(false);
          continue;
        }
      }

      const headRow = Math.floor(d.y);
      const colColor = getColor(c, headRow, t, cols);

      for (let i = 0; i < d.len; i++) {
        const row = headRow - i;
        if (row < -1 || row > maxRows) continue;
        const y = row * rowStep;
        const ch = d.chars[i % d.chars.length];
        const ratio = i / Math.max(1, d.len - 1);

        if (i === 0) {
          ctx.font = `${boldGlow ? "700" : "400"} ${fontSize}px ${fontFamily}`;
          ctx.globalAlpha = 1;
          ctx.fillStyle = boldGlow ? "#ffffff" : cachedFg;
          if (boldGlow) {
            ctx.shadowColor = colColor;
            ctx.shadowBlur = 10;
          }
          ctx.fillText(ch, x, y);
          if (boldGlow) ctx.shadowBlur = 0;
        } else {
          ctx.font = `400 ${fontSize}px ${fontFamily}`;
          ctx.globalAlpha = Math.max(0.06, (1 - ratio) * 0.88);
          ctx.fillStyle = colorMode === "rainbow" ? getColor(c, row, t, cols) : colColor;
          ctx.fillText(ch, x, y);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  };

  const schedule = () => {
    if (closed || paused || document.hidden || !motionEnabled()) {
      rafId = null;
      return;
    }
    rafId = window.requestAnimationFrame(tick);
  };

  const tick = (ts: number) => {
    if (closed) return;
    if (paused || document.hidden || !motionEnabled()) {
      rafId = null;
      lastTs = 0;
      return;
    }
    const dtSec = lastTs === 0 ? 1 / 60 : Math.min(0.08, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    renderFrame(dtSec);
    schedule();
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTs = 0;
    } else if (!closed && !paused && rafId === null) {
      lastTs = 0;
      schedule();
    }
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  syncSize();
  renderFrame(0);
  schedule();

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    document.removeEventListener("visibilitychange", onVisibilityChange);
    resizeObs.disconnect();
    themeObs.disconnect();
    overlay.removeEventListener("keydown", onKey);
    overlay.remove();
    onClose();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.type !== "keydown") return;
    // Let global Veil shortcuts (F1 help, Ctrl+, settings, Ctrl+Shift+P palette) bubble.
    if (
      e.code === "F1" ||
      (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === "Comma") ||
      (e.ctrlKey && e.shiftKey && e.code === "KeyP")
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const k = e.key.toLowerCase();
    if (k === "q" || e.code === "Escape") {
      if (!e.repeat) cleanup();
      return;
    }
    if (k === "c" && !e.repeat) {
      colorMode = COLOR_MODES[(COLOR_MODES.indexOf(colorMode) + 1) % COLOR_MODES.length];
      updateHeader();
      if (paused || !motionEnabled()) renderFrame(0);
    } else if (k === "m" && !e.repeat) {
      charset = CHARSETS[(CHARSETS.indexOf(charset) + 1) % CHARSETS.length];
      refreshCharsets();
      updateHeader();
      if (paused || !motionEnabled()) renderFrame(0);
    } else if (k === "b" && !e.repeat) {
      boldGlow = !boldGlow;
      updateHeader();
      if (paused || !motionEnabled()) renderFrame(0);
    } else if (e.code === "Space" && !e.repeat) {
      paused = !paused;
      pausedBadge.style.display = paused ? "block" : "none";
      updateHeader();
      if (!paused) {
        lastTs = 0;
        schedule();
      } else if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (e.code === "ArrowUp") {
      speedMult = Math.min(2.5, Math.round((speedMult + 0.1) * 10) / 10);
      updateHeader();
    } else if (e.code === "ArrowDown") {
      speedMult = Math.max(0.3, Math.round((speedMult - 0.1) * 10) / 10);
      updateHeader();
    } else if (e.code === "ArrowRight") {
      density = Math.min(1.6, Math.round((density + 0.1) * 10) / 10);
      rebuildDrops(true);
      updateHeader();
      if (paused || !motionEnabled()) renderFrame(0);
    } else if (e.code === "ArrowLeft") {
      density = Math.max(0.4, Math.round((density - 0.1) * 10) / 10);
      rebuildDrops(true);
      updateHeader();
      if (paused || !motionEnabled()) renderFrame(0);
    }
  };

  overlay.addEventListener("keydown", onKey);
  overlay.focus();
  return cleanup;
}
