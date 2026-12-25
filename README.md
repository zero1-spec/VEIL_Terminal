<div align="center">

# Veil

A fast, frameless, keyboard-driven tiling terminal for Windows 10 & 11 — with a full interactive Web Preview mode.

![Windows 10/11](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4?style=flat-square)
![Tauri 2](https://img.shields.io/badge/Tauri-2-FFC131?style=flat-square)
![Rust](https://img.shields.io/badge/Rust-edition%202024-DEA584?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square)
![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)
[![Release](https://img.shields.io/github/v/release/zero1-spec/VEIL_Terminal?style=flat-square)](https://github.com/zero1-spec/VEIL_Terminal/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/zero1-spec/VEIL_Terminal/total?style=flat-square)](https://github.com/zero1-spec/VEIL_Terminal/releases)

[Quick Start](#quick-start) · [Web Preview](#web-preview-mode) · [Features](#features) · [Shortcuts](#keyboard-shortcuts) · [Build & Deploy](#build--deployment)

</div>

<p align="center">
  <img src="docs/screenshot.png" alt="Veil terminal with tmux-style status bar" width="48%">
  <img src="docs/tilt-veil.png" alt="Veil tiling split panes" width="48%">
</p>

## Why Veil

Veil brings the clean, keyboard-first feel of a Linux tiling window manager and tmux status line to Windows 10 and 11—without needing WSL just to get a sharp workspace. Every window action runs from the keyboard, split panes stay crisp with 1 px borders, and built-in tools like `veilfetch`, `veiltop`, `veilwave`, and `veilclock` work straight from your shell.

In standard browsers (outside Tauri), Veil automatically routes IPC through `src/core/tauri-bridge.ts` into a sandboxed interactive shell (`src/core/web-shell.ts`) and simulated monitors (`src/core/web-sim.ts`) so the full UI runs in a web preview with zero native dependencies.

## Features

| Area | What you get |
|---|---|
| 🪟 **Frameless window** | No title-bar buttons, DWM-matched `8px` rounded corners (`0px` when maximized or fullscreen), `Alt` + drag move & resize (desktop) |
| 🧩 **Tiling splits & tabs** | Horizontal/vertical splits (`6px` gap, `1px` active/dim borders, `68%` inactive dimming), layout presets via Command Palette, and clickable tab pills |
| 📊 **tmux status bar** | Bottom powerline bar showing active shell, scrollable tabs, current folder (`OSC 7`), last exit code & duration (`OSC 133`), and clock (responsive below `560px`) |
| 🎨 **6 themes & live overrides** | Catppuccin Mocha, Everforest, Nord, Tokyo Night, Gruvbox, and Rose Pine, custom accent color override, window opacity slider, swatch preview in Settings, and live highlight-to-preview in the Command Palette |
| 🛠️ **Built-in CLI & TUI tools** | `veilfetch` (+ original **Sticker Gallery**), `veiltop`, `veilwave`, `veilclock`, `veilmatrix`, plus optional `neofetch`/`fastfetch`/`htop`/`cava`/`peaclock`/`matrix` aliases |
| ⚡ **Search, palette & help** | Command palette (`Ctrl+Shift+P`), debounced scrollback search (`Ctrl+Shift+H`), shell picker (`Ctrl+Shift+S`), and shortcut overlay (`F1`) — all mobile-friendly with dialog ARIA attributes |
| 🌌 **Ink backdrop** | 30 fps canvas aurora + film grain over an opaque theme base, paused when unfocused or hidden |

## Quick start

### Web Preview (Node.js)

```bash
npm install
npm run dev          # http://localhost:3000 (0.0.0.0)
```

### Desktop (Tauri 2 on Windows)

Download an installer from [GitHub Releases](https://github.com/zero1-spec/VEIL_Terminal/releases/latest):
- **NSIS `.exe`** (`Veil_0.2.0_x64-setup.exe`) — per-user install, no admin rights required
- **`.msi`** — standard Windows Installer

Because the installers are currently unsigned, Windows SmartScreen may show *"Windows protected your PC"*: click **More info**, then **Run anyway**.

## Web Preview mode

When running in a browser (`src/core/tauri-bridge.ts` detects that `__TAURI_INTERNALS__` is absent), Veil launches an interactive sandbox shell with:

- **Tab autocomplete** for commands, theme names, `man`/`help` topics, `open` targets, `veilfetch --sticker`, and virtual filesystem paths (prints candidates when ambiguous).
- **Persistent state** stored in `localStorage` (`veil:webVfs`, `veil:webHistory`, `veil:webCwd`, `veil:theme`, `veil:customAccent`, `veil:opacity`, `veil:fontSize`, `veil:settings`, `veil:stickerId`, `veil:stickerCustomDataUrl`). Quota failures are surfaced cleanly without silently corrupting state.
- **Built-in simulated tools:** `veilwave` renders a live 96-band animated spectrum, `veilmatrix` renders interactive digital rain, `veiltop` displays oscillating CPU/memory/process telemetry with kill support, and `veilclock` renders pixel digits with cached DOM updates.

### Web shell commands

| Category | Commands |
|---|---|
| **Navigation & files** | `ls [path]` / `dir`, `cd [path]`, `pwd`, `cat <file>` / `type`, `mkdir <dir>`, `touch <file>`, `write <file> <text>`, `rm <path>`, `echo <text> [> file \| >> file]`, `reset-fs` |
| **System & docs** | `theme [name\|next]`, `whoami`, `hostname`, `uname [-a]`, `ver`, `date`, `history [-c]`, `man <cmd>`, `help [cmd]` |
| **Tools** | `veilfetch [--sticker]`, `stickers`, `fastfetch` / `neofetch`, `veilclock` / `peaclock`, `veilwave` / `cava`, `veiltop` / `htop`, `veilmatrix` / `matrix`, `open <veilclock\|veilwave\|veiltop\|veilmatrix\|stickers\|veilfetch>` |
| **Session & editing** | `clear` / `cls`, `exit`, `Tab` complete, `↑`/`↓` history, `←`/`→`/`Home`/`End` cursor, `Ctrl+C` cancel line, `Ctrl+L` clear, `Ctrl+U` clear before cursor |

## Tauri vs Web compatibility

| Capability | Desktop (Tauri 2) | Web Preview (Browser) |
|---|---|---|
| Shells & PTY | Real ConPTY (`powershell`, `pwsh`, `cmd`, Git Bash, WSL) | Interactive in-memory shell (`powershell`, `pwsh`, `cmd`, Git Bash profiles) |
| `veiltop` | Real OS processes via `sysinfo` + `sysmon_kill` | Simulated 8-core CPU/memory/process list |
| `veilwave` | Live WASAPI loopback FFT (`cpal` + `rustfft`) | Simulated 96-band animated spectrum |
| `veilfetch` / `fastfetch` | Native Rust binary + managed `%LOCALAPPDATA%\Veil\` configs | Themed ANSI renderer + `localStorage` config stubs |
| Window controls | Native frameless drag/resize, minimize, maximize, close | Safe no-ops (`F11` uses browser Fullscreen API) |
| UI, themes, splits, tabs, search, palette, settings, `veilclock`, `veilmatrix`, Sticker Gallery | Full support | Full support |

## Built-in tools

| Tool | Description | Keys |
|---|---|---|
| `veilfetch` | System summary with themed logo or custom sticker | `veilfetch`, `veilfetch --sticker`, `stickers`, `fastfetch` |
| `veilmatrix` | Interactive digital rain canvas overlay | `q`/`Esc` quit, `c` color, `m` charset, `↑`/`↓` speed, `←`/`→` density & trail, `b` glow, `Space` pause |
| `veiltop` | System & process monitor (CPU, MEM, SWP, uptime) | `q`/`Esc` quit, `↑`/`↓` select, `/` filter, `c`/`m`/`p`/`n` sort, `F9`/`k` kill (confirm) |
| `veilwave` | Audio spectrum visualizer (32–96 bands) | `q`/`Esc` quit, `↑`/`↓` sensitivity, `←`/`→` bar count, `c` colour style |
| `veilclock` | Pixel-digit clock, timer, and stopwatch | `q`/`Esc` quit, `m` mode, `Space` start/pause, `r` reset, `s` seconds, `h` 12/24h, `↑`/`↓` timer min |

## Keyboard shortcuts

### Window & Layout
| Key | Action |
|---|---|
| `Ctrl+Shift+Q` | Close window *(desktop)* |
| `Ctrl+Shift+M` | Minimize window *(desktop)* |
| `Ctrl+Shift+F` | Toggle maximize *(desktop)* |
| `F11` | Toggle fullscreen |
| `Alt + left-drag` / `right-drag` | Move / resize window *(desktop)* |
| `Ctrl+Shift+D` / `Ctrl+Shift+E` | Split pane right / down |
| `Ctrl+Alt+Arrows` | Move focus across splits |
| Drag divider | Resize split panes |

### Tabs & Overlays
| Key | Action |
|---|---|
| `Ctrl+Shift+T` | New tab |
| `Ctrl+Shift+W` | Close active pane (or tab if last pane) |
| `Ctrl+PageDown` / `Ctrl+PageUp` | Next / previous tab |
| `Alt+1` – `Alt+9` | Jump to tab `N` |
| `Ctrl+Shift+S` | Shell picker (`Enter` new tab, `Shift+Enter` replace active pane, `1–9` quick pick, `Esc` close) |
| `Ctrl+Shift+P` | Command palette (includes **Layout presets**, **Reset layout**, and live **Theme** previews) |
| `Ctrl+Shift+Y` | Cycle theme |
| `Ctrl+Shift+H` | Scrollback search (`Enter` / `Shift+Enter` match, `Esc` close) |
| `Ctrl+,` | Settings panel (themes, swatches, custom accent, opacity, tools) |
| `F1` | Shortcut help overlay (`Esc` closes) |

### Terminal
| Key | Action |
|---|---|
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Increase / decrease / reset font size |
| `Ctrl+C` / `Ctrl+Shift+C` | Copy selection (or send `SIGINT` when nothing is selected) |
| `Ctrl+V` / `Ctrl+Shift+V` | Paste from clipboard |

## Themes

`catppuccin` (default) · `everforest` · `nord` · `tokyo-night` · `gruvbox` · `rose-pine`

Hover or arrow through `Theme: <name>` entries in the Command Palette (`Ctrl+Shift+P`) to live-preview themes; pressing `Escape`, clicking outside, or running any non-theme command reverts automatically.

## Build & deployment

### Scripts

```bash
npm run dev          # Start Vite dev server on 0.0.0.0:3000
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run lint         # Alias for tsc --noEmit
npm run build        # Type-check and build production web bundle into dist/
npm run preview      # Preview production dist/ locally
npm run tauri dev    # Run desktop Tauri app in dev mode (requires Rust MSVC toolchain)
npm run tauri build  # Build Windows NSIS/MSI installers
```

### Static web deployment

1. Run `npm run build` to generate the static bundle in `dist/`.
2. Deploy `dist/` to any static host (Cloudflare Pages, Vercel, Netlify, GitHub Pages, or Nginx).
3. Configure long-lived immutable caching on `/assets/*` (`Cache-Control: public, max-age=31536000, immutable`) and short/no-cache on `index.html`.
4. Ensure CSP allows `'self'` scripts/styles, `blob:` image URLs (for custom logo previews), and local fonts.

### Desktop build prerequisites
- Node.js (npm)
- Rust (stable, MSVC toolchain)
- Microsoft Edge WebView2 runtime (pre-installed on Windows 11)

## Project structure

```text
src/
├─ main.ts                 # App entry, tab/pane lifecycle, shortcuts, layout presets
├─ styles.css              # Layout, transparent xterm rules, status bar, tool & modal styles
├─ vite-env.d.ts           # Vite client type definitions
├─ core/
│  ├─ tauri-bridge.ts      # Tauri IPC / Web Preview router
│  ├─ web-shell.ts         # Browser shell, VFS, Tab completion, persistence
│  ├─ web-sim.ts           # Simulated veilwave audio & veiltop system monitor
│  ├─ layout.ts            # Recursive binary split layout tree & drag dividers
│  ├─ pane.ts              # xterm.js pane lifecycle, clipboard, OSC 133/7/777
│  ├─ themes.ts            # 6 themes, custom accent override, shared hexToRgb
│  ├─ logo.ts              # Canvas PNG crop/encode & ASCII art fallback
│  ├─ backdrop.ts          # 30 fps canvas aurora + film grain
│  ├─ statusbar.ts         # Responsive tmux/powerline bottom status bar
│  └─ tabs.ts              # Tab shortcut handler (zero imports)
├─ ui/
│  ├─ palette.ts           # Command palette with live preview & cancel revert
│  ├─ settings.ts          # Look (swatches/accent/opacity), Terminal, Tools, System info
│  ├─ help.ts              # Responsive shortcut help dialog
│  ├─ shell-picker.ts      # Standalone shell picker dialog
│  ├─ search.ts            # Debounced scrollback search overlay
│  └─ stickers.ts          # Original copyright-safe veilfetch Sticker Gallery
├─ tools/
│  ├─ veilclock.ts         # Pixel-digit clock, timer & stopwatch
│  ├─ veilwave.ts          # Audio spectrum visualizer
│  ├─ veiltop.ts           # Interactive system & process monitor
│  └─ veilmatrix.ts        # Interactive digital rain canvas overlay
├─ themes/                 # catppuccin, everforest, nord, tokyo-night, gruvbox, rose-pine
└─ assets/fonts/           # Bundled JetBrains Mono woff2 + OFL.txt
src-tauri/                 # Rust backend (Tauri 2, edition 2024)
```

## Credits & License

- `veilfetch`, `veilclock`, `veilwave`, and `veiltop` are written from scratch; inspired by `fastfetch`, `neofetch`, `peaclock`, `cava`, and `htop`.
- Built with [Tauri 2](https://v2.tauri.app/), [portable-pty](https://crates.io/crates/portable-pty), [xterm.js](https://xtermjs.org/), [sysinfo](https://crates.io/crates/sysinfo), [cpal](https://crates.io/crates/cpal), [rustfft](https://crates.io/crates/rustfft), and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL OFL 1.1).
- [MIT](LICENSE) © 2026 Veil contributors
