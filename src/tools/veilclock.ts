export type ClockMode = "clock" | "timer" | "stopwatch";

const DIGITS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
};

export function openVeilClock(
  container: HTMLElement,
  onClose: () => void
): () => void {
  const overlay = document.createElement("div");
  overlay.className = "veil-tool-overlay";
  overlay.tabIndex = 0;

  let mode: ClockMode = "clock";
  let use24h = true;
  let showSeconds = true;

  // Timer (default 5 min) & Stopwatch state
  let timerRemainingMs = 5 * 60 * 1000;
  let swElapsedMs = 0;
  let running = false;
  let lastTick = performance.now();

  const header = document.createElement("div");
  header.className = "vt-header";

  const main = document.createElement("div");
  main.className = "vc-center";

  const digitsEl = document.createElement("div");
  digitsEl.className = "vc-digits";

  const dateEl = document.createElement("div");
  dateEl.className = "vc-date";

  main.appendChild(digitsEl);
  main.appendChild(dateEl);

  const footer = document.createElement("div");
  footer.className = "vt-footer";
  footer.textContent =
    "q/Esc quit  ·  m mode  ·  Space start/pause  ·  r reset  ·  s seconds  ·  h 12/24h  ·  ↑/↓ timer min";

  overlay.appendChild(header);
  overlay.appendChild(main);
  overlay.appendChild(footer);
  container.appendChild(overlay);

  let lastText = "";
  let lastDate = "";
  let lastHeader = "";

  const renderGlyphs = (text: string) => {
    if (text === lastText) return;
    lastText = text;
    const frag = document.createDocumentFragment();
    for (const ch of text) {
      const pattern = DIGITS[ch];
      if (!pattern) continue;
      const glyph = document.createElement("div");
      glyph.className = ch === ":" ? "vc-glyph vc-colon" : "vc-glyph";
      for (const row of pattern) {
        for (const bit of row) {
          const cell = document.createElement("span");
          cell.className = bit === "1" ? "vc-px on" : "vc-px";
          glyph.appendChild(cell);
        }
      }
      frag.appendChild(glyph);
    }
    digitsEl.replaceChildren(frag);
  };

  const render = () => {
    const now = performance.now();
    const dt = Math.max(0, now - lastTick);
    lastTick = now;

    if (running) {
      if (mode === "timer") {
        timerRemainingMs = Math.max(0, timerRemainingMs - dt);
        if (timerRemainingMs === 0) running = false;
      } else if (mode === "stopwatch") {
        swElapsedMs += dt;
      }
    }

    const modeLabel = mode.toUpperCase();
    const fmtLabel = mode === "clock" ? (use24h ? "24H" : "12H") : running ? "RUNNING" : "PAUSED";
    const nextHeader = `veilclock  ·  ${modeLabel}  ·  ${fmtLabel}`;
    if (nextHeader !== lastHeader) {
      lastHeader = nextHeader;
      header.textContent = nextHeader;
    }

    let nextDate = "";
    if (mode === "clock") {
      const d = new Date();
      let h = d.getHours();
      let suffix = "";
      if (!use24h) {
        suffix = h >= 12 ? " PM" : " AM";
        h = h % 12 || 12;
      }
      const hh = String(h).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      const ss = String(d.getSeconds()).padStart(2, "0");
      renderGlyphs(showSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`);
      nextDate =
        d.toLocaleDateString(undefined, {
          weekday: "long",
          year: "numeric",
          month: "short",
          day: "numeric",
        }) + suffix;
    } else if (mode === "timer") {
      const totalSec = Math.ceil(timerRemainingMs / 1000);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
      const ss = String(totalSec % 60).padStart(2, "0");
      renderGlyphs(`${mm}:${ss}`);
      nextDate = timerRemainingMs === 0 ? "Time's up!" : "Countdown timer";
    } else {
      const totalSec = Math.floor(swElapsedMs / 1000);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
      const ss = String(totalSec % 60).padStart(2, "0");
      const tenths = Math.floor((swElapsedMs % 1000) / 100);
      renderGlyphs(`${mm}:${ss}`);
      nextDate = `.${tenths}s`;
    }

    if (nextDate !== lastDate) {
      lastDate = nextDate;
      dateEl.textContent = nextDate;
    }
  };

  render();
  const interval = window.setInterval(render, 100);

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    window.clearInterval(interval);
    overlay.removeEventListener("keydown", onKey);
    overlay.remove();
    onClose();
  };

  const onKey = (e: KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (closed) return;
    const k = e.key.toLowerCase();
    if (k === "q" || e.code === "Escape") {
      if (!e.repeat) cleanup();
      return;
    }
    if (k === "m") {
      if (e.repeat) return;
      running = false;
      mode = mode === "clock" ? "timer" : mode === "timer" ? "stopwatch" : "clock";
      render();
      return;
    }
    if (e.code === "Space") {
      if (e.repeat) return;
      if (mode !== "clock") {
        running = !running;
        lastTick = performance.now();
        render();
      }
      return;
    }
    if (k === "r") {
      if (e.repeat) return;
      running = false;
      if (mode === "timer") timerRemainingMs = 5 * 60 * 1000;
      if (mode === "stopwatch") swElapsedMs = 0;
      render();
      return;
    }
    if (k === "s") {
      if (e.repeat) return;
      showSeconds = !showSeconds;
      render();
      return;
    }
    if (k === "h") {
      if (e.repeat) return;
      use24h = !use24h;
      render();
      return;
    }
    if (mode === "timer" && !running) {
      if (e.code === "ArrowUp") {
        timerRemainingMs = Math.min(99 * 60 * 1000, timerRemainingMs + 60 * 1000);
        render();
      } else if (e.code === "ArrowDown") {
        timerRemainingMs = Math.max(60 * 1000, timerRemainingMs - 60 * 1000);
        render();
      }
    }
  };

  overlay.addEventListener("keydown", onKey);
  overlay.focus();
  return cleanup;
}
