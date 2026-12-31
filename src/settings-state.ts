// Settings schema, defaults, persistence, and callback registry.
// No imports from UI modules — prevents import cycles.
import { clamp } from "./color";

export type CursorStyle = "block" | "bar" | "underline";
export type FastfetchLogo = "auto" | "none" | "debian" | "windows" | "arch" | "ubuntu" | "small" | "custom";
export type FastfetchKeyStyle = "string" | "icon" | "both";
export type FetchEngine = "veilfetch" | "fastfetch";
export type VeilfetchLogo = "veil" | "debian" | "windows" | "small" | "none" | "custom";
export type VeilfetchPosition = "left" | "top" | "none";
export type VeilfetchMode = "compact" | "detailed";
export type VeilfetchIconStyle = "nerd" | "ascii" | "none";
export type VeilfetchThemePreset =
  | "catppuccin"
  | "everforest"
  | "gruvbox"
  | "nord"
  | "rose-pine"
  | "tokyo-night";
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
  "time",
  "uptime",
  "packages",
  "shell",
  "desktop",
  "terminal",
  "theme",
  "font",
  "cpu",
  "gpu",
  "gpu_detail",
  "memory",
  "disk",
  "storage",
  "display",
  "resolution",
  "localip",
  "network",
  "audio",
  "performance",
  "battery",
  "extra",
  "colors",
] as const;

export const DEFAULT_VEILFETCH_MODULES: readonly VeilfetchModule[] = [
  "os",
  "host",
  "kernel",
  "time",
  "uptime",
  "packages",
  "shell",
  "desktop",
  "terminal",
  "theme",
  "font",
  "cpu",
  "gpu",
  "memory",
  "storage",
  "display",
  "network",
  "audio",
  "performance",
  "battery",
  "extra",
  "colors",
];

export type VeilfetchModule = (typeof VEILFETCH_MODULES)[number];

export interface VeilfetchSettings {
  mode: VeilfetchMode;
  logo: VeilfetchLogo;
  position: VeilfetchPosition;
  modules: VeilfetchModule[];
  separator: string;
  keyStyle: FastfetchKeyStyle;
  iconStyle: VeilfetchIconStyle;
  themePreset: VeilfetchThemePreset;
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
  mode: "compact",
  logo: "veil",
  position: "left",
  modules: [...DEFAULT_VEILFETCH_MODULES],
  separator: " -> ",
  keyStyle: "string",
  iconStyle: "none",
  themePreset: "catppuccin",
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

export function cloneDefaults(): VeilSettings {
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

function readInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  return clamp(Math.round(Number.isFinite(num) ? num : fallback), min, max);
}

function readKeyStyle(value: unknown): FastfetchKeyStyle {
  return value === "icon" || value === "both" ? value : "string";
}

function filterModules<T extends string>(raw: unknown, allowed: readonly T[], fallback: readonly T[]): T[] {
  if (!Array.isArray(raw)) return [...fallback];
  return raw.filter((m): m is T => typeof m === "string" && (allowed as readonly string[]).includes(m));
}

export function loadSettings(): VeilSettings {
  try {
    const raw = localStorage.getItem("veil:settings");
    if (!raw) return cloneDefaults();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return cloneDefaults();

    const s = parsed as Partial<VeilSettings>;
    const cursorStyle: CursorStyle =
      s.cursorStyle === "bar" || s.cursorStyle === "underline" ? s.cursorStyle : "block";
    const fetchEngine: FetchEngine = s.fetchEngine === "fastfetch" ? "fastfetch" : "veilfetch";

    const vfRaw = (s.veilfetch && typeof s.veilfetch === "object" ? s.veilfetch : {}) as Partial<VeilfetchSettings>;
    const validVfLogos: VeilfetchLogo[] = ["veil", "debian", "windows", "small", "none", "custom"];
    const vfLogo: VeilfetchLogo = validVfLogos.includes(vfRaw.logo as VeilfetchLogo)
      ? (vfRaw.logo as VeilfetchLogo)
      : DEFAULT_VEILFETCH.logo;

    const clRaw = (vfRaw.customLogo && typeof vfRaw.customLogo === "object"
      ? vfRaw.customLogo
      : {}) as Partial<CustomLogoOptions>;

    const customLogo: CustomLogoOptions = {
      width: readInt(clRaw.width, DEFAULT_CUSTOM_LOGO.width, 16, 60),
      rows: readInt(clRaw.rows, DEFAULT_CUSTOM_LOGO.rows, 4, 28),
      style: clRaw.style === "art" ? "art" : "image",
      cropX: readInt(clRaw.cropX, DEFAULT_CUSTOM_LOGO.cropX, 0, 100),
      cropY: readInt(clRaw.cropY, DEFAULT_CUSTOM_LOGO.cropY, 0, 100),
      rounded: clRaw.rounded !== false,
      artStyle:
        clRaw.artStyle === "ascii" || clRaw.artStyle === "mono"
          ? clRaw.artStyle
          : DEFAULT_CUSTOM_LOGO.artStyle,
      removeBg: clRaw.removeBg !== false,
      brightness: readInt(clRaw.brightness, DEFAULT_CUSTOM_LOGO.brightness, -100, 100),
      contrast: readInt(clRaw.contrast, DEFAULT_CUSTOM_LOGO.contrast, -100, 100),
      invert: clRaw.invert === true,
    };

    const ffRaw = (s.fastfetch && typeof s.fastfetch === "object" ? s.fastfetch : {}) as Partial<FastfetchSettings>;
    const validFfLogos: FastfetchLogo[] = ["auto", "none", "debian", "windows", "arch", "ubuntu", "small", "custom"];
    const ffLogo: FastfetchLogo = validFfLogos.includes(ffRaw.logo as FastfetchLogo)
      ? (ffRaw.logo as FastfetchLogo)
      : DEFAULT_FASTFETCH.logo;

    const borderNum = Number(s.borderWidth);
    const runAtStartup = typeof s.runAtStartup === "boolean" ? s.runAtStartup : ffRaw.runAtStartup === true;

    return {
      borderWidth: clamp(Number.isFinite(borderNum) ? borderNum : DEFAULTS.borderWidth, 0, 4),
      atmosphere: readInt(s.atmosphere, DEFAULTS.atmosphere, 0, 10),
      motion: s.motion !== false,
      cursorStyle,
      cursorBlink: s.cursorBlink !== false,
      linuxAliases: s.linuxAliases !== false,
      fetchEngine,
      runAtStartup,
      veilfetch: {
        mode: vfRaw.mode === "detailed" ? "detailed" : "compact",
        logo: vfLogo,
        position: vfRaw.position === "top" || vfRaw.position === "none" ? vfRaw.position : "left",
        modules: filterModules(vfRaw.modules, VEILFETCH_MODULES, DEFAULT_VEILFETCH.modules),
        separator: typeof vfRaw.separator === "string" ? vfRaw.separator : DEFAULT_VEILFETCH.separator,
        keyStyle: readKeyStyle(vfRaw.keyStyle),
        iconStyle:
          vfRaw.iconStyle === "nerd" || vfRaw.iconStyle === "ascii" ? vfRaw.iconStyle : "none",
        themePreset: (
          ["catppuccin", "everforest", "gruvbox", "nord", "rose-pine", "tokyo-night"] as const
        ).includes(vfRaw.themePreset as VeilfetchThemePreset)
          ? (vfRaw.themePreset as VeilfetchThemePreset)
          : DEFAULT_VEILFETCH.themePreset,
        followTheme: vfRaw.followTheme !== false,
        customLogo,
      },
      fastfetch: {
        logo: ffLogo,
        modules: filterModules(ffRaw.modules, FASTFETCH_MODULES, DEFAULT_FASTFETCH.modules),
        separator: typeof ffRaw.separator === "string" ? ffRaw.separator : DEFAULT_FASTFETCH.separator,
        keyStyle: readKeyStyle(ffRaw.keyStyle),
        useVeilConfig: ffRaw.useVeilConfig !== false,
        runAtStartup,
      },
    };
  } catch {
    return cloneDefaults();
  }
}

export function saveSettings(s: VeilSettings): void {
  try {
    localStorage.setItem("veil:settings", JSON.stringify(s));
  } catch (err) {
    console.error("failed to save settings:", err);
  }
}

export interface ThemeHandlers {
  list: () => string[];
  get: () => string;
  set: (name: string) => void;
}

export interface FastfetchActions {
  detect: () => Promise<string | null>;
  install: () => Promise<string>;
  preview: (engine: FetchEngine) => void;
}

export interface CustomLogoActions {
  processFile: (file: File, opts: CustomLogoOptions, previewTarget: HTMLElement) => Promise<void>;
  reprocess: (opts: CustomLogoOptions, previewTarget: HTMLElement) => Promise<boolean>;
  clear: () => Promise<void>;
  hasSaved: () => Promise<boolean>;
}

export interface SettingsCallbacks {
  backdrop: ((atmosphere: number, motion: boolean) => void) | null;
  cursor: ((style: CursorStyle, blink: boolean) => void) | null;
  veilfetchSync: ((vf: VeilfetchSettings) => void) | null;
  fastfetchSync: ((ff: FastfetchSettings) => void) | null;
  themeHandlers: ThemeHandlers | null;
  fastfetchActions: FastfetchActions | null;
  customLogoActions: CustomLogoActions | null;
}

export const settingsCallbacks: SettingsCallbacks = {
  backdrop: null,
  cursor: null,
  veilfetchSync: null,
  fastfetchSync: null,
  themeHandlers: null,
  fastfetchActions: null,
  customLogoActions: null,
};

export function setCustomLogoActions(a: CustomLogoActions): void {
  settingsCallbacks.customLogoActions = a;
}

export function setBackdropCallback(cb: (atmosphere: number, motion: boolean) => void): void {
  settingsCallbacks.backdrop = cb;
}

export function setCursorCallback(cb: (style: CursorStyle, blink: boolean) => void): void {
  settingsCallbacks.cursor = cb;
}

export function setVeilfetchSyncCallback(cb: (vf: VeilfetchSettings) => void): void {
  settingsCallbacks.veilfetchSync = cb;
}

export function setFastfetchSyncCallback(cb: (ff: FastfetchSettings) => void): void {
  settingsCallbacks.fastfetchSync = cb;
}

export function setThemeHandlers(h: ThemeHandlers): void {
  settingsCallbacks.themeHandlers = h;
}

export function setFastfetchActions(a: FastfetchActions): void {
  settingsCallbacks.fastfetchActions = a;
}

export function buildVeilfetchJsoncPreset(vf: VeilfetchSettings): string {
  const lines = [
    "{",
    '  // Display mode: "compact" | "detailed"',
    `  "mode": ${JSON.stringify(vf.mode)},`,
    `  "themePreset": ${JSON.stringify(vf.themePreset)},`,
    `  "followTheme": ${vf.followTheme},`,
    `  "logo": ${JSON.stringify(vf.logo)},`,
    `  "position": ${JSON.stringify(vf.position)},`,
    `  "separator": ${JSON.stringify(vf.separator)},`,
    `  "keyStyle": ${JSON.stringify(vf.keyStyle)},`,
    `  "iconStyle": ${JSON.stringify(vf.iconStyle)},`,
    `  "modules": ${JSON.stringify(vf.modules, null, 2).replace(/\n/g, "\n  ")},`,
    "}",
    "",
  ];
  return lines.join("\n");
}

export function applySettings(s: VeilSettings): void {
  document.documentElement.style.setProperty("--border-w", `${s.borderWidth}px`);
  settingsCallbacks.backdrop?.(s.atmosphere, s.motion);
  settingsCallbacks.cursor?.(s.cursorStyle, s.cursorBlink);
  settingsCallbacks.veilfetchSync?.(s.veilfetch);
  settingsCallbacks.fastfetchSync?.(s.fastfetch);
}
