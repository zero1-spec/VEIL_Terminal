// In-browser interactive shell engine for Veil web preview mode.
// Supports command + VFS path Tab completion, localStorage-persisted history/VFS/cwd,
// file manipulation (mkdir/touch/write/rm/echo redirection/reset-fs), man/help docs,
// OSC 133/7/777 shell integration sequences, and live theme switching.

import { getCurrentTheme, getTheme, hexToRgb, THEME_ORDER } from "./themes";
import { getUptimeSeconds } from "./web-sim";
import {
  CONFIG_KEYS,
  downloadVeilConf,
  loadVeilConfig,
  resetVeilConfig,
  saveVeilConfig,
  serializeVeilConf,
  validateConfigValue,
  type VeilConfig,
} from "./core/config";
import {
  CUSTOM_STICKER_ID,
  DEFAULT_STICKER_ID,
  STICKER_PRESETS,
  getCustomStickerAnsiLines,
  getSelectedStickerId,
  getStickerPreset,
} from "./ui/stickers";
import { stageCatPayload } from "./tools/veilcat";
import { stageDiffPayload } from "./tools/veildiff";

export interface WebShellInfo {
  id: string;
  name: string;
  program: string;
  args: string[];
}

export const WEB_SHELLS: WebShellInfo[] = [
  { id: "powershell", name: "PowerShell (Web)", program: "powershell.exe", args: ["-NoLogo"] },
  { id: "pwsh", name: "PowerShell 7 (Web)", program: "pwsh.exe", args: ["-NoLogo"] },
  { id: "cmd", name: "Command Prompt (Web)", program: "cmd.exe", args: [] },
  { id: "git-bash", name: "Git Bash (Web)", program: "bash.exe", args: ["--login", "-i"] },
];

interface VfsNode {
  type: "dir" | "file";
  content?: string;
  children?: Record<string, VfsNode>;
}

const STORAGE_KEYS = {
  vfs: "veil:webVfs",
  history: "veil:webHistory",
  cwd: "veil:webCwd",
} as const;

const MAX_HISTORY = 200;

function createDefaultVfs(): VfsNode {
  return {
    type: "dir",
    children: {
      "README.md": {
        type: "file",
        content:
          "# Veil\r\n" +
          "A keyboard-driven tiling terminal emulator with split panes, tabs,\r\n" +
          "a tmux-style status bar, six themes, and built-in tools.\r\n\r\n" +
          "Built-in tools: veilfetch, veilclock, veilwave, veiltop\r\n" +
          "Shortcuts: F1 help · Ctrl+Shift+P palette · Ctrl+, settings\r\n",
      },
      "DESIGN.md": {
        type: "file",
        content:
          "Veil Design Notes\r\n" +
          "- Transparent xterm.js canvas over an animated aurora backdrop\r\n" +
          "- Split panes (Ctrl+Shift+D right, Ctrl+Shift+E down)\r\n" +
          "- 6 bundled themes: catppuccin, everforest, nord, tokyo-night, gruvbox, rose-pine\r\n",
      },
      "PROGRESS.md": {
        type: "file",
        content:
          "Veil v0.2.0\r\n" +
          "[x] Split panes & tabs\r\n" +
          "[x] 6 themes & live aurora backdrop\r\n" +
          "[x] tmux-style status bar (OSC 133 + OSC 7)\r\n" +
          "[x] veilfetch, veilclock, veilwave, veiltop\r\n" +
          "[x] Search, Command Palette, Settings, Custom logo\r\n",
      },
      docs: {
        type: "dir",
        children: {
          "README.md": { type: "file", content: "Documentation & screenshots for Veil terminal.\r\n" },
        },
      },
      src: {
        type: "dir",
        children: {
          "main.ts": { type: "file", content: "// Application entry point & shortcut dispatcher\r\n" },
          "pane.ts": { type: "file", content: "// Pane lifecycle: xterm.js + PTY bridge\r\n" },
          "layout.ts": { type: "file", content: "// Recursive split-pane tree layout\r\n" },
          "shell-picker.ts": { type: "file", content: "// Standalone shell picker overlay\r\n" },
          "themes.ts": { type: "file", content: "// 6 built-in themes & CSS variable updater\r\n" },
          "backdrop.ts": { type: "file", content: "// Animated aurora canvas backdrop\r\n" },
          "statusbar.ts": { type: "file", content: "// tmux-style powerline status bar\r\n" },
          "settings.ts": { type: "file", content: "// Persistent settings modal\r\n" },
          tools: {
            type: "dir",
            children: {
              "veilclock.ts": { type: "file", content: "// Clock, timer & stopwatch overlay\r\n" },
              "veilwave.ts": { type: "file", content: "// Real-time audio spectrum visualizer\r\n" },
              "veiltop.ts": { type: "file", content: "// Interactive system process monitor\r\n" },
            },
          },
        },
      },
      "src-tauri": {
        type: "dir",
        children: {
          "Cargo.toml": { type: "file", content: "[package]\r\nname = \"veil\"\r\nversion = \"0.2.0\"\r\n" },
          "tauri.conf.json": { type: "file", content: "{\r\n  \"productName\": \"Veil\",\r\n  \"version\": \"0.2.0\"\r\n}\r\n" },
        },
      },
    },
  };
}

function loadVfs(): VfsNode {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.vfs);
    if (raw) {
      const parsed = JSON.parse(raw) as VfsNode;
      if (
        parsed &&
        typeof parsed === "object" &&
        parsed.type === "dir" &&
        parsed.children &&
        typeof parsed.children === "object" &&
        !Array.isArray(parsed.children)
      ) {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed persisted VFS.
  }
  return createDefaultVfs();
}

function saveVfs(root: VfsNode): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.vfs, JSON.stringify(root));
    return true;
  } catch {
    return false;
  }
}

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.history);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is string => typeof x === "string").slice(-MAX_HISTORY);
      }
    }
  } catch {
    // Ignore malformed history.
  }
  return [];
}

function saveHistory(history: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(-MAX_HISTORY)));
  } catch {
    // Ignore storage errors.
  }
}

function loadCwd(root: VfsNode): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.cwd);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
        if (getVfsNode(root, parsed)?.type === "dir") return parsed;
      }
    }
  } catch {
    // Ignore malformed cwd.
  }
  return [];
}

function saveCwd(cwd: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.cwd, JSON.stringify(cwd));
  } catch {
    // Ignore storage errors.
  }
}

const KNOWN_COMMANDS = [
  "help", "man", "clear", "cls", "ls", "dir", "cd", "pwd", "cat", "type",
  "echo", "mkdir", "touch", "write", "rm", "reset-fs",
  "date", "whoami", "hostname", "uname", "ver", "history", "theme", "config", "open",
  "veilfetch", "fastfetch", "neofetch", "stickers",
  "veilcat", "icat", "veildiff", "diff",
  "veilclock", "peaclock", "veilwave", "cava", "veiltop", "htop",
  "veilmatrix", "matrix", "exit",
];

const CONFIG_SUBCOMMANDS = ["show", "get", "set", "reset", "export", "edit"];

const MAN_PAGES: Record<string, string> = {
  ls: "ls [path] — List directory contents (alias: dir). Supports Tab path completion.",
  dir: "dir [path] — List directory contents (alias for ls).",
  cd: "cd [path] — Change working directory (saved across refreshes). Use ~ or ..",
  pwd: "pwd — Print the current working directory.",
  cat: "cat <file> — Print file contents (alias: type).",
  echo: "echo <text> [> file | >> file] — Print text, or write/append to a file in the VFS.",
  mkdir: "mkdir <dir> — Create a directory in the persistent virtual filesystem.",
  touch: "touch <file> — Create an empty file in the virtual filesystem.",
  write: "write <file> <text> — Write text content to a file in the virtual filesystem.",
  rm: "rm <path> — Remove a file or directory from the virtual filesystem.",
  "reset-fs": "reset-fs — Restore the default virtual filesystem and clear saved edits.",
  theme: `theme [name|next] — Show active theme or switch to: ${THEME_ORDER.join(", ")}.`,
  config: "config <show|get|set|reset|export|edit> — Manage Kitty-style veil.conf settings live.",
  open: "open <tool> — Launch a built-in tool: veilclock, veilwave, veiltop, veilmatrix, veilcat, veildiff, stickers, or veilfetch.",
  uname: "uname [-a] — Print system/runtime info (pass -a for full details).",
  whoami: "whoami — Print the active shell user.",
  date: "date — Print current local date and time.",
  history: "history [-c] — Show command history (saved across refreshes). Pass -c to clear.",
  man: "man <cmd> — Show manual entry for a built-in command (alias: help <cmd>).",
  veilfetch: "veilfetch [--sticker] — Display themed Veil logo and system summary, or open the Sticker Gallery.",
  fastfetch: "fastfetch — Alias for themed system summary.",
  stickers: "stickers — Open the original veilfetch Sticker Gallery modal (also: veilfetch --sticker).",
  veilcat: "veilcat [sticker-id|path] — Open crisp inline image/sticker viewer (alias: icat). Supports drag-and-drop PNG/JPG/WebP/SVG.",
  icat: "icat [sticker-id|path] — Alias for veilcat.",
  veildiff: "veildiff [fileA fileB] — Open side-by-side/unified diff viewer (alias: diff). Omit args for editable compare mode.",
  diff: "diff [fileA fileB] — Alias for veildiff.",
  veilclock: "veilclock — Open the fullscreen clock, timer, and stopwatch overlay.",
  veilwave: "veilwave — Open the audio spectrum visualizer overlay.",
  veiltop: "veiltop — Open the interactive process monitor overlay.",
  veilmatrix: "veilmatrix — Open the interactive digital rain overlay (c color · m charset · ↑/↓ speed · ←/→ density · b glow · Space pause · q/Esc quit).",
  matrix: "matrix — Alias for veilmatrix.",
  clear: "clear — Clear terminal scrollback and screen (alias: cls, Ctrl+L).",
  exit: "exit — Close the current shell session / pane.",
};

const OPEN_TARGETS = ["veilclock", "veilwave", "veiltop", "veilmatrix", "veilcat", "veildiff", "stickers", "veilfetch"];

function getVfsNode(root: VfsNode, segments: string[]): VfsNode | null {
  let node: VfsNode = root;
  for (const seg of segments) {
    if (node.type !== "dir" || !node.children) return null;
    const next = node.children[seg];
    if (!next) return null;
    node = next;
  }
  return node;
}

function resolveSegments(cwd: string[], rawPath: string): string[] {
  const cleaned = rawPath.replace(/\\/g, "/").replace(/^["']|["']$/g, "").trim();
  if (!cleaned || cleaned === "~") return [];
  const base = cleaned.startsWith("/") || cleaned.startsWith("~/") ? [] : [...cwd];
  const parts = cleaned.replace(/^~\/?/, "").split("/").filter(Boolean);
  for (const part of parts) {
    if (part === ".") continue;
    if (part === "..") base.pop();
    else base.push(part);
  }
  return base;
}

function splitParentAndName(segments: string[]): { parent: string[]; name: string } | null {
  if (segments.length === 0) return null;
  return {
    parent: segments.slice(0, -1),
    name: segments[segments.length - 1],
  };
}

function formatWinPath(cwd: string[]): string {
  return cwd.length === 0 ? "C:\\Users\\veil" : `C:\\Users\\veil\\${cwd.join("\\")}`;
}

function formatPosixPath(cwd: string[]): string {
  return cwd.length === 0 ? "~" : `~/${cwd.join("/")}`;
}

function ansiFg(rgb: [number, number, number]): string {
  return `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m`;
}

function formatShortUptime(): string {
  const sec = getUptimeSeconds();
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function longestCommonPrefix(items: string[]): string {
  if (items.length === 0) return "";
  let prefix = items[0];
  for (let i = 1; i < items.length; i++) {
    while (!items[i].startsWith(prefix) && prefix.length > 0) {
      prefix = prefix.slice(0, -1);
    }
  }
  return prefix;
}

function buildFetchOutput(shellId: string, engine: "veilfetch" | "fastfetch"): string {
  const themeName = getCurrentTheme();
  const theme = getTheme(themeName);
  const accent = ansiFg(hexToRgb(theme?.accent));
  const ping = ansiFg(hexToRgb(theme?.ping));
  const dim = ansiFg(hexToRgb(theme?.dim));
  const reset = "\x1b[0m";
  const bold = "\x1b[1m";
  const sep = engine === "fastfetch" ? ": " : " -> ";

  const stickerId = getSelectedStickerId();
  const preset = getStickerPreset(stickerId);
  const customLines = stickerId === CUSTOM_STICKER_ID ? getCustomStickerAnsiLines() : null;

  let logoRows: string[];
  if (customLines && customLines.length > 0) {
    logoRows = customLines.slice(0, 14);
  } else {
    const toneColor = (tone: "accent" | "ping" | "dim") =>
      tone === "ping" ? ping : tone === "dim" ? dim : accent;
    const rawPairs: ["accent" | "ping" | "dim", string][] = preset
      ? preset.ansiLines
      : [
          ["accent", "   \\\\      //  "],
          ["accent", "    \\\\    //   "],
          ["accent", "     \\\\  //    "],
          ["ping",   "      \\\\//     "],
          ["ping",   "       \\/      "],
          ["accent", "    ┌──────┐   "],
          ["accent", "    │ VEIL │   "],
          ["accent", "    └──────┘   "],
          ["dim",    "     v0.2.0    "],
        ];
    logoRows = rawPairs.map(([tone, text]) => `${toneColor(tone)}${text}${reset}`);
  }

  const stickerLabel =
    stickerId === CUSTOM_STICKER_ID && customLines
      ? "custom"
      : preset
        ? preset.name
        : "default";

  const shellLabel = WEB_SHELLS.find((sh) => sh.id === shellId)?.name ?? shellId;
  const infoLines = [
    `${bold}${accent}veil${reset}${dim}@${reset}${bold}${ping}browser${reset}`,
    `${dim}──────────────${reset}`,
    `${accent}OS${reset}${dim}${sep}${reset}Web Preview (Browser Sandbox)`,
    `${accent}Host${reset}${dim}${sep}${reset}Veil Terminal Emulator`,
    `${accent}Kernel${reset}${dim}${sep}${reset}xterm.js 6.0`,
    `${accent}Uptime${reset}${dim}${sep}${reset}${formatShortUptime()}`,
    `${accent}Shell${reset}${dim}${sep}${reset}${shellLabel}`,
    `${accent}Theme${reset}${dim}${sep}${reset}${themeName}`,
    `${accent}Sticker${reset}${dim}${sep}${reset}${stickerLabel}`,
    `${accent}Tools${reset}${dim}${sep}${reset}veilfetch · veilclock · veilwave · veiltop · veilmatrix`,
    `${accent}Palette${reset}${dim}${sep}${reset}\x1b[41m  \x1b[42m  \x1b[43m  \x1b[44m  \x1b[45m  \x1b[46m  \x1b[0m`,
  ];

  const out: string[] = [];
  const padWidth = customLines && customLines.length > 0 ? 28 : 15;
  const count = Math.max(logoRows.length, infoLines.length);
  for (let i = 0; i < count; i++) {
    const left = logoRows[i] ?? " ".repeat(padWidth);
    out.push(`${left}  ${infoLines[i] ?? ""}`);
  }
  return out.join("\r\n") + "\r\n";
}

function detectShellId(program: string | null | undefined): string {
  const p = (program ?? "").toLowerCase();
  if (p.includes("pwsh")) return "pwsh";
  if (p.includes("cmd")) return "cmd";
  if (p.includes("bash")) return "git-bash";
  return "powershell";
}

interface PtySession {
  id: string;
  shellId: string;
  cwd: string[];
  line: string;
  cursor: number;
  history: string[];
  historyIdx: number;
  cols: number;
  rows: number;
  alive: boolean;
}

export interface WebShellTransport {
  write: (id: string, text: string) => void;
  exit: (id: string) => void;
}

export class WebShellManager {
  private sessions = new Map<string, PtySession>();
  private transport: WebShellTransport;
  private vfs: VfsNode = loadVfs();
  private sharedHistory: string[] = loadHistory();

  constructor(transport: WebShellTransport) {
    this.transport = transport;
  }

  spawn(id: string, program: string | null | undefined, cols: number, rows: number): void {
    const initialCwd = loadCwd(this.vfs);
    const session: PtySession = {
      id,
      shellId: detectShellId(program),
      cwd: [...initialCwd],
      line: "",
      cursor: 0,
      history: [...this.sharedHistory],
      historyIdx: this.sharedHistory.length,
      cols,
      rows,
      alive: true,
    };
    this.sessions.set(id, session);
    window.setTimeout(() => {
      if (!session.alive) return;
      this.emitCwd(session);
      this.transport.write(
        id,
        `\x1b[2mVeil v0.2.0 — interactive browser shell. Type \x1b[0m\x1b[36mhelp\x1b[0m\x1b[2m or press \x1b[0m\x1b[36mTab\x1b[0m\x1b[2m to complete.\x1b[0m\r\n` +
          this.getPrompt(session)
      );
    }, 10);
  }

  resize(id: string, cols: number, rows: number): void {
    const s = this.sessions.get(id);
    if (!s) return;
    s.cols = cols;
    s.rows = rows;
  }

  kill(id: string): void {
    const s = this.sessions.get(id);
    if (!s) return;
    s.alive = false;
    this.sessions.delete(id);
  }

  write(id: string, data: string): void {
    const s = this.sessions.get(id);
    if (!s || !s.alive) return;
    this.handleInput(s, data);
  }

  private getPrompt(s: PtySession): string {
    const winPath = formatWinPath(s.cwd);
    const posixPath = formatPosixPath(s.cwd);
    if (s.shellId === "cmd") return `${winPath}> `;
    if (s.shellId === "git-bash") {
      return `\x1b[32mveil@web\x1b[0m \x1b[35mMINGW64\x1b[0m \x1b[33m${posixPath}\x1b[0m\r\n$ `;
    }
    return `\x1b[36mPS\x1b[0m ${winPath}\x1b[36m>\x1b[0m `;
  }

  private emitCwd(s: PtySession): void {
    const uriPath = s.cwd.length === 0 ? "C:/Users/veil" : `C:/Users/veil/${s.cwd.join("/")}`;
    this.transport.write(s.id, `\x1b]7;file:///${uriPath}\x07`);
  }

  private redrawLine(s: PtySession, oldLen: number): void {
    const prompt = this.getPrompt(s);
    const clearTail = oldLen > s.line.length ? " ".repeat(oldLen - s.line.length) : "";
    const backCount = s.line.length - s.cursor + clearTail.length;
    const moveBack = backCount > 0 ? `\x1b[${backCount}D` : "";
    this.transport.write(s.id, `\r\x1b[2K${prompt}${s.line}${clearTail}${moveBack}`);
  }

  private writeVfsFile(cwd: string[], rawPath: string, content: string, append: boolean): string | null {
    const segs = resolveSegments(cwd, rawPath);
    const split = splitParentAndName(segs);
    if (!split) return "Invalid file path";
    const parentNode = getVfsNode(this.vfs, split.parent);
    if (!parentNode || parentNode.type !== "dir" || !parentNode.children) {
      return `Directory does not exist: ${split.parent.join("/") || "/"}`;
    }
    const existing = parentNode.children[split.name];
    if (existing && existing.type === "dir") {
      return `${split.name} is a directory`;
    }
    const formatted = content.endsWith("\r\n") ? content : content + "\r\n";
    const prev = parentNode.children[split.name];
    parentNode.children[split.name] = {
      type: "file",
      content: append && existing?.content ? existing.content + formatted : formatted,
    };
    if (!saveVfs(this.vfs)) {
      if (prev) parentNode.children[split.name] = prev;
      else delete parentNode.children[split.name];
      return "Storage quota exceeded (changes not saved)";
    }
    return null;
  }

  private handleTabComplete(s: PtySession): void {
    const beforeCursor = s.line.slice(0, s.cursor);
    const afterCursor = s.line.slice(s.cursor);
    const lastSpace = beforeCursor.lastIndexOf(" ");

    // Completing command name (first token)
    if (lastSpace === -1) {
      const prefix = beforeCursor.toLowerCase();
      const matches = KNOWN_COMMANDS.filter((c) => c.startsWith(prefix)).sort();
      this.applyCompletion(s, "", matches, beforeCursor, afterCursor, true);
      return;
    }

    const head = beforeCursor.slice(0, lastSpace + 1);
    const cmd = beforeCursor.slice(0, lastSpace).trim().split(/\s+/)[0].toLowerCase();
    const token = beforeCursor.slice(lastSpace + 1);

    // Special argument completion for theme, man/help, and open
    if (cmd === "theme") {
      const matches = [...THEME_ORDER, "next"].filter((t) => t.startsWith(token.toLowerCase()));
      this.applyCompletion(s, head, matches, token, afterCursor, false);
      return;
    }
    if (cmd === "man" || cmd === "help") {
      const matches = Object.keys(MAN_PAGES).filter((k) => k.startsWith(token.toLowerCase())).sort();
      this.applyCompletion(s, head, matches, token, afterCursor, false);
      return;
    }
    if (cmd === "open") {
      const matches = OPEN_TARGETS.filter((k) => k.startsWith(token.toLowerCase()));
      this.applyCompletion(s, head, matches, token, afterCursor, false);
      return;
    }
    if (cmd === "veilfetch" && token.startsWith("-")) {
      const matches = ["--sticker"].filter((k) => k.startsWith(token.toLowerCase()));
      this.applyCompletion(s, head, matches, token, afterCursor, false);
      return;
    }
    if (cmd === "config") {
      const tokensAfterCmd = beforeCursor.slice(0, lastSpace).trim().split(/\s+/);
      if (tokensAfterCmd.length === 1) {
        const matches = CONFIG_SUBCOMMANDS.filter((k) => k.startsWith(token.toLowerCase()));
        this.applyCompletion(s, head, matches, token, afterCursor, false);
        return;
      }
      const sub = tokensAfterCmd[1]?.toLowerCase();
      if (tokensAfterCmd.length === 2 && (sub === "get" || sub === "set")) {
        const matches = CONFIG_KEYS.filter((k) => k.startsWith(token.toLowerCase()));
        this.applyCompletion(s, head, matches, token, afterCursor, false);
        return;
      }
    }
    if (cmd === "veilcat" || cmd === "icat") {
      const stickerIds = [DEFAULT_STICKER_ID, CUSTOM_STICKER_ID, ...STICKER_PRESETS.map((p) => p.id)];
      const stickerMatches = stickerIds.filter((k) => k.startsWith(token.toLowerCase()));
      if (stickerMatches.length > 0 && !token.includes("/") && !token.includes("\\")) {
        this.applyCompletion(s, head, stickerMatches, token, afterCursor, false);
        return;
      }
    }

    // Virtual filesystem path completion
    const normalized = token.replace(/\\/g, "/");
    const slashIdx = normalized.lastIndexOf("/");
    const dirPart = slashIdx >= 0 ? normalized.slice(0, slashIdx + 1) : "";
    const partial = slashIdx >= 0 ? normalized.slice(slashIdx + 1) : normalized;
    const targetSegs = dirPart ? resolveSegments(s.cwd, dirPart) : s.cwd;
    const dirNode = getVfsNode(this.vfs, targetSegs);
    if (!dirNode || dirNode.type !== "dir" || !dirNode.children) return;

    const entries = Object.entries(dirNode.children)
      .filter(([name]) => name.toLowerCase().startsWith(partial.toLowerCase()))
      .filter(([, node]) => (cmd === "cd" ? node.type === "dir" : true))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, node]) => `${dirPart}${name}${node.type === "dir" ? "/" : ""}`);

    this.applyCompletion(s, head, entries, token, afterCursor, false);
  }

  private applyCompletion(
    s: PtySession,
    head: string,
    matches: string[],
    currentToken: string,
    afterCursor: string,
    trailingSpaceOnSingle: boolean
  ): void {
    if (matches.length === 0) return;
    if (matches.length === 1) {
      const suffix = trailingSpaceOnSingle && !matches[0].endsWith("/") ? " " : "";
      const oldLen = s.line.length;
      const inserted = matches[0] + suffix;
      s.line = `${head}${inserted}${afterCursor}`;
      s.cursor = head.length + inserted.length;
      this.redrawLine(s, oldLen);
      return;
    }

    const common = longestCommonPrefix(matches);
    if (common.length > currentToken.length) {
      const oldLen = s.line.length;
      s.line = `${head}${common}${afterCursor}`;
      s.cursor = head.length + common.length;
      this.redrawLine(s, oldLen);
      return;
    }

    // Multiple ambiguous matches: print suggestions cleanly and redraw prompt
    this.transport.write(s.id, `\r\n${matches.join("  ")}\r\n${this.getPrompt(s)}${s.line}`);
    const back = s.line.length - s.cursor;
    if (back > 0) this.transport.write(s.id, `\x1b[${back}D`);
  }

  private runCommand(s: PtySession, raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) {
      this.emitCwd(s);
      this.transport.write(s.id, this.getPrompt(s));
      return;
    }

    if (this.sharedHistory[this.sharedHistory.length - 1] !== trimmed) {
      this.sharedHistory.push(trimmed);
      if (this.sharedHistory.length > MAX_HISTORY) this.sharedHistory.shift();
      saveHistory(this.sharedHistory);
    }
    s.history = [...this.sharedHistory];
    s.historyIdx = s.history.length;

    this.transport.write(s.id, `\x1b]133;C\x07`);

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const argStr = trimmed.slice(parts[0].length).trim();
    let exitCode = 0;

    switch (cmd) {
      case "help":
        if (argStr && MAN_PAGES[argStr.toLowerCase()]) {
          this.transport.write(s.id, `\x1b[36m${MAN_PAGES[argStr.toLowerCase()]}\x1b[0m\r\n`);
        } else {
          this.transport.write(
            s.id,
            `\x1b[1mVeil Web Shell — Built-in commands\x1b[0m\r\n` +
              `  \x1b[36mTools:\x1b[0m   veilfetch [--sticker], veilcat [id|path], veildiff [a b], stickers, veilclock, veilwave, veiltop, veilmatrix\r\n` +
              `  \x1b[36mFiles:\x1b[0m   ls, dir, cd, pwd, cat, mkdir, touch, write, rm, echo (> / >>), reset-fs\r\n` +
              `  \x1b[36mSystem:\x1b[0m  theme <name|next>, config <show|get|set|reset|export|edit>, whoami, uname -a, date, history [-c], man <cmd>\r\n` +
              `  \x1b[36mShell:\x1b[0m   clear/cls, help [cmd], exit\r\n` +
              `\r\n\x1b[2mTips: Press Tab to complete commands, themes, config keys, stickers, and file paths. VFS & history persist locally.\x1b[0m\r\n`
          );
        }
        break;

      case "man":
        if (!argStr) {
          this.transport.write(s.id, `\x1b[31mUsage: man <command>\x1b[0m\r\n`);
          exitCode = 1;
        } else if (MAN_PAGES[argStr.toLowerCase()]) {
          this.transport.write(s.id, `\x1b[36m${MAN_PAGES[argStr.toLowerCase()]}\x1b[0m\r\n`);
        } else {
          this.transport.write(s.id, `\x1b[33mNo manual entry for ${argStr}\x1b[0m\r\n`);
          exitCode = 1;
        }
        break;

      case "clear":
      case "cls":
        this.transport.write(s.id, "\x1b[2J\x1b[H");
        break;

      case "pwd":
        this.transport.write(
          s.id,
          `${s.shellId === "git-bash" ? formatPosixPath(s.cwd) : formatWinPath(s.cwd)}\r\n`
        );
        break;

      case "ls":
      case "dir": {
        const segs = argStr ? resolveSegments(s.cwd, argStr) : s.cwd;
        const node = getVfsNode(this.vfs, segs);
        if (!node || node.type !== "dir" || !node.children) {
          this.transport.write(s.id, `\x1b[31mCannot find path '${argStr}'\x1b[0m\r\n`);
          exitCode = 1;
        } else {
          const entries = Object.entries(node.children).sort(([a, na], [b, nb]) =>
            na.type !== nb.type ? (na.type === "dir" ? -1 : 1) : a.localeCompare(b)
          );
          const formatted = entries
            .map(([name, info]) => (info.type === "dir" ? `\x1b[34m${name}/\x1b[0m` : name))
            .join("  ");
          this.transport.write(s.id, `${formatted}\r\n`);
        }
        break;
      }

      case "cd": {
        const dest = argStr || "~";
        const segs = resolveSegments(s.cwd, dest);
        if (getVfsNode(this.vfs, segs)?.type !== "dir") {
          this.transport.write(s.id, `\x1b[31mcd: no such directory: ${dest}\x1b[0m\r\n`);
          exitCode = 1;
        } else {
          s.cwd = segs;
          saveCwd(s.cwd);
          this.emitCwd(s);
        }
        break;
      }

      case "cat":
      case "type": {
        if (!argStr) {
          this.transport.write(s.id, `\x1b[31mUsage: ${cmd} <file>\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        const segs = resolveSegments(s.cwd, argStr);
        const node = getVfsNode(this.vfs, segs);
        if (!node || node.type !== "file") {
          this.transport.write(s.id, `\x1b[31m${cmd}: ${argStr}: No such file\x1b[0m\r\n`);
          exitCode = 1;
        } else {
          this.transport.write(s.id, node.content ?? "");
        }
        break;
      }

      case "mkdir": {
        if (!argStr) {
          this.transport.write(s.id, `\x1b[31mUsage: mkdir <dir>\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        const segs = resolveSegments(s.cwd, argStr);
        const split = splitParentAndName(segs);
        const parentNode = split ? getVfsNode(this.vfs, split.parent) : null;
        if (!split || !parentNode || parentNode.type !== "dir" || !parentNode.children) {
          this.transport.write(s.id, `\x1b[31mmkdir: cannot create '${argStr}'\x1b[0m\r\n`);
          exitCode = 1;
        } else if (parentNode.children[split.name]) {
          this.transport.write(s.id, `\x1b[33mmkdir: '${argStr}' already exists\x1b[0m\r\n`);
          exitCode = 1;
        } else {
          parentNode.children[split.name] = { type: "dir", children: {} };
          if (!saveVfs(this.vfs)) {
            delete parentNode.children[split.name];
            this.transport.write(s.id, `\x1b[31mmkdir: Storage quota exceeded (changes not saved)\x1b[0m\r\n`);
            exitCode = 1;
          }
        }
        break;
      }

      case "touch": {
        if (!argStr) {
          this.transport.write(s.id, `\x1b[31mUsage: touch <file>\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        const err = this.writeVfsFile(s.cwd, argStr, "", true);
        if (err) {
          this.transport.write(s.id, `\x1b[31mtouch: ${err}\x1b[0m\r\n`);
          exitCode = 1;
        }
        break;
      }

      case "write": {
        const match = /^(\S+)\s+([\s\S]+)$/.exec(argStr);
        if (!match) {
          this.transport.write(s.id, `\x1b[31mUsage: write <file> <text>\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        const err = this.writeVfsFile(s.cwd, match[1], match[2], false);
        if (err) {
          this.transport.write(s.id, `\x1b[31mwrite: ${err}\x1b[0m\r\n`);
          exitCode = 1;
        }
        break;
      }

      case "rm": {
        if (!argStr) {
          this.transport.write(s.id, `\x1b[31mUsage: rm <path>\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        const segs = resolveSegments(s.cwd, argStr);
        const split = splitParentAndName(segs);
        const parentNode = split ? getVfsNode(this.vfs, split.parent) : null;
        if (!split || !parentNode?.children || !parentNode.children[split.name]) {
          this.transport.write(s.id, `\x1b[31mrm: cannot remove '${argStr}': No such file or directory\x1b[0m\r\n`);
          exitCode = 1;
        } else {
          const prev = parentNode.children[split.name];
          delete parentNode.children[split.name];
          if (!saveVfs(this.vfs)) {
            parentNode.children[split.name] = prev;
            this.transport.write(s.id, `\x1b[31mrm: Storage quota exceeded (changes not saved)\x1b[0m\r\n`);
            exitCode = 1;
          } else if (getVfsNode(this.vfs, s.cwd)?.type !== "dir") {
            s.cwd = [];
            saveCwd(s.cwd);
            this.emitCwd(s);
          }
        }
        break;
      }

      case "reset-fs": {
        const nextVfs = createDefaultVfs();
        if (!saveVfs(nextVfs)) {
          this.transport.write(s.id, `\x1b[31mreset-fs: Storage quota exceeded (changes not saved)\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        this.vfs = nextVfs;
        s.cwd = [];
        saveCwd(s.cwd);
        this.emitCwd(s);
        this.transport.write(s.id, `\x1b[32mVirtual filesystem reset to default.\x1b[0m\r\n`);
        break;
      }

      case "echo": {
        const redir = /^([\s\S]*?)\s*(>>|>)\s*(\S+)\s*$/.exec(argStr);
        if (redir) {
          const text = redir[1].replace(/^["']|["']$/g, "");
          const err = this.writeVfsFile(s.cwd, redir[3], text, redir[2] === ">>");
          if (err) {
            this.transport.write(s.id, `\x1b[31mecho: ${err}\x1b[0m\r\n`);
            exitCode = 1;
          }
        } else {
          this.transport.write(s.id, `${argStr}\r\n`);
        }
        break;
      }

      case "date":
        this.transport.write(s.id, `${new Date().toString()}\r\n`);
        break;

      case "whoami":
        this.transport.write(s.id, `veil-web\\user\r\n`);
        break;

      case "hostname":
        this.transport.write(s.id, `veil-browser\r\n`);
        break;

      case "uname":
        if (argStr.includes("-a")) {
          this.transport.write(
            s.id,
            `VeilOS veil-browser 0.2.0 xterm.js-6.0 WebPreview x86_64 BrowserSandbox\r\n`
          );
        } else {
          this.transport.write(s.id, `VeilOS\r\n`);
        }
        break;

      case "ver":
        this.transport.write(s.id, `Veil v0.2.0 (Web Preview — xterm.js 6.0)\r\n`);
        break;

      case "history":
        if (argStr === "-c") {
          this.sharedHistory = [];
          s.history = [];
          s.historyIdx = 0;
          saveHistory(this.sharedHistory);
          this.transport.write(s.id, `\x1b[2mHistory cleared.\x1b[0m\r\n`);
        } else {
          s.history.forEach((h, i) => {
            this.transport.write(s.id, `  ${String(i + 1).padStart(3)}  ${h}\r\n`);
          });
        }
        break;

      case "theme": {
        const target = argStr.toLowerCase();
        if (!target) {
          this.transport.write(
            s.id,
            `Active theme: \x1b[36m${getCurrentTheme()}\x1b[0m\r\n` +
              `Available: ${THEME_ORDER.join(", ")}\r\n` +
              `\x1b[2mUsage: theme <name> or theme next\x1b[0m\r\n`
          );
        } else if (target === "next") {
          const idx = THEME_ORDER.indexOf(getCurrentTheme());
          const nextName = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
          this.transport.write(s.id, `\x1b]777;veil;theme;${nextName}\x07`);
          this.transport.write(s.id, `Switched theme to \x1b[36m${nextName}\x1b[0m\r\n`);
        } else if (THEME_ORDER.includes(target)) {
          this.transport.write(s.id, `\x1b]777;veil;theme;${target}\x07`);
          this.transport.write(s.id, `Switched theme to \x1b[36m${target}\x1b[0m\r\n`);
        } else {
          this.transport.write(
            s.id,
            `\x1b[31mUnknown theme '${argStr}'.\x1b[0m Available: ${THEME_ORDER.join(", ")}\r\n`
          );
          exitCode = 1;
        }
        break;
      }

      case "config": {
        const subParts = argStr ? argStr.split(/\s+/) : ["show"];
        const sub = subParts[0].toLowerCase();
        const cfg = loadVeilConfig();

        if (sub === "show") {
          const text = serializeVeilConf(cfg).replace(/\n/g, "\r\n");
          this.transport.write(s.id, text);
        } else if (sub === "edit") {
          this.transport.write(s.id, `\x1b]777;veil;config-editor\x07`);
        } else if (sub === "export") {
          downloadVeilConf(cfg);
          this.transport.write(s.id, `\x1b[32mExported veil.conf.\x1b[0m\r\n`);
        } else if (sub === "reset") {
          resetVeilConfig();
          this.transport.write(s.id, `\x1b]777;veil;config-sync\x07`);
          this.transport.write(s.id, `\x1b[32mReset veil.conf to defaults.\x1b[0m\r\n`);
        } else if (sub === "get") {
          const key = subParts[1]?.toLowerCase();
          if (!key || !CONFIG_KEYS.includes(key as keyof VeilConfig)) {
            this.transport.write(s.id, `\x1b[31mUsage: config get <${CONFIG_KEYS.join("|")}>\x1b[0m\r\n`);
            exitCode = 1;
          } else {
            this.transport.write(s.id, `${String(cfg[key as keyof VeilConfig])}\r\n`);
          }
        } else if (sub === "set") {
          const key = subParts[1]?.toLowerCase();
          const valRaw = subParts.slice(2).join(" ");
          if (!key || !valRaw || !CONFIG_KEYS.includes(key as keyof VeilConfig)) {
            this.transport.write(s.id, `\x1b[31mUsage: config set <key> <value>\x1b[0m\r\n`);
            exitCode = 1;
          } else {
            const res = validateConfigValue(key as keyof VeilConfig, valRaw);
            if (!res.ok) {
              this.transport.write(s.id, `\x1b[31mconfig: ${res.error}\x1b[0m\r\n`);
              exitCode = 1;
            } else {
              (cfg as unknown as Record<string, unknown>)[key] = res.value;
              if (!saveVeilConfig(cfg)) {
                this.transport.write(s.id, `\x1b[33mWarning: could not persist veil.conf to localStorage.\x1b[0m\r\n`);
              }
              this.transport.write(s.id, `\x1b]777;veil;config-sync\x07`);
              this.transport.write(s.id, `\x1b[36m${key}\x1b[0m = ${String(res.value)}\r\n`);
            }
          }
        } else {
          this.transport.write(s.id, `\x1b[31mUsage: config <${CONFIG_SUBCOMMANDS.join("|")}>\x1b[0m\r\n`);
          exitCode = 1;
        }
        break;
      }

      case "open": {
        const target = argStr.toLowerCase();
        if (target === "veilfetch" || target === "fastfetch") {
          this.transport.write(s.id, buildFetchOutput(s.shellId, target));
        } else if (
          target === "veilclock" ||
          target === "veilwave" ||
          target === "veiltop" ||
          target === "veilmatrix" ||
          target === "veilcat" ||
          target === "veildiff" ||
          target === "stickers"
        ) {
          this.transport.write(s.id, `\x1b]777;veil;${target}\x07`);
        } else {
          this.transport.write(
            s.id,
            `\x1b[31mUsage: open <${OPEN_TARGETS.join("|")}>\x1b[0m\r\n`
          );
          exitCode = 1;
        }
        break;
      }

      case "veilcat":
      case "icat": {
        if (!argStr) {
          stageCatPayload({ kind: "empty", label: "Image Viewer" });
          this.transport.write(s.id, `\x1b]777;veil;veilcat\x07`);
          break;
        }
        const cleaned = argStr.replace(/^["']|["']$/g, "").trim();
        const segs = resolveSegments(s.cwd, cleaned);
        const node = getVfsNode(this.vfs, segs);
        if (node && node.type === "file") {
          const content = (node.content ?? "").trim();
          if (content.startsWith("data:image/")) {
            stageCatPayload({ kind: "data-url", label: cleaned, data: content, format: "DATA URL" });
          } else if (content.includes("<svg")) {
            stageCatPayload({ kind: "svg-text", label: cleaned, data: content, format: "SVG" });
          } else {
            this.transport.write(s.id, `\x1b[31m${cmd}: '${cleaned}' is not an SVG or image data URL.\x1b[0m\r\n`);
            exitCode = 1;
            break;
          }
        } else if (cleaned.startsWith("data:image/")) {
          stageCatPayload({ kind: "data-url", label: "inline image", data: cleaned, format: "DATA URL" });
        } else {
          stageCatPayload({ kind: "sticker", label: cleaned, target: cleaned });
        }
        this.transport.write(s.id, `\x1b]777;veil;veilcat\x07`);
        break;
      }

      case "veildiff":
      case "diff": {
        if (!argStr) {
          stageDiffPayload({
            labelA: "Original",
            labelB: "Modified",
            textA: "",
            textB: "",
            editable: true,
          });
          this.transport.write(s.id, `\x1b]777;veil;veildiff\x07`);
          break;
        }
        const dParts = argStr.split(/\s+/);
        if (dParts.length < 2) {
          this.transport.write(s.id, `\x1b[31mUsage: ${cmd} <fileA> <fileB>  (or omit args for editable compare)\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        const nodeA = getVfsNode(this.vfs, resolveSegments(s.cwd, dParts[0]));
        const nodeB = getVfsNode(this.vfs, resolveSegments(s.cwd, dParts[1]));
        if (!nodeA || nodeA.type !== "file") {
          this.transport.write(s.id, `\x1b[31m${cmd}: cannot read '${dParts[0]}'\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        if (!nodeB || nodeB.type !== "file") {
          this.transport.write(s.id, `\x1b[31m${cmd}: cannot read '${dParts[1]}'\x1b[0m\r\n`);
          exitCode = 1;
          break;
        }
        stageDiffPayload({
          labelA: dParts[0],
          labelB: dParts[1],
          textA: nodeA.content ?? "",
          textB: nodeB.content ?? "",
          editable: true,
        });
        this.transport.write(s.id, `\x1b]777;veil;veildiff\x07`);
        break;
      }

      case "veilfetch":
        if (argStr.toLowerCase() === "--sticker" || argStr.toLowerCase() === "--stickers") {
          this.transport.write(s.id, `\x1b]777;veil;stickers\x07`);
        } else {
          this.transport.write(s.id, buildFetchOutput(s.shellId, "veilfetch"));
        }
        break;

      case "stickers":
        this.transport.write(s.id, `\x1b]777;veil;stickers\x07`);
        break;

      case "fastfetch":
      case "neofetch":
        this.transport.write(s.id, buildFetchOutput(s.shellId, "fastfetch"));
        break;

      case "veilclock":
      case "peaclock":
        this.transport.write(s.id, `\x1b]777;veil;veilclock\x07`);
        break;

      case "veilwave":
      case "cava":
        this.transport.write(s.id, `\x1b]777;veil;veilwave\x07`);
        break;

      case "veiltop":
      case "htop":
        this.transport.write(s.id, `\x1b]777;veil;veiltop\x07`);
        break;

      case "veilmatrix":
      case "matrix":
        this.transport.write(s.id, `\x1b]777;veil;veilmatrix\x07`);
        break;

      case "exit":
        s.alive = false;
        this.sessions.delete(s.id);
        this.transport.write(s.id, `\x1b]133;D;0\x07`);
        this.transport.exit(s.id);
        return;

      default:
        this.transport.write(
          s.id,
          `\x1b[33m${parts[0]}\x1b[0m: not available in browser sandbox. Type \x1b[36mhelp\x1b[0m for commands.\r\n`
        );
        exitCode = 127;
        break;
    }

    this.transport.write(s.id, `\x1b]133;D;${exitCode}\x07`);
    this.transport.write(s.id, this.getPrompt(s));
  }

  private handleInput(s: PtySession, data: string): void {
    let i = 0;
    while (i < data.length) {
      const ch = data[i];

      if (ch === "\x1b" && data[i + 1] === "[") {
        const code = data[i + 2];
        if (code === "A" && s.historyIdx > 0) {
          const oldLen = s.line.length;
          s.historyIdx--;
          s.line = s.history[s.historyIdx] ?? "";
          s.cursor = s.line.length;
          this.redrawLine(s, oldLen);
          i += 3;
          continue;
        }
        if (code === "B") {
          const oldLen = s.line.length;
          if (s.historyIdx < s.history.length - 1) {
            s.historyIdx++;
            s.line = s.history[s.historyIdx] ?? "";
          } else {
            s.historyIdx = s.history.length;
            s.line = "";
          }
          s.cursor = s.line.length;
          this.redrawLine(s, oldLen);
          i += 3;
          continue;
        }
        if (code === "D" && s.cursor > 0) {
          s.cursor--;
          this.transport.write(s.id, "\x1b[D");
          i += 3;
          continue;
        }
        if (code === "C" && s.cursor < s.line.length) {
          s.cursor++;
          this.transport.write(s.id, "\x1b[C");
          i += 3;
          continue;
        }
        if (code === "H" && s.cursor > 0) {
          this.transport.write(s.id, `\x1b[${s.cursor}D`);
          s.cursor = 0;
          i += 3;
          continue;
        }
        if (code === "F" && s.cursor < s.line.length) {
          this.transport.write(s.id, `\x1b[${s.line.length - s.cursor}C`);
          s.cursor = s.line.length;
          i += 3;
          continue;
        }
        let j = i + 2;
        while (j < data.length && (data.charCodeAt(j) < 0x40 || data.charCodeAt(j) > 0x7e)) j++;
        i = j + 1;
        continue;
      }

      if (ch === "\r" || ch === "\n") {
        const cmd = s.line;
        s.line = "";
        s.cursor = 0;
        this.transport.write(s.id, "\r\n");
        this.runCommand(s, cmd);
        i++;
        continue;
      }

      if ((ch === "\x7f" || ch === "\b") && s.cursor > 0) {
        const oldLen = s.line.length;
        s.line = s.line.slice(0, s.cursor - 1) + s.line.slice(s.cursor);
        s.cursor--;
        this.redrawLine(s, oldLen);
        i++;
        continue;
      }

      if (ch === "\x03") {
        s.line = "";
        s.cursor = 0;
        this.transport.write(s.id, `^C\r\n${this.getPrompt(s)}`);
        i++;
        continue;
      }

      if (ch === "\x0c") {
        this.transport.write(s.id, `\x1b[2J\x1b[H${this.getPrompt(s)}${s.line}`);
        const back = s.line.length - s.cursor;
        if (back > 0) this.transport.write(s.id, `\x1b[${back}D`);
        i++;
        continue;
      }

      if (ch === "\x15") {
        const oldLen = s.line.length;
        s.line = s.line.slice(s.cursor);
        s.cursor = 0;
        this.redrawLine(s, oldLen);
        i++;
        continue;
      }

      if (ch === "\t") {
        this.handleTabComplete(s);
        i++;
        continue;
      }

      if (ch.charCodeAt(0) >= 0x20) {
        if (s.cursor === s.line.length) {
          s.line += ch;
          s.cursor++;
          this.transport.write(s.id, ch);
        } else {
          const oldLen = s.line.length;
          s.line = s.line.slice(0, s.cursor) + ch + s.line.slice(s.cursor);
          s.cursor++;
          this.redrawLine(s, oldLen);
        }
      }
      i++;
    }
  }
}
