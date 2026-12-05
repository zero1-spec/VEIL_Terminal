// Settings: look only. Stored in localStorage key "veil:settings".
// No imports from other src modules — no import cycle.

export interface VeilSettings {
  radius: number;
  opacity: number;
  borderWidth: number;
  blur: boolean;
}

export const DEFAULTS: VeilSettings = { radius: 12, opacity: 72, borderWidth: 1, blur: false };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function loadSettings(): VeilSettings {
  try {
    const raw = localStorage.getItem("veil:settings");
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const s: VeilSettings = { ...DEFAULTS, ...parsed };
      const radius = Number(s.radius);
      const opacity = Number(s.opacity);
      const borderWidth = Number(s.borderWidth);
      const blur = s.blur === true;
      return {
        radius: clamp(Number.isFinite(radius) ? radius : DEFAULTS.radius, 0, 30),
        opacity: clamp(Number.isFinite(opacity) ? opacity : DEFAULTS.opacity, 0, 100),
        borderWidth: clamp(Number.isFinite(borderWidth) ? borderWidth : DEFAULTS.borderWidth, 0, 4),
        blur,
      };
    }
  } catch (_err) {
    // Malformed stored settings: fall back to defaults.
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: VeilSettings): void {
  try {
    localStorage.setItem("veil:settings", JSON.stringify(s));
  } catch (err) {
    console.error("failed to save settings:", err);
  }
}

export function applySettings(s: VeilSettings): void {
  const root = document.documentElement;
  root.style.setProperty("--radius", `${s.radius}px`);
  root.style.setProperty("--bg-alpha", String(s.opacity));
  root.style.setProperty("--border-w", `${s.borderWidth}px`);
}

// --- Settings panel UI ---

let overlay: HTMLElement | null = null;
let onClose: (() => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

export function isSettingsOpen(): boolean {
  return overlay !== null;
}

export function setSettingsOnClose(cb: () => void): void {
  onClose = cb;
}

let blurCallback: ((enabled: boolean, opacity: number) => void) | null = null;
let blurDebounce: number | null = null;

export function setBlurCallback(cb: (enabled: boolean, opacity: number) => void): void {
  blurCallback = cb;
}

function callBlur(enabled: boolean, opacity: number): void {
  if (blurCallback) blurCallback(enabled, opacity);
}

export function closeSettings(): void {
  if (!overlay) return;
  if (keydownHandler) {
    window.removeEventListener("keydown", keydownHandler, true);
    keydownHandler = null;
  }
  overlay.remove();
  overlay = null;
  if (onClose) {
    const cb = onClose;
    onClose = null;
    cb();
  }
}

export function toggleSettings(): void {
  if (overlay) {
    closeSettings();
    return;
  }
  openSettings();
}

function openSettings(): void {
  let current = loadSettings();
  applySettings(current);

  const backdrop = document.createElement("div");
  Object.assign(backdrop.style, {
    position: "fixed",
    inset: "0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: "9200",
    background: "color-mix(in srgb, var(--bg) 40%, transparent)",
    pointerEvents: "auto",
  });

  const box = document.createElement("div");
  Object.assign(box.style, {
    width: "min(420px, 90vw)",
    padding: "16px",
    borderRadius: "12px",
    border: "1px solid var(--accent)",
    background: "color-mix(in srgb, var(--bg) 88%, transparent)",
    color: "var(--fg)",
    fontSize: "13px",
    fontFamily: "inherit",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  });

  const title = document.createElement("div");
  title.textContent = "Veil settings";
  Object.assign(title.style, { fontWeight: "bold", color: "var(--accent)" });
  box.appendChild(title);

  const valueEls: HTMLDivElement[] = [];

  function addRow(
    label: string,
    min: number,
    max: number,
    read: (s: VeilSettings) => number,
    write: (v: number, s: VeilSettings) => void,
  ): HTMLInputElement {
    const row = document.createElement("div");
    Object.assign(row.style, { display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" });

    const labelEl = document.createElement("div");
    labelEl.textContent = label;
    Object.assign(labelEl.style, { color: "var(--fg)", width: "130px", flexShrink: "0" });
    row.appendChild(labelEl);

    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.value = String(read(current));
    Object.assign(input.style, {
      accentColor: "var(--accent)",
      flex: "1",
      height: "6px",
      cursor: "pointer",
    });
    row.appendChild(input);

    const valueEl = document.createElement("div");
    valueEl.textContent = String(read(current));
    Object.assign(valueEl.style, { color: "var(--dim)", width: "28px", textAlign: "right", flexShrink: "0" });
    row.appendChild(valueEl);
    valueEls.push(valueEl);

    input.addEventListener("input", (ev) => {
      const v = Number((ev.target as HTMLInputElement).value);
      write(v, current);
      valueEl.textContent = String(v);
      applySettings(current);
      saveSettings(current);
    });

    box.appendChild(row);
    return input;
  }

  const radiusInput = addRow("Corner radius", 0, 30, (s) => s.radius, (v, s) => {
    s.radius = v;
  });
  const transparencyInput = addRow("Transparency", 0, 100, (s) => 100 - s.opacity, (v, s) => {
    s.opacity = 100 - v;
  });
  transparencyInput.addEventListener("input", () => {
    if (current.blur) {
      if (blurDebounce) clearTimeout(blurDebounce);
      blurDebounce = setTimeout(() => {
        callBlur(current.blur, current.opacity);
      }, 80);
    }
  });
  const borderInput = addRow("Border thickness", 0, 4, (s) => s.borderWidth, (v, s) => {
    s.borderWidth = v;
  });

  const blurRow = document.createElement("div");
  Object.assign(blurRow.style, { display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" });

  const blurLabel = document.createElement("div");
  blurLabel.textContent = "Blur";
  Object.assign(blurLabel.style, { color: "var(--fg)", width: "130px", flexShrink: "0" });
  blurRow.appendChild(blurLabel);

  const blurInput = document.createElement("input");
  blurInput.type = "checkbox";
  blurInput.checked = current.blur;
  Object.assign(blurInput.style, { accentColor: "var(--accent)", flexShrink: "0" });
  blurRow.appendChild(blurInput);

  const blurValue = document.createElement("div");
  blurValue.textContent = current.blur ? "on" : "off";
  Object.assign(blurValue.style, { color: "var(--dim)", width: "28px", textAlign: "right", flexShrink: "0" });
  blurRow.appendChild(blurValue);

  blurInput.addEventListener("change", () => {
    current.blur = blurInput.checked;
    blurValue.textContent = current.blur ? "on" : "off";
    saveSettings(current);
    callBlur(current.blur, current.opacity);
  });

  box.appendChild(blurRow);

  const reset = document.createElement("button");
  reset.textContent = "Reset to defaults";
  Object.assign(reset.style, { marginTop: "8px", alignSelf: "flex-start" });
  reset.addEventListener("click", () => {
    current = { ...DEFAULTS };
    radiusInput.value = String(current.radius);
    transparencyInput.value = String(100 - current.opacity);
    borderInput.value = String(current.borderWidth);
    blurInput.checked = current.blur;
    valueEls[0].textContent = String(current.radius);
    valueEls[1].textContent = String(100 - current.opacity);
    valueEls[2].textContent = String(current.borderWidth);
    blurValue.textContent = current.blur ? "on" : "off";
    applySettings(current);
    saveSettings(current);
    callBlur(current.blur, current.opacity);
  });
  box.appendChild(reset);

  const hint = document.createElement("div");
  hint.textContent = "Esc or Ctrl+, to close";
  Object.assign(hint.style, { marginTop: "8px", fontSize: "11px", color: "var(--dim)" });
  box.appendChild(hint);

  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  overlay = backdrop;

  const handler = (e: KeyboardEvent) => {
    if (e.code === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSettings();
      return;
    }
    if (
      e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey &&
      !e.metaKey &&
      e.code === "Comma" &&
      e.type === "keydown"
    ) {
      e.preventDefault();
      e.stopPropagation();
      closeSettings();
      return;
    }
  };
  window.addEventListener("keydown", handler, true);
  keydownHandler = handler;

  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) closeSettings();
  });
}
