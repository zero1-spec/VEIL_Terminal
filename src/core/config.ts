// Kitty-inspired veil.conf configuration manager.
// Persists in localStorage in browser mode and exposes a clean storage hook
// so Tauri on Linux can map directly to ~/.config/veil/veil.conf.

import { THEME_ORDER } from "../themes";

export type CursorStyleConfig = "block" | "bar" | "underline";

export interface VeilConfig {
  font_size: number;
  font_family: string;
  font_ligatures: boolean;
  opacity: number;
  padding: number;
  theme: string;
  accent: string; // "none" or "#rrggbb"
  cursor_style: CursorStyleConfig;
  cursor_blink: boolean;
}

export const CONFIG_STORAGE_KEY = "veil:conf";

export const DEFAULT_FONT_FAMILY =
  '"JetBrainsMono Nerd Font", "MesloLGS Nerd Font", "JetBrains Mono", "Cascadia Mono", Consolas, monospace';

export const DEFAULT_VEIL_CONFIG: VeilConfig = {
  font_size: 14,
  font_family: DEFAULT_FONT_FAMILY,
  font_ligatures: true,
  opacity: 100,
  padding: 8,
  theme: "catppuccin",
  accent: "none",
  cursor_style: "block",
  cursor_blink: true,
};

export const CONFIG_KEYS: (keyof VeilConfig)[] = [
  "font_size",
  "font_family",
  "font_ligatures",
  "opacity",
  "padding",
  "theme",
  "accent",
  "cursor_style",
  "cursor_blink",
];

export interface ConfigStorageBridge {
  read?: () => Promise<string | null>;
  write?: (content: string) => Promise<void>;
}

let storageBridge: ConfigStorageBridge = {};

export function setVeilConfigStorageBridge(bridge: ConfigStorageBridge): void {
  storageBridge = bridge;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function parseBool(raw: string): boolean | null {
  const v = raw.trim().toLowerCase();
  if (v === "true" || v === "yes" || v === "on" || v === "1") return true;
  if (v === "false" || v === "no" || v === "off" || v === "0") return false;
  return null;
}

export function validateConfigValue<K extends keyof VeilConfig>(
  key: K,
  rawValue: string
): { ok: true; value: VeilConfig[K] } | { ok: false; error: string } {
  const trimmed = rawValue.trim();
  switch (key) {
    case "font_size": {
      if (!trimmed) return { ok: false, error: "font_size must be a number (8–32)" };
      const n = Number(trimmed);
      if (!Number.isFinite(n)) return { ok: false, error: "font_size must be a number (8–32)" };
      return { ok: true, value: Math.round(clamp(n, 8, 32)) as VeilConfig[K] };
    }
    case "font_family": {
      if (!trimmed) return { ok: false, error: "font_family cannot be empty" };
      return { ok: true, value: trimmed as VeilConfig[K] };
    }
    case "font_ligatures":
    case "cursor_blink": {
      const b = parseBool(trimmed);
      if (b === null) return { ok: false, error: `${key} must be true/false (or yes/no, on/off)` };
      return { ok: true, value: b as VeilConfig[K] };
    }
    case "opacity": {
      if (!trimmed) return { ok: false, error: "opacity must be a number (60–100)" };
      const n = Number(trimmed);
      if (!Number.isFinite(n)) return { ok: false, error: "opacity must be a number (60–100)" };
      return { ok: true, value: Math.round(clamp(n, 60, 100)) as VeilConfig[K] };
    }
    case "padding": {
      if (!trimmed) return { ok: false, error: "padding must be a number (0–32)" };
      const n = Number(trimmed);
      if (!Number.isFinite(n)) return { ok: false, error: "padding must be a number (0–32)" };
      return { ok: true, value: Math.round(clamp(n, 0, 32)) as VeilConfig[K] };
    }
    case "theme": {
      const lower = trimmed.toLowerCase();
      if (!THEME_ORDER.includes(lower)) {
        return { ok: false, error: `theme must be one of: ${THEME_ORDER.join(", ")}` };
      }
      return { ok: true, value: lower as VeilConfig[K] };
    }
    case "accent": {
      const lower = trimmed.toLowerCase();
      if (lower === "none" || lower === "default" || lower === "") {
        return { ok: true, value: "none" as VeilConfig[K] };
      }
      if (!/^#[0-9a-f]{6}$/i.test(trimmed)) {
        return { ok: false, error: "accent must be a hex color (#rrggbb) or 'none'" };
      }
      return { ok: true, value: lower as VeilConfig[K] };
    }
    case "cursor_style": {
      const lower = trimmed.toLowerCase();
      if (lower !== "block" && lower !== "bar" && lower !== "underline") {
        return { ok: false, error: "cursor_style must be block, bar, or underline" };
      }
      return { ok: true, value: lower as VeilConfig[K] };
    }
    default:
      return { ok: false, error: `Unknown config key: ${String(key)}` };
  }
}

export function serializeVeilConf(cfg: VeilConfig): string {
  return [
    "# Veil terminal configuration (Kitty-style key-value format)",
    "# Desktop Linux path (future): ~/.config/veil/veil.conf",
    "",
    `font_size ${cfg.font_size}`,
    `font_family ${cfg.font_family}`,
    `font_ligatures ${cfg.font_ligatures ? "true" : "false"}`,
    "",
    "# Window appearance (Wayland / Hyprland & browser ready)",
    `opacity ${cfg.opacity}`,
    `padding ${cfg.padding}`,
    `theme ${cfg.theme}`,
    `accent ${cfg.accent}`,
    "",
    "# Cursor",
    `cursor_style ${cfg.cursor_style}`,
    `cursor_blink ${cfg.cursor_blink ? "true" : "false"}`,
    "",
  ].join("\n");
}

export function parseVeilConf(text: string): {
  config: VeilConfig;
  errors: string[];
} {
  const config: VeilConfig = { ...DEFAULT_VEIL_CONFIG };
  const errors: string[] = [];
  const lines = text.split(/\r?\n/);

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) return;
    // Support both "key value" (kitty.conf style) and "key = value".
    const match = /^([a-zA-Z0-9_]+)(?:\s*=\s*|\s+)(.+)$/.exec(line);
    if (!match) {
      errors.push(`Line ${idx + 1}: invalid syntax ("${line}")`);
      return;
    }
    const key = match[1].toLowerCase();
    const val = match[2].trim();
    if (!CONFIG_KEYS.includes(key as keyof VeilConfig)) {
      errors.push(`Line ${idx + 1}: unknown key "${key}"`);
      return;
    }
    const res = validateConfigValue(key as keyof VeilConfig, val);
    if (!res.ok) {
      errors.push(`Line ${idx + 1}: ${res.error}`);
      return;
    }
    (config as unknown as Record<string, unknown>)[key] = res.value;
  });

  return { config, errors };
}

export function loadVeilConfig(): VeilConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      return parseVeilConf(raw).config;
    }
  } catch {
    // Ignore storage errors and fall back to defaults/legacy keys.
  }

  // Seed smoothly from existing persisted settings on first run.
  const cfg: VeilConfig = { ...DEFAULT_VEIL_CONFIG };
  try {
    const fontSize = parseInt(localStorage.getItem("veil:fontSize") ?? "", 10);
    if (Number.isFinite(fontSize)) cfg.font_size = clamp(fontSize, 8, 32);
    const theme = localStorage.getItem("veil:theme");
    if (theme && THEME_ORDER.includes(theme)) cfg.theme = theme;
    const accent = localStorage.getItem("veil:customAccent");
    if (accent && /^#[0-9a-f]{6}$/i.test(accent)) cfg.accent = accent.toLowerCase();
    const opacity = parseInt(localStorage.getItem("veil:opacity") ?? "", 10);
    if (Number.isFinite(opacity)) cfg.opacity = clamp(opacity, 60, 100);
    const settingsRaw = localStorage.getItem("veil:settings");
    if (settingsRaw) {
      const s = JSON.parse(settingsRaw) as { cursorStyle?: string; cursorBlink?: boolean };
      if (s.cursorStyle === "bar" || s.cursorStyle === "underline" || s.cursorStyle === "block") {
        cfg.cursor_style = s.cursorStyle;
      }
      if (typeof s.cursorBlink === "boolean") cfg.cursor_blink = s.cursorBlink;
    }
  } catch {
    // Ignore malformed legacy values.
  }
  return cfg;
}

export function saveVeilConfig(cfg: VeilConfig): boolean {
  const serialized = serializeVeilConf(cfg);
  let ok = true;
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, serialized);
    localStorage.setItem("veil:fontSize", String(cfg.font_size));
    localStorage.setItem("veil:opacity", String(cfg.opacity));
    localStorage.setItem("veil:theme", cfg.theme);
    if (cfg.accent !== "none" && /^#[0-9a-f]{6}$/i.test(cfg.accent)) {
      localStorage.setItem("veil:customAccent", cfg.accent);
    } else {
      localStorage.removeItem("veil:customAccent");
    }
    // Keep cursor settings aligned with veil:settings so reloads match veil.conf.
    const rawSettings = localStorage.getItem("veil:settings");
    const parsedSettings = rawSettings ? JSON.parse(rawSettings) : {};
    if (parsedSettings && typeof parsedSettings === "object" && !Array.isArray(parsedSettings)) {
      parsedSettings.cursorStyle = cfg.cursor_style;
      parsedSettings.cursorBlink = cfg.cursor_blink;
      localStorage.setItem("veil:settings", JSON.stringify(parsedSettings));
    }
  } catch {
    ok = false;
  }
  if (storageBridge.write) {
    storageBridge.write(serialized).catch(console.error);
  }
  return ok;
}

export function resetVeilConfig(): VeilConfig {
  const cfg = { ...DEFAULT_VEIL_CONFIG };
  saveVeilConfig(cfg);
  return cfg;
}

export function applyVeilConfigVars(cfg: VeilConfig): void {
  const root = document.documentElement;
  root.style.setProperty("--veil-padding", `${clamp(cfg.padding, 0, 32)}px`);
  root.style.setProperty("--veil-opacity", String(clamp(cfg.opacity, 60, 100) / 100));
  root.style.setProperty("--veil-ligatures", cfg.font_ligatures ? "normal" : "none");
}

export function downloadVeilConf(cfg: VeilConfig): void {
  const blob = new Blob([serializeVeilConf(cfg)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "veil.conf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
