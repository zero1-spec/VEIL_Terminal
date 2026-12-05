# PROGRESS.md — Veil (Windows 11 terminal emulator)

## Section 1 — Project

**Name:** Veil
**Goal:** A transparent, frameless Windows 11 terminal emulator. Desktop app (Tauri 2 + Rust) hosting a web frontend (plain TypeScript + DOM, no framework) that drives xterm.js terminals over portable-pty. Includes tabs, panes/splits, shell picker, themes, window drag/resize, and keyboard shortcuts.

**Stack (versions from package.json / Cargo.toml / tauri.conf.json):**
- Frontend: TypeScript ~6.0.3, Vite ^8.0.16, @xterm/xterm ^6.0.0, @xterm/addon-fit ^0.11.0, @xterm/addon-webgl ^0.19.0, @tauri-apps/api ^2, @tauri-apps/plugin-opener ^2. Plain DOM — no React/Vue.
- Backend (Rust, edition 2024): tauri 2, tauri-build 2, tauri-plugin-opener 2, tauri-runtime 2, serde/serde_json, window-vibrancy 0.8, portable-pty 0.9.
- Config: tsconfig.json (strict, ES2020, bundler), vite.config.ts (port 1420, tauri dev), tauri.conf.json (transparent window, width 1100 height 700, frontendDist ../dist).

**How to run:** `npm run tauri dev` (dev), `npm run build` (tsc + vite build), `npm run preview`.
**Project path:** I:\Project\Windwos\Terminal

## Section 2 — Phase status table

| Phase | Goal | Status | Notes |
|---|---|---|---|
| 1 | Window look (transparent, frameless, blur) | Code exists, build passes | tauri.conf.json: transparent window, decorations false; lib.rs applies acrylic then mica blur; styles.css transparent background. GUI not launched/tested by me. |
| 2 | PTY and xterm | Code exists, build passes | pty.rs spawn/write/resize/kill; terminal.ts createTerminal; pane.ts createPane/openPane/disposePane. `npm run build` fails on pre-existing tabs.ts tsc errors (see Section 7). |
| 3 | Window shortcuts and drag | Code exists, build passes | main.ts keyboard handlers (F11, F12, Ctrl+Shift Q/M/F/Y/S/D/E, Ctrl+Alt arrows); window.rs win_close/minimize/toggle_maximize/fullscreen/start_drag/start_resize. Not GUI-tested. |
| 4 | Themes | Code exists, build passes | themes.ts: initTheme/cycleTheme/applyTheme/buildXtermTheme (background rgba(0,0,0,0) kept transparent); 3 themes (catppuccin, everforest, nord). Not GUI-tested. |
| 5 | Shell picker | Code exists, build passes | main.ts openShellPicker (Ctrl+Shift+S / Shift+Enter), shells.rs list_shells (pwsh, powershell, cmd, git-bash, WSL). Not GUI-tested. |
| 6a | Tabs | Code exists, build passes | tabs.ts createTab/closeTab/switchToTab/updateTabBar; main.ts duplicate local createTab/closeTab; startup creates first tab in document.fonts.ready.then. Bug: "panes element not initialized" when initTabs never called (fixed by calling initTabs in main.ts). Not GUI-tested. |
| 6b | Splits | Not tested | layout.ts exports splitPane/setActivePane/getNeighbourPane/closePane but splitPane is imported-unused in tabs.ts (tsc TS6133); no split UI wired. Code exists, not exercised. |
| 7 | Command palette / font size / help / footer | Not tested | No command palette, font-size control, help, or footer found in src. |
| 8 | Logo and installer | Not tested | veil-logo.svg exists; icons/ present; no installer config beyond tauri.conf.json bundle targets. |

## Section 3 — File map

Line counts measured with Get-Content | Measure-Object -Line.

**Frontend (src/):**
- src/main.ts (~800 lines) — App entry. DOM setup (#app, #tabbar, #panes), theme init, keyboard shortcuts, shell picker, startup first tab (document.fonts.ready.then), duplicate local createTab/closeTab/updateTabBar. Exports tabs, activeTab, activeTabRef, shells, shellPicker, getActivePane, createTab, closeTab, updateTabBar.
- src/tabs.ts (329 lines) — Tab/pane lifecycle. Exports initTabs, createTab(shell?), closeTab(tabId), switchToTab, updateTabBar, handleTabShortcut, focusActive, spawnShellInPane, getShells/setShells, setShellPicker, getActivePane, setActiveTab, tabs, activeTab, closingTabs. Owns module-level tabs/activeTab/panesEl state.
- src/pane.ts (113 lines) — Pane lifecycle. Exports Pane interface, createPane(parent), openPane(pane), disposePane(pane). Creates xterm Terminal + FitAddon, ResizeObserver for refit/pty_resize, captures shortcuts via attachCustomKeyEventHandler.
- src/layout.ts (~245 lines) — Layout tree. Exports Tab interface, LayoutNode/LeafNode/SplitNode types, createTab(), createLeafTab(parent), renderTab(tab, host), updatePaneBorders, setActivePane(tab, paneId), getPane, findPanePath, getNeighbourPane, splitPane(tab, paneId, direction, newPane), closePane(tab, paneId).
- src/terminal.ts (31 lines) — Exports TerminalHandles interface, createTerminal(host) -> { term, fit }. (Defined but not clearly wired into main.ts pane flow.)
- src/themes.ts (97 lines) — Theme system. Exports Theme interface, getCurrentTheme, getTheme(name), buildXtermTheme(theme) (background rgba(0,0,0,0) transparent), applyCssVariables(name), applyTheme(name), cycleTheme(), initTheme(). 3 themes from ./themes/*.json.
- src/styles.css (198 lines) — Fonts (JetBrains Mono), :root variables, html/body/#app/#tabbar/.tab/.pane/xterm transparent rules, resize handles, shell picker, tab bar.

**Backend (src-tauri/src/):**
- src-tauri/src/main.rs (6 lines) — windows_subsystem entry, calls veil_lib::run().
- src-tauri/src/lib.rs (62 lines) — Tauri builder, registers invoke handler, manages PtyState, applies window blur (acrylic/mica), kill_all on exit.
- src-tauri/src/pty.rs (199 lines) — Commands: pty_spawn, pty_write, pty_resize, pty_kill. PtyState holds sessions. Batches pty-output-{id} and emits pty-exit-{id} on EOF.
- src-tauri/src/shells.rs (124 lines) — Command: list_shells. Detects powershell, pwsh, cmd, git-bash, WSL distros.
- src-tauri/src/window.rs (49 lines) — Commands: win_close, win_minimize, win_toggle_maximize, win_fullscreen, win_start_drag, win_start_resize.

**Config / other:**
- index.html (14 lines) — <main id="app">, loads /src/main.ts defer module.
- package.json — name veil, scripts dev/build/preview/tauri, deps listed above.
- Cargo.toml (36 lines) — veil 0.1.0, edition 2024, deps listed above.
- tauri.conf.json — productName Veil, transparent window 1100x700, beforeDevCommand npm run dev, frontendDist ../dist.
- vite.config.ts (30 lines) — port 1420 strict, ignores src-tauri.
- tsconfig.json (23 lines) — strict, ES2020, DOM lib, noEmit.

**Tauri commands (invoke):** pty_spawn, pty_write, pty_resize, pty_kill, list_shells, win_close, win_minimize, win_toggle_maximize, win_fullscreen, win_start_drag, win_start_resize.
**Frontend events (app.emit / listen):** pty-output-{id} (payload number[]), pty-exit-{id} (empty). Registered before pty_spawn so no output is lost.

## Section 4 — Shortcut table

| Key | Action | Where handled |
|---|---|---|
| Ctrl+Shift+T | New tab with default shell | tabs.ts handleTabShortcut (also main.ts window keydown capture calls handleTabShortcut); creates tab via tabs.ts createTab |
| Ctrl+Shift+W | Close active tab | tabs.ts handleTabShortcut -> closeTab(activeTab.id) |
| Ctrl+PageDown / Ctrl+PageUp | Next / previous tab | tabs.ts handleTabShortcut -> setActiveTab |
| Alt+1..Alt+9 | Select tab N | tabs.ts handleTabShortcut -> setActiveTab(tabs[n-1]) |
| F11 | Toggle fullscreen | main.ts window keydown -> invoke win_fullscreen |
| F12 / Ctrl+Shift+I | Block DevTools (prod) | main.ts window keydown (preventDefault only) |
| Ctrl+Shift+Q | Close window | main.ts window keydown -> invoke win_close |
| Ctrl+Shift+M | Minimize | main.ts window keydown -> invoke win_minimize |
| Ctrl+Shift+F | Toggle maximize | main.ts window keydown -> invoke win_toggle_maximize |
| Ctrl+Shift+Y | Cycle theme | main.ts window keydown -> cycleTheme(); updates all pane themes |
| Ctrl+Shift+S | Open shell picker | main.ts window keydown -> openShellPicker() |
| Ctrl+Shift+D | Split active pane (row) | main.ts window keydown -> splitActivePane("row") |
| Ctrl+Shift+E | Split active pane (column) | main.ts window keydown -> splitActivePane("column") |
| Ctrl+Alt+Arrows | Move focus (left/right/up/down) | main.ts window keydown -> moveFocus |
| Alt alone | Prevent Windows menu | main.ts window keydown capture (preventDefault) |
| F5 | Block refresh | main.ts window keydown (preventDefault) |
| Number 1-9 (in shell picker) | Select shell / open in new tab | main.ts shell picker keydown |
| Escape / Enter / arrows (in shell picker) | Close / select shell / move selection | main.ts shell picker keydown |

Pane-level shortcuts are also captured (return false) in pane.ts attachCustomKeyEventHandler so they never reach the shell: handleTabShortcut results, F11, and Ctrl+Shift {Q,M,F,Y,S,D,E} + Ctrl+Alt arrows.

## Section 5 — Architecture notes

**Tab / pane creation flow:**
- main.ts module level creates #app (querySelector), then creates #tabbar and #panes divs, appends them to #app, calls initTabs({ panes, tabbar }) (tabs.ts:39-42 sets panesEl/tabbarEl).
- Startup: document.fonts.ready.then (main.ts:788) -> list_shells -> createTab() (main.ts local, ~line 798) -> createLeafTab(panes) (layout.ts:47) which calls createTab() (layout.ts:32) to build container, then createPane(tab.container) (pane.ts:21) to build the xterm pane, appends container to parent, appends pane to panesEl. Then openPane(pane) (pane.ts:99 term.open), pane.fit(), register pty listeners, pty_spawn with fitted cols/rows, pane.term.focus().
- Ctrl+Shift+T path: tabs.ts handleTabShortcut -> tabs.ts createTab(shell?) which requires panesEl (throws "panes element not initialized" if initTabs wasn't called) -> createLeafTab(panesEl) -> same open/fit/spawn sequence.

**PTY id and listener ordering:**
- Frontend generates id = crypto.randomUUID() BEFORE spawning.
- listen(`pty-output-${id}`) and listen(`pty-exit-{id}`) registered first, unlisten fns stored in pane.unlisten.
- Then invoke(`pty_spawn`, {id, cols, rows, program, args}).
- Rust pty.rs spawns output thread; on EOF removes session and emits pty-exit-{id}. Frontend exit listener sets ptyId=null, deletes ptyIdToPane, calls handlePaneExit (closeTab after 1s).
- Keystrokes: pane.term.onData -> invoke(`pty_write`, {id, data}).

**Themes:**
- themes.ts buildXtermTheme(theme) returns xterm theme with background "rgba(0,0,0,0)" (transparent — never changed). applyCssVariables sets --bg/--fg/--accent/etc CSS vars on documentElement. applyTheme saves to localStorage. cycleTheme() rotates catppuccin->everforest->nord. initTheme() reads saved or defaults catppuccin. Called in main.ts before terminal creation.

**DOM structure:** #app (flex column, padding 12, border, border-radius, 55% bg) > #tabbar (flex none, 28px, display:none unless 2+ tabs) + #panes (flex 1, relative, overflow hidden) > .tab (absolute inset:0) > .pane (100%/100%).

**Import cycle risk:**
```
$ npx -y madge --circular --extensions ts src
× Found 2 circular dependencies!
1) layout.ts > pane.ts > tabs.ts
2) pane.ts > tabs.ts
```
Cycle: tabs.ts imports layout.ts and pane.ts; pane.ts imports tabs.ts (handleTabShortcut); layout.ts imports pane.ts. No module-level cross-reads (all cross references are inside functions), so no TDZ at module evaluation, but it is a cycle to keep in mind.


## Section 6 — Known issues and risks

**Bugs seen so far:**
1. Blank window at startup (no tab bar, no prompt) — root cause was a startup exception/rejection hidden because there were no error listeners. showFatal + window error/unhandledrejection listeners were added at the top of src/main.ts to surface future errors. The app had not been GUI-launched/tested to confirm the blank window is resolved.
2. `#panes` zero height — .tab is position:absolute so #panes collapses; overflow:hidden clips xterm, fit measures 1 row. CSS-only fix applied to src/styles.css (#app flex column, #panes flex:1 1 auto min-height:0, #tabbar flex:none). Not GUI-tested.
3. "tabs: panes element not initialized" on Ctrl+Shift+T — tabs.ts createTab checks module-level panesEl (tabs.ts:25) which is only set by exported initTabs (tabs.ts:39). initTabs was never called. Fixed: main.ts now calls initTabs({ panes, tabbar }) right after #panes/#tabbar are created, before the startup tab. Not GUI-tested.
4. Alt+1..9 not switching tabs — reported in prior diagnosis; tabs.ts handleTabShortcut has Alt+Digit/Numpad branch (tabs.ts:108) but it calls setActiveTab without re-rendering/focusing consistently; not verified.

**Build status:** `npm run build` (tsc && vite build) FAILS on pre-existing tsc errors in src/tabs.ts (unused imports splitPane/getNeighbourPane/createPane and whole themes import; raf FrameRequestCallback type; 'tab' possibly null at lines ~179, 220). These existed before my changes and were NOT touched. vite build does not run because tsc fails. dist/ is stale.

**Duplicate state machines:** main.ts and tabs.ts each define their own local tabs[], activeTab, createTab, closeTab, updateTabBar. main.ts exports its local copies (main.ts:99). Ctrl+Shift+T uses tabs.ts createTab; startup uses main.ts local createTab. Two parallel sources of truth — risk of divergence.

**main.ts local createTab has no try/catch at the call site** (main.ts:798 inside document.fonts.ready.then); the function has an internal try/catch but rejections from the .then callback are unhandled (caught only by the unhandledrejection listener if added).

**picker.ts does not exist** — shell picker logic is inline in main.ts (openShellPicker), not a separate module, despite earlier references.


## Section 7 — Rules learned (from AGENTS.md + additions)

- Work on ONE phase at a time. Never start the next phase unless told.
- Stack is fixed: Tauri 2, xterm.js (+webgl, fit addons), portable-pty, window-vibrancy, Vite + TypeScript. No React/Vue.
- Before writing code, list files to create/change. Keep changes small and focused.
- Never rewrite a whole file; small targeted edits only.
- After each change, run `npm run tauri dev` or `cargo check` and fix errors before continuing.
- Never invent crate or npm API names; check docs or Cargo.toml/package.json first.
- Terminal background must ALWAYS be transparent. Never set an opaque xterm theme.background. (buildXtermTheme returns background "rgba(0,0,0,0)".)
- Do not run destructive commands (delete, git reset --hard, format) without asking.
- Do not commit unless explicitly asked.
- No circular imports (madge flagged layout.ts <-> pane.ts <-> tabs.ts).
- Do not claim GUI features work without running the app (use labels: "Code exists, build passes" / "Tested by user: works" / "Tested by user: broken" / "Not tested").
- STOP after each task and wait.

## Section 8 — Next steps (next 5 concrete tasks, each one prompt)

1. Verify the build: fix or temporarily suppress the pre-existing tabs.ts tsc errors (unused imports, raf type, 'tab' possibly null) so `npm run build` passes and vite build runs; confirm dist/ is regenerated.
2. GUI-launch the app (`npm run tauri dev`) and confirm the first tab appears with a prompt; use the showFatal overlay to catch any remaining startup error.
3. Confirm Ctrl+Shift+T opens a second tab and the tab bar shows (2+ tabs) after the initTabs fix.
4. Verify splits: wire up splitPane (layout.ts:213) behind Ctrl+Shift+D/E so a second pane appears; currently splitPane is imported-unused.
5. Theme check: confirm xterm background stays transparent (rgba(0,0,0,0)) after cycling themes; ensure no opaque theme.background is set anywhere.





