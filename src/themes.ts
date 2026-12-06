import catppuccin from "./themes/catppuccin.json";
import everforest from "./themes/everforest.json";
import nord from "./themes/nord.json";
import tokyoNight from "./themes/tokyo-night.json";
import gruvbox from "./themes/gruvbox.json";
import rosePine from "./themes/rose-pine.json";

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

let currentTheme: Theme = catppuccin as Theme;

export function getCurrentTheme(): string {
  return currentTheme.name;
}

export function getTheme(name: string): Theme | undefined {
  return THEMES.find((t) => t.name === name);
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
  applyCssVariables(name);
  currentTheme = getTheme(name) ?? catppuccin as Theme;
  localStorage.setItem(STORAGE_KEY, currentTheme.name);
}

export function cycleTheme(): string {
  const idx = THEME_ORDER.indexOf(currentTheme.name);
  const nextIdx = (idx + 1) % THEME_ORDER.length;
  const nextName = THEME_ORDER[nextIdx];
  applyTheme(nextName);
  return nextName;
}

export function initTheme(): string {
  const saved = localStorage.getItem(STORAGE_KEY);
  const name = saved && THEME_ORDER.includes(saved) ? saved : "catppuccin";
  applyTheme(name);
  return name;
}
