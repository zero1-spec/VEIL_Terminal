// Settings: look, terminal, tools, and fastfetch. Stored in localStorage key "veil:settings".
// No imports from other src modules — no import cycle.

export type CursorStyle = "block" | "bar" | "underline";
export type FastfetchLogo = "auto" | "none" | "windows" | "arch" | "ubuntu" | "small" | "custom";
export type FastfetchKeyStyle = "string" | "icon" | "both";
export type FetchEngine = "veilfetch" | "fastfetch";
export type VeilfetchLogo = "veil" | "windows" | "small" | "none" | "custom";
export type VeilfetchPosition = "left" | "top";
export type CustomLogoStyle = "image" | "art";
export type CustomArtStyle = "colour" | "ascii" | "mono";

export interface CustomLogoOptions {
  width: number;
  rows: number;
  style: CustomLogoStyle;
  cropX: number;
  cropY: number;
  rounded: boolean;
  artStyle: CustomArtStyle;
  removeBg: boolean;
  brightness: number;
  contrast: number;
  invert: boolean;
}

export const DEFAULT_CUSTOM_LOGO: CustomLogoOptions = {
  width: 28,
  rows: 14,
  style: "image",
  cropX: 50,
  cropY: 50,
  rounded: true,
  artStyle: "colour",
  removeBg: true,
  brightness: 0,
  contrast: 0,
  invert: false,
};

export const VEILFETCH_MODULES = [
  "os",
  "host",
  "kernel",
  "uptime",
  "packages",
  "shell",
  "terminal",
  "theme",
  "font",
  "cpu",
  "gpu",
  "memory",
  "disk",
  "battery",
  "localip",
  "resolution",
  "colors",
] as const;

export type VeilfetchModule = (typeof VEILFETCH_MODULES)[number];

export interface VeilfetchSettings {
  logo: VeilfetchLogo;
  position: VeilfetchPosition;
  modules: VeilfetchModule[];
  separator: string;
  keyStyle: FastfetchKeyStyle;
  followTheme: boolean;
  customLogo: CustomLogoOptions;
}

export const FASTFETCH_MODULES = [
  "os",
  "host",
  "kernel",
  "uptime",
  "packages",
  "shell",
  "terminal",
  "cpu",
  "gpu",
  "memory",
  "disk",
  "battery",
  "localip",
] as const;

export type FastfetchModule = (typeof FASTFETCH_MODULES)[number];

export interface FastfetchSettings {
  logo: FastfetchLogo;
  modules: FastfetchModule[];
  separator: string;
  keyStyle: FastfetchKeyStyle;
  useVeilConfig: boolean;
  runAtStartup: boolean;
}

export interface VeilSettings {
  borderWidth: number;
  atmosphere: number;
  motion: boolean;
  cursorStyle: CursorStyle;
  cursorBlink: boolean;
  linuxAliases: boolean;
  fetchEngine: FetchEngine;
  runAtStartup: boolean;
  veilfetch: VeilfetchSettings;
  fastfetch: FastfetchSettings;
}

export const DEFAULT_VEILFETCH: VeilfetchSettings = {
  logo: "veil",
  position: "left",
  modules: [...VEILFETCH_MODULES],
  separator: " -> ",
  keyStyle: "string",
  followTheme: true,
  customLogo: { ...DEFAULT_CUSTOM_LOGO },
};

export const DEFAULT_FASTFETCH: FastfetchSettings = {
  logo: "auto",
  modules: ["os", "host", "kernel", "uptime", "packages", "shell", "terminal", "cpu", "gpu", "memory"],
  separator: " -> ",
  keyStyle: "string",
  useVeilConfig: true,
  runAtStartup: false,
};

export const DEFAULTS: VeilSettings = {
  borderWidth: 1,
  atmosphere: 5,
  motion: true,
  cursorStyle: "block",
  cursorBlink: true,
  linuxAliases: true,
  fetchEngine: "veilfetch",
  runAtStartup: false,
  veilfetch: {
    ...DEFAULT_VEILFETCH,
    modules: [...DEFAULT_VEILFETCH.modules],
    customLogo: { ...DEFAULT_CUSTOM_LOGO },
  },
  fastfetch: { ...DEFAULT_FASTFETCH, modules: [...DEFAULT_FASTFETCH.modules] },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function loadSettings(): VeilSettings {
  try {
    const raw = localStorage.getItem("veil:settings");
    if (!raw) {
      return {
        ...DEFAULTS,
        veilfetch: {
          ...DEFAULT_VEILFETCH,
          modules: [...DEFAULT_VEILFETCH.modules],
          customLogo: { ...DEFAULT_CUSTOM_LOGO },
        },
        fastfetch: { ...DEFAULT_FASTFETCH, modules: [...DEFAULT_FASTFETCH.modules] },
      };
    }
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const s = parsed as Partial<VeilSettings>;
      const borderWidth = Number(s.borderWidth);
      const atmosphere = Number(s.atmosphere);
      const motion = s.motion !== false;
      const cursorStyle: CursorStyle =
        s.cursorStyle === "bar" || s.cursorStyle === "underline" ? s.cursorStyle : "block";
      const cursorBlink = s.cursorBlink !== false;
      const linuxAliases = s.linuxAliases !== false;
      const fetchEngine: FetchEngine = s.fetchEngine === "fastfetch" ? "fastfetch" : "veilfetch";

      const vfRaw = (s.veilfetch && typeof s.veilfetch === "object" ? s.veilfetch : {}) as Partial<VeilfetchSettings>;
      const validVfLogos: VeilfetchLogo[] = ["veil", "windows", "small", "none", "custom"];
      const vfLogo: VeilfetchLogo = validVfLogos.includes(vfRaw.logo as VeilfetchLogo)
        ? (vfRaw.logo as VeilfetchLogo)
        : DEFAULT_VEILFETCH.logo;
      const clRaw = (vfRaw.customLogo && typeof vfRaw.customLogo === "object"
        ? vfRaw.customLogo
        : {}) as Partial<CustomLogoOptions>;
      const customLogo: CustomLogoOptions = {
        width: clamp(
          Math.round(Number.isFinite(Number(clRaw.width)) ? Number(clRaw.width) : DEFAULT_CUSTOM_LOGO.width),
          16,
          60
        ),
        rows: clamp(
          Math.round(Number.isFinite(Number(clRaw.rows)) ? Number(clRaw.rows) : DEFAULT_CUSTOM_LOGO.rows),
          4,
          28
        ),
        style: clRaw.style === "art" ? "art" : "image",
        cropX: clamp(
          Math.round(Number.isFinite(Number(clRaw.cropX)) ? Number(clRaw.cropX) : DEFAULT_CUSTOM_LOGO.cropX),
          0,
          100
        ),
        cropY: clamp(
          Math.round(Number.isFinite(Number(clRaw.cropY)) ? Number(clRaw.cropY) : DEFAULT_CUSTOM_LOGO.cropY),
          0,
          100
        ),
        rounded: clRaw.rounded !== false,
        artStyle:
          clRaw.artStyle === "ascii" || clRaw.artStyle === "mono"
            ? clRaw.artStyle
            : DEFAULT_CUSTOM_LOGO.artStyle,
        removeBg: clRaw.removeBg !== false,
        brightness: clamp(
          Math.round(
            Number.isFinite(Number(clRaw.brightness)) ? Number(clRaw.brightness) : DEFAULT_CUSTOM_LOGO.brightness
          ),
          -100,
          100
        ),
        contrast: clamp(
          Math.round(
            Number.isFinite(Number(clRaw.contrast)) ? Number(clRaw.contrast) : DEFAULT_CUSTOM_LOGO.contrast
          ),
          -100,
          100
        ),
        invert: clRaw.invert === true,
      };
      const vfPos: VeilfetchPosition = vfRaw.position === "top" ? "top" : "left";
      const vfMods: VeilfetchModule[] = Array.isArray(vfRaw.modules)
        ? vfRaw.modules.filter((m): m is VeilfetchModule =>
            (VEILFETCH_MODULES as readonly string[]).includes(m)
          )
        : [...DEFAULT_VEILFETCH.modules];
      const vfSep = typeof vfRaw.separator === "string" ? vfRaw.separator : DEFAULT_VEILFETCH.separator;
      const vfKeyStyle: FastfetchKeyStyle =
        vfRaw.keyStyle === "icon" || vfRaw.keyStyle === "both" ? vfRaw.keyStyle : "string";

      const ffRaw = (s.fastfetch && typeof s.fastfetch === "object" ? s.fastfetch : {}) as Partial<FastfetchSettings>;
      const validLogos: FastfetchLogo[] = ["auto", "none", "windows", "arch", "ubuntu", "small", "custom"];
      const logo: FastfetchLogo = validLogos.includes(ffRaw.logo as FastfetchLogo)
        ? (ffRaw.logo as FastfetchLogo)
        : DEFAULT_FASTFETCH.logo;
      const modules: FastfetchModule[] = Array.isArray(ffRaw.modules)
        ? ffRaw.modules.filter((m): m is FastfetchModule =>
            (FASTFETCH_MODULES as readonly string[]).includes(m)
          )
        : [...DEFAULT_FASTFETCH.modules];
      const separator = typeof ffRaw.separator === "string" ? ffRaw.separator : DEFAULT_FASTFETCH.separator;
      const keyStyle: FastfetchKeyStyle =
        ffRaw.keyStyle === "icon" || ffRaw.keyStyle === "both" ? ffRaw.keyStyle : "string";

      const runAtStartup =
        typeof s.runAtStartup === "boolean"
          ? s.runAtStartup
          : ffRaw.runAtStartup === true;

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
        linuxAliases,
        fetchEngine,
        runAtStartup,
        veilfetch: {
          logo: vfLogo,
          position: vfPos,
          modules: vfMods,
          separator: vfSep,
          keyStyle: vfKeyStyle,
          followTheme: vfRaw.followTheme !== false,
          customLogo,
        },
        fastfetch: {
          logo,
          modules,
          separator,
          keyStyle,
          useVeilConfig: ffRaw.useVeilConfig !== false,
          runAtStartup,
        },
      };
    }
  } catch {
    // Malformed stored settings: fall back to defaults.
  }
  return {
    ...DEFAULTS,
    veilfetch: {
      ...DEFAULT_VEILFETCH,
      modules: [...DEFAULT_VEILFETCH.modules],
      customLogo: { ...DEFAULT_CUSTOM_LOGO },
    },
    fastfetch: { ...DEFAULT_FASTFETCH, modules: [...DEFAULT_FASTFETCH.modules] },
  };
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
let veilfetchSyncCallback: ((vf: VeilfetchSettings) => void) | null = null;
let fastfetchSyncCallback: ((ff: FastfetchSettings) => void) | null = null;
let themeHandlers: {
  list: () => string[];
  get: () => string;
  set: (name: string) => void;
  getAccent?: () => string | null;
  setAccent?: (hex: string | null) => void;
  getSwatches?: (name: string) => string[];
} | null = null;
let fastfetchActions: {
  detect: () => Promise<string | null>;
  install: () => Promise<string>;
  preview: (engine: FetchEngine) => void;
} | null = null;
let openStickerGalleryCb: (() => void) | null = null;
let configActions: {
  openEditor: () => void;
  exportConf: () => void;
  importConf: (text: string) => { ok: boolean; errors: string[] };
} | null = null;

export function setStickerGalleryCallback(cb: () => void): void {
  openStickerGalleryCb = cb;
}

export function setConfigActionsCallback(a: {
  openEditor: () => void;
  exportConf: () => void;
  importConf: (text: string) => { ok: boolean; errors: string[] };
}): void {
  configActions = a;
}
let customLogoActions: {
  processFile: (file: File, opts: CustomLogoOptions, previewTarget: HTMLElement) => Promise<void>;
  reprocess: (opts: CustomLogoOptions, previewTarget: HTMLElement) => Promise<boolean>;
  clear: () => Promise<void>;
  hasSaved: () => Promise<boolean>;
} | null = null;

export function setCustomLogoActions(a: {
  processFile: (file: File, opts: CustomLogoOptions, previewTarget: HTMLElement) => Promise<void>;
  reprocess: (opts: CustomLogoOptions, previewTarget: HTMLElement) => Promise<boolean>;
  clear: () => Promise<void>;
  hasSaved: () => Promise<boolean>;
}): void {
  customLogoActions = a;
}

export function setBackdropCallback(cb: (atmosphere: number, motion: boolean) => void): void {
  backdropCallback = cb;
}

export function setCursorCallback(cb: (style: CursorStyle, blink: boolean) => void): void {
  cursorCallback = cb;
}

export function setVeilfetchSyncCallback(cb: (vf: VeilfetchSettings) => void): void {
  veilfetchSyncCallback = cb;
}

export function setFastfetchSyncCallback(cb: (ff: FastfetchSettings) => void): void {
  fastfetchSyncCallback = cb;
}

export function setThemeHandlers(h: {
  list: () => string[];
  get: () => string;
  set: (name: string) => void;
  getAccent?: () => string | null;
  setAccent?: (hex: string | null) => void;
  getSwatches?: (name: string) => string[];
}): void {
  themeHandlers = h;
}

const OPACITY_STORAGE_KEY = "veil:opacity";

export function loadOpacity(): number {
  try {
    const raw = localStorage.getItem(OPACITY_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 100;
    if (Number.isFinite(parsed)) return Math.max(60, Math.min(100, parsed));
  } catch {
    // Ignore storage errors.
  }
  return 100;
}

let opacityCallback: ((pct: number) => void) | null = null;

export function setOpacityCallback(cb: (pct: number) => void): void {
  opacityCallback = cb;
}

export function applyOpacity(pct: number, notify = false): void {
  const clamped = Math.max(60, Math.min(100, Math.round(pct)));
  document.documentElement.style.setProperty("--veil-opacity", String(clamped / 100));
  const app = document.getElementById("app");
  if (app && app.style.opacity) app.style.opacity = "";
  try {
    localStorage.setItem(OPACITY_STORAGE_KEY, String(clamped));
  } catch {
    // Ignore storage errors.
  }
  if (notify) opacityCallback?.(clamped);
}

export function setFastfetchActions(a: {
  detect: () => Promise<string | null>;
  install: () => Promise<string>;
  preview: (engine: FetchEngine) => void;
}): void {
  fastfetchActions = a;
}

export function applySettings(s: VeilSettings): void {
  const root = document.documentElement;
  root.style.setProperty("--border-w", `${Math.max(0, Math.min(4, s.borderWidth))}px`);
  applyOpacity(loadOpacity());
  backdropCallback?.(s.atmosphere, s.motion);
  cursorCallback?.(s.cursorStyle, s.cursorBlink);
  veilfetchSyncCallback?.(s.veilfetch);
  fastfetchSyncCallback?.(s.fastfetch);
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
  onClose?.();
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

function makeButton(label: string): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = label;
  Object.assign(btn.style, {
    background: "var(--selection)",
    color: "var(--fg)",
    border: "1px solid var(--dim)",
    borderRadius: "6px",
    padding: "4px 10px",
    fontFamily: "inherit",
    fontSize: "12px",
    cursor: "pointer",
  });
  return btn;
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
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Veil settings");
  Object.assign(box.style, {
    width: "min(460px, calc(100vw - 20px))",
    maxHeight: "calc(100vh - 28px)",
    boxSizing: "border-box",
    overflowY: "auto",
    padding: "16px",
    borderRadius: "8px",
    border: "1px solid var(--accent)",
    background: "var(--bg)",
    color: "var(--fg)",
    fontSize: "13px",
    fontFamily: "inherit",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  });

  const title = document.createElement("div");
  title.textContent = "Veil settings";
  Object.assign(title.style, { fontWeight: "bold", color: "var(--accent)", fontSize: "14px" });
  box.appendChild(title);

  function addSection(name: string): void {
    const h = document.createElement("div");
    h.textContent = name;
    Object.assign(h.style, {
      marginTop: "6px",
      paddingTop: "6px",
      borderTop: "1px solid var(--selection)",
      fontSize: "11px",
      color: "var(--dim)",
      textTransform: "uppercase",
      letterSpacing: "0.6px",
      fontWeight: "700",
    });
    box.appendChild(h);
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
    Object.assign(labelEl.style, { color: "var(--fg)", width: "min(140px, 38%)", flexShrink: "0" });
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

  function addToggle(
    label: string,
    initial: boolean,
    onChange: (val: boolean) => void
  ): { input: HTMLInputElement; valueEl: HTMLDivElement } {
    const row = document.createElement("div");
    Object.assign(row.style, { display: "flex", alignItems: "center", gap: "10px" });

    const lbl = document.createElement("div");
    lbl.textContent = label;
    Object.assign(lbl.style, { color: "var(--fg)", width: "min(140px, 38%)", flexShrink: "0" });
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

  // --- LOOK ---
  addSection("Look");

  let themeSelect: HTMLSelectElement | null = null;
  let accentInput: HTMLInputElement | null = null;
  let renderSwatches = (_name: string) => {};
  if (themeHandlers) {
    const row = document.createElement("div");
    Object.assign(row.style, { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" });
    const lbl = document.createElement("div");
    lbl.textContent = "Theme";
    Object.assign(lbl.style, { color: "var(--fg)", width: "min(140px, 38%)", flexShrink: "0" });
    row.appendChild(lbl);

    const sel = makeSelect();
    for (const name of themeHandlers.list()) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      sel.appendChild(opt);
    }
    sel.value = themeHandlers.get();

    const swatchRow = document.createElement("div");
    Object.assign(swatchRow.style, {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      marginLeft: "auto",
      paddingLeft: "4px",
    });

    renderSwatches = (name: string) => {
      swatchRow.replaceChildren();
      const colors = themeHandlers?.getSwatches?.(name) ?? [];
      for (const c of colors) {
        const dot = document.createElement("span");
        Object.assign(dot.style, {
          width: "12px",
          height: "12px",
          borderRadius: "3px",
          background: c,
          border: "1px solid color-mix(in srgb, var(--fg) 20%, transparent)",
          display: "inline-block",
        });
        swatchRow.appendChild(dot);
      }
    };
    renderSwatches(sel.value);

    sel.addEventListener("change", () => {
      themeHandlers?.set(sel.value);
      renderSwatches(sel.value);
      fastfetchSyncCallback?.(current.fastfetch);
    });
    row.appendChild(sel);
    box.appendChild(row);
    box.appendChild(swatchRow);
    themeSelect = sel;

    if (themeHandlers.setAccent && themeHandlers.getAccent) {
      const accRow = document.createElement("div");
      Object.assign(accRow.style, { display: "flex", alignItems: "center", gap: "10px" });
      const accLbl = document.createElement("div");
      accLbl.textContent = "Custom accent";
      Object.assign(accLbl.style, { color: "var(--fg)", width: "min(140px, 38%)", flexShrink: "0" });
      accRow.appendChild(accLbl);

      const picker = document.createElement("input");
      picker.type = "color";
      picker.setAttribute("aria-label", "Custom accent color");
      picker.value = themeHandlers.getAccent() ?? (themeHandlers.getSwatches?.(sel.value)?.[2] || "#b4befe");
      Object.assign(picker.style, {
        width: "40px",
        height: "24px",
        padding: "0",
        border: "1px solid var(--dim)",
        borderRadius: "4px",
        background: "transparent",
        cursor: "pointer",
      });
      picker.addEventListener("input", () => {
        themeHandlers?.setAccent?.(picker.value);
        renderSwatches(sel.value);
      });
      accentInput = picker;

      const clearAcc = document.createElement("button");
      clearAcc.type = "button";
      clearAcc.textContent = "Reset accent";
      Object.assign(clearAcc.style, {
        padding: "3px 8px",
        borderRadius: "4px",
        border: "1px solid var(--dim)",
        background: "transparent",
        color: "var(--dim)",
        fontFamily: "inherit",
        fontSize: "11px",
        cursor: "pointer",
      });
      clearAcc.addEventListener("click", () => {
        themeHandlers?.setAccent?.(null);
        const fallback = themeHandlers?.getSwatches?.(sel.value)?.[2] || "#b4befe";
        picker.value = fallback;
        renderSwatches(sel.value);
      });

      accRow.appendChild(picker);
      accRow.appendChild(clearAcc);
      box.appendChild(accRow);
    }
  }

  // Opacity slider (persisted independently in localStorage)
  const opRow = document.createElement("div");
  Object.assign(opRow.style, { display: "flex", alignItems: "center", gap: "10px" });
  const opLbl = document.createElement("div");
  opLbl.textContent = "Window opacity";
  Object.assign(opLbl.style, { color: "var(--fg)", width: "min(140px, 38%)", flexShrink: "0" });
  const opInput = document.createElement("input");
  opInput.type = "range";
  opInput.min = "60";
  opInput.max = "100";
  opInput.setAttribute("aria-label", "Window opacity");
  const initialOp = loadOpacity();
  opInput.value = String(initialOp);
  opInput.style.flex = "1";
  const opVal = document.createElement("span");
  opVal.textContent = `${initialOp}%`;
  Object.assign(opVal.style, { color: "var(--accent)", width: "36px", textAlign: "right", fontSize: "12px" });
  opInput.addEventListener("input", () => {
    const v = parseInt(opInput.value, 10);
    opVal.textContent = `${v}%`;
    applyOpacity(v, true);
  });
  opRow.appendChild(opLbl);
  opRow.appendChild(opInput);
  opRow.appendChild(opVal);
  box.appendChild(opRow);

  const atmosphereInput = addRow("Atmosphere", 0, 10, (s) => s.atmosphere, (v, s) => {
    s.atmosphere = v;
  });
  const borderInput = addRow("Border thickness", 0, 4, (s) => s.borderWidth, (v, s) => {
    s.borderWidth = v;
  });
  const motionToggle = addToggle("Motion", current.motion, (v) => {
    current.motion = v;
    applySettings(current);
    saveSettings(current);
  });

  if (configActions) {
    const confRow = document.createElement("div");
    Object.assign(confRow.style, { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" });
    const confLbl = document.createElement("div");
    confLbl.textContent = "veil.conf";
    Object.assign(confLbl.style, { color: "var(--fg)", width: "min(140px, 38%)", flexShrink: "0" });
    const editBtn = makeButton("Edit");
    editBtn.addEventListener("click", () => {
      closeSettings();
      configActions?.openEditor();
    });
    const expBtn = makeButton("Export");
    expBtn.addEventListener("click", () => configActions?.exportConf());
    const impInput = document.createElement("input");
    impInput.type = "file";
    impInput.accept = ".conf,.txt,text/plain";
    impInput.style.display = "none";
    const impBtn = makeButton("Import");
    const impMsg = document.createElement("span");
    impMsg.style.fontSize = "11px";
    impMsg.style.color = "var(--dim)";
    impBtn.addEventListener("click", () => impInput.click());
    impInput.addEventListener("change", async () => {
      const f = impInput.files?.[0];
      impInput.value = "";
      if (!f || !configActions) return;
      try {
        const res = configActions.importConf(await f.text());
        impMsg.textContent = res.ok ? "Imported!" : res.errors[0] ?? "Invalid config";
        impMsg.style.color = res.ok ? "var(--ansi-2)" : "var(--ansi-1)";
      } catch (err) {
        impMsg.textContent = String(err);
        impMsg.style.color = "var(--ansi-1)";
      }
    });
    confRow.append(confLbl, editBtn, impInput, impBtn, expBtn, impMsg);
    box.appendChild(confRow);
  }

  // --- TERMINAL ---
  addSection("Terminal");

  const cursorRow = document.createElement("div");
  Object.assign(cursorRow.style, { display: "flex", alignItems: "center", gap: "10px" });
  const cursorLbl = document.createElement("div");
  cursorLbl.textContent = "Cursor style";
  Object.assign(cursorLbl.style, { color: "var(--fg)", width: "140px", flexShrink: "0" });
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

  const blinkToggle = addToggle("Cursor blink", current.cursorBlink, (v) => {
    current.cursorBlink = v;
    applySettings(current);
    saveSettings(current);
  });

  // --- TOOLS ---
  addSection("Tools");

  const aliasToggle = addToggle("Linux aliases", current.linuxAliases, (v) => {
    current.linuxAliases = v;
    saveSettings(current);
  });
  const aliasHint = document.createElement("div");
  aliasHint.textContent = "htop, cava, peaclock, neofetch, fastfetch (never shadows installed tools)";
  Object.assign(aliasHint.style, { fontSize: "11px", color: "var(--dim)" });
  box.appendChild(aliasHint);

  // --- SYSTEM INFO ---
  addSection("System info");

  const engRow = document.createElement("div");
  Object.assign(engRow.style, { display: "flex", alignItems: "center", gap: "10px" });
  const engLbl = document.createElement("div");
  engLbl.textContent = "Engine";
  Object.assign(engLbl.style, { color: "var(--fg)", width: "140px", flexShrink: "0" });
  engRow.appendChild(engLbl);

  const engSelect = makeSelect();
  for (const [val, label] of [
    ["veilfetch", "veilfetch (built-in)"],
    ["fastfetch", "fastfetch"],
  ] as [FetchEngine, string][]) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    engSelect.appendChild(opt);
  }
  engSelect.value = current.fetchEngine;
  engRow.appendChild(engSelect);

  const previewBtn = makeButton("Preview");
  previewBtn.addEventListener("click", () => {
    applySettings(current);
    saveSettings(current);
    closeSettings();
    fastfetchActions?.preview(current.fetchEngine);
  });
  engRow.appendChild(previewBtn);
  box.appendChild(engRow);

  // Fastfetch status row (only shown when Engine = fastfetch)
  const ffStatusRow = document.createElement("div");
  Object.assign(ffStatusRow.style, { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" });
  const ffStatusText = document.createElement("span");
  ffStatusText.textContent = "Checking fastfetch…";
  ffStatusText.style.fontSize = "11px";
  ffStatusText.style.color = "var(--dim)";
  ffStatusRow.appendChild(ffStatusText);

  const installBtn = makeButton("Install with winget");
  installBtn.style.display = "none";
  ffStatusRow.appendChild(installBtn);
  box.appendChild(ffStatusRow);

  const refreshFastfetchStatus = () => {
    if (!fastfetchActions) return;
    fastfetchActions.detect().then((path) => {
      if (path) {
        ffStatusText.textContent = `Found: ${path}`;
        ffStatusText.style.color = "var(--ansi-2)";
        installBtn.style.display = "none";
      } else {
        ffStatusText.textContent = "fastfetch not found";
        ffStatusText.style.color = "var(--ansi-3)";
        installBtn.style.display = "inline-block";
      }
    }).catch(() => {
      ffStatusText.textContent = "fastfetch not found";
      installBtn.style.display = "inline-block";
    });
  };

  installBtn.addEventListener("click", () => {
    if (!fastfetchActions) return;
    installBtn.disabled = true;
    installBtn.textContent = "Installing…";
    fastfetchActions.install()
      .then(() => refreshFastfetchStatus())
      .catch((err) => {
        ffStatusText.textContent = String(err);
        ffStatusText.style.color = "var(--ansi-1)";
      })
      .finally(() => {
        installBtn.disabled = false;
        installBtn.textContent = "Install with winget";
      });
  });

  // Logo & position
  const logoRow = document.createElement("div");
  Object.assign(logoRow.style, { display: "flex", alignItems: "center", gap: "10px" });
  const logoLbl = document.createElement("div");
  logoLbl.textContent = "Logo / position";
  Object.assign(logoLbl.style, { color: "var(--fg)", width: "140px", flexShrink: "0" });
  logoRow.appendChild(logoLbl);

  const logoSelect = makeSelect();
  const posSelect = makeSelect();
  for (const p of ["left", "top"] as VeilfetchPosition[]) {
    const opt = document.createElement("option");
    opt.value = p;
    opt.textContent = p;
    posSelect.appendChild(opt);
  }
  posSelect.addEventListener("change", () => {
    current.veilfetch.position = posSelect.value as VeilfetchPosition;
    applySettings(current);
    saveSettings(current);
  });
  logoSelect.addEventListener("change", () => {
    if (current.fetchEngine === "veilfetch") {
      current.veilfetch.logo = logoSelect.value as VeilfetchLogo;
    } else {
      current.fastfetch.logo = logoSelect.value as FastfetchLogo;
    }
    customBox.style.display = logoSelect.value === "custom" ? "flex" : "none";
    syncCustomControls();
    if (logoSelect.value === "custom") reprocessCustom();
    applySettings(current);
    saveSettings(current);
  });
  logoRow.appendChild(logoSelect);
  logoRow.appendChild(posSelect);
  box.appendChild(logoRow);

  const stickerRow = document.createElement("div");
  Object.assign(stickerRow.style, { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" });
  const stickerLbl = document.createElement("div");
  stickerLbl.textContent = "Sticker gallery";
  Object.assign(stickerLbl.style, { color: "var(--fg)", width: "140px", flexShrink: "0" });
  const stickerBtn = makeButton("Open Sticker Gallery");
  stickerBtn.addEventListener("click", () => {
    closeSettings();
    openStickerGalleryCb?.();
  });
  stickerRow.appendChild(stickerLbl);
  stickerRow.appendChild(stickerBtn);
  box.appendChild(stickerRow);

  // Custom image logo controls (visible when logo === "custom")
  const customBox = document.createElement("div");
  Object.assign(customBox.style, {
    display: "none",
    flexDirection: "column",
    gap: "6px",
    padding: "8px",
    borderRadius: "6px",
    border: "1px solid var(--selection)",
    background: "color-mix(in srgb, var(--selection) 35%, transparent)",
  });

  const fileRow = document.createElement("div");
  Object.assign(fileRow.style, { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" });
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/png,image/jpeg,image/webp";
  fileInput.style.fontSize = "11px";
  fileInput.style.flex = "1";
  const clearLogoBtn = makeButton("Clear");
  fileRow.appendChild(fileInput);
  fileRow.appendChild(clearLogoBtn);
  customBox.appendChild(fileRow);

  const clPreview = document.createElement("div");
  clPreview.style.fontSize = "11px";
  clPreview.style.color = "var(--dim)";

  const reprocessCustom = () => {
    customLogoActions
      ?.reprocess(current.veilfetch.customLogo, clPreview)
      .then((hadImg) => {
        if (!hadImg) {
          customLogoActions?.hasSaved().then((saved) => {
            clPreview.textContent = saved
              ? "Using saved logo.ansi (choose an image to re-render with new options)"
              : "Choose a PNG, JPG, or WebP image";
          });
        }
      })
      .catch((err) => {
        clPreview.textContent = String(err);
      });
  };

  const clStyleRow = document.createElement("div");
  Object.assign(clStyleRow.style, { display: "flex", alignItems: "center", gap: "8px" });
  const clStyleLbl = document.createElement("span");
  clStyleLbl.textContent = "Render";
  clStyleLbl.style.width = "120px";
  const clStyleSelect = makeSelect();
  for (const [st, lbl] of [
    ["image", "Real image (PNG)"],
    ["art", "Text art (fallback)"],
  ] as [CustomLogoStyle, string][]) {
    const o = document.createElement("option");
    o.value = st;
    o.textContent = lbl;
    clStyleSelect.appendChild(o);
  }
  clStyleSelect.value = current.veilfetch.customLogo.style;
  clStyleRow.appendChild(clStyleLbl);
  clStyleRow.appendChild(clStyleSelect);
  customBox.appendChild(clStyleRow);

  const clFastfetchNote = document.createElement("div");
  clFastfetchNote.textContent = "Note: Real PNG image is veilfetch-only (fastfetch uses text art if saved).";
  clFastfetchNote.style.fontSize = "11px";
  clFastfetchNote.style.color = "var(--ansi-3)";
  clFastfetchNote.style.display = "none";
  customBox.appendChild(clFastfetchNote);

  const addClRange = (
    label: string,
    min: number,
    max: number,
    read: () => number,
    write: (v: number) => void
  ): { row: HTMLDivElement; inp: HTMLInputElement } => {
    const r = document.createElement("div");
    Object.assign(r.style, { display: "flex", alignItems: "center", gap: "8px" });
    const l = document.createElement("span");
    l.textContent = label;
    l.style.width = "120px";
    l.style.fontSize = "11px";
    const inp = document.createElement("input");
    inp.type = "range";
    inp.min = String(min);
    inp.max = String(max);
    inp.value = String(read());
    Object.assign(inp.style, { accentColor: "var(--accent)", flex: "1", height: "5px" });
    const val = document.createElement("span");
    val.textContent = String(read());
    val.style.width = "30px";
    val.style.textAlign = "right";
    val.style.fontSize = "11px";
    val.style.color = "var(--dim)";
    inp.addEventListener("input", () => {
      const v = Number(inp.value);
      write(v);
      val.textContent = String(v);
      saveSettings(current);
      reprocessCustom();
    });
    r.appendChild(l);
    r.appendChild(inp);
    r.appendChild(val);
    customBox.appendChild(r);
    return { row: r, inp };
  };

  const clWidthCtrl = addClRange(
    "Width (cols)",
    16,
    60,
    () => current.veilfetch.customLogo.width,
    (v) => {
      current.veilfetch.customLogo.width = v;
    }
  );
  const clCropXCtrl = addClRange(
    "Crop X (%)",
    0,
    100,
    () => current.veilfetch.customLogo.cropX,
    (v) => {
      current.veilfetch.customLogo.cropX = v;
    }
  );
  const clCropYCtrl = addClRange(
    "Crop Y (%)",
    0,
    100,
    () => current.veilfetch.customLogo.cropY,
    (v) => {
      current.veilfetch.customLogo.cropY = v;
    }
  );
  const clBrightCtrl = addClRange(
    "Brightness",
    -100,
    100,
    () => current.veilfetch.customLogo.brightness,
    (v) => {
      current.veilfetch.customLogo.brightness = v;
    }
  );
  const clContrastCtrl = addClRange(
    "Contrast",
    -100,
    100,
    () => current.veilfetch.customLogo.contrast,
    (v) => {
      current.veilfetch.customLogo.contrast = v;
    }
  );

  const clCheckRow = document.createElement("div");
  Object.assign(clCheckRow.style, { display: "flex", alignItems: "center", gap: "14px", fontSize: "11px", flexWrap: "wrap" });
  const makeClCheck = (text: string, init: boolean, onCh: (v: boolean) => void) => {
    const lbl = document.createElement("label");
    Object.assign(lbl.style, { display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" });
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = init;
    cb.style.accentColor = "var(--accent)";
    cb.addEventListener("change", () => {
      onCh(cb.checked);
      saveSettings(current);
      reprocessCustom();
    });
    lbl.appendChild(cb);
    lbl.appendChild(document.createTextNode(text));
    clCheckRow.appendChild(lbl);
    return { lbl, cb };
  };
  const clRoundedChk = makeClCheck("Rounded", current.veilfetch.customLogo.rounded, (v) => {
    current.veilfetch.customLogo.rounded = v;
  });
  const clBgChk = makeClCheck("Remove bg", current.veilfetch.customLogo.removeBg, (v) => {
    current.veilfetch.customLogo.removeBg = v;
  });
  const clInvChk = makeClCheck("Invert", current.veilfetch.customLogo.invert, (v) => {
    current.veilfetch.customLogo.invert = v;
  });

  const clArtSelect = makeSelect();
  for (const a of ["colour", "ascii", "mono"] as CustomArtStyle[]) {
    const o = document.createElement("option");
    o.value = a;
    o.textContent = a;
    clArtSelect.appendChild(o);
  }
  clArtSelect.value = current.veilfetch.customLogo.artStyle;
  clArtSelect.addEventListener("change", () => {
    current.veilfetch.customLogo.artStyle = clArtSelect.value as CustomArtStyle;
    saveSettings(current);
    reprocessCustom();
  });
  clCheckRow.appendChild(clArtSelect);

  const syncCustomControls = () => {
    const isImg = current.veilfetch.customLogo.style === "image";
    clFastfetchNote.style.display =
      isImg && current.fetchEngine === "fastfetch" ? "block" : "none";
    clCropXCtrl.row.style.display = isImg ? "flex" : "none";
    clCropYCtrl.row.style.display = isImg ? "flex" : "none";
    clRoundedChk.lbl.style.display = isImg ? "flex" : "none";
    clBrightCtrl.row.style.display = isImg ? "none" : "flex";
    clContrastCtrl.row.style.display = isImg ? "none" : "flex";
    clBgChk.lbl.style.display = isImg ? "none" : "flex";
    clInvChk.lbl.style.display = isImg ? "none" : "flex";
    clArtSelect.style.display = isImg ? "none" : "block";
  };

  clStyleSelect.addEventListener("change", () => {
    current.veilfetch.customLogo.style = clStyleSelect.value as CustomLogoStyle;
    syncCustomControls();
    applySettings(current);
    saveSettings(current);
    reprocessCustom();
  });
  syncCustomControls();

  const clWidthInp = clWidthCtrl.inp;
  const clBrightInp = clBrightCtrl.inp;
  const clContrastInp = clContrastCtrl.inp;
  const clBgCb = clBgChk.cb;
  const clInvCb = clInvChk.cb;

  customBox.appendChild(clCheckRow);
  customBox.appendChild(clPreview);

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file || !customLogoActions) return;
    customLogoActions
      .processFile(file, current.veilfetch.customLogo, clPreview)
      .then(() => applySettings(current))
      .catch((err) => {
        clPreview.textContent = String(err);
      });
  });

  clearLogoBtn.addEventListener("click", () => {
    fileInput.value = "";
    customLogoActions?.clear().then(() => {
      clPreview.textContent = "Cleared saved custom logo";
      applySettings(current);
    });
  });

  box.appendChild(customBox);

  // Separator & key style
  const sepRow = document.createElement("div");
  Object.assign(sepRow.style, { display: "flex", alignItems: "center", gap: "10px" });
  const sepLbl = document.createElement("div");
  sepLbl.textContent = "Separator / keys";
  Object.assign(sepLbl.style, { color: "var(--fg)", width: "140px", flexShrink: "0" });
  sepRow.appendChild(sepLbl);

  const sepSelect = makeSelect();
  for (const [val, label] of [
    [" -> ", "->"],
    [": ", ":"],
    [" | ", "|"],
    [" ❯ ", "❯"],
  ]) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    sepSelect.appendChild(opt);
  }
  sepSelect.addEventListener("change", () => {
    if (current.fetchEngine === "veilfetch") {
      current.veilfetch.separator = sepSelect.value;
    } else {
      current.fastfetch.separator = sepSelect.value;
    }
    applySettings(current);
    saveSettings(current);
  });

  const keyStyleSelect = makeSelect();
  for (const ks of ["string", "icon", "both"] as FastfetchKeyStyle[]) {
    const opt = document.createElement("option");
    opt.value = ks;
    opt.textContent = ks;
    keyStyleSelect.appendChild(opt);
  }
  keyStyleSelect.addEventListener("change", () => {
    if (current.fetchEngine === "veilfetch") {
      current.veilfetch.keyStyle = keyStyleSelect.value as FastfetchKeyStyle;
    } else {
      current.fastfetch.keyStyle = keyStyleSelect.value as FastfetchKeyStyle;
    }
    applySettings(current);
    saveSettings(current);
  });
  sepRow.appendChild(sepSelect);
  sepRow.appendChild(keyStyleSelect);
  box.appendChild(sepRow);

  // Modules grid (dynamically populated for active engine)
  const modGrid = document.createElement("div");
  Object.assign(modGrid.style, {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))",
    gap: "4px 8px",
    fontSize: "11px",
  });
  box.appendChild(modGrid);

  const engineModeToggle = addToggle("Follow Veil theme", current.veilfetch.followTheme, (v) => {
    if (current.fetchEngine === "veilfetch") {
      current.veilfetch.followTheme = v;
    } else {
      current.fastfetch.useVeilConfig = v;
    }
    applySettings(current);
    saveSettings(current);
  });
  const engineModeLbl = engineModeToggle.input.parentElement?.firstElementChild as HTMLElement;

  const startupToggle = addToggle("Run on startup & tabs", current.runAtStartup, (v) => {
    current.runAtStartup = v;
    current.fastfetch.runAtStartup = v;
    saveSettings(current);
  });

  const syncSystemInfoUI = () => {
    const isVf = current.fetchEngine === "veilfetch";
    ffStatusRow.style.display = isVf ? "none" : "flex";
    if (!isVf) refreshFastfetchStatus();

    logoSelect.replaceChildren();
    const logos = isVf
      ? (["veil", "windows", "small", "none", "custom"] as const)
      : (["auto", "none", "windows", "arch", "ubuntu", "small", "custom"] as const);
    for (const l of logos) {
      const opt = document.createElement("option");
      opt.value = l;
      opt.textContent = l === "custom" ? "Custom image" : l;
      logoSelect.appendChild(opt);
    }
    logoSelect.value = isVf ? current.veilfetch.logo : current.fastfetch.logo;
    posSelect.style.display = isVf ? "block" : "none";
    posSelect.value = current.veilfetch.position;
    customBox.style.display = logoSelect.value === "custom" ? "flex" : "none";
    syncCustomControls();
    if (logoSelect.value === "custom") reprocessCustom();

    sepSelect.value = isVf ? current.veilfetch.separator : current.fastfetch.separator;
    keyStyleSelect.value = isVf ? current.veilfetch.keyStyle : current.fastfetch.keyStyle;

    modGrid.replaceChildren();
    const mods = isVf ? VEILFETCH_MODULES : FASTFETCH_MODULES;
    for (const mod of mods) {
      const lbl = document.createElement("label");
      Object.assign(lbl.style, { display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" });
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = isVf
        ? current.veilfetch.modules.includes(mod as VeilfetchModule)
        : current.fastfetch.modules.includes(mod as FastfetchModule);
      cb.style.accentColor = "var(--accent)";
      cb.addEventListener("change", () => {
        if (isVf) {
          const m = mod as VeilfetchModule;
          if (cb.checked && !current.veilfetch.modules.includes(m)) current.veilfetch.modules.push(m);
          if (!cb.checked) current.veilfetch.modules = current.veilfetch.modules.filter((x) => x !== m);
        } else {
          const m = mod as FastfetchModule;
          if (cb.checked && !current.fastfetch.modules.includes(m)) current.fastfetch.modules.push(m);
          if (!cb.checked) current.fastfetch.modules = current.fastfetch.modules.filter((x) => x !== m);
        }
        applySettings(current);
        saveSettings(current);
      });
      lbl.appendChild(cb);
      lbl.appendChild(document.createTextNode(mod));
      modGrid.appendChild(lbl);
    }

    engineModeLbl.textContent = isVf ? "Follow Veil theme" : "Veil fastfetch cfg";
    const modeVal = isVf ? current.veilfetch.followTheme : current.fastfetch.useVeilConfig;
    engineModeToggle.input.checked = modeVal;
    engineModeToggle.valueEl.textContent = modeVal ? "on" : "off";
  };

  engSelect.addEventListener("change", () => {
    current.fetchEngine = engSelect.value === "fastfetch" ? "fastfetch" : "veilfetch";
    syncSystemInfoUI();
    saveSettings(current);
  });

  syncSystemInfoUI();

  // --- RESET ---
  const reset = makeButton("Reset to defaults");
  reset.style.marginTop = "8px";
  reset.style.alignSelf = "flex-start";
  reset.addEventListener("click", () => {
    current = {
      ...DEFAULTS,
      veilfetch: {
        ...DEFAULT_VEILFETCH,
        modules: [...DEFAULT_VEILFETCH.modules],
        customLogo: { ...DEFAULT_CUSTOM_LOGO },
      },
      fastfetch: { ...DEFAULT_FASTFETCH, modules: [...DEFAULT_FASTFETCH.modules] },
    };
    clStyleSelect.value = current.veilfetch.customLogo.style;
    clWidthInp.value = String(current.veilfetch.customLogo.width);
    clCropXCtrl.inp.value = String(current.veilfetch.customLogo.cropX);
    clCropYCtrl.inp.value = String(current.veilfetch.customLogo.cropY);
    clRoundedChk.cb.checked = current.veilfetch.customLogo.rounded;
    clArtSelect.value = current.veilfetch.customLogo.artStyle;
    clBrightInp.value = String(current.veilfetch.customLogo.brightness);
    clContrastInp.value = String(current.veilfetch.customLogo.contrast);
    clBgCb.checked = current.veilfetch.customLogo.removeBg;
    clInvCb.checked = current.veilfetch.customLogo.invert;
    syncCustomControls();
    atmosphereInput.value = String(current.atmosphere);
    borderInput.value = String(current.borderWidth);
    cursorSelect.value = current.cursorStyle;
    blinkToggle.input.checked = current.cursorBlink;
    motionToggle.input.checked = current.motion;
    aliasToggle.input.checked = current.linuxAliases;
    engSelect.value = current.fetchEngine;
    startupToggle.input.checked = current.runAtStartup;
    valueEls[0].textContent = String(current.atmosphere);
    valueEls[1].textContent = String(current.borderWidth);
    blinkToggle.valueEl.textContent = current.cursorBlink ? "on" : "off";
    motionToggle.valueEl.textContent = current.motion ? "on" : "off";
    aliasToggle.valueEl.textContent = current.linuxAliases ? "on" : "off";
    startupToggle.valueEl.textContent = current.runAtStartup ? "on" : "off";
    syncSystemInfoUI();
    if (themeSelect && themeHandlers) {
      themeHandlers.setAccent?.(null);
      themeHandlers.set("catppuccin");
      themeSelect.value = "catppuccin";
      renderSwatches("catppuccin");
      if (accentInput) {
        accentInput.value = themeHandlers.getSwatches?.("catppuccin")?.[2] || "#b4befe";
      }
    }
    opInput.value = "100";
    opVal.textContent = "100%";
    applyOpacity(100);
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
    if (e.type !== "keydown") return;
    if (e.code === "Escape" && !e.repeat) {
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
      !e.repeat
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
