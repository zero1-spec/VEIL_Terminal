import { invoke, listen, type UnlistenFn } from "../tauri-shim";

type ColorStyle = "gradient" | "accent" | "rainbow";

export function openVeilWave(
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
  canvasWrap.className = "vw-wrap";

  const canvas = document.createElement("canvas");
  canvas.className = "vw-canvas";
  const ctx = canvas.getContext("2d");

  const statusMsg = document.createElement("div");
  statusMsg.className = "vw-status";
  statusMsg.textContent = "Starting WASAPI loopback audio capture…";

  canvasWrap.appendChild(canvas);
  canvasWrap.appendChild(statusMsg);

  const footer = document.createElement("div");
  footer.className = "vt-footer";
  footer.textContent =
    "q/Esc quit  ·  ↑/↓ sensitivity  ·  ←/→ bars (32–96)  ·  c colour style";

  overlay.appendChild(header);
  overlay.appendChild(canvasWrap);
  overlay.appendChild(footer);
  container.appendChild(overlay);

  let barCount = 48;
  let sensitivity = 1.2;
  let colorStyle: ColorStyle = "gradient";
  let rawBands: number[] = new Array(96).fill(0);
  let displayBars: number[] = new Array(96).fill(0);
  let hasSignal = false;
  let errorText: string | null = null;
  let rafId: number | null = null;
  let unlistenBands: UnlistenFn | null = null;
  let unlistenErr: UnlistenFn | null = null;
  let closed = false;

  const updateHeader = () => {
    header.textContent = `veilwave  ·  ${barCount} bars  ·  sens ${sensitivity.toFixed(1)}x  ·  ${colorStyle}`;
  };
  updateHeader();

  let viewW = 1;
  let viewH = 1;
  const syncSize = () => {
    const rect = canvasWrap.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = Math.max(1, Math.floor(rect.width));
    viewH = Math.max(1, Math.floor(rect.height));
    const pw = Math.floor(viewW * dpr);
    const ph = Math.floor(viewH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };
  syncSize();

  const resizeObs = new ResizeObserver(() => syncSize());
  resizeObs.observe(canvasWrap);

  const readCss = (name: string, fallback: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  let cachedAccent = readCss("--accent", "#b4befe");
  let cachedPing = readCss("--ping", "#f5c2e7");
  let cachedFg = readCss("--fg", "#cdd6f4");
  const refreshThemeColors = () => {
    cachedAccent = readCss("--accent", "#b4befe");
    cachedPing = readCss("--ping", "#f5c2e7");
    cachedFg = readCss("--fg", "#cdd6f4");
  };
  const themeObs = new MutationObserver(refreshThemeColors);
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });

  const draw = () => {
    if (closed) return;
    rafId = window.requestAnimationFrame(draw);
    if (!ctx || document.hidden) return;

    const w = viewW;
    const h = viewH;
    ctx.clearRect(0, 0, w, h);

    if (errorText) {
      statusMsg.style.display = "block";
      statusMsg.textContent = errorText;
      return;
    }

    const accent = cachedAccent;
    const ping = cachedPing;
    const fg = cachedFg;

    const gap = 3;
    const totalGap = gap * (barCount - 1);
    const barW = Math.max(2, (w - totalGap) / barCount);
    const smooth = motionEnabled() ? 0.32 : 1.0;

    let maxVal = 0;
    for (let i = 0; i < barCount; i++) {
      const srcIdx = Math.min(rawBands.length - 1, Math.floor((i / barCount) * rawBands.length));
      const target = Math.min(1, rawBands[srcIdx] * sensitivity);
      displayBars[i] = displayBars[i] + (target - displayBars[i]) * smooth;
      if (displayBars[i] > maxVal) maxVal = displayBars[i];
    }

    if (!hasSignal || maxVal < 0.005) {
      statusMsg.style.display = "block";
      statusMsg.textContent = "No audio playing — play audio on the default output device";
    } else {
      statusMsg.style.display = "none";
    }

    for (let i = 0; i < barCount; i++) {
      const val = Math.max(0.02, displayBars[i]);
      const barH = Math.max(3, val * (h - 16));
      const x = i * (barW + gap);
      const y = h - barH;

      if (colorStyle === "accent") {
        ctx.fillStyle = accent;
      } else if (colorStyle === "rainbow") {
        const hue = Math.round((i / barCount) * 300);
        ctx.fillStyle = `hsl(${hue}, 78%, 68%)`;
      } else {
        const grad = ctx.createLinearGradient(0, h, 0, y);
        grad.addColorStop(0, accent);
        grad.addColorStop(0.7, ping);
        grad.addColorStop(1, fg);
        ctx.fillStyle = grad;
      }

      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, Math.min(3, barW / 2));
      ctx.fill();
    }
  };

  rafId = window.requestAnimationFrame(draw);

  Promise.all([
    listen<number[]>("veilwave-bands", (ev) => {
      rawBands = ev.payload;
      hasSignal = true;
      errorText = null;
    }),
    listen<string>("veilwave-error", (ev) => {
      errorText = ev.payload;
    }),
  ])
    .then(([u1, u2]) => {
      if (closed) {
        u1();
        u2();
        return;
      }
      unlistenBands = u1;
      unlistenErr = u2;
      return invoke("audio_start");
    })
    .catch((err) => {
      errorText = `Audio capture unavailable: ${err}`;
    });

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    resizeObs.disconnect();
    themeObs.disconnect();
    unlistenBands?.();
    unlistenErr?.();
    invoke("audio_stop").catch(console.error);
    overlay.removeEventListener("keydown", onKey);
    overlay.remove();
    onClose();
  };

  const onKey = (e: KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const k = e.key.toLowerCase();
    if (k === "q" || e.code === "Escape") {
      cleanup();
      return;
    }
    if (e.code === "ArrowUp") {
      sensitivity = Math.min(3.0, sensitivity + 0.2);
      updateHeader();
    } else if (e.code === "ArrowDown") {
      sensitivity = Math.max(0.4, sensitivity - 0.2);
      updateHeader();
    } else if (e.code === "ArrowRight") {
      barCount = Math.min(96, barCount + 8);
      updateHeader();
    } else if (e.code === "ArrowLeft") {
      barCount = Math.max(32, barCount - 8);
      updateHeader();
    } else if (k === "c") {
      colorStyle =
        colorStyle === "gradient" ? "accent" : colorStyle === "accent" ? "rainbow" : "gradient";
      updateHeader();
    }
  };

  overlay.addEventListener("keydown", onKey);
  overlay.focus();
  return cleanup;
}
