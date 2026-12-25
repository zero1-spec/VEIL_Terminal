import catppuccin from "../themes/catppuccin.json";
import everforest from "../themes/everforest.json";
import nord from "../themes/nord.json";
import tokyoNight from "../themes/tokyo-night.json";
import gruvbox from "../themes/gruvbox.json";
import rosePine from "../themes/rose-pine.json";

export interface Theme {
  name: string;
  bg: string;
  fg: string;
  accent: string;
  down: string;
  up: string;
  dim: string;
  ping: string;
  cursor: string;
  selection: string;
  ansi: string[];
}

const THEMES: Theme[] = [
  catppuccin as Theme,
  everforest as Theme,
  nord as Theme,
  tokyoNight as Theme,
  gruvbox as Theme,
  rosePine as Theme,
];
export const THEME_ORDER: string[] = [
  "catppuccin",
  "everforest",
  "nord",
  "tokyo-night",
  "gruvbox",
  "rose-pine",
];
const STORAGE_KEY = "veil:theme";
const ACCENT_STORAGE_KEY = "veil:customAccent";

let currentTheme: Theme = catppuccin as Theme;
let customAccent: string | null = null;

function isHexColor(v: string | null | undefined): v is string {
  return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim());
}

export function hexToRgb(
  hex: string | null | undefined,
  fallback: [number, number, number] = [180, 190, 254]
): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? "").trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function getCustomAccent(): string | null {
  return customAccent;
}

export function setCustomAccent(hex: string | null): void {
  customAccent = isHexColor(hex) ? hex.trim() : null;
  try {
    if (customAccent) localStorage.setItem(ACCENT_STORAGE_KEY, customAccent);
    else localStorage.removeItem(ACCENT_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
  applyCssVariables(currentTheme.name);
}

export function getCurrentTheme(): string {
  return currentTheme.name;
}

export function getTheme(name: string): Theme | undefined {
  const base = THEMES.find((t) => t.name === name);
  if (!base) return undefined;
  return customAccent ? { ...base, accent: customAccent } : base;
}

export function buildXtermTheme(theme: Theme) {
  // background must stay transparent, do not change
  return {
    background: "rgba(0,0,0,0)",
    foreground: theme.fg,
    cursor: theme.cursor,
    cursorAccent: theme.cursor,
    selectionBackground: theme.selection,
    black: theme.ansi[0],
    red: theme.ansi[1],
    green: theme.ansi[2],
    yellow: theme.ansi[3],
    blue: theme.ansi[4],
    magenta: theme.ansi[5],
    cyan: theme.ansi[6],
    white: theme.ansi[7],
    brightBlack: theme.ansi[8],
    brightRed: theme.ansi[9],
    brightGreen: theme.ansi[10],
    brightYellow: theme.ansi[11],
    brightBlue: theme.ansi[12],
    brightMagenta: theme.ansi[13],
    brightCyan: theme.ansi[14],
    brightWhite: theme.ansi[15],
  };
}

export function applyCssVariables(name: string): void {
  const theme = getTheme(name);
  if (!theme) return;
  const root = document.documentElement;
  root.style.setProperty("--bg", theme.bg);
  root.style.setProperty("--fg", theme.fg);
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--dim", theme.dim);
  root.style.setProperty("--cursor", theme.cursor);
  root.style.setProperty("--selection", theme.selection);
  root.style.setProperty("--down", theme.down);
  root.style.setProperty("--up", theme.up);
  root.style.setProperty("--ping", theme.ping);
  for (let i = 0; i < 16; i++) {
    root.style.setProperty(`--ansi-${i}`, theme.ansi[i]);
  }
}

export function applyTheme(name: string): void {
  const resolved = THEMES.find((t) => t.name === name) ?? (catppuccin as Theme);
  currentTheme = resolved;
  applyCssVariables(resolved.name);
  try {
    localStorage.setItem(STORAGE_KEY, currentTheme.name);
  } catch {
    // Ignore storage errors.
  }
}

export function cycleTheme(): string {
  const idx = THEME_ORDER.indexOf(currentTheme.name);
  const nextIdx = (idx + 1) % THEME_ORDER.length;
  const nextName = THEME_ORDER[nextIdx];
  applyTheme(nextName);
  return nextName;
}

export function initTheme(): string {
  try {
    const savedAccent = localStorage.getItem(ACCENT_STORAGE_KEY);
    customAccent = isHexColor(savedAccent) ? savedAccent.trim() : null;
  } catch {
    customAccent = null;
  }
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    saved = null;
  }
  const name = saved && THEME_ORDER.includes(saved) ? saved : "catppuccin";
  applyTheme(name);
  return name;
}
