import { invoke, listen, Event, getCurrentWindow } from "./core/tauri-bridge";
import "@xterm/xterm/css/xterm.css";
import { createPane, openPane, disposePane, setPaneHooks, Pane } from "./core/pane";
import {
  createLeafTab,
  setActivePane,
  Tab,
  splitPane,
  getNeighbourPane,
  closePane,
} from "./core/layout";
import {
  initTheme,
  cycleTheme,
  applyTheme,
  buildXtermTheme,
  getCurrentTheme,
  getTheme,
  getCustomAccent,
  setCustomAccent,
  hexToRgb,
  THEME_ORDER,
} from "./core/themes";
import { initBackdrop, setBackdropOptions, notifyBackdropThemeChange } from "./core/backdrop";
import { createStatusBar } from "./core/statusbar";
import { openSearch, isSearchOpen, setSearchHooks } from "./ui/search";
import { openVeilClock } from "./tools/veilclock";
import { openVeilWave } from "./tools/veilwave";
import { openVeilTop } from "./tools/veiltop";
import { openVeilMatrix } from "./tools/veilmatrix";
import { openVeilCat, consumeCatPayload } from "./tools/veilcat";
import { openVeilDiff, consumeDiffPayload } from "./tools/veildiff";
import {
  loadVeilConfig,
  saveVeilConfig,
  resetVeilConfig,
  parseVeilConf,
  serializeVeilConf,
  applyVeilConfigVars,
  downloadVeilConf,
  VeilConfig,
} from "./core/config";
import {
  openConfigEditor,
  isConfigEditorOpen,
  setConfigEditorCallbacks,
} from "./ui/config-editor";
import {
  isStickersOpen,
  openStickers,
  setStickerHooks,
  setStickersOnClose,
} from "./ui/stickers";
import { loadImageFile, convertImageToLogo, convertImageToPng } from "./core/logo";
import { handleTabShortcut, setTabActions } from "./core/tabs";
import { toggleHelp, isHelpOpen, setHelpOnClose } from "./ui/help";
import {
  togglePalette,
  isPaletteOpen,
  setPaletteCommands,
  setPaletteOnClose,
  setPaletteOnCancel,
} from "./ui/palette";
import { openShellPicker as showShellPicker, isShellPickerOpen } from "./ui/shell-picker";
import {
  loadSettings,
  saveSettings,
  applySettings,
  toggleSettings,
  isSettingsOpen,
  setSettingsOnClose,
  setBackdropCallback,
  setCursorCallback,
  setThemeHandlers,
  setVeilfetchSyncCallback,
  setFastfetchSyncCallback,
  setFastfetchActions,
  setCustomLogoActions,
  setStickerGalleryCallback,
  setConfigActionsCallback,
  setOpacityCallback,
  VeilfetchSettings,
  FastfetchSettings,
} from "./ui/settings";

function applyThemeByName(name: string, syncConf = true): void {
  const nextTheme = getTheme(name);
  if (!nextTheme) return;
  applyTheme(name);
  tabs.forEach((tab) => {
    tab.panes.forEach((pane) => {
      pane.term.options.theme = buildXtermTheme(nextTheme);
    });
  });
  getCurrentWindow().setBackgroundColor(nextTheme.bg).catch(console.error);
  notifyBackdropThemeChange();
  syncVeilfetchConfig(loadSettings().veilfetch);
  if (syncConf) {
    const cfg = loadVeilConfig();
    if (cfg.theme !== name) saveVeilConfig({ ...cfg, theme: name });
  }
}

function applyVeilConfig(cfg: VeilConfig): void {
  applyVeilConfigVars(cfg);
  if (app && app.style.opacity) app.style.opacity = "";
  setCustomAccent(cfg.accent === "none" ? null : cfg.accent);
  applyThemeByName(cfg.theme, false);
  const s = loadSettings();
  if (s.cursorStyle !== cfg.cursor_style || s.cursorBlink !== cfg.cursor_blink) {
    saveSettings({ ...s, cursorStyle: cfg.cursor_style, cursorBlink: cfg.cursor_blink });
  }
  tabs.forEach((tab) => {
    tab.panes.forEach((pane) => {
      pane.term.options.fontFamily = cfg.font_family;
      pane.term.options.fontSize = cfg.font_size;
      pane.term.options.cursorStyle = cfg.cursor_style;
      pane.term.options.cursorBlink = cfg.cursor_blink;
    });
  });
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      tabs.forEach((tab) => tab.panes.forEach(fitAndResizePane));
      focusActive();
    });
  });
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
  createTab(shell).then((tab) => {
    if (!tab) return;
    setActivePane(tab, tab.activePaneId!);
  }).catch((e) => showFatal(String(e)));
}

function openShellPicker(): void {
  showShellPicker(shells, {
    onSelect: async (shell, replaceActive) => {
      try {
        if (replaceActive) {
          replaceActivePaneShell(shell.id);
        } else {
          const tab = await createTab(shell);
          if (!tab) return;
          setActivePane(tab, tab.activePaneId!);
        }
      } catch (err) {
        showFatal(String(err));
      }
    },
    onClose: () => focusActive(),
  });
}

function moveFocus(direction: "left" | "right" | "up" | "down"): void {
  if (!activeTab) return;
  const neighbour = getNeighbourPane(activeTab, direction);
  if (neighbour) {
    setActivePane(activeTab, neighbour.id);
  }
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
applyVeilConfigVars(loadVeilConfig());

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

const activeTools = new Map<string, () => void>();

function launchToolInPane(pane: Pane, tool: string): void {
  if (tool === "stickers") {
    openStickers();
    return;
  }
  if (tool === "config-editor") {
    openConfigEditor();
    return;
  }
  activeTools.get(pane.id)?.();
  const onClose = () => {
    activeTools.delete(pane.id);
    pane.term.focus();
  };
  if (tool === "veilclock") {
    activeTools.set(pane.id, openVeilClock(pane.container, onClose));
  } else if (tool === "veilwave") {
    activeTools.set(pane.id, openVeilWave(pane.container, () => loadSettings().motion, onClose));
  } else if (tool === "veiltop") {
    activeTools.set(pane.id, openVeilTop(pane.container, onClose));
  } else if (tool === "veilmatrix") {
    activeTools.set(pane.id, openVeilMatrix(pane.container, () => loadSettings().motion, onClose));
  } else if (tool === "veilcat") {
    activeTools.set(pane.id, openVeilCat(pane.container, consumeCatPayload(), onClose));
  } else if (tool === "veildiff") {
    activeTools.set(pane.id, openVeilDiff(pane.container, consumeDiffPayload(), onClose));
  } else {
    pane.term.write(`\r\n\x1b[31m[veil] unknown launcher target: ${tool}\x1b[0m\r\n`);
  }
}

function syncVeilfetchConfig(vf: VeilfetchSettings): void {
  const t = getTheme(getCurrentTheme());
  const fontSize = parseInt(localStorage.getItem("veil:fontSize") ?? "", 10);
  const cfg = {
    logo: vf.logo,
    position: vf.position,
    modules: vf.modules,
    separator: vf.separator,
    keyStyle: vf.keyStyle,
    followTheme: vf.followTheme,
    theme: t
      ? {
          name: t.name,
          accent: hexToRgb(t.accent),
          ping: hexToRgb(t.ping),
          fg: hexToRgb(t.fg),
          dim: hexToRgb(t.dim),
        }
      : {},
    font: `JetBrains Mono ${Number.isFinite(fontSize) ? fontSize : 14}pt`,
    customLogoCols: vf.customLogo.width,
    customLogoRows: vf.customLogo.rows,
    customLogoStyle: vf.customLogo.style,
  };
  invoke("write_veilfetch_config", { configJson: JSON.stringify(cfg, null, 2) }).catch(console.error);
}

async function syncFastfetchConfig(ff: FastfetchSettings): Promise<void> {
  let logoObj: Record<string, string> =
    ff.logo === "none"
      ? { type: "none" }
      : ff.logo === "auto"
        ? { type: "auto" }
        : ff.logo === "small"
          ? { type: "small" }
          : { type: "builtin", source: ff.logo };
  if (ff.logo === "custom") {
    const customPath = await invoke<string | null>("get_custom_logo_path").catch(() => null);
    logoObj = customPath ? { type: "file", source: customPath } : { type: "auto" };
  }
  const cfg = {
    $schema: "https://github.com/fastfetch-cli/fastfetch/raw/dev/doc/json_schema.json",
    logo: logoObj,
    display: {
      separator: ff.separator,
      color: {
        keys: "cyan",
        title: "magenta",
      },
      key: {
        type: ff.keyStyle,
      },
    },
    modules: ["title", "separator", ...ff.modules, "break", "colors"],
  };
  invoke("write_fastfetch_config", { configJson: JSON.stringify(cfg, null, 2) }).catch(console.error);
}

let cachedLogoUrl: string | null = null;

async function getCachedLogoUrl(): Promise<string | null> {
  if (cachedLogoUrl) return cachedLogoUrl;
  try {
    const buf = await invoke<ArrayBuffer>("load_custom_logo_png");
    const blob = new Blob([buf], { type: "image/png" });
    cachedLogoUrl = URL.createObjectURL(blob);
    return cachedLogoUrl;
  } catch {
    return null;
  }
}

function invalidateCachedLogoUrl(): void {
  if (cachedLogoUrl) {
    URL.revokeObjectURL(cachedLogoUrl);
    cachedLogoUrl = null;
  }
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
  onLaunchTool: (pane, tool) => {
    launchToolInPane(pane, tool);
  },
  onThemeChange: (themeName) => {
    if (THEME_ORDER.includes(themeName)) applyThemeByName(themeName);
  },
  onConfigSync: () => {
    applyVeilConfig(loadVeilConfig());
  },
  getLogoUrl: getCachedLogoUrl,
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

function getActivePane(): Pane | null {
  if (!activeTab || !activeTab.activePaneId) return null;
  return activeTab.panes.get(activeTab.activePaneId) ?? null;
}

function focusActive(): void {
  const pane = getActivePane();
  if (!pane) return;
  const toolOverlay = pane.container.querySelector<HTMLElement>(".veil-tool-overlay");
  if (toolOverlay) {
    toolOverlay.focus();
  } else {
    pane.term.focus();
  }
}

function fitAndResizePane(pane: Pane): void {
  pane.fit();
  if (pane.ptyId !== null) {
    invoke("pty_resize", { id: pane.ptyId, cols: pane.term.cols, rows: pane.term.rows }).catch(console.error);
  }
}

function disposePaneResources(pane: Pane): void {
  activeTools.get(pane.id)?.();
  activeTools.delete(pane.id);
  if (pane.ptyId !== null) {
    ptyIdToPane.delete(pane.ptyId);
  }
  disposePane(pane);
}

function switchToTab(tab: Tab): void {
  activeTab = tab;
  tabs.forEach((t) => {
    t.container.style.display = t.id === tab.id ? "block" : "none";
  });
  updateTabBar();
  requestAnimationFrame(() => {
    const pane = getActivePane();
    if (pane) fitAndResizePane(pane);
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
    isShellPickerOpen() ||
    isHelpOpen() ||
    isPaletteOpen() ||
    isSettingsOpen() ||
    isSearchOpen() ||
    isStickersOpen() ||
    isConfigEditorOpen(),
});
let paletteSavedTheme: string | null = null;

function collapseToSinglePane(tab: Tab): void {
  const keepId = tab.activePaneId;
  if (!keepId || tab.panes.size <= 1) return;
  const toClose = Array.from(tab.panes.keys()).filter((id) => id !== keepId);
  for (const id of toClose) {
    closePaneById(tab, id);
  }
  setActivePane(tab, keepId);
}

function applyLayoutPreset(mode: "single" | "row" | "column"): void {
  if (!activeTab) return;
  if (mode === "single") {
    collapseToSinglePane(activeTab);
    return;
  }
  if (activeTab.panes.size > 1) {
    collapseToSinglePane(activeTab);
    requestAnimationFrame(() => splitActivePane(mode));
    return;
  }
  splitActivePane(mode);
}

setHelpOnClose(() => focusActive());
setSettingsOnClose(() => focusActive());
setStickersOnClose(() => focusActive());
setStickerGalleryCallback(() => openStickers());

const applyConfText = (text: string) => {
  const res = parseVeilConf(text);
  if (res.errors.length > 0) return { ok: false, errors: res.errors };
  saveVeilConfig(res.config);
  applyVeilConfig(res.config);
  return { ok: true, errors: [], normalized: serializeVeilConf(res.config) };
};

setConfigEditorCallbacks({
  getText: () => serializeVeilConf(loadVeilConfig()),
  applyText: applyConfText,
  resetDefaults: () => {
    const cfg = resetVeilConfig();
    applyVeilConfig(cfg);
    return serializeVeilConf(cfg);
  },
  exportFile: () => downloadVeilConf(loadVeilConfig()),
  onClose: () => focusActive(),
});

setConfigActionsCallback({
  openEditor: () => openConfigEditor(),
  exportConf: () => downloadVeilConf(loadVeilConfig()),
  importConf: (text) => {
    const res = applyConfText(text);
    return { ok: res.ok, errors: res.errors };
  },
});

setOpacityCallback((pct) => {
  const cfg = loadVeilConfig();
  if (cfg.opacity !== pct) saveVeilConfig({ ...cfg, opacity: pct });
});
setPaletteOnClose(() => {
  paletteSavedTheme = null;
  focusActive();
});
setPaletteOnCancel(() => {
  if (paletteSavedTheme && paletteSavedTheme !== getCurrentTheme()) {
    applyThemeByName(paletteSavedTheme);
  }
  paletteSavedTheme = null;
});
setPaletteCommands(() => {
  paletteSavedTheme = getCurrentTheme();
  const shellCmds = shells.map((shell) => ({
    id: `shell.new.${shell.id}`,
    title: `New tab: ${shell.name}`,
    run: () => createTabWithShell(shell),
  }));
  const themeCmds = THEME_ORDER.map((name) => ({
    id: `theme.set.${name}`,
    title: `Theme: ${name}`,
    hint: name === getCurrentTheme() ? "active" : "preview",
    keepsPreview: true,
    onHighlight: () => {
      if (getCurrentTheme() !== name) applyThemeByName(name);
    },
    run: () => {
      paletteSavedTheme = null;
      applyThemeByName(name);
    },
  }));
  return [
    { id: "tab.new", title: "New tab", hint: "Ctrl+Shift+T", run: () => { createTab().catch((e) => showFatal(String(e))) } },
    ...shellCmds,
    { id: "pane.close", title: "Close pane or tab", hint: "Ctrl+Shift+W", run: () => { if (activeTab && activeTab.activePaneId) closePaneById(activeTab, activeTab.activePaneId); } },
    { id: "tab.next", title: "Next tab", hint: "Ctrl+PageDown", run: () => { stepTab(1); } },
    { id: "tab.prev", title: "Previous tab", hint: "Ctrl+PageUp", run: () => { stepTab(-1); } },
    { id: "pane.splitRight", title: "Split right", hint: "Ctrl+Shift+D", run: () => splitActivePane("row") },
    { id: "pane.splitDown", title: "Split down", hint: "Ctrl+Shift+E", run: () => splitActivePane("column") },
    { id: "layout.single", title: "Layout: Single pane", hint: "preset", run: () => applyLayoutPreset("single") },
    { id: "layout.row", title: "Layout: Side-by-side split", hint: "preset", run: () => applyLayoutPreset("row") },
    { id: "layout.column", title: "Layout: Stacked split", hint: "preset", run: () => applyLayoutPreset("column") },
    { id: "layout.reset", title: "Reset layout", hint: "single pane", run: () => applyLayoutPreset("single") },
    { id: "shell.picker", title: "Change shell...", hint: "Ctrl+Shift+S", run: () => { try { openShellPicker(); } catch (err) { console.error(err); } } },
    { id: "theme.next", title: "Next theme", hint: "Ctrl+Shift+Y", keepsPreview: true, run: () => applyNextTheme() },
    ...themeCmds,
    { id: "font.bigger", title: "Increase font size", hint: "Ctrl+=", run: () => changeFontSize(1) },
    { id: "font.smaller", title: "Decrease font size", hint: "Ctrl+-", run: () => changeFontSize(-1) },
    { id: "font.reset", title: "Reset font size", hint: "Ctrl+0", run: () => changeFontSize("reset") },
    { id: "win.maximize", title: "Toggle maximize", hint: "Ctrl+Shift+F", run: () => { try { invoke("win_toggle_maximize"); } catch (err) { console.error(err); } } },
    { id: "win.fullscreen", title: "Toggle fullscreen", hint: "F11", run: () => { try { invoke("win_fullscreen"); } catch (err) { console.error(err); } } },
    { id: "win.minimize", title: "Minimize", hint: "Ctrl+Shift+M", run: () => { try { invoke("win_minimize"); } catch (err) { console.error(err); } } },
    { id: "win.quit", title: "Quit Veil", hint: "Ctrl+Shift+Q", run: () => { try { invoke("win_close"); } catch (err) { console.error(err); } } },
    { id: "tool.veilfetch", title: "veilfetch (System Info)", hint: "tool", run: () => { const p = getActivePane(); if (p?.ptyId) invoke("pty_write", { id: p.ptyId, data: "veilfetch\r" }).catch(console.error); } },
    { id: "tool.stickers", title: "Veilfetch: Sticker Gallery", hint: "tool", run: () => openStickers() },
    { id: "tool.veilclock", title: "veilclock (Clock / Timer / Stopwatch)", hint: "tool", run: () => { const p = getActivePane(); if (p) launchToolInPane(p, "veilclock"); } },
    { id: "tool.veilwave", title: "veilwave (Audio Visualizer)", hint: "tool", run: () => { const p = getActivePane(); if (p) launchToolInPane(p, "veilwave"); } },
    { id: "tool.veiltop", title: "veiltop (System Monitor)", hint: "tool", run: () => { const p = getActivePane(); if (p) launchToolInPane(p, "veiltop"); } },
    { id: "tool.veilmatrix", title: "veilmatrix (Digital Rain)", hint: "tool", run: () => { const p = getActivePane(); if (p) launchToolInPane(p, "veilmatrix"); } },
    { id: "tool.veilcat", title: "veilcat (Image Viewer)", hint: "icat", run: () => { const p = getActivePane(); if (p) launchToolInPane(p, "veilcat"); } },
    { id: "tool.veildiff", title: "veildiff (Diff Viewer)", hint: "diff", run: () => { const p = getActivePane(); if (p) launchToolInPane(p, "veildiff"); } },
    { id: "config.edit", title: "Edit veil.conf", hint: "config", run: () => openConfigEditor() },
    { id: "config.export", title: "Export veil.conf", hint: "download", run: () => downloadVeilConf(loadVeilConfig()) },
    { id: "search.scrollback", title: "Search scrollback", hint: "Ctrl+Shift+H", run: () => openSearch() },
    { id: "help.show", title: "Show help", hint: "F1", run: () => toggleHelp() },
    { id: "settings.open", title: "Open settings", hint: "Ctrl+,", run: () => toggleSettings() },
  ];
});

async function spawnShellInPane(
  pane: Pane,
  program: string | null,
  args: string[] | null,
  isNewTab = false
): Promise<void> {
  // Generate the pty id on the frontend so we can register listeners before spawning.
  // This prevents losing shell output that is emitted before the frontend starts listening.
  const id = crypto.randomUUID();

  const settingsNow = loadSettings();
  let startupFetchPending =
    isNewTab &&
    settingsNow.runAtStartup &&
    !(program ?? "").toLowerCase().includes("wsl");
  let startupSettleTimer: number | null = null;

  // Await listener registration BEFORE spawning so early shell output is never lost.
  const [unlistenOut, unlistenExit] = await Promise.all([
    listen<number[]>(`pty-output-${id}`, (event: Event<number[]>) => {
      pane.term.write(new Uint8Array(event.payload));
      if (startupFetchPending) {
        // Wait for the initial prompt output to settle (~250ms quiet) before running.
        if (startupSettleTimer !== null) window.clearTimeout(startupSettleTimer);
        startupSettleTimer = window.setTimeout(() => {
          startupSettleTimer = null;
          if (!startupFetchPending) return;
          startupFetchPending = false;
          const cmd = settingsNow.fetchEngine === "fastfetch" ? "fastfetch\r" : "veilfetch\r";
          if (pane.ptyId === id) {
            invoke("pty_write", { id, data: cmd }).catch(console.error);
          }
        }, 250);
      }
    }),
    listen(`pty-exit-${id}`, (_event: Event<unknown>) => {
      pane.ptyId = null;
      ptyIdToPane.delete(id);
      handlePaneExit(pane);
    }),
  ]);
  pane.unlisten.push(unlistenOut, unlistenExit, () => {
    if (startupSettleTimer !== null) {
      window.clearTimeout(startupSettleTimer);
      startupSettleTimer = null;
    }
    startupFetchPending = false;
  });

  // Now spawn with the pre-assigned id.
  try {
    await invoke<string>("pty_spawn", {
      id,
      cols: pane.term.cols,
      rows: pane.term.rows,
      program,
      args,
      linuxAliases: settingsNow.linuxAliases,
      useVeilFastfetch: settingsNow.fastfetch.useVeilConfig,
    });
    pane.ptyId = id;
    ptyIdToPane.set(id, pane);

    // Forward keystrokes to the shell (dispose any prior listener first).
    pane.onDataDispose?.dispose();
    pane.onDataDispose = pane.term.onData((data) => {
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
  disposePaneResources(pane);
  setActivePane(tab, tab.activePaneId!);
  const tabRef = tab;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      tabRef.panes.forEach(fitAndResizePane);
      focusActive();
    });
  });
}

async function createTab(shellOverride?: ShellInfo): Promise<Tab | null> {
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
    const defaultShell =
      shellOverride ??
      (shells.find((s) => s.id === saved)
        ?? shells.find((s) => s.id === "powershell")
        ?? shells[0]);

    if (defaultShell) {
      pane.shellId = defaultShell.id;
      spawnShellInPane(pane, defaultShell.program, defaultShell.args, true);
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
    tab.panes.forEach(disposePaneResources);
    tab.container.remove();
    invoke("win_close").catch(console.error);
    activeTab = null;
    updateTabBar();
    return;
  }

  // Otherwise: dispose pane (kills pty, cleans tool/listeners, removes container).
  tab.panes.forEach(disposePaneResources);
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
      fitAndResizePane(pane);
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

  // Unlisten and kill current shell before spawning replacement.
  pane.onDataDispose?.dispose();
  pane.onDataDispose = undefined;
  pane.unlisten.forEach((u) => u());
  pane.unlisten = [];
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
  try {
    localStorage.setItem("veil:fontSize", String(size));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
  const cfg = loadVeilConfig();
  if (cfg.font_size !== size) saveVeilConfig({ ...cfg, font_size: size });
  tabs.forEach((tab) => {
    tab.panes.forEach((pane) => {
      pane.term.options.fontSize = size;
    });
  });
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      tabs.forEach((tab) => tab.panes.forEach(fitAndResizePane));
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
    if (isShellPickerOpen()) return; // While picker is open, keys go to the picker.
    const otherModalOpen =
      isPaletteOpen() ||
      isSearchOpen() ||
      isStickersOpen() ||
      isConfigEditorOpen() ||
      isShellPickerOpen();
    if (
      event.code === "F1" &&
      event.type === "keydown" &&
      !event.repeat &&
      !isSettingsOpen() &&
      !otherModalOpen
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
      !event.repeat &&
      !isHelpOpen() &&
      !otherModalOpen
    ) {
      event.preventDefault();
      toggleSettings();
      return;
    }
    if (
      isHelpOpen() ||
      isPaletteOpen() ||
      isSettingsOpen() ||
      isSearchOpen() ||
      isStickersOpen() ||
      isConfigEditorOpen()
    ) return;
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
      if (event.code === "KeyP" && !event.repeat) {
        togglePalette();
        return;
      }
    }
    if (event.repeat) return;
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
        tabRef.panes.forEach(fitAndResizePane);
        focusActive();
      });
    });
  } else {
    disposePane(newPane);
  }
}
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

const HANDLE = `${6}px`;
const RESIZE_HANDLES: [string, Record<string, string>][] = [
  ["east", { top: "0", right: "0", width: HANDLE, height: "100%", cursor: "ew-resize" }],
  ["west", { top: "0", left: "0", width: HANDLE, height: "100%", cursor: "ew-resize" }],
  ["north", { top: "0", left: "0", height: HANDLE, width: "100%", cursor: "ns-resize" }],
  ["south", { bottom: "0", left: "0", height: HANDLE, width: "100%", cursor: "ns-resize" }],
  ["north-east", { top: "0", right: "0", width: HANDLE, height: HANDLE, cursor: "nesw-resize" }],
  ["north-west", { top: "0", left: "0", width: HANDLE, height: HANDLE, cursor: "nwse-resize" }],
  ["south-east", { bottom: "0", right: "0", width: HANDLE, height: HANDLE, cursor: "nwse-resize" }],
  ["south-west", { bottom: "0", left: "0", width: HANDLE, height: HANDLE, cursor: "nesw-resize" }],
];

for (const [direction, css] of RESIZE_HANDLES) {
  addResizeHandle(direction, {
    position: "absolute",
    zIndex: "10",
    background: "transparent",
    ...css,
  });
}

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
      const cfg = loadVeilConfig();
      if (cfg.cursor_style !== style || cfg.cursor_blink !== blink) {
        saveVeilConfig({ ...cfg, cursor_style: style, cursor_blink: blink });
      }
    });
    let lastLoadedImg: HTMLImageElement | null = null;
    let lastPreviewUrl: string | null = null;
    const renderRealOrArt = async (
      img: HTMLImageElement,
      opts: VeilfetchSettings["customLogo"],
      previewTarget: HTMLElement
    ) => {
      if (opts.style === "art") {
        const rendered = convertImageToLogo(img, {
          width: opts.width,
          style: opts.artStyle,
          removeBg: opts.removeBg,
          brightness: opts.brightness,
          contrast: opts.contrast,
          invert: opts.invert,
        });
        rendered.renderPreview(previewTarget);
        await invoke("save_custom_logo", { ansi: rendered.ansi });
      } else {
        const res = await convertImageToPng(img, {
          width: opts.width,
          cropX: opts.cropX,
          cropY: opts.cropY,
          rounded: opts.rounded,
        });
        opts.rows = res.rows;
        if (lastPreviewUrl) URL.revokeObjectURL(lastPreviewUrl);
        lastPreviewUrl = res.previewUrl;
        const previewImg = document.createElement("img");
        previewImg.src = res.previewUrl;
        Object.assign(previewImg.style, {
          maxWidth: "160px",
          maxHeight: "120px",
          borderRadius: opts.rounded ? "10px" : "0",
          display: "block",
          border: "1px solid var(--selection)",
        });
        previewTarget.replaceChildren(previewImg);
        invalidateCachedLogoUrl();
        await invoke("save_custom_logo_png", { bytes: Array.from(res.pngBytes) });
      }
    };

    setCustomLogoActions({
      processFile: async (file, opts, previewTarget) => {
        const img = await loadImageFile(file);
        lastLoadedImg = img;
        await renderRealOrArt(img, opts, previewTarget);
      },
      reprocess: async (opts, previewTarget) => {
        if (!lastLoadedImg) return false;
        await renderRealOrArt(lastLoadedImg, opts, previewTarget);
        return true;
      },
      clear: async () => {
        lastLoadedImg = null;
        if (lastPreviewUrl) {
          URL.revokeObjectURL(lastPreviewUrl);
          lastPreviewUrl = null;
        }
        invalidateCachedLogoUrl();
        await invoke("clear_custom_logo_png");
        await invoke("clear_custom_logo");
      },
      hasSaved: async () =>
        (await invoke<boolean>("has_custom_logo_png")) ||
        (await invoke<string | null>("get_custom_logo_path")) !== null,
    });
    setStickerHooks({
      onCustomUpload: async (file) => {
        const img = await loadImageFile(file);
        const art = convertImageToLogo(img, {
          width: 28,
          style: "ascii",
          removeBg: true,
          brightness: 0,
          contrast: 0,
          invert: false,
        });
        await invoke("save_custom_logo", { ansi: art.ansi });
        const pngRes = await convertImageToPng(img, {
          width: 28,
          cropX: 50,
          cropY: 50,
          rounded: true,
        });
        invalidateCachedLogoUrl();
        await invoke("save_custom_logo_png", { bytes: Array.from(pngRes.pngBytes) });
        return { ansi: art.ansi };
      },
      onCustomClear: async () => {
        invalidateCachedLogoUrl();
        await invoke("clear_custom_logo_png");
        await invoke("clear_custom_logo");
      },
      onPreviewFetch: () => {
        const p = getActivePane();
        if (p?.ptyId) {
          invoke("pty_write", { id: p.ptyId, data: "veilfetch\r" }).catch(console.error);
        }
      },
    });
    setVeilfetchSyncCallback(syncVeilfetchConfig);
    setFastfetchSyncCallback((ff) => {
      void syncFastfetchConfig(ff);
    });
    setFastfetchActions({
      detect: () => invoke<string | null>("detect_fastfetch"),
      install: () => invoke<string>("install_fastfetch"),
      preview: (engine) => {
        const p = getActivePane();
        if (p?.ptyId) {
          const cmd = engine === "fastfetch" ? "fastfetch\r" : "veilfetch\r";
          invoke("pty_write", { id: p.ptyId, data: cmd }).catch(console.error);
        }
      },
    });
    setThemeHandlers({
      list: () => THEME_ORDER,
      get: getCurrentTheme,
      set: (name) => applyThemeByName(name),
      getAccent: getCustomAccent,
      setAccent: (hex) => {
        setCustomAccent(hex);
        const cur = getTheme(getCurrentTheme());
        if (cur) {
          tabs.forEach((t) => {
            t.panes.forEach((p) => {
              p.term.options.theme = buildXtermTheme(cur);
            });
          });
        }
        notifyBackdropThemeChange();
        syncVeilfetchConfig(loadSettings().veilfetch);
        const cfg = loadVeilConfig();
        const nextAcc = hex ? hex.toLowerCase() : "none";
        if (cfg.accent !== nextAcc) saveVeilConfig({ ...cfg, accent: nextAcc });
      },
      getSwatches: (name) => {
        const t = getTheme(name);
        return t ? [t.bg, t.fg, t.accent, t.ping, t.down, t.up] : [];
      },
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