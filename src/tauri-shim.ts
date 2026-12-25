// Compatibility layer that uses native Tauri APIs inside the desktop shell
// and falls back to lightweight in-memory browser stubs when run on the web.
import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import {
  listen as tauriListen,
  type Event,
  type EventCallback,
  type UnlistenFn,
} from "@tauri-apps/api/event";
import { getCurrentWindow as tauriGetCurrentWindow } from "@tauri-apps/api/window";

export type { Event, EventCallback, UnlistenFn };

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

type ListenerEntry = (event: Event<unknown>) => void;
const eventListeners = new Map<string, Set<ListenerEntry>>();

function emitLocal<T>(eventName: string, payload: T): void {
  const set = eventListeners.get(eventName);
  if (!set) return;
  const ev = {
    event: eventName,
    id: 0,
    payload,
  } as Event<T>;
  [...set].forEach((cb) => {
    try {
      cb(ev as Event<unknown>);
    } catch (err) {
      console.error(err);
    }
  });
}

const encoder = new TextEncoder();

interface ShellInfo {
  id: string;
  name: string;
  program: string;
  args: string[];
}

const MOCK_SHELLS: ShellInfo[] = [
  { id: "powershell", name: "PowerShell", program: "powershell.exe", args: [] },
  { id: "pwsh", name: "PowerShell 7", program: "pwsh.exe", args: [] },
  { id: "cmd", name: "Command Prompt", program: "cmd.exe", args: [] },
];

interface PtySession {
  id: string;
  program: string;
  cwd: string;
  line: string;
  history: string[];
  historyIdx: number;
  cols: number;
  rows: number;
  escState: "none" | "esc" | "csi";
  closed: boolean;
}

const ptys = new Map<string, PtySession>();

const MOCK_FILES: Record<string, Record<string, string>> = {
  "C:\\Users\\veil": {
    "README.md": "Veil — a keyboard-driven tiling terminal emulator.\nTry: veilfetch, veiltop, veilclock, veilwave, help.\n",
    "notes.txt": "Shortcuts:\n  Ctrl+Shift+D  Split right\n  Ctrl+Shift+E  Split down\n  Ctrl+Shift+T  New tab\n  Ctrl+Shift+W  Close pane/tab\n  Ctrl+Shift+Y  Cycle theme\n  Ctrl+Shift+P  Command palette\n  Ctrl+,        Settings\n  F1            Help\n",
  },
  "C:\\Users\\veil\\projects": {
    "veil.toml": "[theme]\nname = \"catppuccin\"\nfont = \"JetBrains Mono\"\n",
  },
};

function normalizeDir(cwd: string, target: string): string {
  if (!target || target === "~") return "C:\\Users\\veil";
  if (target === "..") {
    const parts = cwd.split("\\").filter(Boolean);
    if (parts.length > 1) parts.pop();
    return parts.length === 1 ? `${parts[0]}\\` : parts.join("\\");
  }
  const clean = target.replace(/\//g, "\\").replace(/\\+$/, "");
  if (/^[a-zA-Z]:\\/.test(clean)) return clean;
  if (clean === ".") return cwd;
  return `${cwd.replace(/\\+$/, "")}\\${clean}`;
}

function writePtyText(id: string, text: string): void {
  const session = ptys.get(id);
  if (!session || session.closed) return;
  emitLocal<number[]>(`pty-output-${id}`, Array.from(encoder.encode(text)));
}

function formatPrompt(session: PtySession): string {
  const prog = session.program.toLowerCase();
  if (prog.includes("cmd")) {
    return `${session.cwd}>`;
  }
  return `\x1b[38;2;137;180;250mPS\x1b[0m ${session.cwd}> `;
}

function emitCwd(session: PtySession): void {
  const uriPath = session.cwd.replace(/\\/g, "/");
  writePtyText(session.id, `\x1b]7;file:///${uriPath}\x07`);
}

function buildVeilfetchOutput(): string {
  const lines = [
    "",
    "  \x1b[38;2;180;190;254m  ██╗   ██╗███████╗██╗██╗     \x1b[0m   \x1b[1;36mveil@browser\x1b[0m",
    "  \x1b[38;2;180;190;254m  ██║   ██║██╔════╝██║██║     \x1b[0m   \x1b[2m────────────────────────\x1b[0m",
    "  \x1b[38;2;137;180;250m  ██║   ██║█████╗  ██║██║     \x1b[0m   \x1b[36mOS\x1b[0m       Web Preview (Veil 0.2.0)",
    "  \x1b[38;2;137;180;250m  ╚██╗ ██╔╝██╔══╝  ██║██║     \x1b[0m   \x1b[36mHost\x1b[0m     Browser Sandbox",
    "  \x1b[38;2;245;194;231m   ╚████╔╝ ███████╗██║███████╗\x1b[0m   \x1b[36mShell\x1b[0m    Interactive Demo Shell",
    "  \x1b[38;2;245;194;231m    ╚═══╝  ╚══════╝╚═╝╚══════╝\x1b[0m   \x1b[36mFont\x1b[0m     JetBrains Mono",
    "                                   \x1b[36mTools\x1b[0m    veilfetch · veilclock · veiltop · veilwave",
    "                                   \x1b[36mMode\x1b[0m     Browser stub (no native PTY)",
    "",
    "                                   \x1b[40m   \x1b[41m   \x1b[42m   \x1b[43m   \x1b[44m   \x1b[45m   \x1b[46m   \x1b[47m   \x1b[0m",
    "",
  ];
  return lines.join("\r\n");
}

function runCommand(session: PtySession, raw: string): void {
  const trimmed = raw.trim();
  if (!trimmed) {
    writePtyText(session.id, `\r\n${formatPrompt(session)}`);
    return;
  }

  session.history.push(trimmed);
  if (session.history.length > 200) {
    session.history.shift();
  }
  session.historyIdx = session.history.length;

  writePtyText(session.id, "\r\n\x1b]133;C\x07");

  const parts = trimmed.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const rest = trimmed.slice(parts[0].length).trim();
  let exitCode = 0;

  switch (cmd) {
    case "help":
      writePtyText(
        session.id,
        [
          "\x1b[1mAvailable commands (browser preview):\x1b[0m",
          "  veilfetch / fastfetch   Show system info",
          "  veilclock / peaclock    Open clock, timer & stopwatch overlay",
          "  veiltop / htop          Open simulated system monitor overlay",
          "  veilwave / cava         Open simulated audio visualizer overlay",
          "  ls / dir                List files in current folder",
          "  pwd                     Print working directory",
          "  cd <dir>                Change directory",
          "  cat / type <file>       Print a file",
          "  echo <text>             Print text",
          "  date                    Show current date & time",
          "  whoami                  Show current user",
          "  history                 Show command history",
          "  clear / cls             Clear screen",
          "  exit                    Close this pane",
          "",
        ].join("\r\n")
      );
      break;
    case "veilfetch":
    case "fastfetch":
    case "neofetch":
      writePtyText(session.id, buildVeilfetchOutput());
      break;
    case "veilclock":
    case "peaclock":
      writePtyText(session.id, "\x1b]777;veil;veilclock\x07");
      break;
    case "veiltop":
    case "htop":
      writePtyText(session.id, "\x1b]777;veil;veiltop\x07");
      break;
    case "veilwave":
    case "cava":
      writePtyText(session.id, "\x1b]777;veil;veilwave\x07");
      break;
    case "clear":
    case "cls":
      writePtyText(session.id, "\x1b[2J\x1b[H");
      break;
    case "pwd":
      writePtyText(session.id, `${session.cwd}\r\n`);
      break;
    case "ls":
    case "dir": {
      const entries: string[] = [];
      const prefix = `${session.cwd}\\`;
      Object.keys(MOCK_FILES).forEach((dirPath) => {
        if (dirPath.startsWith(prefix)) {
          const sub = dirPath.slice(prefix.length).split("\\")[0];
          if (sub && !entries.includes(`\x1b[34m${sub}/\x1b[0m`)) {
            entries.push(`\x1b[34m${sub}/\x1b[0m`);
          }
        }
      });
      const files = MOCK_FILES[session.cwd] ?? {};
      Object.keys(files).forEach((f) => entries.push(f));
      writePtyText(session.id, entries.length ? `${entries.join("  ")}\r\n` : "(empty)\r\n");
      break;
    }
    case "cd": {
      const next = normalizeDir(session.cwd, rest);
      if (MOCK_FILES[next] || next === "C:\\Users\\veil" || next === "C:\\") {
        session.cwd = next;
        emitCwd(session);
      } else {
        writePtyText(session.id, `\x1b[31mcd: cannot find path '${rest}'\x1b[0m\r\n`);
        exitCode = 1;
      }
      break;
    }
    case "cat":
    case "type": {
      const files = MOCK_FILES[session.cwd] ?? {};
      const content = files[rest];
      if (content !== undefined) {
        writePtyText(session.id, `${content.replace(/\n/g, "\r\n")}`);
      } else {
        writePtyText(session.id, `\x1b[31mfile not found: ${rest}\x1b[0m\r\n`);
        exitCode = 1;
      }
      break;
    }
    case "echo":
      writePtyText(session.id, `${rest}\r\n`);
      break;
    case "date":
      writePtyText(session.id, `${new Date().toString()}\r\n`);
      break;
    case "whoami":
      writePtyText(session.id, "veil\\preview\r\n");
      break;
    case "uname":
      writePtyText(session.id, "Veil-Browser-Preview 0.2.0\r\n");
      break;
    case "history":
      writePtyText(
        session.id,
        session.history.map((h, i) => `  ${i + 1}  ${h}`).join("\r\n") + "\r\n"
      );
      break;
    case "exit":
      writePtyText(session.id, `\x1b]133;D;0\x07`);
      session.closed = true;
      ptys.delete(session.id);
      emitLocal(`pty-exit-${session.id}`, null);
      return;
    default:
      writePtyText(
        session.id,
        `\x1b[33m'${parts[0]}'\x1b[0m is not available in the browser preview. Type \x1b[36mhelp\x1b[0m for supported commands.\r\n`
      );
      exitCode = 127;
  }

  writePtyText(session.id, `\x1b]133;D;${exitCode}\x07${formatPrompt(session)}`);
}

function handlePtyInput(id: string, data: string): void {
  const session = ptys.get(id);
  if (!session || session.closed) return;

  for (let i = 0; i < data.length; i++) {
    const ch = data[i];

    // Basic ANSI escape sequence handling for arrow-key history.
    if (session.escState === "esc") {
      if (ch === "[") {
        session.escState = "csi";
      } else {
        session.escState = "none";
      }
      continue;
    }
    if (session.escState === "csi") {
      if (ch === "A" || ch === "B") {
        if (session.history.length > 0) {
          if (ch === "A") {
            session.historyIdx = Math.max(0, session.historyIdx - 1);
          } else {
            session.historyIdx = Math.min(session.history.length, session.historyIdx + 1);
          }
          const clearLen = session.line.length;
          if (clearLen > 0) {
            writePtyText(id, "\b \b".repeat(clearLen));
          }
          session.line =
            session.historyIdx < session.history.length
              ? session.history[session.historyIdx]
              : "";
          if (session.line) writePtyText(id, session.line);
        }
      }
      if ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z") || ch === "~") {
        session.escState = "none";
      }
      continue;
    }

    if (ch === "\x1b") {
      session.escState = "esc";
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      const cmd = session.line;
      session.line = "";
      runCommand(session, cmd);
      continue;
    }
    if (ch === "\x7f" || ch === "\b") {
      if (session.line.length > 0) {
        session.line = session.line.slice(0, -1);
        writePtyText(id, "\b \b");
      }
      continue;
    }
    if (ch === "\x03") {
      session.line = "";
      writePtyText(id, `^C\r\n${formatPrompt(session)}`);
      continue;
    }
    if (ch === "\x0c") {
      writePtyText(id, `\x1b[2J\x1b[H${formatPrompt(session)}${session.line}`);
      continue;
    }
    if (ch >= " ") {
      session.line += ch;
      writePtyText(id, ch);
    }
  }
}

// Simulated sysmon data for veiltop in browser preview.
const bootTime = Date.now();
let mockProcs = [
  { pid: 1042, name: "veil.exe", cpu: 3.4, mem: 142 * 1024 * 1024, user: "veil" },
  { pid: 1288, name: "powershell.exe", cpu: 1.2, mem: 78 * 1024 * 1024, user: "veil" },
  { pid: 1404, name: "conhost.exe", cpu: 0.4, mem: 22 * 1024 * 1024, user: "veil" },
  { pid: 2012, name: "msedgewebview2.exe", cpu: 4.8, mem: 286 * 1024 * 1024, user: "veil" },
  { pid: 2340, name: "dwm.exe", cpu: 2.1, mem: 118 * 1024 * 1024, user: "SYSTEM" },
  { pid: 3108, name: "explorer.exe", cpu: 0.9, mem: 164 * 1024 * 1024, user: "veil" },
  { pid: 3824, name: "Code.exe", cpu: 6.3, mem: 512 * 1024 * 1024, user: "veil" },
  { pid: 4192, name: "node.exe", cpu: 1.7, mem: 128 * 1024 * 1024, user: "veil" },
  { pid: 4860, name: "rust-analyzer.exe", cpu: 5.2, mem: 420 * 1024 * 1024, user: "veil" },
  { pid: 512, name: "svchost.exe", cpu: 0.3, mem: 54 * 1024 * 1024, user: "SYSTEM" },
];

// Simulated audio spectrum emitter for veilwave in browser preview.
let audioTimer: number | null = null;
let audioPhase = 0;

function startMockAudio(): void {
  if (audioTimer !== null) return;
  audioTimer = window.setInterval(() => {
    if (document.hidden) return;
    audioPhase += 0.16;
    const bands = new Array<number>(96);
    for (let i = 0; i < 96; i++) {
      const t = i / 95;
      const wave1 = Math.sin(audioPhase + t * 7.5) * 0.5 + 0.5;
      const wave2 = Math.cos(audioPhase * 0.65 - t * 12.0) * 0.5 + 0.5;
      const bass = Math.exp(-t * 2.8) * 0.45;
      bands[i] = Math.max(0.02, Math.min(0.95, (wave1 * 0.42 + wave2 * 0.25 + bass)));
    }
    emitLocal("veilwave-bands", bands);
  }, 50);
}

function stopMockAudio(): void {
  if (audioTimer !== null) {
    window.clearInterval(audioTimer);
    audioTimer = null;
  }
}

// In-memory custom logo store for browser preview.
let savedLogoPng: Uint8Array | null = null;
let savedLogoAnsi: string | null = null;

export async function invoke<T = unknown>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (isTauriRuntime()) {
    return tauriInvoke<T>(cmd, args);
  }

  switch (cmd) {
    case "list_shells":
      return MOCK_SHELLS as T;

    case "pty_spawn": {
      const id = String(args?.id ?? crypto.randomUUID());
      const program = String(args?.program ?? "powershell.exe");
      const cols = Number(args?.cols ?? 80);
      const rows = Number(args?.rows ?? 24);
      const session: PtySession = {
        id,
        program,
        cwd: "C:\\Users\\veil",
        line: "",
        history: [],
        historyIdx: 0,
        cols,
        rows,
        escState: "none",
        closed: false,
      };
      ptys.set(id, session);
      window.setTimeout(() => {
        if (session.closed) return;
        emitCwd(session);
        writePtyText(
          id,
          `\x1b[2mVeil browser preview — native Windows PTY unavailable. Type \x1b[0m\x1b[36mhelp\x1b[0m\x1b[2m or \x1b[0m\x1b[36mveilfetch\x1b[0m\x1b[2m.\x1b[0m\r\n${formatPrompt(session)}`
        );
      }, 20);
      return id as T;
    }

    case "pty_write": {
      const id = String(args?.id ?? "");
      const data = String(args?.data ?? "");
      handlePtyInput(id, data);
      return undefined as T;
    }

    case "pty_resize": {
      const id = String(args?.id ?? "");
      const session = ptys.get(id);
      if (session) {
        session.cols = Number(args?.cols ?? session.cols);
        session.rows = Number(args?.rows ?? session.rows);
      }
      return undefined as T;
    }

    case "pty_kill": {
      const id = String(args?.id ?? "");
      const session = ptys.get(id);
      if (session) {
        session.closed = true;
        ptys.delete(id);
      }
      return undefined as T;
    }

    case "sysmon_snapshot": {
      const uptime = Math.floor((Date.now() - bootTime) / 1000) + 12480;
      const cpus = Array.from({ length: 8 }, (_, i) => {
        const base = 14 + Math.sin(Date.now() / 1100 + i * 0.9) * 12;
        return Math.max(2, Math.min(98, base + (Math.random() - 0.5) * 14));
      });
      const memTotal = 16 * 1024 * 1024 * 1024;
      const memUsed = Math.round(
        mockProcs.reduce((sum, p) => sum + p.mem, 3.2 * 1024 * 1024 * 1024)
      );
      const processes = mockProcs.map((p) => ({
        ...p,
        cpu: Math.max(0.1, Number((p.cpu + (Math.random() - 0.5) * 1.4).toFixed(1))),
      }));
      return {
        cpus,
        memUsed,
        memTotal,
        swapUsed: 620 * 1024 * 1024,
        swapTotal: 4 * 1024 * 1024 * 1024,
        uptime,
        processes,
      } as T;
    }

    case "sysmon_kill": {
      const pid = Number(args?.pid ?? -1);
      mockProcs = mockProcs.filter((p) => p.pid !== pid);
      return undefined as T;
    }

    case "audio_start":
      startMockAudio();
      return undefined as T;

    case "audio_stop":
      stopMockAudio();
      return undefined as T;

    case "win_fullscreen":
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else {
          await document.documentElement.requestFullscreen?.();
        }
      } catch {
        // Fullscreen may be blocked inside an iframe.
      }
      return undefined as T;

    case "win_toggle_maximize":
    case "win_minimize":
    case "win_close":
    case "win_start_drag":
    case "win_start_resize":
    case "write_veilfetch_config":
    case "write_fastfetch_config":
      return undefined as T;

    case "save_custom_logo":
      savedLogoAnsi = String(args?.ansi ?? "");
      return undefined as T;

    case "clear_custom_logo":
      savedLogoAnsi = null;
      return undefined as T;

    case "save_custom_logo_png":
      savedLogoPng = new Uint8Array((args?.bytes as number[]) ?? []);
      return undefined as T;

    case "load_custom_logo_png":
      if (!savedLogoPng) {
        throw new Error("no custom logo saved");
      }
      return savedLogoPng.buffer.slice(
        savedLogoPng.byteOffset,
        savedLogoPng.byteOffset + savedLogoPng.byteLength
      ) as T;

    case "clear_custom_logo_png":
      savedLogoPng = null;
      return undefined as T;

    case "has_custom_logo_png":
      return Boolean(savedLogoPng) as T;

    case "get_custom_logo_path":
      return (savedLogoAnsi ? "memory://custom-logo.ansi" : null) as T;

    case "detect_fastfetch":
      return null as T;

    case "install_fastfetch":
      throw new Error("fastfetch installation is only available in the desktop app");

    default:
      return undefined as T;
  }
}

export async function listen<T = unknown>(
  event: string,
  handler: EventCallback<T>
): Promise<UnlistenFn> {
  if (isTauriRuntime()) {
    return tauriListen<T>(event, handler);
  }
  let set = eventListeners.get(event);
  if (!set) {
    set = new Set();
    eventListeners.set(event, set);
  }
  const wrapped = handler as ListenerEntry;
  set.add(wrapped);
  return () => {
    set?.delete(wrapped);
    if (set && set.size === 0) eventListeners.delete(event);
  };
}

export function getCurrentWindow() {
  if (isTauriRuntime()) {
    return tauriGetCurrentWindow();
  }
  return {
    async setBackgroundColor(_color: string): Promise<void> {},
    async isMaximized(): Promise<boolean> {
      return false;
    },
    async isFullscreen(): Promise<boolean> {
      return Boolean(document.fullscreenElement);
    },
    async onResized(cb: () => void): Promise<UnlistenFn> {
      window.addEventListener("resize", cb);
      return () => window.removeEventListener("resize", cb);
    },
  };
}
