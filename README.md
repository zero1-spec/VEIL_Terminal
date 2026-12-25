# VEIL_Terminal — Product & Technical Reference

> **Repository:** <https://github.com/zero1-spec/VEIL_Terminal>  
> **Product Name:** Veil (`VEIL_Terminal`)  
> **Package Name:** `veil` · **Version:** `0.2.0` · **Tauri Identifier:** `com.veil.terminal` · **License:** MIT  
> **Purpose of this README:** Complete, code-verified A-to-Z reference for developers, contributors, and website builders (e.g., `veil-terminal-site`). Every command, shortcut, hex value, config key, storage key, and file path below reflects the current codebase directly.

---

## Table of Contents

1. [Product Overview & Positioning](#1-product-overview--positioning)
2. [Complete Features Breakdown](#2-complete-features-breakdown)
3. [All Built-in Tools (Controls & Shortcuts)](#3-all-built-in-tools-controls--shortcuts)
4. [Full Web-Shell Command Reference & Persistence](#4-full-web-shell-command-reference--persistence)
5. [All Built-in Themes (Exact Hex Colors)](#5-all-built-in-themes-exact-hex-colors)
6. [Configuration (`veil.conf`)](#6-configuration-veilconf)
7. [Complete Keyboard Shortcuts Table](#7-complete-keyboard-shortcuts-table)
8. [Architecture & Clean Folder Tree](#8-architecture--clean-folder-tree)
9. [Tauri 2 Desktop vs Web Preview Matrix](#9-tauri-2-desktop-vs-web-preview-matrix)
10. [Getting Started, Build & Deployment](#10-getting-started-build--deployment)
11. [Screenshots Manifest](#11-screenshots-manifest)

---

## 1. Product Overview & Positioning

**Tagline:** A fast, frameless, keyboard-driven tiling terminal emulator with split panes, tabs, a tmux-style status bar, six themes, Kitty-inspired developer tools, and a full interactive Web Preview.

**Positioning:** Veil brings a clean, keyboard-first tiling workflow and built-in visual tools (`veilfetch`, `veilcat`, `veildiff`, `veilmatrix`, `veilclock`, `veilwave`, `veiltop`) into a single lightweight app. Every action runs from the keyboard, terminal surfaces stay transparent over an animated aurora backdrop, and the entire UI runs both natively inside Tauri 2 and inside any modern browser via `src/core/tauri-bridge.ts`.

### Key Metadata

| Property | Value (verified from source) |
|---|---|
| Product / Title | `Veil` (`index.html`, `src-tauri/tauri.conf.json`) |
| Package / Version | `veil` `0.2.0` (`package.json`, `src-tauri/Cargo.toml`, `tauri.conf.json`) |
| Repository | `https://github.com/zero1-spec/VEIL_Terminal` |
| Bundle Identifier | `com.veil.terminal` (`src-tauri/tauri.conf.json`) |
| Default Window | `1100×700`, frameless (`decorations: false`), `transparent: false`, `shadow: false`, `backgroundColor: "#1e1e2e"` |
| License | MIT (`LICENSE`) · Bundled `JetBrains Mono` font under SIL OFL 1.1 (`src/assets/fonts/OFL.txt`) |

### Tech Stack

| Layer | Packages / Crates |
|---|---|
| Frontend | TypeScript `~6.0.3`, Vite `^8.0.16`, `@xterm/xterm` `^6.0.0`, `@xterm/addon-fit` `^0.11.0` (no React/Vue/Tailwind — pure DOM + CSS) |
| Tauri JS Bridge | `@tauri-apps/api` `^2`, `@tauri-apps/plugin-opener` `^2`, `@tauri-apps/cli` `^2` |
| Rust Backend (`edition = "2024"`) | `tauri` `2`, `tauri-runtime` `2`, `tauri-plugin-opener` `2`, `serde` `1`, `serde_json` `1`, `portable-pty` `0.9`, `sysinfo` `0.33`, `cpal` `0.15`, `rustfft` `6.2` |
| Companion Binary | `veilfetch` (`src-tauri/src/bin/veilfetch.rs`, bundled as sidecar `binaries/veilfetch`) |
| Automation | Optional Playwright capture script (`scripts/capture-screenshots.mjs`) |

### Target Platforms

- **Windows 11 (and Windows 10):** Current primary native Tauri 2 build target (`nsis` per-user `.exe` and `.msi` installers). Uses ConPTY via `portable-pty`, `dwmapi` rounded corners (`DwmSetWindowAttribute` attr `33` on Windows build `>= 22000`), and WASAPI loopback audio via `cpal`.
- **Linux / CachyOS / Hyprland readiness:** Frontend is prepared with Nerd Font fallbacks (`JetBrainsMono Nerd Font`, `MesloLGS Nerd Font`), ligature toggling (`font_ligatures`), Kitty-style `veil.conf` config with a `setVeilConfigStorageBridge()` hook designed for `~/.config/veil/veil.conf`, and `--veil-padding` / `--veil-opacity` / `--veil-ligatures` CSS variables. The Rust backend in `src-tauri/` still uses Windows-specific APIs and requires a Linux port (detailed in [Section 10](#linux-cachyos--hyprland--arch--ubuntu)).
- **Web Preview (Any Modern Browser):** Automatic fallback via `src/core/tauri-bridge.ts` whenever `__TAURI_INTERNALS__` and `__TAURI__` are absent. Provides an interactive sandbox shell, persistent virtual filesystem, Tab completion, and simulated audio/system monitors with zero native dependencies.

---

## 2. Complete Features Breakdown

### Tabs & Tiling Split Panes
- **Recursive binary split tree** (`src/core/layout.ts`): Split any pane horizontally (`row`, side-by-side) or vertically (`column`, stacked) with `ratio: 0.5` defaults.
- **Drag dividers:** `6px` pointer-captured hit area with centered `1px` line (`--dim`, highlights `--accent` on hover); enforces `80px` minimum pane size on both axes.
- **Active/inactive focus visuals:** Single-pane tabs have no border; split tabs draw `1px solid var(--accent)` on the active pane and `1px solid var(--dim)` on inactive panes (`border-radius: 6px`, `padding: 4px`). Inactive panes dim to `opacity: 0.68` (`transition: opacity 160ms ease`); active pane is `1`.
- **Layout presets** (via Command Palette `Ctrl+Shift+P`): `Layout: Single pane`, `Layout: Side-by-side split`, `Layout: Stacked split`, and `Reset layout`.
- **Tabs & bottom status bar** (`src/core/statusbar.ts`): Powerline-style `24px` bottom bar with inline SVG chevrons showing active shell badge (`λ <shell>`), clickable tab pills (`1:<shell>`, `2:<shell>`, …), current working directory (`OSC 7`), last exit code badge (`✓ 0` or `✗ <code>` from `OSC 133;D`), last command duration (`OSC 133;C` → `D`), and 24-hour clock refreshed every 30s (skipped when `document.hidden`).
- **Auto-refit & PTY resize:** Per-pane `ResizeObserver` with `50ms` debounce skips hidden `0×0` tabs and forwards `cols`/`rows` via `pty_resize`.
- **Tab shortcut deduplication** (`src/core/tabs.ts`): Zero-import module storing the last handled shortcut key on `window.__veilLastShortcut` so capture-phase `window` listeners and xterm's custom key handler never fire a shortcut twice (and ignores `keyup`/`keypress` execution).

### Themes, Live Preview & Custom Overrides
- **6 bundled JSON themes** (`src/themes/*.json`, loaded via `src/core/themes.ts`).
- **Live highlight-to-preview in Command Palette (`Ctrl+Shift+P`):** Hovering or arrowing onto any `Theme: <name>` row calls `onHighlight()` to preview the theme immediately across all panes, borders, status bar, and backdrop. Pressing `Esc`, clicking the backdrop, or executing a non-theme command invokes `onCancel()` and restores `paletteSavedTheme`. Selecting a theme commits it (`keepsPreview: true`).
- **Custom accent override:** Color picker + `Reset accent` button in Settings (`Ctrl+,`), or `accent #rrggbb` / `accent none` in `veil.conf`. Overrides `--accent` across CSS variables, xterm, backdrop blobs, and `veilfetch` config sync.
- **Window opacity slider:** `60%`–`100%` slider in Settings (`Ctrl+,`), persisted in both `veil:opacity` and `veil.conf` (`opacity`), driving `--veil-opacity` on `#app`.
- **Theme swatches:** Settings renders 6 color swatch dots (`[bg, fg, accent, ping, down, up]`) for the active theme.
- **Animated ink backdrop** (`src/core/backdrop.ts`): Full-window `<canvas id="ink-backdrop">` (`z-index: 0`) drawing a solid opaque `--bg` base, 4 slow low-contrast radial aurora blobs tinted with `--accent` and `--ping`, and a cached `128×128` film-grain pattern. Runs at max `30 fps`, DPR capped at `2`, smoothly fades theme changes over `300ms`, and pauses automatically when unfocused, hidden, `atmosphere === 0`, or `motion === false`.

### Typography, Nerd Fonts, Ligatures & Transparency CSS Variables
- **Bundled font** (`src/styles.css`): `JetBrains Mono` (`400`, `400 italic`, `700`, `700 italic` as local `.woff2`, `font-display: block`).
- **Default font stack** (`src/core/config.ts`): `"JetBrainsMono Nerd Font", "MesloLGS Nerd Font", "JetBrains Mono", "Cascadia Mono", Consolas, monospace`.
- **Ligatures:** Controlled by `font_ligatures` in `veil.conf`, applied to `.xterm-rows` via `font-variant-ligatures: var(--veil-ligatures, normal)`.
- **Transparent terminal surface invariant:** `buildXtermTheme()` always sets `background: "rgba(0,0,0,0)"`, `pane.ts` sets `allowTransparency: true`, and `styles.css` forces `background-color: transparent !important` on `.xterm`, `.xterm-viewport`, `.xterm-screen`, and `.xterm-rows`.
- **Layout & appearance CSS variables:**
  - `--veil-padding` (default `8px`, range `0–32px`) → `#app` padding
  - `--veil-opacity` (default `1`, range `0.6–1`) → `#app` opacity
  - `--veil-ligatures` (default `normal` or `none`) → `.xterm-rows`
  - `--border-w` (default `1px`, range `0–4px`) → `#app` border thickness
  - `--bg`, `--fg`, `--accent`, `--cursor`, `--selection`, `--dim`, `--down`, `--up`, `--ping`, `--ansi-0`…`--ansi-15` → updated at runtime from active theme
- **Translucent overlays:** Modal backdrops use `color-mix(in srgb, var(--bg) 45–60%, transparent)` and palette/shell-picker panels use `color-mix(in srgb, var(--bg) 88–90%, transparent)`. Note: CSS `backdrop-filter: blur(...)` is **not** currently set in `styles.css`; translucency is achieved via `color-mix` and `--veil-opacity`.
- **Cursor line glow:** Soft horizontal gradient highlight behind the active cursor row (`.cursor-line-glow`), fading out after `1500ms` of cursor inactivity.
- **Scrollback & clipboard:** `10,000` lines scrollback, `smoothScrollDuration: 80`, `scrollSensitivity: 1.2`, thin themed scrollbar, `Ctrl+C` smart copy-or-SIGINT, `Ctrl+Shift+C` copy, `Ctrl+V` / `Ctrl+Shift+V` paste, and right-click context menu blocked globally.
- **Window corners:** `border-radius: 8px` on `#app`; toggles `.window-flat` (`border-radius: 0`) automatically when maximized or fullscreen.

### Shell Integration & Custom Image Logo Pipeline
- **OSC 133:** `133;C` marks command start (duration timer), `133;D;<code>` records exit code and elapsed duration for the status bar.
- **OSC 7:** Decodes `file://` URI into current folder name for the status bar center segment.
- **OSC 777:** Internal Veil directives:
  - `veil;logo;<cols>;<rows>` — mounts a floating PNG `<img>` xterm decoration (up to 8 kept; cleared on `CSI 2J`/`3J` or `ESC c`)
  - `veil;theme;<name>` — switches live theme from the shell
  - `veil;config-sync` — reloads `veil.conf` and applies live to all panes and CSS vars
  - `veil;<tool>` — launches `veilclock`, `veilwave`, `veiltop`, `veilmatrix`, `veilcat`, `veildiff`, `stickers`, or `config-editor`
- **Custom image conversion** (`src/core/logo.ts`): Canvas pipeline supporting either **Real image (PNG)** (cover crop `cropX`/`cropY`, optional rounded corners `12%` radius, max `512px`) or **Text art** (`colour` half-block `▀`/`▄` truecolor, `ascii` luminance ramp ` .:-=+*#%@`, or `mono` accent tint; with corner-color background removal threshold `42`, brightness/contrast `-100..100`, invert, width `16–60` cols).

### Accessibility & Responsive Design
- **Dialog ARIA semantics:**
  - Command Palette (`src/ui/palette.ts`): `role="dialog"`, `aria-modal="true"`, `aria-label="Command palette"`
  - Settings (`src/ui/settings.ts`): `role="dialog"`, `aria-modal="true"`, `aria-label="Veil settings"` + labeled opacity/accent inputs
  - Help (`src/ui/help.ts`): `role="dialog"`, `aria-modal="true"`, `aria-label="Veil keyboard shortcuts"`
  - Shell Picker (`src/ui/shell-picker.ts`): `role="dialog"`, `aria-modal="true"`, `aria-label="Select shell"`
  - Sticker Gallery (`src/ui/stickers.ts`): `role="dialog"`, `aria-modal="true"`, `aria-label="Veilfetch sticker gallery"`, `aria-pressed` on sticker cards, labeled search/close buttons
  - `veil.conf` Editor (`src/ui/config-editor.ts`): `role="dialog"`, `aria-modal="true"`, `aria-label="Edit veil.conf"`, labeled textarea
  - Scrollback Search (`src/ui/search.ts`): `role="search"`, `aria-label="Scrollback search"`, `aria-label="Search query"`
- **Keyboard focus recovery:** Closing any modal or built-in tool overlay calls `focusActive()`, returning focus to either an active `.veil-tool-overlay` inside the pane or `pane.term.focus()`. Modal open guards prevent `F1`, `Ctrl+,`, and tab shortcuts from colliding across stacked dialogs.
- **Responsive / mobile (~375px) behavior:**
  - Modals size cleanly with `min(<max>, calc(100vw - 20..24px))` and `max-height: calc(100vh - 28..48px)` with vertical scroll.
  - `@media (max-width: 560px)`: Hides `.sb-center` (folder) and `.sb-dur` (duration) in the status bar; `.sb-left` scrolls horizontally; shrinks `veilclock` pixel glyphs (`10px` → `6px`, colon `6px` → `3px`); hides `.sticker-preview-ascii` and reduces `.sticker-dialog` padding (`16px` → `12px`).
  - `@media (max-width: 640px)`: Stacks `.vd-sbs-row` (side-by-side diff) and `.vd-edit-grid` (editable compare panes) into a single vertical column with a dashed bottom separator.
  - Tool footers scroll horizontally with hidden scrollbars so key hints never force horizontal page overflow.

### Security & Stability Details
- **DOM safety:** Renders untrusted/file text via `textContent` and creates SVGs safely via `document.createElementNS`; `veilcat` displays raw SVG text via raster-safe `data:image/svg+xml` inside `<img>` (never inline SVG DOM injection).
- **DevTools & reload guards:** Blocks `F5` everywhere; blocks `F12` and `Ctrl+Shift+I` in production builds (`import.meta.env.PROD`). Uses `import.meta.hot?.accept(() => location.reload())` in dev so Vite HMR never duplicates global window listeners.
- **Fatal error overlay:** `window` `error` and `unhandledrejection` handlers display a non-blank fatal banner instead of a white/black screen.

---

## 3. All Built-in Tools (Controls & Shortcuts)

All pane overlays (`veilcat`, `veildiff`, `veilmatrix`, `veilclock`, `veilwave`, `veiltop`) use `.veil-tool-overlay` (`position: absolute; inset: 0; z-index: 20`), let global `F1` (Help), `Ctrl+,` (Settings), and `Ctrl+Shift+P` (Palette) bubble through, clean up all timers/observers/listeners on close, and restore focus to the terminal pane.

### `veilfetch` + Original Sticker Gallery (`src/ui/stickers.ts`)

- **Commands:** `veilfetch`, `veilfetch --sticker` / `--stickers`, `stickers`, `fastfetch`, `neofetch`, `open veilfetch`, `open stickers`
- **What it shows:** Themed logo/sticker on the left + system info (`OS`, `Host`, `Kernel`, `Uptime`, `Shell`, `Theme`, `Sticker`, `Tools`, ANSI color `Palette`) on the right. Native desktop builds invoke the Rust `veilfetch` binary and sync settings (`logo`: `veil`/`windows`/`small`/`none`/`custom`, `position`: `left`/`top`, `modules`, `separator`, `keyStyle`: `string`/`icon`/`both`, `followTheme`).
- **Sticker Gallery controls:** Live preview card (SVG + ANSI art + metadata), search filter input, tag filter chips (`all`, `minimal`, `cyber`, `ascii`, `custom`), `Preview in terminal`, `Reset to default`, `Upload custom image / SVG`, `Remove custom`, click card to select, `Esc` or backdrop click to close.
- **Custom upload rules:** Accepts `PNG`, `JPEG`, `WebP`, `SVG`; max raw upload `4 MB`; compressed via canvas (`maxDim: 160px`, preferring `image/webp` at `0.85` quality with PNG fallback) and capped at `~250 KB` (`250 * 1024` chars) for `localStorage`. On desktop Tauri, also runs `convertImageToLogo()` (`ascii`, width `28`) and `convertImageToPng()` (`rounded: true`, width `28`).

#### All Built-in Stickers (100% Original Art)

| ID | Name | Tags | Description |
|---|---|---|---|
| `default` | Default Veil Logo | `minimal` | Built-in geometric V + Veil badge (fallback when reset) |
| `veil-eye` | Veil Eye | `minimal`, `cyber` | Original geometric eye emblem |
| `cyber-cat` | Cyber Cat | `cyber`, `ascii` | Visored terminal companion |
| `pixel-ghost` | Pixel Ghost | `cyber`, `ascii` | Retro arcade spirit in block art |
| `circuit-cube` | Circuit Cube | `cyber`, `minimal` | Isometric node cube |
| `rocket` | Rocket | `cyber`, `ascii` | Launchpad shuttle glyph |
| `terminal-skull` | Terminal Skull | `ascii`, `cyber` | Minimal hacker skull motif |
| `minimal-moon` | Minimal Moon | `minimal` | Quiet crescent and stars |
| `wave-crest` | Wave Crest | `minimal`, `ascii` | Flowing braille horizon crest |
| `custom` | *(user filename)* | `custom` | User-uploaded image/SVG persisted locally |

### `veilcat` (`src/tools/veilcat.ts`)

- **Command / alias:** `veilcat [sticker-id|path|data-url]` · `icat` · `open veilcat` · Palette: `veilcat (Image Viewer)`
- **Capabilities:** Displays built-in sticker SVGs (`240px` vector), `custom` uploaded sticker, `data:image/*` URLs, VFS files containing `<svg` (raster-safe `<img>` data URI) or `data:image/`, plus **Open file** button (`PNG`/`JPG`/`WebP`/`SVG`) and **drag-and-drop** onto the overlay. Shows filename, format, dimensions, scale mode/percent, and active background in header. Revokes `objectURL` cleanly on replace/exit.
- **Shortcuts:** `f` toggle `fit` / `actual size` · `+`/`=`/`Numpad+` zoom in (`+25%`, max `400%`) · `-`/`Numpad-` zoom out (`-25%`, min `25%`) · `0` reset zoom (`100%`, fit) · `b` cycle background (`transparent` → `dark` checkerboard → `light` checkerboard) · `q` / `Esc` quit.

### `veildiff` (`src/tools/veildiff.ts`)

- **Command / alias:** `veildiff [fileA fileB]` · `diff` · `open veildiff` · Palette: `veildiff (Diff Viewer)`
- **Capabilities:** Compares two VFS files using bounded LCS DP (falls back to paired line comparison when `n * m > 180,000` for responsiveness). Pairs adjacent `del` + `add` into `chg` rows for clean side-by-side alignment. Omit arguments to launch **editable dual-pane compare mode** (`Compare` button). Header displays mode, `active/total` change position, and `+added  -removed  ~changed` badge. Stacks vertically below `640px`.
- **Shortcuts:** `u` toggle unified vs side-by-side view · `n` next change · `N` (`Shift+N`) previous change · `e` toggle editable dual-pane mode (`Esc` inside textarea applies and exits edit mode) · `q` / `Esc` quit.

### `veilmatrix` (`src/tools/veilmatrix.ts`)

- **Command / alias:** `veilmatrix` · `matrix` · `open veilmatrix` · Palette: `veilmatrix (Digital Rain)`
- **Capabilities:** Full-pane `<canvas>` digital rain (`ResizeObserver`, DPR capped at `2`, adapts font size `12px` when width `< 420px` else `15px`). Respects `motion` setting and `document.hidden` (cancels `requestAnimationFrame` when hidden), observes theme CSS variable changes via `MutationObserver` and redraws even when paused.
- **Modes:** Color (`accent`, `green` `#4ade80`, `cyan` `#22d3ee`, `amber` `#fbbf24`, `rainbow` HSL) · Charset (`katakana`, `ascii`, `binary`, `hex`).
- **Shortcuts:** `c` cycle color mode · `m` cycle charset · `↑` / `↓` speed (`0.3x`–`2.5x`, step `0.1x`) · `←` / `→` density & trail length (`40%`–`160%`, step `10%`) · `b` toggle bold glowing head · `Space` pause/resume · `q` / `Esc` quit.

### `veilclock` (`src/tools/veilclock.ts`)

- **Command / alias:** `veilclock` · `peaclock` · `open veilclock` · Palette: `veilclock (Clock / Timer / Stopwatch)`
- **Capabilities:** 5×7 pixel-dot matrix glyphs rendered with cached DOM diffing (`lastGlyphText`), `100ms` update interval. Three modes: `clock` (local date/time), `timer` (countdown, default `5m`, range `1–99m`, shows `"Time's up!"`), `stopwatch` (`mm:ss` + `.tenths`).
- **Shortcuts:** `m` cycle mode (`clock` → `timer` → `stopwatch`) · `Space` start/pause (`timer`/`stopwatch`) · `r` reset (`timer` → `5m`, `stopwatch` → `0`) · `s` toggle seconds (`clock`) · `h` toggle 12h/24h (`clock`) · `↑` / `↓` adjust timer minutes while paused · `q` / `Esc` quit.

### `veilwave` (`src/tools/veilwave.ts`)

- **Command / alias:** `veilwave` · `cava` · `open veilwave` · Palette: `veilwave (Audio Visualizer)`
- **Capabilities:** `<canvas>` bar spectrum (`32`–`96` bars, step `8`, default `48`), `sensitivity` `0.4x`–`3.0x` (step `0.2x`, default `1.2x`), rounded bars with exponential smoothing (`0.32` when motion on, `1.0` when off), theme-aware `MutationObserver`, DPR capped at `2`, pauses `rAF` when `document.hidden`. Listens to `veilwave-bands` / `veilwave-error` events and invokes `audio_start` / `audio_stop` (live WASAPI loopback FFT on Windows desktop; simulated 96-band wave every `33ms` in Web Preview).
- **Shortcuts:** `↑` / `↓` sensitivity · `←` / `→` bar count (`32`–`96`) · `c` cycle color style (`gradient` → `accent` → `rainbow`) · `q` / `Esc` quit.

### `veiltop` (`src/tools/veiltop.ts`)

- **Command / alias:** `veiltop` · `htop` · `open veiltop` · Palette: `veiltop (System Monitor)`
- **Capabilities:** Polls `sysmon_snapshot` every `1000ms` (skipped while `document.hidden`). Displays per-core CPU bars (warning yellow `> 60%`, red `> 85%`), `MEM` and `SWP` meters, uptime, task count, and sortable table (`PID`, `USER`, `CPU%`, `MEM`, `NAME`, up to 120 rows). Supports click-to-select, live search filter, and confirmed process kill via `sysmon_kill`.
- **Shortcuts:** `↑` / `↓` select row · `/` open filter input (`Enter`/`Esc` leaves input; `Esc` clears filter) · `c` sort CPU · `m` sort MEM · `p` sort PID · `n` sort Name · `F9` / `k` prompt kill (`y`/`Enter` confirm, `n`/`Esc` cancel) · `q` / `Esc` quit.

---

## 4. Full Web-Shell Command Reference & Persistence

When running in a browser, `src/core/web-shell.ts` provides 4 selectable shell profiles (`WEB_SHELLS`): `powershell` (`PowerShell (Web)`), `pwsh` (`PowerShell 7 (Web)`), `cmd` (`Command Prompt (Web)`), and `git-bash` (`Git Bash (Web)` — POSIX prompt format).

### Built-in Commands

| Command | Aliases | Flags / Syntax | Behavior |
|---|---|---|---|
| `help` | — | `help [cmd]` | Lists command groups or prints `MAN_PAGES[cmd]` |
| `man` | — | `man <cmd>` | Prints manual entry for any command in `MAN_PAGES` |
| `clear` | `cls` | `clear` / `Ctrl+L` | Clears screen and scrollback (`\x1b[2J\x1b[H`) |
| `ls` | `dir` | `ls [path]` | Lists directory entries (dirs first in blue with `/`, sorted alphabetically) |
| `cd` | — | `cd [path]` | Changes cwd (`~`, `/`, `.`, `..`, relative paths supported); persists cwd |
| `pwd` | — | `pwd` | Prints POSIX path for `git-bash`, Windows path (`C:\Users\veil\...`) for others |
| `cat` | `type` | `cat <file>` | Prints contents of a VFS file |
| `mkdir` | — | `mkdir <dir>` | Creates directory in VFS and persists |
| `touch` | — | `touch <file>` | Creates empty file (or appends empty line / validates not a dir) |
| `write` | — | `write <file> <text>` | Overwrites VFS file with `<text>` |
| `rm` | — | `rm <path>` | Deletes file or directory from VFS (resets cwd to `~` if current dir removed) |
| `echo` | — | `echo <text> [> file \| >> file]` | Prints text, or writes (`>`) / appends (`>>`) to a VFS file (strips outer quotes on redirect) |
| `reset-fs` | — | `reset-fs` | Restores default VFS (`README.md`, `DESIGN.md`, `PROGRESS.md`, `docs/`, `src/`, `src-tauri/`) and resets cwd to `~` |
| `date` | — | `date` | Prints `new Date().toString()` |
| `whoami` | — | `whoami` | Prints `veil-web\user` |
| `hostname` | — | `hostname` | Prints `veil-browser` |
| `uname` | — | `uname [-a]` | Prints `VeilOS` (with `-a`: `VeilOS veil-browser 0.2.0 xterm.js-6.0 WebPreview x86_64 BrowserSandbox`) |
| `ver` | — | `ver` | Prints `Veil v0.2.0 (Web Preview — xterm.js 6.0)` |
| `history` | — | `history [-c]` | Shows numbered command history (max `200` entries); `-c` clears history |
| `theme` | — | `theme [name\|next]` | Displays active theme or switches via `OSC 777;veil;theme;<name>` |
| `config` | — | `config <show\|get\|set\|reset\|export\|edit>` | Reads, updates (with live `OSC 777;veil;config-sync`), resets, downloads, or opens editor modal |
| `open` | — | `open <target>` | Opens `veilclock`, `veilwave`, `veiltop`, `veilmatrix`, `veilcat`, `veildiff`, `stickers`, or `veilfetch` |
| `veilfetch` | `fastfetch`, `neofetch` | `veilfetch [--sticker\|--stickers]` | Prints themed ANSI summary or opens Sticker Gallery |
| `stickers` | — | `stickers` | Opens Sticker Gallery modal |
| `veilcat` | `icat` | `veilcat [sticker-id\|path\|data-url]` | Opens crisp image/sticker viewer |
| `veildiff` | `diff` | `veildiff [fileA fileB]` | Opens diff viewer (editable mode when no args) |
| `veilclock` | `peaclock` | `veilclock` | Opens clock/timer/stopwatch overlay |
| `veilwave` | `cava` | `veilwave` | Opens audio visualizer overlay |
| `veiltop` | `htop` | `veiltop` | Opens process monitor overlay |
| `veilmatrix` | `matrix` | `veilmatrix` | Opens digital rain overlay |
| `exit` | — | `exit` | Emits `OSC 133;D;0` and closes session/pane |

### Line Editing Keys (Web Shell)
`Tab` (complete) · `↑` / `↓` (history) · `←` / `→` (cursor) · `Home` / `End` (line bounds) · `Backspace` (delete char) · `Ctrl+C` (cancel current line) · `Ctrl+L` (clear screen & redraw line) · `Ctrl+U` (delete before cursor).

### Tab Autocomplete Rules
- **First token:** Completes from all `KNOWN_COMMANDS` (adds trailing space on unique match).
- **`theme`:** Completes `catppuccin`, `everforest`, `nord`, `tokyo-night`, `gruvbox`, `rose-pine`, `next`.
- **`man` / `help`:** Completes keys from `MAN_PAGES`.
- **`open`:** Completes `OPEN_TARGETS` (`veilclock`, `veilwave`, `veiltop`, `veilmatrix`, `veilcat`, `veildiff`, `stickers`, `veilfetch`).
- **`veilfetch -...`:** Completes `--sticker`.
- **`config`:** 1st arg completes `show`, `get`, `set`, `reset`, `export`, `edit`; 2nd arg after `get`/`set` completes `CONFIG_KEYS`.
- **`veilcat` / `icat`:** Completes `default`, `custom`, and all preset sticker IDs when token has no `/` or `\`; otherwise falls through to VFS path completion.
- **VFS paths:** Completes directories (appending `/`) and files relative to cwd or path prefix (`cd` filters to directories only). Longest common prefix is inserted automatically; ambiguous matches print candidates and redraw the prompt.

### `localStorage` Persistence Keys & Rollback Behavior

| Key | Owner | Contents | Error / Quota / Validation Behavior |
|---|---|---|---|
| `veil:conf` | `src/core/config.ts` | Serialized `veil.conf` text | Seeds from legacy keys on first run; validates every key/range on parse; `saveVeilConfig()` returns `false` on error (warns in shell) |
| `veil:theme` | `src/core/themes.ts` | Active theme name | Falls back to `catppuccin` if unknown; silently ignores storage write errors |
| `veil:customAccent` | `src/core/themes.ts` | `#rrggbb` custom accent override | Validated with `/^#[0-9a-f]{6}$/i`; removed when reset to `none` |
| `veil:opacity` | `src/ui/settings.ts` | Window opacity (`60`–`100`) | Clamped to `60–100`, synced with `veil.conf` via `setOpacityCallback` |
| `veil:fontSize` | `src/main.ts` | Terminal font size (`8`–`32`) | Clamped to `8–32`, synced with `veil.conf` |
| `veil:shell` | `src/main.ts` | Preferred default shell ID | Used when creating new tabs if shell exists |
| `veil:settings` | `src/ui/settings.ts` | JSON (`borderWidth`, `atmosphere`, `motion`, `cursorStyle`, `cursorBlink`, `linuxAliases`, `fetchEngine`, `runAtStartup`, `veilfetch`, `fastfetch`) | Deep-validated and clamped field-by-field; falls back to `DEFAULTS` on malformed JSON |
| `veil:webVfs` | `src/core/web-shell.ts` | Serialized virtual filesystem tree | Validates root is `dir` with non-array `children` object; **rolls back in-memory mutation** (`write`, `mkdir`, `rm`, `reset-fs`) if `setItem` throws quota error and prints red error message |
| `veil:webHistory` | `src/core/web-shell.ts` | String array (max `200`) | Filters to strings; truncated to `MAX_HISTORY` |
| `veil:webCwd` | `src/core/web-shell.ts` | Array of path segments | Validates target still exists and is a `dir`, else resets to `[]` (`~`) |
| `veil:stickerId` | `src/ui/stickers.ts` | Selected sticker ID | Validates against `default`, `custom`, or `STICKER_PRESETS` |
| `veil:stickerCustomDataUrl` | `src/ui/stickers.ts` | Compressed `data:image/*` string | Enforces `<= 250 * 1024` char limit; returns warning without overwriting if exceeded |
| `veil:stickerCustomAnsi` | `src/ui/stickers.ts` | Optional ANSI art lines | Stored only if `<= 250 * 1024` chars, otherwise removed |
| `veil:stickerCustomName` | `src/ui/stickers.ts` | Custom sticker filename | Truncated to 60 characters |
| `veil:veilfetchConfig` | `src/core/tauri-bridge.ts` | JSON stub mirrored from desktop IPC | Safe write wrapper ignores quota errors |
| `veil:fastfetchConfig` | `src/core/tauri-bridge.ts` | JSON stub mirrored from desktop IPC | Safe write wrapper ignores quota errors |

---

## 5. All Built-in Themes (Exact Hex Colors)

Defined in `src/themes/*.json` and ordered by `THEME_ORDER` in `src/core/themes.ts`:

| Name | `bg` | `fg` | `accent` | `ping` | `cursor` | `selection` | `dim` | `down` |
|---|---|---|---|---|---|---|---|---|
| `catppuccin` *(default)* | `#1e1e2e` | `#cdd6f4` | `#b4befe` | `#b4befe` | `#f5e0dc` | `#45475a` | `#6c7086` | `#45475a` |
| `everforest` | `#2d353b` | `#d3c6aa` | `#83c092` | `#83c092` | `#d3c6aa` | `#475258` | `#859289` | `#475258` |
| `nord` | `#2e3440` | `#d8dee9` | `#88c0d0` | `#88c0d0` | `#d8dee9` | `#434c5e` | `#4c566a` | `#434c5e` |
| `tokyo-night` | `#1a1b26` | `#c0caf5` | `#7aa2f7` | `#bb9af7` | `#c0caf5` | `#283457` | `#565f89` | `#414868` |
| `gruvbox` | `#1d2021` | `#ebdbb2` | `#fe8019` | `#fabd2f` | `#ebdbb2` | `#3c3836` | `#928374` | `#504945` |
| `rose-pine` | `#191724` | `#e0def4` | `#ebbcba` | `#c4a7e7` | `#524f67` | `#26233a` | `#6e6a86` | `#403d52` |

Each JSON file also supplies `up` (matches `fg`) and a full 16-entry `ansi` palette (`--ansi-0`…`--ansi-15`).

---

## 6. Configuration (`veil.conf`)

Managed by `src/core/config.ts` and editable via `src/ui/config-editor.ts` (modal) or the `config` shell command. Accepts both `key value` (Kitty style) and `key = value`; ignores blank lines and `#` comments.

### Supported Keys

| Key | Type | Default | Validation Rule |
|---|---|---|---|
| `font_size` | integer | `14` | Finite number, rounded & clamped to `8`–`32` |
| `font_family` | string | `"JetBrainsMono Nerd Font", "MesloLGS Nerd Font", "JetBrains Mono", "Cascadia Mono", Consolas, monospace` | Non-empty trimmed string |
| `font_ligatures` | boolean | `true` | `true`/`false`, `yes`/`no`, `on`/`off`, `1`/`0` (case-insensitive) |
| `opacity` | integer | `100` | Finite number, rounded & clamped to `60`–`100` |
| `padding` | integer | `8` | Finite number, rounded & clamped to `0`–`32` (px) |
| `theme` | enum | `catppuccin` | One of: `catppuccin`, `everforest`, `nord`, `tokyo-night`, `gruvbox`, `rose-pine` |
| `accent` | color | `none` | `#rrggbb` hex string, or `none` / `default` / empty |
| `cursor_style` | enum | `block` | `block`, `bar`, or `underline` |
| `cursor_blink` | boolean | `true` | `true`/`false`, `yes`/`no`, `on`/`off`, `1`/`0` (case-insensitive) |

> **Important:** The exact key name for ligatures is `font_ligatures` (not `ligatures`). Unknown keys or malformed lines return line-numbered validation errors without applying partial changes.

### Sample `veil.conf`

```ini
# Veil terminal configuration (Kitty-style key-value format)
# Desktop Linux path (future): ~/.config/veil/veil.conf

font_size 14
font_family "JetBrainsMono Nerd Font", "MesloLGS Nerd Font", "JetBrains Mono", "Cascadia Mono", Consolas, monospace
font_ligatures true

# Window appearance (Wayland / Hyprland & browser ready)
opacity 100
padding 8
theme catppuccin
accent none

# Cursor
cursor_style block
cursor_blink true
```

### `config` Subcommands

- `config show` — Prints the serialized `veil.conf`.
- `config get <key>` — Prints the current value of `<key>`.
- `config set <key> <value>` — Validates, saves, and broadcasts `OSC 777;veil;config-sync` for live apply across all panes and CSS vars.
- `config reset` — Restores `DEFAULT_VEIL_CONFIG` and applies live.
- `config export` — Triggers browser file download of `veil.conf`.
- `config edit` — Opens the in-app `veil.conf` editor modal (`Ctrl+Enter` applies & saves live; includes **Import veil.conf**, **Export veil.conf**, and **Reset defaults**).

### Native Bridge Hook (Linux / Desktop Ready)
`src/core/config.ts` exports `setVeilConfigStorageBridge({ read?, write? })` so a future Tauri Linux backend can persist directly to `~/.config/veil/veil.conf`.

---

## 7. Complete Keyboard Shortcuts Table

### Global, Window & Terminal

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+Q` | Close window *(desktop)* |
| `Ctrl+Shift+M` | Minimize window *(desktop)* |
| `Ctrl+Shift+F` | Toggle maximize *(desktop)* |
| `F11` | Toggle fullscreen (native on desktop; browser Fullscreen API in web preview) |
| `Alt + left-drag` | Drag frameless window *(desktop)* |
| `Alt + right-drag` | Resize window from `south-east` corner *(desktop; invisible 6px edge/corner handles also exist)* |
| `Ctrl+=` / `Ctrl+NumpadAdd` | Increase font size (+1, max 32, synced to `veil.conf`) |
| `Ctrl+-` / `Ctrl+NumpadSubtract` | Decrease font size (-1, min 8, synced to `veil.conf`) |
| `Ctrl+0` / `Ctrl+Numpad0` | Reset font size to `14` |
| `Ctrl+C` | Copy active selection (clears selection); sends `SIGINT` when nothing is selected |
| `Ctrl+Shift+C` | Copy active selection (keeps selection) |
| `Ctrl+V` / `Ctrl+Shift+V` | Paste from clipboard |
| `Ctrl+Shift+Y` | Cycle to next theme |

### Tabs & Split Panes

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+T` | New tab |
| `Ctrl+Shift+W` | Close active pane (closes tab if last pane; closes window if last tab on desktop) |
| `Ctrl+PageDown` / `Ctrl+PageUp` | Next / previous tab |
| `Alt+1` – `Alt+9` | Jump to tab `1`–`9` (supports numpad) |
| `Ctrl+Shift+D` | Split active pane right (`row`) |
| `Ctrl+Shift+E` | Split active pane down (`column`) |
| `Ctrl+Alt+ArrowLeft/Right/Up/Down` | Move focus to neighboring pane along axis |
| Drag divider | Resize split ratio live (`min 80px` per side) |

### Overlays & Dialogs

| Shortcut | Action |
|---|---|
| `F1` | Toggle shortcut help overlay (`Esc` / `F1` / backdrop click closes) |
| `Ctrl+Shift+P` | Toggle Command Palette (`↑`/`↓` highlight + live theme preview, `Enter` run, `Esc` cancel & revert) |
| `Ctrl+Shift+S` | Open Shell Picker (`↑`/`↓` select, `Enter` new tab, `Shift+Enter` replace active pane, `1–9` quick pick, `Esc` close) |
| `Ctrl+Shift+H` | Toggle scrollback search (`Enter` next match, `Shift+Enter` prev match, `Esc` / `Ctrl+Shift+H` close) |
| `Ctrl+,` | Toggle Settings modal (`Esc` / `Ctrl+,` / backdrop click closes) |
| `Ctrl+Enter` *(inside `veil.conf` editor)* | Validate, apply live, and save `veil.conf` |
| `Esc` *(inside Sticker Gallery / `veil.conf` editor)* | Close modal and restore focus to active pane |

### Command Palette Entries (`Ctrl+Shift+P`)
`New tab`, `New tab: <shell>` (dynamic per shell), `Close pane or tab`, `Next tab`, `Previous tab`, `Split right`, `Split down`, `Layout: Single pane`, `Layout: Side-by-side split`, `Layout: Stacked split`, `Reset layout`, `Change shell...`, `Next theme`, `Theme: <name>` (all 6 with live preview), `Increase/Decrease/Reset font size`, `Toggle maximize`, `Toggle fullscreen`, `Minimize`, `Quit Veil`, `veilfetch (System Info)`, `Veilfetch: Sticker Gallery`, `veilclock`, `veilwave`, `veiltop`, `veilmatrix`, `veilcat (Image Viewer)`, `veildiff (Diff Viewer)`, `Edit veil.conf`, `Export veil.conf`, `Search scrollback`, `Show help`, `Open settings`.

### Tool-Specific Shortcuts

| Tool | Shortcuts |
|---|---|
| `veilcat` (`icat`) | `f` fit/actual · `+`/`=`/`-` zoom · `0` reset · `b` background · `q`/`Esc` quit |
| `veildiff` (`diff`) | `u` unified/split · `n`/`N` next/prev change · `e` edit mode · `q`/`Esc` quit |
| `veilmatrix` | `c` color · `m` charset · `↑`/`↓` speed · `←`/`→` density/trail · `b` bold glow · `Space` pause · `q`/`Esc` quit |
| `veilclock` | `m` mode · `Space` start/pause · `r` reset · `s` seconds · `h` 12/24h · `↑`/`↓` timer min · `q`/`Esc` quit |
| `veilwave` | `↑`/`↓` sensitivity · `←`/`→` bar count (32–96) · `c` color style · `q`/`Esc` quit |
| `veiltop` | `↑`/`↓` select · `/` filter · `c`/`m`/`p`/`n` sort · `F9`/`k` kill (`y`/`Enter` confirm, `n`/`Esc` cancel) · `q`/`Esc` quit |

---

## 8. Architecture & Clean Folder Tree

**Import discipline:** `src/core/tabs.ts`, `src/ui/config-editor.ts`, `src/ui/help.ts`, `src/ui/palette.ts`, `src/ui/settings.ts`, `src/ui/shell-picker.ts`, and `src/ui/stickers.ts` have **zero imports from other `src/` modules**, preventing circular dependencies.

```text
VEIL_Terminal/
├─ index.html                  # Entry HTML (<title>Veil</title>, meta/OG tags, <main id="app">)
├─ package.json                # npm scripts & deps (veil v0.2.0)
├─ scripts/
│  └─ capture-screenshots.mjs  # Reusable Playwright high-DPI screenshot generator
├─ docs/
│  ├─ screenshot.png           # Legacy desktop screenshot
│  ├─ tilt-veil.png            # Legacy split-pane screenshot
│  ├─ tools-combo.png, veilclock.png, veiltop.png, veilwave.png
│  └─ screenshots/             # Target dir for scripts/capture-screenshots.mjs (7 PNGs)
├─ src/
│  ├─ main.ts                  # Orchestrator: tabs, panes, shortcuts, layout presets, palette, veil.conf sync
│  ├─ styles.css               # Bundled @font-face, CSS vars, transparent xterm rules, responsive tool/modal CSS
│  ├─ vite-env.d.ts            # Vite client types
│  ├─ core/
│  │  ├─ backdrop.ts           # 30 fps canvas aurora + 128px grain pattern, focus/hidden pause
│  │  ├─ config.ts             # Kitty-style veil.conf parser/validator/serializer + storage bridge hook
│  │  ├─ layout.ts             # Recursive binary split layout tree, drag dividers, focus traversal
│  │  ├─ logo.ts               # Canvas PNG crop/encode & half-block/ASCII/mono ANSI converter
│  │  ├─ pane.ts               # xterm.js lifecycle, OSC 133/7/777, cursor glow, clipboard, 50ms ResizeObserver
│  │  ├─ statusbar.ts          # Powerline bottom status bar (shell, tabs, folder, exit, duration, clock)
│  │  ├─ tabs.ts               # Zero-import tab shortcut handler with dedup guard
│  │  ├─ tauri-bridge.ts       # Detects __TAURI_INTERNALS__/__TAURI__, routes IPC to native or web modules
│  │  ├─ themes.ts             # 6 JSON theme registry, custom accent override, shared hexToRgb, transparent xterm theme
│  │  ├─ web-shell.ts          # Browser shell, VFS, Tab autocomplete, localStorage persistence, OSC emitters
│  │  └─ web-sim.ts            # Simulated 96-band veilwave audio & 8-core veiltop telemetry
│  ├─ ui/
│  │  ├─ config-editor.ts      # Zero-import accessible veil.conf modal editor (Ctrl+Enter apply)
│  │  ├─ help.ts               # Zero-import accessible F1 shortcut help dialog
│  │  ├─ palette.ts            # Zero-import fuzzy command palette with live highlight preview & revert
│  │  ├─ search.ts             # Debounced (60ms) xterm scrollback search overlay
│  │  ├─ settings.ts           # Zero-import settings modal (Look, opacity, veil.conf, Terminal, Tools, fetch engines)
│  │  ├─ shell-picker.ts       # Zero-import standalone shell picker modal
│  │  └─ stickers.ts           # Zero-import original Sticker Gallery + SVG renderer (createStickerSvgElement)
│  ├─ tools/
│  │  ├─ veilcat.ts            # Image/sticker viewer (icat) with upload, drag-and-drop, zoom & checkerboards
│  │  ├─ veilclock.ts          # Pixel-glyph clock, timer & stopwatch
│  │  ├─ veildiff.ts           # Bounded-LCS side-by-side & unified diff viewer + editable mode
│  │  ├─ veilmatrix.ts         # Digital rain canvas overlay (visibility & paused theme aware)
│  │  ├─ veiltop.ts            # System & process monitor overlay (sort, filter, confirm kill)
│  │  └─ veilwave.ts           # 32–96 bar audio spectrum visualizer canvas overlay
│  ├─ themes/
│  │  ├─ catppuccin.json
│  │  ├─ everforest.json
│  │  ├─ gruvbox.json
│  │  ├─ nord.json
│  │  ├─ rose-pine.json
│  │  └─ tokyo-night.json
│  └─ assets/fonts/            # JetBrainsMono-{Regular,Italic,Bold,BoldItalic}.woff2 + OFL.txt
└─ src-tauri/
   ├─ Cargo.toml               # veil v0.2.0, Rust edition 2024, release LTO/opt-level=3/strip
   ├─ tauri.conf.json          # Window config, nsis/msi targets, externalBin binaries/veilfetch
   ├─ build.rs                 # tauri-build script
   ├─ capabilities/            # Tauri v2 capability JSON
   ├─ icons/                   # App icons (32, 64, 128, 128@2x, ico, icns, Store/Square/Android sets)
   ├─ resources/shims/         # Shell integration shims
   └─ src/
      ├─ main.rs               # Entry calling veil_lib::run()
      ├─ lib.rs                # Registers 27 invoke commands, Windows rounded corners setup, exit cleanup
      ├─ pty.rs                # portable-pty spawn/write/resize/kill + batched output events
      ├─ shells.rs             # Windows shell discovery (PowerShell, pwsh, CMD, Git Bash, WSL)
      ├─ sysmon.rs             # sysinfo snapshot & kill commands
      ├─ audio.rs              # cpal + rustfft 2048-pt FFT → 96 bands @ max 30 fps
      ├─ fastfetch.rs          # fastfetch detection, winget install, managed config & logo storage
      ├─ window.rs             # Window controls + Windows DwmSetWindowAttribute rounded corners
      └─ bin/veilfetch.rs      # Companion veilfetch CLI binary
```

### Registered Tauri IPC Commands (`src-tauri/src/lib.rs`)
- **PTY:** `pty_spawn`, `pty_write`, `pty_resize`, `pty_kill`
- **Shells:** `list_shells`
- **Window:** `win_close`, `win_minimize`, `win_toggle_maximize`, `win_fullscreen`, `win_start_drag`, `win_start_resize`, `win_info`
- **Audio:** `audio_start`, `audio_stop`
- **Sysmon:** `sysmon_snapshot`, `sysmon_kill`
- **Fetch / Logos:** `detect_fastfetch`, `install_fastfetch`, `write_fastfetch_config`, `write_veilfetch_config`, `save_custom_logo`, `clear_custom_logo`, `get_custom_logo_path`, `save_custom_logo_png`, `load_custom_logo_png`, `clear_custom_logo_png`, `has_custom_logo_png`

---

## 9. Tauri 2 Desktop vs Web Preview Matrix

| Capability | Desktop (Tauri 2 — Windows) | Web Preview (Browser) |
|---|---|---|
| Environment detection | `__TAURI_INTERNALS__` or `__TAURI__` present | Absent → routed in `src/core/tauri-bridge.ts` |
| Shells & PTY | Real ConPTY (`powershell`, `pwsh`, `cmd`, Git Bash, WSL distros) via `portable-pty` | In-memory `WebShellManager` (`powershell`, `pwsh`, `cmd`, `git-bash` profiles) |
| Filesystem & history | Real OS filesystem & shell history | `localStorage`-backed VFS, `cwd`, and history (200 max, `reset-fs` restores default) |
| `veiltop` (`htop`) | Real OS CPU/MEM/SWP/processes via `sysinfo` + `sysmon_kill` | Simulated 8-core oscillating CPU/16 GB RAM/12 processes (`web-sim.ts`) |
| `veilwave` (`cava`) | Live WASAPI loopback FFT (`cpal` + `rustfft`, 2048 FFT → 96 bands) | Simulated 96-band animated spectrum (`33ms` interval) |
| `veilfetch` / `fastfetch` | Native `veilfetch` sidecar binary + `winget` fastfetch detection/install + file-based custom PNG/ANSI logos | Themed ANSI renderer + `localStorage` config stubs + in-memory logo preview |
| `veilcat` (`icat`) | Full overlay viewer (built-in stickers, uploads, drag-and-drop) | Full overlay viewer (built-in stickers, VFS SVGs/data URLs, uploads, drag-and-drop) |
| `veildiff` (`diff`) | Full side-by-side/unified diff viewer | Full viewer comparing VFS files or editable dual panes |
| `veilclock`, `veilmatrix`, Sticker Gallery | Full native support | Full support |
| `veil.conf` | Full editor/import/export (`setVeilConfigStorageBridge()` hook ready for file I/O) | Full editor/import/export persisted in `localStorage` (`veil:conf`) |
| Window controls | Native frameless close/minimize/maximize/fullscreen/drag/resize + DWM rounded corners (Win 11) | Safe no-ops; `F11` uses browser Fullscreen API |
| Tabs, splits, themes, palette, search, settings, help | Full support | Full support |

---

## 10. Getting Started, Build & Deployment

### Web Preview & Quality Checks

```bash
npm install
npm run dev          # Vite dev server on http://0.0.0.0:3000
npm run typecheck    # TypeScript validation (tsc --noEmit)
npm run lint         # Alias for tsc --noEmit
npm run build        # Type-check + production Vite bundle into dist/
npm run preview      # Serve dist/ locally
```

### Generating Feature Screenshots (`scripts/capture-screenshots.mjs`)

Playwright is not bundled in `package.json`. Install once, then capture all 7 `1280×720` @ `2x` PNGs:

```bash
npm i -D playwright && npx playwright install chromium
npm run screenshots
# or: node scripts/capture-screenshots.mjs
```

- Automatically spawns Vite (`preview` if `dist/index.html` exists, otherwise `dev`) on `http://127.0.0.1:4173` and stops it cleanly in a `finally` block (including `SIGINT`/`SIGTERM`).
- Optional env vars: `PORT=4173`, `BASE_URL=http://127.0.0.1:3000` (reuse an already-running server).

### Windows Desktop Build (Tauri 2)

Prerequisites: Node.js, Rust stable (MSVC toolchain), and Microsoft Edge WebView2 runtime (pre-installed on Windows 11).

```bash
npm run tauri dev    # Launch Tauri dev window
npm run tauri build  # Build NSIS (.exe, currentUser) and MSI installers
```

**Important `src-tauri/tauri.conf.json` notes:**
- `build.devUrl` is currently `http://localhost:1420`, while `package.json` `dev` runs on port `3000`. Align those ports when running `npm run tauri dev`.
- `build.beforeBuildCommand` runs PowerShell to build `--bin veilfetch` and copy `veilfetch.exe` to `src-tauri/binaries/veilfetch-x86_64-pc-windows-msvc.exe` before `npm run build`.
- `bundle.targets` is `["nsis", "msi"]`, `bundle.resources` includes `resources/shims/**/*`, and `bundle.externalBin` includes `binaries/veilfetch`.
- Release Cargo profile enables `codegen-units = 1`, `lto = true`, `opt-level = 3`, `panic = "abort"`, and `strip = true`.
- Unsigned Windows builds trigger SmartScreen (*More info* → *Run anyway*).

### Linux (CachyOS / Hyprland / Arch / Ubuntu)

- **Web Preview works immediately** on Linux browsers with Nerd Font fallback detection (`JetBrainsMono Nerd Font`, `MesloLGS Nerd Font`), ligatures (`font_ligatures`), and `veil.conf`.
- **Native Tauri 2 desktop porting notes:** The frontend is Linux-ready (`src/core/config.ts` storage bridge, CSS vars, font stack), but `src-tauri/` currently uses Windows-only APIs (`std::os::windows::process::CommandExt` in `shells.rs`, `pty.rs`, `fastfetch.rs`; PowerShell `beforeBuildCommand`; and `["nsis", "msi"]` bundle targets). Porting requires gating Windows code under `#[cfg(target_os = "windows")]`, adding POSIX shell discovery (`$SHELL`, `bash`, `zsh`, `fish`), PipeWire/PulseAudio loopback for `audio.rs`, wiring `setVeilConfigStorageBridge()` to `~/.config/veil/veil.conf`, and adding Linux bundle targets (`appimage`/`deb`/`rpm`) with WebKitGTK dependencies.

### Static Hosting & Deployment (`dist/`)

Deploy `dist/` to Cloudflare Pages, Vercel, Netlify, GitHub Pages, or Nginx:
- Build command: `npm run build` · Output directory: `dist`
- Recommended headers:
  - `/assets/*`: `Cache-Control: public, max-age=31536000, immutable`
  - `index.html`: `Cache-Control: no-cache`
- CSP (if enabled): allow `'self'` for scripts, styles, and fonts; allow `data:` and `blob:` for images (required by `veilcat`, custom logos, and Sticker Gallery uploads).

---

## 11. Screenshots Manifest

All 7 files are generated by `npm run screenshots` (`scripts/capture-screenshots.mjs`) at **`1280×720` (`deviceScaleFactor: 2` → `2560×1440` crisp PNG)** into `docs/screenshots/`:

| File Path | Subject & State Captured | Suggested Website Caption / Alt Text |
|---|---|---|
| `docs/screenshots/hero-veilfetch.png` | Clean default `catppuccin` terminal showing `veilfetch` logo and themed system summary | Default Veil terminal in Catppuccin Mocha running `veilfetch` |
| `docs/screenshots/stickers.png` | `stickers` modal (`.sticker-dialog`) open with live preview, tag chips, and original presets | Original copyright-safe Sticker Gallery for `veilfetch` with custom image upload |
| `docs/screenshots/veilmatrix.png` | `veilmatrix` digital rain `<canvas>` overlay running live (~900ms into animation) | Interactive `veilmatrix` digital rain overlay with custom color modes and charsets |
| `docs/screenshots/veilcat.png` | `veilcat cyber-cat` showing the crisp built-in `Cyber Cat` SVG sticker on checkerboard stage | `veilcat` (`icat`) crisp sticker and image viewer with zoom and drag-and-drop |
| `docs/screenshots/veildiff.png` | `veildiff v1.conf v2.conf` side-by-side comparison of two multi-line configs with `+`/`-`/`~` stats | `veildiff` (`diff`) side-by-side and unified diff viewer with live edit mode |
| `docs/screenshots/config-editor.png` | `config edit` modal (`.conf-dialog`) open with Kitty-style `veil.conf` | In-app `veil.conf` editor with live validation, import/export, and `Ctrl+Enter` apply |
| `docs/screenshots/splits-themes.png` | `nord` theme applied with `Ctrl+Shift+D` right split (`veilfetch` left, `config show` right) | Side-by-side split panes styled with the built-in `nord` theme and active pane focus |

> **Website handoff note:** The `docs/screenshots/*.png` assets are generated locally when running `npm run screenshots` with Playwright + Chromium installed; they are **not** committed as fake placeholders in this repository. Legacy screenshots (`docs/screenshot.png`, `docs/tilt-veil.png`, `docs/tools-combo.png`, `docs/veilclock.png`, `docs/veiltop.png`, `docs/veilwave.png`) remain available in `docs/`.
