import { invoke } from "@tauri-apps/api/core";
import { listen, Event } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "@xterm/xterm/css/xterm.css";
import { createPane, openPane, disposePane, setPaneHooks, Pane } from "./pane";
import {
  createLeafTab,
  setActivePane,
  Tab,
  splitPane,
  getNeighbourPane,
  closePane,
} from "./layout";
import { initTheme, cycleTheme, applyTheme, buildXtermTheme, getCurrentTheme, getTheme, THEME_ORDER } from "./themes";
import { initBackdrop, setBackdropOptions, notifyBackdropThemeChange } from "./backdrop";
import { createStatusBar } from "./statusbar";
import { openSearch, isSearchOpen, setSearchHooks } from "./search";
import { handleTabShortcut, setTabActions } from "./tabs";
import { toggleHelp, isHelpOpen, setHelpOnClose } from "./help";
import { togglePalette, isPaletteOpen, setPaletteCommands, setPaletteOnClose } from "./palette";
import {
  loadSettings,
  applySettings,
  toggleSettings,
  isSettingsOpen,
  setSettingsOnClose,
  setBackdropCallback,
  setCursorCallback,
  setThemeHandlers,
} from "./settings";

function applyThemeByName(name: string): void {
  applyTheme(name);
  const nextTheme = getTheme(name)!;
  tabs.forEach((tab) => {
    tab.panes.forEach((pane) => {
      pane.term.options.theme = buildXtermTheme(nextTheme);
    });
  });
  getCurrentWindow().setBackgroundColor(nextTheme.bg).catch(console.error);
  notifyBackdropThemeChange();
}

function applyNextTheme(): void {
  try {
    const nextName = cycleTheme();
    applyThemeByName(nextName);
  } catch (err) {
    console.error(err);
  }
}

function stepTab(delta: number): void {
  if (tabs.length < 2 || !activeTab) return;
  const i = tabs.indexOf(activeTab);
  switchToTab(tabs[(i + delta + tabs.length) % tabs.length]);
}

function createTabWithShell(shell: ShellInfo): void {
  createTab().then((tab) => {
    if (!tab) return;
    setActivePane(tab, tab.activePaneId!);
    const pane = tab.panes.get(tab.activePaneId!)!;
    spawnShellInPane(pane, shell.program, shell.args);
    pane.shellId = shell.id;
  }).catch((e) => showFatal(String(e)));
}

function openShellPicker() {
  if (shellPicker) return;
  const backdrop = document.createElement("div");
  Object.assign(backdrop.style, {
    position: "fixed",
    top: "0", left: "0", right: "0", bottom: "0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: "100",
  });

  const list = document.createElement("div");
  list.className = "shell-picker";
  Object.assign(list.style, {
    position: "relative",
    minWidth: "260px",
    maxHeight: "400px",
    overflowY: "auto",
    padding: "12px",
    border: `1px solid var(--accent)`,
    borderRadius: "12px",
    background: "color-mix(in srgb, var(--bg) 85%, transparent)",
    color: "var(--fg)",
    fontFamily: '"JetBrains Mono", monospace',
    fontSize: "13px",
    zIndex: "101",
  });

  const title = document.createElement("div");
  title.textContent = "Select shell";
  Object.assign(title.style, {
    marginBottom: "10px",
    fontWeight: "bold",
    color: "var(--accent)",
  });
  list.appendChild(title);

  shells.forEach((shell, idx) => {
    const item = document.createElement("div");
    item.className = `shell-item${idx === 0 ? " selected" : ""}`;
    item.dataset.shellId = shell.id;
    item.textContent = `${idx + 1}. ${shell.name}`;
    Object.assign(item.style, {
      padding: "8px 10px",
      marginBottom: "6px",
      borderRadius: "6px",
      cursor: "pointer",
    });
    item.addEventListener("mouseenter", () => {
      list.querySelectorAll<HTMLElement>(".shell-item").forEach((el) => el.classList.remove("selected"));
      item.classList.add("selected");
    });
    item.addEventListener("click", async (clickEvent) => {
      clickEvent.stopPropagation();
      if ((clickEvent as any).shiftKey) {
        replaceActivePaneShell(shell.id);
      } else {
        const tab = await createTab();
        if (!tab) return;
        setActivePane(tab, tab.activePaneId!);
        const pane = tab.panes.get(tab.activePaneId!)!;
        spawnShellInPane(pane, shell.program, shell.args);
        pane.shellId = shell.id;
      }
      closeShellPicker();
    });
    list.appendChild(item);
  });

  backdrop.appendChild(list);
  document.body.appendChild(backdrop);
  shellPicker = backdrop;
}

function moveFocus(direction: "left" | "right" | "up" | "down"): void {
  if (!activeTab) return;
  const neighbour = getNeighbourPane(activeTab, direction);
  if (neighbour) {
    setActivePane(activeTab, neighbour.id);
  }
}

function closeShellPicker() {
  if (!shellPicker) return;
  shellPicker.remove();
  shellPicker = null;
}

// Hot reload would leave old window listeners alive (every shortcut runs twice). Reload fully instead.
(import.meta as unknown as { hot?: { accept: (cb: () => void) => void } }).hot?.accept(() => location.reload());

// startup error display instead of a blank window.
function showFatal(msg: string): void {
  console.error("FATAL:", msg);
  const div = document.createElement("div");
  div.style.position = "fixed";
  div.style.top = "8px";
  div.style.left = "8px";
  div.style.right = "8px";
  div.style.zIndex = "99999";
  div.style.color = "#f38ba8";
  div.style.font = "12px monospace";
  div.style.whiteSpace = "pre-wrap";
  div.style.background = "rgba(0,0,0,0.7)";
  div.style.padding = "8px";
  div.textContent = "FATAL: " + msg;
  try {
    document.body.appendChild(div);
  } catch (_e) {
    // body may not exist yet.
  }
}

window.addEventListener(
  "error",
  (e) => showFatal(e.message + " @ " + e.filename + ":" + e.lineno)
);
window.addEventListener("unhandledrejection", (e) => showFatal(String(e.reason)));

const app = document.querySelector<HTMLElement>("#app");
if (!app) {
  throw new Error("veil: #app container not found");
}

// Restore saved theme (or default Catppuccin) before creating the terminal
// so CSS variables are ready when xterm reads them.
initTheme();

// Block the browser right-click context menu everywhere.
document.addEventListener("contextmenu", (e) => e.preventDefault(), { capture: true });

// DOM structure: #app (flex column) > #tabbar + #panes
const panes = document.createElement("div");
panes.id = "panes";
panes.style.position = "relative";
panes.style.overflow = "hidden";
const host = panes;

const statusBar = createStatusBar();
app.appendChild(panes);
app.appendChild(statusBar.el);

let cmdStartTime: number | null = null;
let lastCmdDuration: string | null = null;
let lastExitCode: number | null = null;
let currentFolder = "~";

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function updateStatusBar(): void {
  const activePane = getActivePane();
  const shellName = activePane?.shellId ?? shells[0]?.id ?? "shell";
  statusBar.render({
    shellName,
    folder: currentFolder,
    lastExitCode,
    lastDuration: lastCmdDuration,
    tabs: tabs.map((t, idx) => {
      const p = t.activePaneId ? t.panes.get(t.activePaneId) : undefined;
      return {
        index: idx,
        title: p?.shellId ?? "shell",
        active: t.id === activeTab?.id,
        onClick: () => switchToTab(t),
      };
    }),
  });
}

setPaneHooks({
  onCommandStart: () => {
    cmdStartTime = performance.now();
  },
  onCommandEnd: (_pane, exitCode) => {
    lastExitCode = exitCode;
    if (cmdStartTime !== null) {
      lastCmdDuration = formatDuration(performance.now() - cmdStartTime);
      cmdStartTime = null;
    }
    updateStatusBar();
  },
  onCwdChange: (_pane, cwd) => {
    const clean = cwd.replace(/[\\/]+$/, "");
    const base = clean.split(/[\\/]/).pop() || clean || "~";
    currentFolder = base;
    updateStatusBar();
  },
});

// --- Tab / pane state ---
let tabs: Tab[] = [];
let activeTab: Tab | null = null;
let creatingTab = false;
const closingTabs = new WeakSet<Tab>();

// Map ptyId -> pane for exit handling.
const ptyIdToPane = new Map<string, Pane>();

interface ShellInfo {
  id: string;
  name: string;
  program: string;
  args: string[];
}

let shells: ShellInfo[] = [];

let shellPicker: HTMLElement | null = null;

function getActivePane(): Pane | null {
  if (!activeTab || !activeTab.activePaneId) return null;
  return activeTab.panes.get(activeTab.activePaneId) ?? null;
}

function focusActive(): void {
  getActivePane()?.term.focus();
}

function switchToTab(tab: Tab): void {
  activeTab = tab;
  tabs.forEach((t) => {
    t.container.style.display = t.id === tab.id ? "block" : "none";
  });
  updateTabBar();
  requestAnimationFrame(() => {
    const pane = getActivePane();
    if (pane) {
      pane.fit();
      if (pane.ptyId !== null) {
        invoke("pty_resize", { id: pane.ptyId, cols: pane.term.cols, rows: pane.term.rows }).catch(console.error);
      }
    }
      focusActive();
    });
}

// Single source of truth: tabs.ts calls back into these.
setTabActions({
  create: () => {
    createTab().catch((e) => showFatal(String(e)));
  },
  closeActive: () => {
    if (activeTab && activeTab.activePaneId) closePaneById(activeTab, activeTab.activePaneId);
  },
  step: (delta) => {
    if (tabs.length < 2 || !activeTab) return;
    const i = tabs.indexOf(activeTab);
    switchToTab(tabs[(i + delta + tabs.length) % tabs.length]);
  },
  goTo: (index) => {
    if (tabs[index]) switchToTab(tabs[index]);
  },
  pickerOpen: () =>
    shellPicker !== null || isHelpOpen() || isPaletteOpen() || isSettingsOpen() || isSearchOpen(),
});
setHelpOnClose(() => focusActive());
setPaletteOnClose(() => focusActive());
setSettingsOnClose(() => focusActive());
setPaletteCommands(() => {
  const shellCmds = shells.map((shell) => ({
    id: `shell.new.${shell.id}`,
    title: `New tab: ${shell.name}`,
    run: () => createTabWithShell(shell),
  }));
  return [
    { id: "tab.new", title: "New tab", hint: "Ctrl+Shift+T", run: () => { createTab().catch((e) => showFatal(String(e))) } },
    ...shellCmds,
    { id: "pane.close", title: "Close pane or tab", hint: "Ctrl+Shift+W", run: () => { if (activeTab && activeTab.activePaneId) closePaneById(activeTab, activeTab.activePaneId); } },
    { id: "tab.next", title: "Next tab", hint: "Ctrl+PageDown", run: () => { stepTab(1); } },
    { id: "tab.prev", title: "Previous tab", hint: "Ctrl+PageUp", run: () => { stepTab(-1); } },
    { id: "pane.splitRight", title: "Split right", hint: "Ctrl+Shift+D", run: () => splitActivePane("row") },
    { id: "pane.splitDown", title: "Split down", hint: "Ctrl+Shift+E", run: () => splitActivePane("column") },
    { id: "shell.picker", title: "Change shell...", hint: "Ctrl+Shift+S", run: () => { try { openShellPicker(); } catch (err) { console.error(err); } } },
    { id: "theme.next", title: "Next theme", hint: "Ctrl+Shift+Y", run: () => applyNextTheme() },
    { id: "font.bigger", title: "Increase font size", hint: "Ctrl+=", run: () => changeFontSize(1) },
    { id: "font.smaller", title: "Decrease font size", hint: "Ctrl+-", run: () => changeFontSize(-1) },
    { id: "font.reset", title: "Reset font size", hint: "Ctrl+0", run: () => changeFontSize("reset") },
    { id: "win.maximize", title: "Toggle maximize", hint: "Ctrl+Shift+F", run: () => { try { invoke("win_toggle_maximize"); } catch (err) { console.error(err); } } },
    { id: "win.fullscreen", title: "Toggle fullscreen", hint: "F11", run: () => { try { invoke("win_fullscreen"); } catch (err) { console.error(err); } } },
    { id: "win.minimize", title: "Minimize", hint: "Ctrl+Shift+M", run: () => { try { invoke("win_minimize"); } catch (err) { console.error(err); } } },
    { id: "win.quit", title: "Quit Veil", hint: "Ctrl+Shift+Q", run: () => { try { invoke("win_close"); } catch (err) { console.error(err); } } },
    { id: "search.scrollback", title: "Search scrollback", hint: "Ctrl+Shift+H", run: () => openSearch() },
    { id: "help.show", title: "Show help", hint: "F1", run: () => toggleHelp() },
    { id: "settings.open", title: "Open settings", hint: "Ctrl+,", run: () => toggleSettings() },
  ];
});

async function spawnShellInPane(pane: Pane, program: string | null, args: string[] | null): Promise<void> {
  // Generate the pty id on the frontend so we can register listeners before spawning.
  // This prevents losing shell output that is emitted before the frontend starts listening.
  const id = crypto.randomUUID();

  // Await listener registration BEFORE spawning so early shell output is never lost.
  const [unlistenOut, unlistenExit] = await Promise.all([
    listen<number[]>(`pty-output-${id}`, (event: Event<number[]>) => {
      pane.term.write(new Uint8Array(event.payload));
    }),
    listen(`pty-exit-${id}`, (_event: Event<unknown>) => {
      pane.ptyId = null;
      ptyIdToPane.delete(id);
      handlePaneExit(pane);
    }),
  ]);
  pane.unlisten.push(unlistenOut, unlistenExit);

  // Now spawn with the pre-assigned id.
  try {
    await invoke<string>("pty_spawn", {
      id,
      cols: pane.term.cols,
      rows: pane.term.rows,
      program,
      args,
    });
    pane.ptyId = id;
    ptyIdToPane.set(id, pane);

    // Forward keystrokes to the shell.
    pane.term.onData((data) => {
      if (pane.ptyId !== null) {
        invoke("pty_write", { id: pane.ptyId, data }).catch(console.error);
      }
    });
    updateStatusBar();
  } catch (err) {
    pane.term.write(`\x1b[2mfailed to start shell: ${err}\x1b[0m\r\n`);
  }
}

function handlePaneExit(pane: Pane): void {
  pane.term.write("\r\n\x1b[2m[process exited]\x1b[0m\r\n");
  // Close the pane after a brief delay so the user can see the message.
  setTimeout(() => {
    const owner = tabs.find((t) => t.panes.has(pane.id));
    if (owner) void closePaneById(owner, pane.id);
  }, 1000);
}

function closePaneById(tab: Tab, paneId: string): void {
  if (tab.panes.size <= 1) {
    void closeTab(tab.id);
    return;
  }
  const pane = tab.panes.get(paneId);
  if (!pane) return;
  const result = closePane(tab, paneId);
  if (result === "tab-closed") return;
  disposePane(pane);
  setActivePane(tab, tab.activePaneId!);
  const tabRef = tab;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      tabRef.panes.forEach((p) => {
        p.fit();
        if (p.ptyId !== null) {
          invoke("pty_resize", { id: p.ptyId, cols: p.term.cols, rows: p.term.rows }).catch(console.error);
        }
      });
      focusActive();
    });
  });
}

async function createTab(): Promise<Tab | null> {
  if (creatingTab) return null;
  creatingTab = true;
  let tab: Tab | null = null;
  try {
    // (a) create the tab container and append it to the DOM
    tab = createLeafTab(panes);
    tabs.push(tab);

    // (b) hide other tabs and make this one visible
    tabs.forEach((t) => {
      t.container.style.display = t.id === tab!.id ? "block" : "none";
    });
    activeTab = tab!;

    // (c) wait for one requestAnimationFrame so it has a real size
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const pane = tab.panes.get(tab.activePaneId!)!;

    // (d) term.open(container)
    openPane(pane);

    // (e) fit.fit()
    pane.fit();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    pane.fit();

    // (f) + (g) register pty listeners, then pty_spawn with fitted cols/rows
    const saved = localStorage.getItem("veil:shell");
    const defaultShell = shells.find((s) => s.id === saved)
      ?? shells.find((s) => s.id === "powershell")
      ?? shells[0];

    if (defaultShell) {
      pane.shellId = defaultShell.id;
      spawnShellInPane(pane, defaultShell.program, defaultShell.args);
    }

    // (i) term.focus()
    pane.term.focus();

    // Update tab bar (do NOT re-render #panes: that would delete the other tabs).
    updateTabBar();

    return tab;
  } catch (e) {
    console.error("create tab failed:", e);
    if (!tab) {
      updateTabBar();
      throw e;
    }
    // Restore old tab if we hid it
    const remaining = tabs.filter((t) => t.id !== tab!.id);
    if (remaining.length > 0) {
      activeTab = remaining[0];
      remaining[0].container.style.display = "block";
    }
    tab!.container.remove();
    tabs.splice(tabs.indexOf(tab!), 1);
    updateTabBar();
    throw e;
  } finally {
    creatingTab = false;
  }
}

async function closeTab(tabId: string): Promise<void> {
  const tab = tabs.find((t) => t.id === tabId);
  if (!tab || closingTabs.has(tab)) return;
  closingTabs.add(tab);

  // First unlisten that tab's pty-output and pty-exit listeners.
  tab.panes.forEach((pane) => {
    pane.unlisten.forEach((u) => u());
    pane.unlisten = [];
  });

  // Remove the tab from the array.
  const idx = tabs.indexOf(tab);
  tabs.splice(idx, 1);

  if (tabs.length === 0) {
    // No tabs left: kill pty and close the window.
    tab.panes.forEach((pane) => {
      if (pane.ptyId !== null) {
        invoke("pty_kill", { id: pane.ptyId }).catch(console.error);
      }
      disposePane(pane);
    });
    tab.container.remove();
    invoke("win_close").catch(console.error);
    activeTab = null;
    updateTabBar();
    return;
  }

  // Otherwise: invoke pty_kill, term.dispose(), container.remove().
  tab.panes.forEach((pane) => {
    if (pane.ptyId !== null) {
      invoke("pty_kill", { id: pane.ptyId }).catch(console.error);
    }
    disposePane(pane);
  });
  tab.container.remove();

  // Activate the neighbour tab (index min(i, length-1)).
  const nextIdx = Math.min(idx, tabs.length - 1);
  const nextTab = tabs[nextIdx];
  activeTab = nextTab;
  nextTab.container.style.display = "block";
  setActivePane(nextTab, nextTab.activePaneId!);
  updateTabBar();
  // Fit and pty_resize for the neighbour tab after layout update.
  requestAnimationFrame(() => {
    const pane = nextTab.panes.get(nextTab.activePaneId!);
    if (pane) {
      pane.fit();
      if (pane.ptyId !== null) {
        invoke("pty_resize", { id: pane.ptyId, cols: pane.term.cols, rows: pane.term.rows }).catch(console.error);
      }
      focusActive();
    }
  });
}

function updateTabBar(): void {
  updateStatusBar();
}

function replaceActivePaneShell(shellId: string): void {
  const pane = getActivePane();
  if (!pane) return;
  const shell = shells.find((s) => s.id === shellId);
  if (!shell) return;

  // Kill current shell.
  if (pane.ptyId !== null) {
    invoke("pty_kill", { id: pane.ptyId }).catch(console.error);
    ptyIdToPane.delete(pane.ptyId);
    pane.ptyId = null;
  }

  pane.term.clear();
  spawnShellInPane(pane, shell.program, shell.args);
  pane.shellId = shell.id;
}

function changeFontSize(delta: number | "reset"): void {
  const saved = parseInt(localStorage.getItem("veil:fontSize") ?? "", 10);
  const current = Number.isFinite(saved) ? Math.min(32, Math.max(8, saved)) : 14;
  let size: number;
  if (delta === "reset") {
    size = 14;
  } else {
    size = Math.min(32, Math.max(8, current + delta));
  }
  localStorage.setItem("veil:fontSize", String(size));
  tabs.forEach((tab) => {
    tab.panes.forEach((pane) => {
      pane.term.options.fontSize = size;
    });
  });
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      tabs.forEach((tab) => {
        tab.panes.forEach((pane) => {
          pane.fit();
          if (pane.ptyId !== null) {
            invoke("pty_resize", { id: pane.ptyId, cols: pane.term.cols, rows: pane.term.rows }).catch(console.error);
          }
        });
      });
      focusActive();
    });
  });
}

// --- Keyboard shortcuts (captured before xterm sends them to the shell) ---
function isAppShortcut(event: KeyboardEvent): boolean {
  if (event.key === "F11") return true;
  if (event.code === "F1") return true;
    if (event.ctrlKey && event.shiftKey && !event.altKey) {
      switch (event.key.toLowerCase()) {
        case "q":
        case "m":
        case "f":
        case "y":
        case "s":
        case "d":
        case "e":
        case "p":
        case "h":
          return true;
      }
    }
  // Ctrl+Alt+Arrow: pane focus movement.
  if (event.ctrlKey && event.altKey) {
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown":
        return true;
    }
  }
  // Ctrl+Plus/Minus/0: font size.
  if (event.ctrlKey && !event.altKey && !event.metaKey) {
    if (
      event.code === "Equal" ||
      event.code === "NumpadAdd" ||
      event.code === "Minus" ||
      event.code === "NumpadSubtract" ||
      (!event.shiftKey && (event.code === "Digit0" || event.code === "Numpad0"))
    ) {
      return true;
    }
  }
  // Ctrl+, : open/close settings.
  if (event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey && event.code === "Comma") {
    return true;
  }
  return false;
}

// Keep Alt alone from opening the Windows menu.
window.addEventListener(
  "keydown",
  (event) => {
    if (event.altKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
    }
  },
  true
);

// Global tab shortcuts (capture phase). Consumed before anything else.
window.addEventListener(
  "keydown",
  (event) => {
    if (handleTabShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  true
);

// Release any alt modifier on keyup so Windows does not take focus for the system menu.
window.addEventListener(
  "keyup",
  (event) => {
    if (event.key === "Alt") {
      event.preventDefault();
    }
  },
  true
);

// Handle app shortcuts.
window.addEventListener(
  "keydown",
  async (event) => {
    // Block browser shortcuts that do not belong in a terminal.
    if (event.key === "F5") {
      event.preventDefault();
      return;
    }
    // Block DevTools in production builds.
    if (
      import.meta.env.PROD &&
      (event.key === "F12" || (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "i"))
    ) {
      event.preventDefault();
      return;
    }
    if (shellPicker) return; // While picker is open, keys go to the picker.
    if (
      event.code === "F1" &&
      event.type === "keydown" &&
      !event.repeat &&
      !isSettingsOpen()
    ) {
      event.preventDefault();
      toggleHelp();
      return;
    }
    if (
      event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      !event.metaKey &&
      event.code === "Comma" &&
      event.type === "keydown" &&
      !event.repeat
    ) {
      event.preventDefault();
      toggleSettings();
      return;
    }
    if (isHelpOpen() || isPaletteOpen() || isSettingsOpen() || isSearchOpen()) return;
    if (!isAppShortcut(event)) return;
    event.preventDefault();
    if (event.ctrlKey && !event.altKey && !event.metaKey && event.type === "keydown") {
      if (event.code === "Equal" || event.code === "NumpadAdd") {
        changeFontSize(1);
        return;
      }
      if (event.code === "Minus" || event.code === "NumpadSubtract") {
        changeFontSize(-1);
        return;
      }
      if (!event.shiftKey && (event.code === "Digit0" || event.code === "Numpad0")) {
        changeFontSize("reset");
        return;
      }
      if (event.code === "KeyP") {
        togglePalette();
        return;
      }
    }
    if (event.key === "F11") {
      try { await invoke("win_fullscreen"); } catch (err) { console.error(err); }
      return;
    }
    if (event.ctrlKey && event.shiftKey && !event.altKey) {
      switch (event.key.toLowerCase()) {
        case "q":
          try { await invoke("win_close"); } catch (err) { console.error(err); }
          return;
        case "m":
          try { await invoke("win_minimize"); } catch (err) { console.error(err); }
          return;
        case "f":
          try { await invoke("win_toggle_maximize"); } catch (err) { console.error(err); }
          return;
        case "y":
          try {
            applyNextTheme();
          } catch (err) {
            console.error(err);
          }
          return;
        case "s":
          try {
            openShellPicker();
          } catch (err) {
            console.error(err);
          }
          return;
        case "d":
          try {
            splitActivePane("row");
          } catch (err) {
            console.error(err);
          }
          return;
        case "e":
          try {
            splitActivePane("column");
          } catch (err) {
            console.error(err);
          }
          return;
        case "h":
          openSearch();
          return;
      }
    }
    if (event.ctrlKey && event.altKey) {
      switch (event.key) {
        case "ArrowLeft":
          try { moveFocus("left"); } catch (err) { console.error(err); }
          return;
        case "ArrowRight":
          try { moveFocus("right"); } catch (err) { console.error(err); }
          return;
        case "ArrowUp":
          try { moveFocus("up"); } catch (err) { console.error(err); }
          return;
        case "ArrowDown":
          try { moveFocus("down"); } catch (err) { console.error(err); }
          return;
      }
    }
  },
  true
);

function splitActivePane(direction: "row" | "column"): void {
  const pane = getActivePane();
  if (!pane || !activeTab) return;

  const newPane = createPane(activeTab.container);
  openPane(newPane);
  newPane.fit();

  const shell = shells.find((s) => s.id === (pane.shellId ?? "powershell"))
    ?? shells.find((s) => s.id === "powershell")
    ?? shells[0];

  if (splitPane(activeTab, pane.id, direction, newPane)) {
    if (shell) {
      spawnShellInPane(newPane, shell.program, shell.args);
      newPane.shellId = shell.id;
    }
    setActivePane(activeTab, newPane.id);
    // Refit every pane of this tab after the layout changed, and tell each PTY its new size.
    const tabRef = activeTab;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        tabRef.panes.forEach((p) => {
          p.fit();
          if (p.ptyId !== null) {
            invoke("pty_resize", { id: p.ptyId, cols: p.term.cols, rows: p.term.rows }).catch(console.error);
          }
        });
      focusActive();
    });
  });
}
}

// Shell picker keyboard handling.
window.addEventListener(
  "keydown",
  async (event) => {
    if (!shellPicker) return;
    event.preventDefault();
    if (event.key === "Escape") {
      closeShellPicker();
      return;
    }
    if (event.key === "Enter") {
      const selected = shellPicker.querySelector<HTMLElement>(".shell-item.selected");
      if (selected) {
        const shellId = selected.dataset.shellId;
        if (shellId) {
          if (event.shiftKey) {
            // Shift+Enter: replace shell of active pane only.
            replaceActivePaneShell(shellId);
          } else {
            // Enter: open in a new tab.
            const tab = await createTab();
            if (!tab) return;
            setActivePane(tab, tab.activePaneId!);
            // Spawn the selected shell in the new pane.
            const shell = shells.find((s) => s.id === shellId);
            if (shell) {
              const pane = tab.panes.get(tab.activePaneId!)!;
              spawnShellInPane(pane, shell.program, shell.args);
              pane.shellId = shell.id;
            }
          }
        }
      }
      return;
    }
    // Number keys 1-9 select directly.
    const num = event.key;
    if (num >= "1" && num <= "9") {
      const idx = parseInt(num, 10) - 1;
      if (shells[idx]) {
        const shell = shells[idx];
        if (event.shiftKey) {
          replaceActivePaneShell(shell.id);
        } else {
          const tab = await createTab();
          if (!tab) return;
          setActivePane(tab, tab.activePaneId!);
          const pane = tab.panes.get(tab.activePaneId!)!;
          spawnShellInPane(pane, shell.program, shell.args);
          pane.shellId = shell.id;
        }
      }
      return;
    }
    // Arrow keys move selection.
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const items = shellPicker.querySelectorAll<HTMLElement>(".shell-item");
      const current = Array.from(items).findIndex((el) => el.classList.contains("selected"));
      let next = current;
      if (event.key === "ArrowDown") next = (current + 1) % items.length;
      else next = (current - 1 + items.length) % items.length;
      items[current]?.classList.remove("selected");
      items[next]?.classList.add("selected");
      items[next]?.scrollIntoView({ block: "nearest" });
      return;
    }
  },
  true
);

// Shell picker keyboard handling.
// --- Alt + right-drag: resize window (south-east corner by default) ---
  host!.addEventListener("mousedown", (event) => {
  if (!event.altKey) return;
  event.preventDefault();
  if (event.button === 0) {
    invoke("win_start_drag").catch(console.error);
  } else if (event.button === 2) {
    invoke("win_start_resize", { direction: "south-east" }).catch(console.error);
  }
});

// Click-to-focus on any pane.
document.addEventListener("mousedown", (event) => {
  const target = event.target as HTMLElement;
  const paneContainer = target.closest(".pane") as HTMLElement;
  if (!paneContainer) return;
  const paneId = paneContainer.dataset.paneId;
  if (!paneId) return;
  for (const tab of tabs) {
    if (tab.panes.has(paneId)) {
      if (activeTab !== tab) {
        switchToTab(tab);
      }
      setActivePane(tab, paneId);
      return;
    }
  }
});

// --- Invisible resize handles on edges and corners ---
function addResizeHandle(direction: string, css: Record<string, string>) {
  const handle = document.createElement("div");
  handle.className = `resize-handle resize-handle-${direction}`;
  Object.assign(handle.style, css);
  handle.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    invoke("win_start_resize", { direction }).catch(console.error);
  });
  host!.appendChild(handle);
}

const HANDLE = 6;
addResizeHandle("east", {
  position: "absolute",
  top: "0",
  right: "0",
  width: `${HANDLE}px`,
  height: "100%",
  cursor: "ew-resize",
  zIndex: "10",
  background: "transparent",
});
addResizeHandle("west", {
  position: "absolute",
  top: "0",
  left: "0",
  width: `${HANDLE}px`,
  height: "100%",
  cursor: "ew-resize",
  zIndex: "10",
  background: "transparent",
});
addResizeHandle("north", {
  position: "absolute",
  top: "0",
  left: "0",
  height: `${HANDLE}px`,
  width: "100%",
  cursor: "ns-resize",
  zIndex: "10",
  background: "transparent",
});
addResizeHandle("south", {
  position: "absolute",
  bottom: "0",
  left: "0",
  height: `${HANDLE}px`,
  width: "100%",
  cursor: "ns-resize",
  zIndex: "10",
  background: "transparent",
});
addResizeHandle("north-east", {
  position: "absolute",
  top: "0",
  right: "0",
  width: `${HANDLE}px`,
  height: `${HANDLE}px`,
  cursor: "nesw-resize",
  zIndex: "10",
  background: "transparent",
});
addResizeHandle("north-west", {
  position: "absolute",
  top: "0",
  left: "0",
  width: `${HANDLE}px`,
  height: `${HANDLE}px`,
  cursor: "nwse-resize",
  zIndex: "10",
  background: "transparent",
});
addResizeHandle("south-east", {
  position: "absolute",
  bottom: "0",
  right: "0",
  width: `${HANDLE}px`,
  height: `${HANDLE}px`,
  cursor: "nwse-resize",
  zIndex: "10",
  background: "transparent",
});
addResizeHandle("south-west", {
  position: "absolute",
  bottom: "0",
  left: "0",
  width: `${HANDLE}px`,
  height: `${HANDLE}px`,
  cursor: "nesw-resize",
  zIndex: "10",
  background: "transparent",
});

// Fit after fonts are ready so cell size is measured correctly, then spawn.
document.fonts.ready.then(async () => {
  try {
    // Load available shells and restore saved default.
    try {
      shells = await invoke<ShellInfo[]>("list_shells");
    } catch (err) {
      console.error("failed to list shells:", err);
      shells = [];
    }

    // Apply saved look settings and initialize the ink backdrop.
    const saved = loadSettings();
    const curTheme = getTheme(getCurrentTheme());
    if (curTheme) {
      getCurrentWindow().setBackgroundColor(curTheme.bg).catch(console.error);
    }
    const syncFlatCorners = async () => {
      try {
        const win = getCurrentWindow();
        const [isMax, isFull] = await Promise.all([win.isMaximized(), win.isFullscreen()]);
        app?.classList.toggle("window-flat", isMax || isFull);
      } catch {
        // Ignore if window state cannot be queried.
      }
    };
    syncFlatCorners();
    getCurrentWindow().onResized(() => {
      syncFlatCorners();
    }).catch(console.error);

    setSearchHooks(getActivePane, focusActive);
    setCursorCallback((style, blink) => {
      tabs.forEach((t) => {
        t.panes.forEach((p) => {
          p.term.options.cursorStyle = style;
          p.term.options.cursorBlink = blink;
        });
      });
    });
    setThemeHandlers({
      list: () => THEME_ORDER,
      get: getCurrentTheme,
      set: (name) => applyThemeByName(name),
    });

    initBackdrop(saved.atmosphere, saved.motion);
    setBackdropCallback((atmosphere, motion) => {
      setBackdropOptions(atmosphere, motion);
    });
    applySettings(saved);
    updateStatusBar();

    // Create initial tab with default shell.
    const tab = await createTab();
    if (!tab) return;
    setActivePane(tab, tab.activePaneId!);
  } catch (e) {
    showFatal(String(e));
  }
});