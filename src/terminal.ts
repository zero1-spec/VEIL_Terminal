import "@xterm/xterm/css/xterm.css";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { buildXtermTheme, getCurrentTheme, getTheme } from "./themes";

// Keep in sync with the font stack in styles.css.
const FONT_STACK = '"JetBrains Mono", "Cascadia Mono", Consolas, monospace';

export interface TerminalHandles {
  term: Terminal;
  fit: () => void;
}

export function createTerminal(host: HTMLElement): TerminalHandles {
  const term = new Terminal({
    fontFamily: FONT_STACK,
    fontSize: 14,
    cursorBlink: true,
    allowTransparency: true,
    scrollback: 10000,
    theme: buildXtermTheme(getTheme(getCurrentTheme())!),
  });

  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);

  term.open(host);
  term.focus();

  return { term, fit: () => fitAddon.fit() };
}
