// Settings: look only. Stored in localStorage key "veil:settings".
// No imports from other src modules — no import cycle.

export type CursorStyle = "block" | "bar" | "underline";

export interface VeilSettings {
  borderWidth: number;
  atmosphere: number;
  motion: boolean;
  cursorStyle: CursorStyle;
  cursorBlink: boolean;
}

export const DEFAULTS: VeilSettings = {
  borderWidth: 1,
  atmosphere: 5,
  motion: true,
  cursorStyle: "block",
  cursorBlink: true,
};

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
      const borderWidth = Number(s.borderWidth);
      const atmosphere = Number(s.atmosphere);
      const motion = s.motion !== false;
      const cursorStyle: CursorStyle =
        s.cursorStyle === "bar" || s.cursorStyle === "underline" ? s.cursorStyle : "block";
      const cursorBlink = s.cursorBlink !== false;
      return {
        borderWidth: clamp(Number.isFinite(borderWidth) ? borderWidth : DEFAULTS.borderWidth, 0, 4),
        atmosphere: clamp(
          Math.round(Number.isFinite(atmosphere) ? atmosphere : DEFAULTS.atmosphere),
          0,
          10
        ),
        motion,
        cursorStyle,
        cursorBlink,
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

let backdropCallback: ((atmosphere: number, motion: boolean) => void) | null = null;
let cursorCallback: ((style: CursorStyle, blink: boolean) => void) | null = null;
let themeHandlers: {
  list: () => string[];
  get: () => string;
  set: (name: string) => void;
} | null = null;

export function setBackdropCallback(cb: (atmosphere: number, motion: boolean) => void): void {
  backdropCallback = cb;
}

export function setCursorCallback(cb: (style: CursorStyle, blink: boolean) => void): void {
  cursorCallback = cb;
}

export function setThemeHandlers(h: {
  list: () => string[];
  get: () => string;
  set: (name: string) => void;
}): void {
  themeHandlers = h;
}

export function applySettings(s: VeilSettings): void {
  const root = document.documentElement;
  root.style.setProperty("--border-w", `${s.borderWidth}px`);
  backdropCallback?.(s.atmosphere, s.motion);
  cursorCallback?.(s.cursorStyle, s.cursorBlink);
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

function makeSelect(): HTMLSelectElement {
  const sel = document.createElement("select");
  Object.assign(sel.style, {
    flex: "1",
    background: "var(--selection)",
    color: "var(--fg)",
    border: "1px solid var(--dim)",
    borderRadius: "6px",
    padding: "4px 8px",
    fontFamily: "inherit",
    fontSize: "12px",
    cursor: "pointer",
  });
  return sel;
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
    background: "color-mix(in srgb, var(--bg) 50%, transparent)",
    pointerEvents: "auto",
  });

  const box = document.createElement("div");
  Object.assign(box.style, {
    width: "min(400px, 90vw)",
    padding: "16px",
    borderRadius: "8px",
    border: "1px solid var(--accent)",
    background: "var(--bg)",
    color: "var(--fg)",
    fontSize: "13px",
    fontFamily: "inherit",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  });

  const title = document.createElement("div");
  title.textContent = "Veil settings";
  Object.assign(title.style, { fontWeight: "bold", color: "var(--accent)", fontSize: "14px" });
  box.appendChild(title);

  // Theme select (if wired)
  let themeSelect: HTMLSelectElement | null = null;
  if (themeHandlers) {
    const row = document.createElement("div");
    Object.assign(row.style, { display: "flex", alignItems: "center", gap: "10px" });
    const lbl = document.createElement("div");
    lbl.textContent = "Theme";
    Object.assign(lbl.style, { color: "var(--fg)", width: "130px", flexShrink: "0" });
    row.appendChild(lbl);

    const sel = makeSelect();
    for (const name of themeHandlers.list()) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      sel.appendChild(opt);
    }
    sel.value = themeHandlers.get();
    sel.addEventListener("change", () => {
      themeHandlers?.set(sel.value);
    });
    row.appendChild(sel);
    box.appendChild(row);
    themeSelect = sel;
  }

  const valueEls: HTMLDivElement[] = [];

  function addRow(
    label: string,
    min: number,
    max: number,
    read: (s: VeilSettings) => number,
    write: (v: number, s: VeilSettings) => void
  ): HTMLInputElement {
    const row = document.createElement("div");
    Object.assign(row.style, { display: "flex", alignItems: "center", gap: "10px" });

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

  const atmosphereInput = addRow("Atmosphere", 0, 10, (s) => s.atmosphere, (v, s) => {
    s.atmosphere = v;
  });
  const borderInput = addRow("Border thickness", 0, 4, (s) => s.borderWidth, (v, s) => {
    s.borderWidth = v;
  });

  // Cursor style select
  const cursorRow = document.createElement("div");
  Object.assign(cursorRow.style, { display: "flex", alignItems: "center", gap: "10px" });
  const cursorLbl = document.createElement("div");
  cursorLbl.textContent = "Cursor style";
  Object.assign(cursorLbl.style, { color: "var(--fg)", width: "130px", flexShrink: "0" });
  cursorRow.appendChild(cursorLbl);

  const cursorSelect = makeSelect();
  for (const style of ["block", "bar", "underline"] as CursorStyle[]) {
    const opt = document.createElement("option");
    opt.value = style;
    opt.textContent = style;
    cursorSelect.appendChild(opt);
  }
  cursorSelect.value = current.cursorStyle;
  cursorSelect.addEventListener("change", () => {
    current.cursorStyle = cursorSelect.value as CursorStyle;
    applySettings(current);
    saveSettings(current);
  });
  cursorRow.appendChild(cursorSelect);
  box.appendChild(cursorRow);

  function addToggle(
    label: string,
    initial: boolean,
    onChange: (val: boolean) => void
  ): { input: HTMLInputElement; valueEl: HTMLDivElement } {
    const row = document.createElement("div");
    Object.assign(row.style, { display: "flex", alignItems: "center", gap: "10px" });

    const lbl = document.createElement("div");
    lbl.textContent = label;
    Object.assign(lbl.style, { color: "var(--fg)", width: "130px", flexShrink: "0" });
    row.appendChild(lbl);

    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = initial;
    Object.assign(input.style, { accentColor: "var(--accent)", flexShrink: "0", cursor: "pointer" });
    row.appendChild(input);

    const valueEl = document.createElement("div");
    valueEl.textContent = initial ? "on" : "off";
    Object.assign(valueEl.style, { color: "var(--dim)", width: "28px", textAlign: "right", flexShrink: "0" });
    row.appendChild(valueEl);

    input.addEventListener("change", () => {
      valueEl.textContent = input.checked ? "on" : "off";
      onChange(input.checked);
    });

    box.appendChild(row);
    return { input, valueEl };
  }

  const blinkToggle = addToggle("Cursor blink", current.cursorBlink, (v) => {
    current.cursorBlink = v;
    applySettings(current);
    saveSettings(current);
  });

  const motionToggle = addToggle("Motion", current.motion, (v) => {
    current.motion = v;
    applySettings(current);
    saveSettings(current);
  });

  const reset = document.createElement("button");
  reset.textContent = "Reset to defaults";
  Object.assign(reset.style, {
    marginTop: "6px",
    alignSelf: "flex-start",
    background: "var(--selection)",
    color: "var(--fg)",
    border: "1px solid var(--dim)",
    borderRadius: "6px",
    padding: "4px 10px",
    fontFamily: "inherit",
    fontSize: "12px",
    cursor: "pointer",
  });
  reset.addEventListener("click", () => {
    current = { ...DEFAULTS };
    atmosphereInput.value = String(current.atmosphere);
    borderInput.value = String(current.borderWidth);
    cursorSelect.value = current.cursorStyle;
    blinkToggle.input.checked = current.cursorBlink;
    motionToggle.input.checked = current.motion;
    valueEls[0].textContent = String(current.atmosphere);
    valueEls[1].textContent = String(current.borderWidth);
    blinkToggle.valueEl.textContent = current.cursorBlink ? "on" : "off";
    motionToggle.valueEl.textContent = current.motion ? "on" : "off";
    if (themeSelect && themeHandlers) {
      themeHandlers.set("catppuccin");
      themeSelect.value = "catppuccin";
    }
    applySettings(current);
    saveSettings(current);
  });
  box.appendChild(reset);

  const hint = document.createElement("div");
  hint.textContent = "Esc or Ctrl+, to close";
  Object.assign(hint.style, { marginTop: "4px", fontSize: "11px", color: "var(--dim)" });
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
