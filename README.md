<div align="center">

# VEIL_Terminal

**A fast, frameless, keyboard-driven tiling terminal emulator built with Tauri 2, TypeScript, Vite, and xterm.js — designed for Windows, Linux (including CachyOS/Hyprland readiness), and Web Preview.**

[Overview](#overview) · [Features](#key-features) · [Tools & Commands](#built-in-tools--commands) · [Shortcuts](#keyboard-shortcuts) · [Configuration](#configuration-veilconf) · [Project Structure](#project-structure) · [Getting Started](#getting-started) · [Deployment](#deployment) · [Compatibility](#tauri-vs-web-preview-compatibility)

</div>

<p align="center">
  <img src="docs/screenshot.png" alt="Veil terminal with tmux-style status bar" width="48%">
  <img src="docs/tilt-veil.png" alt="Veil tiling split panes" width="48%">
</p>

## Overview

`VEIL_Terminal` pairs a minimal, zero-chrome tiling workspace with a bottom tmux-style status bar (`OSC 7` working directory, `OSC 133` exit code and command duration, scrollable tab pills, and clock) and built-in visual developer tools.

- **Desktop (Tauri 2):** Native Rust backend (`src-tauri/`) with ConPTY shell spawning on Windows, `sysinfo` telemetry, `cpal` + `rustfft` audio capture, and a companion `veilfetch` binary.
- **Linux / CachyOS / Hyprland readiness:** Frontend supports `veil.conf` config-based control with a storage bridge hook for `~/.config/veil/veil.conf`, Nerd Font fallback chains, ligatures, and CSS custom properties (`--veil-padding`, `--veil-opacity`, `--veil-ligatures`).
- **Web Preview (Browser):** When `__TAURI_INTERNALS__` is absent, `src/core/tauri-bridge.ts` routes IPC into an interactive browser shell (`src/core/web-shell.ts`) with Tab autocomplete, a persistent virtual filesystem, and simulated monitors (`src/core/web-sim.ts`).

## Key Features

- **Tiling splits & tabs:** Recursive binary split layout (`row` / `column`), drag dividers, layout presets (`Single pane`, `Side-by-side split`, `Stacked split`, `Reset layout`), inactive pane dimming (`68%`), and clickable tab pills.
- **6 themes with live preview & custom accents:** `catppuccin` (default), `everforest`, `nord`, `tokyo-night`, `gruvbox`, and `rose-pine`. Hover or arrow through themes in the Command Palette (`Ctrl+Shift+P`) to preview live; pressing `Esc` reverts automatically. Customize `--accent` and window opacity in Settings or `veil.conf`.
- **Nerd Fonts & ligatures:** Font stack prioritizes `JetBrainsMono Nerd Font` and `MesloLGS Nerd Font`, falls back to bundled `JetBrains Mono` (`woff2`, SIL OFL 1.1), and toggles ligatures via `font_ligatures` (`--veil-ligatures`).
- **Kitty-inspired developer tools:**
  - `veilcat` (`icat`) — crisp image/sticker viewer with fit/actual toggle, zoom, transparent/dark/light checkerboard backgrounds, file upload, and drag-and-drop (`PNG`/`JPG`/`WebP`/`SVG`).
  - `veildiff` (`diff`) — side-by-side and unified diff viewer with line numbers, `+`/`-`/`~` change summary, `n`/`N` jump navigation, and editable dual-pane compare mode.
- **Built-in visual & system tools:** `veilmatrix` (digital rain canvas overlay), `veilfetch` + original copyright-safe **Sticker Gallery** (`stickers`), `veilclock` (clock/timer/stopwatch), `veilwave` (audio spectrum visualizer), and `veiltop` (system & process monitor).
- **`veil.conf` configuration:** Kitty-style key-value config editable live from the shell (`config`), the in-app editor modal (`config edit` / `Ctrl+Shift+P`), or Settings (**Edit** / **Import** / **Export**).
- **Browser-mode persistence:** Command history, virtual filesystem edits, working directory, theme, custom accent, opacity, font size, cursor settings, stickers, and `veil.conf` persist in `localStorage` with validation and quota-error handling.
- **Accessibility & responsive design:** Modal dialogs expose `role="dialog"`, `aria-modal="true"`, and `aria-label`; focus returns cleanly to the active pane on close; status bar, overlays, and `veildiff` adapt cleanly to narrow viewports (`<= 640px` stacks diff panes, `<= 560px` compacts the status bar).

## Built-in Tools & Commands

### Tools

| Command | Aliases | What it does | In-tool shortcuts |
|---|---|---|---|
| `veilfetch [--sticker]` | `fastfetch`, `neofetch` | Themed system summary with Veil logo or active sticker (`--sticker` opens the gallery) | Shell command |
| `stickers` | `veilfetch --sticker` | Opens the original Veil Sticker Gallery modal (search, tag filters, custom image upload) | `Esc` close |
| `veilcat [sticker-id\|path]` | `icat` | Crisp image/sticker viewer; supports VFS SVG/data URLs, file picker, and drag-and-drop | `f` fit/actual · `+`/`-`/`0` zoom · `b` background · `q`/`Esc` quit |
| `veildiff [fileA fileB]` | `diff` | Side-by-side & unified diff viewer; omit args for editable compare mode | `u` unified/split · `n`/`N` next/prev change · `e` edit · `q`/`Esc` quit |
| `veilmatrix` | `matrix` | Interactive digital rain `<canvas>` overlay | `c` color · `m` charset · `↑`/`↓` speed · `←`/`→` density & trail · `b` glow · `Space` pause · `q`/`Esc` quit |
| `veilclock` | `peaclock` | Pixel-digit clock, countdown timer, and stopwatch | `m` mode · `Space` start/pause · `r` reset · `s` seconds · `h` 12/24h · `↑`/`↓` timer min · `q`/`Esc` quit |
| `veilwave` | `cava` | Audio spectrum visualizer (32–96 bands; live WASAPI on desktop, simulated in Web Preview) | `↑`/`↓` sensitivity · `←`/`→` bars · `c` color style · `q`/`Esc` quit |
| `veiltop` | `htop` | Interactive CPU, memory, swap, and process monitor | `↑`/`↓` select · `/` filter · `c`/`m`/`p`/`n` sort · `F9`/`k` kill (confirm) · `q`/`Esc` quit |
| `config <subcmd>` | — | Manage `veil.conf`: `show`, `get <key>`, `set <key> <value>`, `reset`, `export`, `edit` | In editor: `Ctrl+Enter` apply live · `Esc` close |

### Core Web Shell Commands

| Command | Aliases / Flags | Description |
|---|---|---|
| `ls [path]` | `dir` | List directory contents (supports `Tab` path completion) |
| `cd [path]` | `~`, `..` | Change working directory (persisted across reloads) |
| `pwd` | — | Print current working directory |
| `cat <file>` | `type` | Print file contents from the virtual filesystem |
| `mkdir <dir>` | — | Create a directory in the virtual filesystem |
| `touch <file>` | — | Create an empty file (or touch an existing file) |
| `write <file> <text>` | — | Write text content to a file |
| `rm <path>` | — | Remove a file or directory |
| `echo <text>` | `> file`, `>> file` | Print text, or write/append to a file in the virtual filesystem |
| `reset-fs` | — | Restore the default virtual filesystem and clear saved edits |
| `theme [name\|next]` | — | Show or switch active theme (`catppuccin`, `everforest`, `nord`, `tokyo-night`, `gruvbox`, `rose-pine`) |
| `open <target>` | — | Launch `veilclock`, `veilwave`, `veiltop`, `veilmatrix`, `veilcat`, `veildiff`, `stickers`, or `veilfetch` |
| `history [-c]` | — | Show persisted command history (`-c` clears history) |
| `man <cmd>` | — | Show manual entry for a built-in command |
| `help [cmd]` | — | List commands or show help for a specific command |
| `whoami` | — | Print active shell user (`veil-web\user`) |
| `uname [-a]` | — | Print runtime info (`-a` prints full string) |
| `date` | — | Print local date and time |
| `hostname`, `ver` | — | Print host identifier / Veil version |
| `clear` | `cls`, `Ctrl+L` | Clear terminal screen and scrollback |
| `exit` | — | Close the current shell session / pane |

Line editing in the web shell supports `Tab` autocomplete (commands, themes, `config` subcommands/keys, `open` targets, `veilcat` sticker IDs, `man`/`help` topics, `veilfetch --sticker`, and VFS paths), `↑`/`↓` history, `←`/`→`/`Home`/`End`, `Ctrl+C` cancel line, and `Ctrl+U` clear before cursor.

## Keyboard Shortcuts

### Tabs & Split Layout

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+T` | New tab |
| `Ctrl+Shift+W` | Close active pane (or tab if last pane) |
| `Ctrl+PageDown` / `Ctrl+PageUp` | Next / previous tab |
| `Alt+1` – `Alt+9` | Jump to tab `N` |
| `Ctrl+Shift+D` | Split pane right (`row`) |
| `Ctrl+Shift+E` | Split pane down (`column`) |
| `Ctrl+Alt+Arrows` | Move focus across split panes |
| Drag divider | Resize split panes |

### Overlays, Tools & Window

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+P` | Command Palette (includes **Layout: Single pane**, **Side-by-side split**, **Stacked split**, **Reset layout**, live **Theme** previews, tools, and `veil.conf` actions) |
| `Ctrl+,` | Settings (Theme, swatches, custom accent, opacity, `veil.conf` Edit/Import/Export, cursor, tools) |
| `F1` | Shortcut help overlay (`Esc` closes) |
| `Ctrl+Shift+S` | Shell picker (`Enter` new tab, `Shift+Enter` replace active pane, `1–9` quick pick) |
| `Ctrl+Shift+H` | Scrollback search (`Enter` / `Shift+Enter` next/prev match, `Esc` close) |
| `Ctrl+Shift+Y` | Cycle theme |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Increase / decrease / reset font size |
| `Ctrl+C` / `Ctrl+Shift+C` | Copy selection (or send `SIGINT` when nothing is selected) |
| `Ctrl+V` / `Ctrl+Shift+V` | Paste from clipboard |
| `F11` | Toggle fullscreen |
| `Ctrl+Shift+F` / `Ctrl+Shift+M` / `Ctrl+Shift+Q` | Maximize / minimize / close window *(desktop)* |
| `Alt + left-drag` / `Alt + right-drag` | Move / resize frameless window *(desktop)* |

## Configuration (`veil.conf`)

Veil uses a Kitty-style key-value config format (both `key value` and `key = value` are accepted). The key for ligatures is **`font_ligatures`**.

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

| Key | Accepted values | Default |
|---|---|---|
| `font_size` | `8`–`32` | `14` |
| `font_family` | Non-empty CSS font-family stack | `"JetBrainsMono Nerd Font", "MesloLGS Nerd Font", "JetBrains Mono", "Cascadia Mono", Consolas, monospace` |
| `font_ligatures` | `true`/`false` (`yes`/`no`, `on`/`off`, `1`/`0`) | `true` |
| `opacity` | `60`–`100` | `100` |
| `padding` | `0`–`32` (px) | `8` |
| `theme` | `catppuccin`, `everforest`, `nord`, `tokyo-night`, `gruvbox`, `rose-pine` | `catppuccin` |
| `accent` | `#rrggbb` or `none` | `none` |
| `cursor_style` | `block`, `bar`, `underline` | `block` |
| `cursor_blink` | `true`/`false` (`yes`/`no`, `on`/`off`, `1`/`0`) | `true` |

Manage it in three ways:
- **Shell:** `config show`, `config get <key>`, `config set <key> <value>`, `config reset`, `config export`, `config edit`.
- **In-app editor:** Run `config edit`, open **Edit veil.conf** in the Command Palette (`Ctrl+Shift+P`), or click **Edit** under **veil.conf** in Settings (`Ctrl+,`). Press `Ctrl+Enter` to validate and apply live.
- **Import / Export:** Use **Import** and **Export** in Settings (`Ctrl+,`) or inside the `veil.conf` editor modal (downloads `veil.conf`).

Changes apply immediately to CSS variables (`--veil-padding`, `--veil-opacity`, `--veil-ligatures`), themes, accent overrides, font settings, and cursors across all open panes. `src/core/config.ts` exports `setVeilConfigStorageBridge()` so native Tauri builds can map persistence directly to `~/.config/veil/veil.conf`.

## Project Structure

```text
src/
├─ main.ts                 # Entry point, tab/pane lifecycle, shortcuts, layout presets, config sync
├─ styles.css              # Layout, transparent xterm rules, --veil-* vars, tool & modal styles
├─ vite-env.d.ts           # Vite client type definitions
├─ core/
│  ├─ backdrop.ts          # 30 fps canvas aurora + film grain backdrop
│  ├─ config.ts            # Kitty-style veil.conf parser, validator, serializer, storage bridge
│  ├─ layout.ts            # Recursive binary split layout tree & drag dividers
│  ├─ logo.ts              # Canvas PNG crop/encode & ASCII art fallback
│  ├─ pane.ts              # xterm.js pane lifecycle, clipboard, OSC 133/7/777 handlers
│  ├─ statusbar.ts         # Responsive tmux/powerline bottom status bar
│  ├─ tabs.ts              # Tab shortcut dispatcher (zero imports)
│  ├─ tauri-bridge.ts      # Tauri IPC / Web Preview router
│  ├─ themes.ts            # 6 themes, custom accent override, shared hexToRgb helper
│  ├─ web-shell.ts         # Browser shell, persistent VFS, Tab completion, command handlers
│  └─ web-sim.ts           # Simulated veilwave audio & veiltop system monitor
├─ ui/
│  ├─ config-editor.ts     # Accessible in-app veil.conf editor modal
│  ├─ help.ts              # Responsive shortcut help dialog
│  ├─ palette.ts           # Command palette with live preview & cancel revert
│  ├─ search.ts            # Debounced scrollback search overlay
│  ├─ settings.ts          # Look, opacity, veil.conf actions, cursor, tools & fetch settings
│  ├─ shell-picker.ts      # Standalone shell picker dialog
│  └─ stickers.ts          # Original veilfetch Sticker Gallery modal
├─ tools/
│  ├─ veilcat.ts           # Crisp image/sticker viewer (icat)
│  ├─ veilclock.ts         # Pixel-digit clock, timer & stopwatch
│  ├─ veildiff.ts          # Side-by-side & unified diff viewer (diff)
│  ├─ veilmatrix.ts        # Interactive digital rain canvas overlay
│  ├─ veiltop.ts           # Interactive system & process monitor
│  └─ veilwave.ts          # Audio spectrum visualizer
├─ themes/                 # catppuccin, everforest, nord, tokyo-night, gruvbox, rose-pine JSON
└─ assets/fonts/           # Bundled JetBrains Mono woff2 + OFL.txt
src-tauri/
├─ Cargo.toml              # Rust deps (tauri 2, portable-pty, sysinfo, cpal, rustfft)
├─ tauri.conf.json         # Window config, bundle settings, veilfetch sidecar
├─ build.rs                # Tauri build script
├─ capabilities/           # Tauri permission capabilities
├─ icons/                  # Desktop icons
├─ resources/              # Shell integration shims
└─ src/
   ├─ main.rs              # Tauri binary entry
   ├─ lib.rs               # Command registration & app setup
   ├─ pty.rs               # PTY spawning & I/O streaming
   ├─ shells.rs            # Windows shell discovery (PowerShell, CMD, Git Bash, WSL)
   ├─ sysmon.rs            # sysinfo snapshot & process kill commands
   ├─ audio.rs             # cpal + rustfft audio loopback capture
   ├─ fastfetch.rs         # fastfetch detection, winget install & config sync
   ├─ window.rs            # Frameless drag/resize/maximize/fullscreen helpers
   └─ bin/veilfetch.rs     # Standalone veilfetch binary
```

## Getting Started

### Web Preview

```bash
npm install
npm run dev        # Vite dev server at http://localhost:3000 (0.0.0.0)
npm run typecheck  # TypeScript check (tsc --noEmit)
npm run lint       # Alias for tsc --noEmit
npm run build      # Type-check and build production bundle into dist/
npm run preview    # Serve dist/ locally
```

### Desktop / Cross-Platform (Tauri 2)

#### Windows (currently supported native target)
Prerequisites: Node.js, Rust stable (MSVC toolchain), and Microsoft Edge WebView2 runtime (pre-installed on Windows 11).

```bash
npm run tauri dev     # Runs Tauri desktop app in dev mode
npm run tauri build   # Builds NSIS (.exe) and MSI installers (includes veilfetch sidecar)
```

> **Note:** `src-tauri/tauri.conf.json` currently sets `build.devUrl` to `http://localhost:1420`, while `npm run dev` binds to port `3000`. Align the port when running `npm run tauri dev`.

#### Linux (CachyOS / Hyprland / Arch / Ubuntu)
- **Web Preview works out of the box** on any Linux browser with `npm run dev` or a built `dist/` bundle, including Nerd Font detection (`JetBrainsMono Nerd Font`, `MesloLGS Nerd Font`), ligatures (`font_ligatures`), and `veil.conf`.
- **Native Tauri 2 desktop status:** The frontend (`src/core/config.ts`, CSS variables, Nerd Font stack) is prepared for Linux/Hyprland, but the Rust backend in `src-tauri/` currently uses Windows-specific APIs (`std::os::windows::process::CommandExt` in `src-tauri/src/shells.rs`, PowerShell `beforeBuildCommand`, and `["nsis", "msi"]` bundle targets in `tauri.conf.json`). Porting the backend for Linux requires gating platform code behind `cfg(target_os = "linux")`, adding POSIX shell discovery (`$SHELL`, `bash`, `zsh`, `fish`), swapping audio capture to PipeWire/PulseAudio, wiring `setVeilConfigStorageBridge()` to `~/.config/veil/veil.conf`, and enabling Linux bundle targets (`appimage`/`deb`/`rpm`) with WebKitGTK system packages.

## Deployment

Deploy the static Web Preview to any static host (Cloudflare Pages, Vercel, Netlify, GitHub Pages, or Nginx):

1. Build with `npm run build` (outputs static assets to `dist/`).
2. Serve `dist/` as a single-page static site.
3. Recommended caching headers:
   - `/assets/*`: `Cache-Control: public, max-age=31536000, immutable`
   - `index.html`: `Cache-Control: no-cache`
4. If applying a Content Security Policy, allow `'self'` scripts/styles/fonts, `data:` and `blob:` images (used by `veilcat` and custom sticker/logo previews), and local font loading.

## Tauri vs Web Preview Compatibility

| Feature | Desktop (Tauri 2 — Windows) | Web Preview (Browser) |
|---|---|---|
| Shells & PTY | Real ConPTY (`powershell`, `pwsh`, `cmd`, Git Bash, WSL) | Interactive in-memory shell (`powershell`, `pwsh`, `cmd`, Git Bash profiles) |
| Filesystem & history | Native OS filesystem & shell history | `localStorage`-persisted virtual filesystem, `cwd`, and history (`reset-fs` to restore) |
| `veiltop` (`htop`) | Native OS processes via `sysinfo` + real kill | Simulated 8-core CPU/memory/process telemetry |
| `veilwave` (`cava`) | Live WASAPI loopback FFT (`cpal` + `rustfft`) | Simulated 96-band animated spectrum |
| `veilfetch` / `fastfetch` | Native Rust binary & managed config files | Themed ANSI renderer + Sticker Gallery |
| `veilcat` (`icat`) | Built-in image/sticker viewer & drag-and-drop | Full support (built-in stickers, VFS SVGs, data URLs, local file upload/drop) |
| `veildiff` (`diff`) | Side-by-side & unified diff viewer | Full support (VFS files or editable dual-pane text compare) |
| `veilclock`, `veilmatrix`, Sticker Gallery | Full support | Full support |
| `veil.conf` | Live editor/import/export (`setVeilConfigStorageBridge` hook ready for native file I/O) | Full support persisted in `localStorage` |
| Window controls | Native frameless drag/resize, minimize, maximize, close | Safe no-ops (`F11` uses browser Fullscreen API) |
| Themes, splits, tabs, palette, search, settings, help | Full support | Full support |

## License

[MIT](LICENSE) © 2026 Veil contributors. Bundled [JetBrains Mono](https://www.jetbrains.com/lp/mono/) is licensed under SIL OFL 1.1 (`src/assets/fonts/OFL.txt`).
