# PROGRESS.md — Veil (Windows 10/11 terminal emulator)

## 1. Project Overview

**Name:** Veil  
**Goal:** A fast, frameless, keyboard-driven, Linux-inspired tiling terminal for Windows 10 & 11. Desktop app built with Tauri 2 + Rust (`portable-pty`) hosting a plain TypeScript + DOM frontend driving `xterm.js`.  
**Project path:** `I:\Project\Windwos\Terminal`

**Stack (from `package.json`, `Cargo.toml`, `tauri.conf.json`):**
- **Frontend:** TypeScript ~6.0.3, Vite ^8.0.16, `@xterm/xterm` ^6.0.0, `@xterm/addon-fit` ^0.11.0, `@xterm/addon-webgl` ^0.19.0, `@tauri-apps/api` ^2, `@tauri-apps/plugin-opener` ^2. Plain DOM — no React/Vue.
- **Backend (Rust, edition 2024):** `tauri` 2, `tauri-build` 2, `tauri-plugin-opener` 2, `tauri-runtime` 2, `serde` / `serde_json`, `portable-pty` 0.9, `sysinfo` 0.33, `cpal` 0.15, `rustfft` 6.2.
- **Build status:** `npm run build` (`tsc && vite build`) passes (0 errors, 33 modules); `cargo check` and `cargo clippy` pass (0 warnings).

## 2. Feature Status

| Area | Status | Notes |
|---|---|---|
| Opaque frameless window | Code exists, builds | `tauri.conf.json`: `decorations: false`, `transparent: false`, `backgroundColor: "#1e1e2e"`, `shadow: false`. `lib.rs` calls `window::set_corners_round` (`DWMWCP_ROUND` ~8px) on setup; `main.ts` toggles `.window-flat` (`border-radius: 0`) when maximized/fullscreen. Not GUI-tested. |
| Ink backdrop | Code exists, builds | `backdrop.ts`: `#ink-backdrop` canvas over opaque `--bg` (`styles.css`), 4-blob aurora (`bg`, `accent`, `ping`) + `128x128` film grain, `devicePixelRatio` scaled, 30 fps cap, paused on blur/hidden/no-motion/`atmosphere === 0`, 300 ms theme cross-fade. Not GUI-tested. |
| PTY & xterm.js | Code exists, builds | `pty.rs` (`pty_spawn`, `pty_write`, `pty_resize`, `pty_kill`, `kill_all` on exit). `pane.ts` creates xterm (`allowTransparency: true`, `"rgba(0,0,0,0)"` background), `FitAddon`, clipboard `Ctrl+C`/`Ctrl+V`, cursor line glow, `OSC 133`/`OSC 7` hooks, 50 ms debounced `ResizeObserver` (disconnected on dispose). `main.ts` awaits `listen()` before `pty_spawn`. Not GUI-tested. |
| Window shortcuts & drag | Code exists, builds | `main.ts` (`Ctrl+Shift+Q/M/F`, `F11`, `Alt+left-drag` `win_start_drag`, `Alt+right-drag` `win_start_resize`, 8 edge/corner `.resize-handle`s). Not GUI-tested. |
| Themes | Code exists, builds | `themes.ts` + 6 JSON themes (`catppuccin`, `everforest`, `nord`, `tokyo-night`, `gruvbox`, `rose-pine`), `veil:theme` localStorage, `Ctrl+Shift+Y` cycle + settings dropdown, updates `setBackgroundColor` and backdrop cross-fade. Not GUI-tested. |
| Shell picker & detection | Code exists, builds | `shells.rs` (`async fn list_shells`: PowerShell, PowerShell 7, CMD, Git Bash, WSL UTF-16LE). `main.ts` `openShellPicker` (`Ctrl+Shift+S`). Not GUI-tested. |
| Tabs & tmux status bar | Code exists, builds | `tabs.ts` has zero imports (shortcut handler only); tab/pane state lives in `main.ts`. Tabs render in `statusbar.ts` (`#statusbar` bottom powerline bar with shell pill, clickable tabs, cwd, exit code/duration, clock). Not GUI-tested. |
| Tiling-WM split panes | Code exists, builds | `layout.ts` (`splitPane`, `closePane`, `getNeighbourPane`, `setActivePane`, `6px` gaps/dividers with `1px` line, `1px` active/dim pane borders); `styles.css` dims inactive panes to `68%`. Wired to `Ctrl+Shift+D/E/W` and `Ctrl+Alt+Arrows`. Not GUI-tested. |
| Search, palette, settings, help | Code exists, builds | `search.ts` (`Ctrl+Shift+H`, `Enter`/`Shift+Enter`, `Esc`/toggle), `palette.ts` (`Ctrl+Shift+P`), `settings.ts` (`Ctrl+,`: Theme, Atmosphere, Border thickness, Cursor style/blink, Motion, Reset), `help.ts` (`F1`). Not GUI-tested. |
| Built-in tools (`veilfetch`, `veilclock`, `veilwave`, `veiltop`) | Code exists, builds | `src/bin/veilfetch.rs` (`[[bin]]` sharing `sysinfo`, `%LOCALAPPDATA%\Veil\veilfetch.json`, real `logo.png` OSC `777;veil;logo;<cols>;<rows>` + `VEIL_TERM=1` check + `logo.ansi` fallback, `NO_COLOR` & narrow/pipe handling); `src/logo.ts` PNG crop/encode + `"art"` fallback; `pane.ts` xterm `registerMarker`/`registerDecoration` (capped at 8, disposed on clear/dispose). Shims in `src-tauri/resources/shims/` injected into `pty_spawn` `PATH` with `\\?\` stripped. Not GUI-tested. |
| Fastfetch integration | Code exists, builds | `fastfetch.rs` (`detect_fastfetch`, `install_fastfetch`, `write_fastfetch_config` to `%LOCALAPPDATA%\Veil\fastfetch.jsonc`). Settings UI + startup run per new tab. Not GUI-tested. |
| Bundle / installer | Configured | `tauri.conf.json` configures NSIS & MSI targets (`icons/` present, `resources/shims/**/*` bundled). Release installer not built. |

## 3. File Map

**Frontend (`src/`):**
- `src/main.ts` (1035 lines) — App entry, single owner of `tabs`/`activeTab`, PTY spawn/exit wiring, keyboard shortcuts, shell picker, drag/resize handles, flat-corner sync.
- `src/tabs.ts` (55 lines) — Pure tab shortcut matcher (`handleTabShortcut`, `setTabActions`). Zero imports (no circular dependency).
- `src/pane.ts` (233 lines) — Pane lifecycle (`createPane`, `openPane`, `disposePane`), clipboard `Ctrl+C`/`Ctrl+V`, cursor line glow, OSC 133/7 hooks, 50 ms debounced `ResizeObserver`.
- `src/layout.ts` (291 lines) — Binary split layout tree (`createLeafTab`, `renderTab`, `splitPane`, `closePane`, `setActivePane`, `getNeighbourPane`, `updatePaneBorders`).
- `src/statusbar.ts` (120 lines) — tmux/powerline bottom status bar (`#statusbar`).
- `src/backdrop.ts` (235 lines) — `#ink-backdrop` 30 fps canvas aurora + film grain with 300 ms theme cross-fade.
- `src/search.ts` (165 lines) — Zero-dependency scrollback search overlay (`Ctrl+Shift+H`).
- `src/settings.ts` — Settings panel (`Ctrl+,`, Look/Terminal/Tools/System info, `veil:settings` localStorage). Zero imports.
- `src/logo.ts` — Canvas image-to-ANSI converter (`colour` half-blocks, `ascii`, `mono`, bg removal, brightness/contrast/invert, DOM preview).
- `src/palette.ts` (248 lines) — Command palette (`Ctrl+Shift+P`).
- `src/help.ts` (173 lines) — Shortcut help overlay (`F1`). Zero imports.
- `src/themes.ts` (104 lines) — 6 themes (`src/themes/*.json`), `buildXtermTheme` (always `"rgba(0,0,0,0)"`), CSS variables, `veil:theme` persistence.
- `src/styles.css` (254 lines) — Bundled JetBrains Mono `@font-face`, `#app` opaque `--bg` & `8px` radius, `.pane` dimming, `#statusbar`, transparent `.xterm*` rules.

**Backend (`src-tauri/src/`):**
- `src-tauri/src/main.rs` (5 lines) — Windows subsystem entry, calls `veil_lib::run()`.
- `src-tauri/src/lib.rs` (41 lines) — Tauri builder, `invoke_handler`, `PtyState`, `set_corners_round` on setup, `kill_all` on exit.
- `src-tauri/src/pty.rs` (176 lines) — `pty_spawn`, `pty_write`, `pty_resize`, `pty_kill`, `pty-output-{id}` / `pty-exit-{id}` events.
- `src-tauri/src/shells.rs` (109 lines) — `async fn list_shells` (PowerShell, pwsh, CMD, Git Bash, WSL).
- `src-tauri/src/window.rs` (101 lines) — `win_close`, `win_minimize`, `win_toggle_maximize`, `win_fullscreen`, `win_start_drag`, `win_start_resize`, `set_corners_round`, `win_info`.

## 4. Architecture Notes

- **No circular imports:** `tabs.ts`, `settings.ts`, and `help.ts` have zero imports from other `src/` modules.
- **PTY listener ordering:** `spawnShellInPane` (`main.ts`) generates `id = crypto.randomUUID()`, `await`s `listen("pty-output-{id}")` and `listen("pty-exit-{id}")` via `Promise.all`, and then invokes `pty_spawn`.
- **Transparent xterm over opaque backdrop:** `buildXtermTheme` returns `background: "rgba(0,0,0,0)"` and `styles.css` keeps `.xterm*` `background-color: transparent !important` so `#ink-backdrop` (`z-index: 0`) shows behind terminal text over `#app`'s opaque `var(--bg)`.
