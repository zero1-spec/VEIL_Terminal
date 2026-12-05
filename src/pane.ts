// Pane lifecycle: one xterm terminal + one PTY, with full disposal.
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { invoke } from "@tauri-apps/api/core";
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
}

let paneCounter = 0;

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

  const term = new Terminal({
    fontFamily: '"JetBrains Mono", "Cascadia Mono", Consolas, monospace',
    fontSize,
    cursorBlink: true,
    allowTransparency: true,
    scrollback: 10000,
    smoothScrollDuration: 80,
    scrollSensitivity: 1.2,
    theme: buildXtermTheme(getTheme(getCurrentTheme())!),
  });

  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);

  const fit = () => fitAddon.fit();

  const unlisten: (() => void)[] = [];

  // Capture app shortcuts in this terminal so they never reach the shell.
  term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
    if (handleTabShortcut(event)) return false;
    if (event.code === "F11") return false;
    if (event.code === "F1") return false;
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

  // Per-pane ResizeObserver: refit and resize PTY on size change.
  new ResizeObserver(() => {
    if (!pane.opened) return;
    fit();
    if (pane.ptyId !== null) {
      invoke("pty_resize", { id: pane.ptyId, cols: term.cols, rows: term.rows }).catch(console.error);
    }
  }).observe(container);

  return pane;
}

export function openPane(pane: Pane): void {
  if (pane.opened) return;
  pane.term.open(pane.container);
  pane.term.focus();
  pane.opened = true;
}

export function disposePane(pane: Pane): void {
  if (pane.ptyId !== null) {
    invoke("pty_kill", { id: pane.ptyId }).catch(console.error);
  }
  pane.unlisten.forEach((u) => u());
  pane.term.dispose();
  pane.container.remove();
}
