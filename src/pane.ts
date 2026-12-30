// Pane lifecycle: one xterm terminal + one PTY, with full disposal.
import { Terminal, IMarker, IDecoration } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { invoke } from "./tauri-shim";
import { buildXtermTheme, getCurrentTheme, getTheme } from "./themes";
import { handleTabShortcut } from "./tabs";

export interface Pane {
  id: string;
  term: Terminal;
  fit: () => void;
  ptyId: string | null;
  container: HTMLElement;
  shellId: string | null;
  unlisten: (() => void)[];
  opened: boolean;
  onDataDispose?: { dispose: () => void };
  cleanup?: () => void;
}

let paneCounter = 0;

export interface PaneHooks {
  onCommandStart?: (pane: Pane) => void;
  onCommandEnd?: (pane: Pane, exitCode: number) => void;
  onCwdChange?: (pane: Pane, cwd: string) => void;
  onLaunchTool?: (pane: Pane, tool: string) => void;
  getLogoUrl?: () => Promise<string | null>;
}

let paneHooks: PaneHooks = {};

export function setPaneHooks(hooks: PaneHooks): void {
  paneHooks = hooks;
}

function copyText(text: string): void {
  const fallback = () => {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.left = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    } catch (err) {
      console.warn("clipboard copy fallback failed:", err);
    }
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => fallback());
  } else {
    fallback();
  }
}

export function createPane(parent: HTMLElement): Pane {
  const id = `pane-${++paneCounter}`;
  const container = document.createElement("div");
  container.className = "pane";
  container.dataset.paneId = id;
  container.style.width = "100%";
  container.style.height = "100%";
  container.style.minWidth = "0";
  container.style.minHeight = "0";
  parent.appendChild(container);

  const savedSize = parseInt(localStorage.getItem("veil:fontSize") ?? "", 10);
  const fontSize = Number.isFinite(savedSize) ? Math.min(32, Math.max(8, savedSize)) : 14;

  let cursorStyle: "block" | "bar" | "underline" = "block";
  let cursorBlink = true;
  try {
    const raw = localStorage.getItem("veil:settings");
    if (raw) {
      const parsed = JSON.parse(raw) as { cursorStyle?: string; cursorBlink?: boolean };
      if (parsed.cursorStyle === "bar" || parsed.cursorStyle === "underline") {
        cursorStyle = parsed.cursorStyle;
      }
      if (typeof parsed.cursorBlink === "boolean") {
        cursorBlink = parsed.cursorBlink;
      }
    }
  } catch {
    // Ignore malformed settings.
  }

  const term = new Terminal({
    fontFamily: '"JetBrainsMono Nerd Font", "JetBrains Mono", "Cascadia Mono", Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace',
    fontSize,
    cursorStyle,
    cursorBlink,
    allowProposedApi: true,
    allowTransparency: true,
    scrollback: 10000,
    smoothScrollDuration: 80,
    scrollSensitivity: 1.2,
    theme: buildXtermTheme(getTheme(getCurrentTheme())!),
  });

  const glowEl = document.createElement("div");
  glowEl.className = "cursor-line-glow";
  container.appendChild(glowEl);

  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);

  const fit = () => fitAddon.fit();

  const unlisten: (() => void)[] = [];
  let glowTimer: number | null = null;
  let glowRaf: number | null = null;
  let cachedRowsEl: HTMLElement | null = null;
  const logoDecorations: { marker: IMarker; decoration: IDecoration }[] = [];
  const MAX_LOGO_DECORATIONS = 8;

  const clearLogoDecorations = () => {
    while (logoDecorations.length > 0) {
      const item = logoDecorations.pop()!;
      item.decoration.dispose();
      item.marker.dispose();
    }
  };

  const applyCursorGlow = () => {
    glowRaf = null;
    if (!pane.opened || term.rows <= 0) return;
    if (!cachedRowsEl || !cachedRowsEl.isConnected) {
      cachedRowsEl = container.querySelector(".xterm-rows") as HTMLElement | null;
    }
    const rowsH = cachedRowsEl ? cachedRowsEl.clientHeight : container.clientHeight;
    if (rowsH <= 0) return;
    const cellH = rowsH / term.rows;
    const y = term.buffer.active.cursorY;
    glowEl.style.top = `${Math.round(y * cellH)}px`;
    glowEl.style.height = `${Math.max(1, Math.round(cellH))}px`;
    glowEl.style.opacity = "1";
    if (glowTimer !== null) window.clearTimeout(glowTimer);
    glowTimer = window.setTimeout(() => {
      glowEl.style.opacity = "0";
      glowTimer = null;
    }, 1500);
  };

  const updateCursorGlow = () => {
    if (glowRaf !== null || !pane.opened) return;
    glowRaf = window.requestAnimationFrame(applyCursorGlow);
  };

  term.onCursorMove(updateCursorGlow);
  term.onWriteParsed(updateCursorGlow);

  // Shell integration: OSC 133 (command start/end) and OSC 7 (cwd).
  term.parser.registerOscHandler(133, (data) => {
    const parts = data.split(";");
    const kind = parts[0];
    if (kind === "C") {
      paneHooks.onCommandStart?.(pane);
    } else if (kind === "D") {
      const code = parts[1] !== undefined ? parseInt(parts[1], 10) : 0;
      paneHooks.onCommandEnd?.(pane, Number.isFinite(code) ? code : 0);
    }
    return false;
  });
  term.parser.registerOscHandler(7, (data) => {
    try {
      const url = new URL(data);
      const decoded = decodeURIComponent(url.pathname).replace(/^\/([a-zA-Z]:)/, "$1");
      if (decoded) paneHooks.onCwdChange?.(pane, decoded);
    } catch {
      // Ignore malformed OSC 7 URI.
    }
    return false;
  });
  // Clear logo decorations when the terminal buffer is cleared (clear / Ctrl+L / reset).
  term.parser.registerCsiHandler({ final: "J" }, (params) => {
    if (params[0] === 2 || params[0] === 3) {
      clearLogoDecorations();
    }
    return false;
  });
  term.parser.registerEscHandler({ final: "c" }, () => {
    clearLogoDecorations();
    return false;
  });

  term.parser.registerOscHandler(777, (data) => {
    if (data.startsWith("veil;logo;")) {
      const parts = data.split(";");
      const cols = Math.max(16, Math.min(60, parseInt(parts[2] ?? "28", 10) || 28));
      const rows = Math.max(4, Math.min(30, parseInt(parts[3] ?? "14", 10) || 14));
      const marker = term.registerMarker(0);
      if (marker) {
        const decoration = term.registerDecoration({
          marker,
          x: 0,
          width: cols,
          height: rows,
          layer: "top",
        });
        if (decoration) {
          decoration.onRender((el) => {
            el.style.pointerEvents = "none";
            if (el.childElementCount === 0) {
              const img = document.createElement("img");
              Object.assign(img.style, {
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
                pointerEvents: "none",
              });
              el.appendChild(img);
              paneHooks.getLogoUrl?.().then((url) => {
                if (url && img.isConnected) {
                  img.src = url;
                }
              }).catch(() => {});
            }
          });
          logoDecorations.push({ marker, decoration });
          while (logoDecorations.length > MAX_LOGO_DECORATIONS) {
            const oldest = logoDecorations.shift()!;
            oldest.decoration.dispose();
            oldest.marker.dispose();
          }
        } else {
          marker.dispose();
        }
      }
      return true;
    }
    if (data.startsWith("veil;")) {
      const tool = data.slice(5).trim();
      if (tool) paneHooks.onLaunchTool?.(pane, tool);
      return true;
    }
    return false;
  });

  // Capture app shortcuts in this terminal so they never reach the shell.
  term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
    if (handleTabShortcut(event)) return false;
    if (event.code === "F11") return false;
    if (event.code === "F1") return false;

    // Clipboard: Ctrl+C copies when text is selected (otherwise sends SIGINT), Ctrl+Shift+C copies.
    if (event.ctrlKey && !event.altKey && !event.metaKey && event.code === "KeyC") {
      if (event.shiftKey || term.hasSelection()) {
        event.preventDefault();
        if (event.type === "keydown" && !event.repeat && term.hasSelection()) {
          copyText(term.getSelection());
          if (!event.shiftKey) term.clearSelection();
        }
        return false;
      }
      return true;
    }

    // Clipboard: Ctrl+V lets WebKitGTK fire a trusted native paste event (works on Wayland/X11
    // where navigator.clipboard.readText() may be blocked); Ctrl+Shift+V reads via Clipboard API.
    if (event.ctrlKey && !event.altKey && !event.metaKey && event.code === "KeyV") {
      if (event.shiftKey) {
        event.preventDefault();
        if (event.type === "keydown" && !event.repeat) {
          navigator.clipboard?.readText().then((text) => {
            if (text) term.paste(text);
          }).catch((err) => {
            console.warn("clipboard paste unavailable:", err);
          });
        }
      }
      return false;
    }

    if (event.ctrlKey && event.shiftKey) {
      switch (event.code) {
        case "KeyQ":
        case "KeyM":
        case "KeyF":
        case "KeyY":
        case "KeyS":
        case "KeyD":
        case "KeyE":
        case "KeyP":
        case "KeyH":
          return false;
      }
    }
    if (event.ctrlKey && event.altKey) {
      switch (event.code) {
        case "ArrowLeft":
        case "ArrowRight":
        case "ArrowUp":
        case "ArrowDown":
          return false;
      }
    }
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      if (
        event.code === "Equal" ||
        event.code === "NumpadAdd" ||
        event.code === "Minus" ||
        event.code === "NumpadSubtract" ||
        event.code === "Digit0" ||
        event.code === "Numpad0" ||
        event.code === "Comma"
      ) {
        return false;
      }
    }
    return true;
  });

  const pane: Pane = {
    id,
    term,
    fit,
    ptyId: null,
    container,
    shellId: null,
    unlisten,
    opened: false,
  };

  // Per-pane ResizeObserver: 50ms debounced refit and PTY resize, skipping hidden 0x0 tabs.
  let resizeTimer: number | null = null;
  const resizeObserver = new ResizeObserver(() => {
    if (!pane.opened) return;
    if (container.clientWidth === 0 || container.clientHeight === 0) return;
    if (resizeTimer !== null) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      if (!pane.opened || container.clientWidth === 0 || container.clientHeight === 0) return;
      fit();
      if (pane.ptyId !== null) {
        invoke("pty_resize", { id: pane.ptyId, cols: term.cols, rows: term.rows }).catch(console.error);
      }
    }, 50);
  });
  resizeObserver.observe(container);

  pane.cleanup = () => {
    clearLogoDecorations();
    resizeObserver.disconnect();
    cachedRowsEl = null;
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
      resizeTimer = null;
    }
    if (glowRaf !== null) {
      window.cancelAnimationFrame(glowRaf);
      glowRaf = null;
    }
    if (glowTimer !== null) {
      window.clearTimeout(glowTimer);
      glowTimer = null;
    }
  };

  return pane;
}

export function openPane(pane: Pane): void {
  if (pane.opened) return;
  pane.term.open(pane.container);
  pane.term.focus();
  pane.opened = true;
}

export function disposePane(pane: Pane): void {
  pane.cleanup?.();
  pane.onDataDispose?.dispose();
  pane.onDataDispose = undefined;
  if (pane.ptyId !== null) {
    const id = pane.ptyId;
    pane.ptyId = null;
    invoke("pty_kill", { id }).catch(console.error);
  }
  pane.unlisten.forEach((u) => u());
  pane.term.dispose();
  pane.container.remove();
}
