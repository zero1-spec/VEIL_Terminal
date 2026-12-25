// Tab shortcut handling only. Tab state lives in main.ts; this module imports nothing,
// so there is no import cycle (pane.ts -> tabs.ts is one way).
export interface TabActions {
  create: () => void;
  closeActive: () => void;
  step: (delta: 1 | -1) => void;
  goTo: (index: number) => void; // 0-based
  pickerOpen: () => boolean;
}

let actions: TabActions | null = null;
export function setTabActions(a: TabActions): void {
  actions = a;
}

// An event is added here only if it matched a tab shortcut. The same keydown
// reaches us twice (window capture + xterm custom handler); the action runs once.
// Stored on window (not module scope) so that even a second copy of this module
// (Vite hot reload) cannot run the same keypress twice.
const shared = window as unknown as { __veilLastShortcut?: string };
const keyOf = (e: KeyboardEvent): string => `${e.timeStamp}|${e.code}|${e.repeat}`;

// Returns true if the event is a tab shortcut (consumed), false for every other key.
// IMPORTANT: xterm also calls its custom key handler for keyup and keypress. Those
// must be swallowed but must NOT run the action again (that was the "acts twice" bug).
export function handleTabShortcut(e: KeyboardEvent): boolean {
  if (!actions) return false;
  if (actions.pickerOpen()) return false;
  if (shared.__veilLastShortcut === keyOf(e)) return true;

  // Ctrl+Shift+T: new tab
  if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.code === "KeyT") {
    shared.__veilLastShortcut = keyOf(e);
    if (!e.repeat && e.type === "keydown") actions.create();
    return true;
  }

  // Ctrl+Shift+W: close active tab
  if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.code === "KeyW") {
    shared.__veilLastShortcut = keyOf(e);
    if (!e.repeat && e.type === "keydown") actions.closeActive();
    return true;
  }

  // Ctrl+PageDown / Ctrl+PageUp: next / previous tab
  if (e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && (e.code === "PageDown" || e.code === "PageUp")) {
    shared.__veilLastShortcut = keyOf(e);
    if (!e.repeat && e.type === "keydown") actions.step(e.code === "PageDown" ? 1 : -1);
    return true;
  }

  // Alt+1 .. Alt+9: jump to tab N
  if (e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey) {
    const m = e.code.match(/^(Digit|Numpad)([1-9])$/);
    if (m) {
      shared.__veilLastShortcut = keyOf(e);
      if (!e.repeat && e.type === "keydown") actions.goTo(parseInt(m[2], 10) - 1);
      return true;
    }
  }

  return false;
}
