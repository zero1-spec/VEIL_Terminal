<div align="center">

# Veil

A fast, frameless, keyboard-driven tiling terminal for Windows 10 & 11.

![Windows 10/11](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4?style=flat-square)
![Tauri 2](https://img.shields.io/badge/Tauri-2-FFC131?style=flat-square)
![Rust](https://img.shields.io/badge/Rust-edition%202024-DEA584?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square)
![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)
[![Release](https://img.shields.io/github/v/release/zero1-spec/VEIL_Terminal?style=flat-square)](https://github.com/zero1-spec/VEIL_Terminal/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/zero1-spec/VEIL_Terminal/total?style=flat-square)](https://github.com/zero1-spec/VEIL_Terminal/releases)

[Download](#install) · [Features](#features) · [Shortcuts](#keyboard-shortcuts) · [Tools](#built-in-tools) · [Build](#build-from-source)

</div>

<p align="center">
  <img src="docs/screenshot.webp" alt="Veil terminal with tmux-style status bar" width="48%">
  <img src="docs/tilt-veil.webp" alt="Veil tiling split panes" width="48%">
</p>

## Why Veil

Veil brings the clean, keyboard-first feel of a Linux tiling window manager and tmux status line to Windows 10 and 11—without needing WSL just to get a sharp workspace. Every window action runs from the keyboard, split panes stay crisp with 1 px borders, and built-in tools like `veilfetch`, `veiltop`, and `veilwave` work straight from your shell.

> Items marked *(experimental)* compile and are wired in code, but have not yet been verified in a live GUI or installed-release pass.

## Features

| Area | What you get |
|---|---|
| 🪟 **Frameless window** | No title-bar buttons, DWM-matched `8px` rounded corners (`0px` when maximized or fullscreen), `Alt` + drag move & resize |
| 🧩 **Tiling splits & tabs** | Horizontal/vertical splits (`6px` gap, `1px` active/dim borders, `68%` inactive dimming) and clickable tab pills in the bottom bar |
| 📊 **tmux status bar** | Bottom powerline bar showing active shell, tabs, current folder (`OSC 7`), last exit code & duration (`OSC 133`), and clock |
| 🎨 **6 built-in themes** | Catppuccin Mocha, Everforest, Nord, Tokyo Night, Gruvbox, and Rose Pine, saved across restarts |
| 🛠️ **Built-in CLI & TUI tools** | `veilfetch`, `veiltop`, `veilwave`, `veilclock` *(experimental)*, plus optional `neofetch`/`fastfetch`/`htop`/`cava`/`peaclock` aliases |
| ⚡ **Fastfetch & search** | Built-in `fastfetch` detection/installer (`winget`), command palette (`Ctrl+Shift+P`), scrollback search (`Ctrl+Shift+H`, *experimental*) |
| 🌌 **Ink backdrop** | *(experimental)* 30 fps canvas aurora + film grain over an opaque theme base, paused when unfocused or minimized |

## Built-in tools

Type any tool name in PowerShell, PowerShell 7, or Command Prompt (or launch from `Ctrl+Shift+P`). With **Linux aliases** enabled in Settings → Tools, `neofetch`, `fastfetch` (when real `fastfetch` is not installed), `htop`, `cava`, and `peaclock` also work without shadowing any real program already on `PATH`.

<p align="center">
  <img src="docs/tools-combo.png" alt="Veil built-in tools overview" width="96%">
</p>
<p align="center">
  <img src="docs/veiltop.png" alt="veiltop system monitor" width="32%">
  <img src="docs/veilclock.png" alt="veilclock pixel clock" width="32%">
  <img src="docs/veilwave.png" alt="veilwave audio visualizer" width="32%">
</p>

| Tool | Description | Keys / Flags |
|---|---|---|
| `veilfetch` | Native Rust system-info CLI (`--config`, `--logo`, `--no-logo`, `--help`) | Prints to stdout & exits (`<300ms` target) |
| `veiltop` | System & process monitor (per-core CPU, MEM, SWP, uptime) | `q`/`Esc` quit, `↑`/`↓` select, `/` filter, `c`/`m`/`p`/`n` sort, `F9`/`k` kill (confirm) |
| `veilwave` | Live WASAPI loopback audio visualizer (32–96 log-spaced bands) | `q`/`Esc` quit, `↑`/`↓` sensitivity, `←`/`→` bar count, `c` colour style |
| `veilclock` *(experimental)* | Big 5×7 pixel-digit clock, timer, and stopwatch | `q`/`Esc` quit, `m` mode, `Space` start/pause, `r` reset, `s` seconds, `h` 12/24h, `↑`/`↓` timer min |

## System info (`veilfetch` & `fastfetch`)

Open **Settings** (`Ctrl+,`) → **System info** to pick your engine:
- **`veilfetch` (default):** Built-in Rust binary using `sysinfo` and lightweight Windows APIs (`os`, `host`, `kernel`, `uptime`, `packages`, `shell`, `terminal`, `theme`, `font`, `cpu`, `gpu`, `memory`, `disk`, `battery`, `localip`, `resolution`, `colors`). Supports `veil`, `windows`, `small`, `none`, and **Custom image** *(experimental)* logos (`left` or `top` layout), theme colour sync, `NO_COLOR`, and automatic logo drop when piped or narrow.
- **`fastfetch`:** Detects `fastfetch` on `PATH`, Scoop, or WinGet (with an **Install with winget** button for `Fastfetch-cli.Fastfetch` if missing) and writes Veil's managed config to `%LOCALAPPDATA%\Veil\fastfetch.jsonc` via `--config` so `~/.config/fastfetch/` is never modified.
- **Run on startup & tabs:** Off by default. When enabled, runs the selected engine once after the shell prompt settles in the first tab and every new tab (skipped in splits and WSL).
- **Custom image logo *(experimental)*:** Crops PNG/JPG/WebP to `16..60` columns, saves `%LOCALAPPDATA%\Veil\logo.png` (or text-art fallback `logo.ansi`), and renders inline inside Veil via xterm.js decorations (`VEIL_TERM=1`).

## Quick start

1. Download and run `Veil_0.2.0_x64-setup.exe` (or `.msi`) from [GitHub Releases](https://github.com/zero1-spec/VEIL_Terminal/releases/latest).
2. Press `Ctrl+Shift+S` to switch shells or `Ctrl+Shift+D` / `Ctrl+Shift+E` to split panes.
3. Press `Ctrl+,` to pick a theme, configure `System info`, or press `F1` anytime for all shortcuts.

## Install

Download an installer from [GitHub Releases](https://github.com/zero1-spec/VEIL_Terminal/releases/latest):
- **NSIS `.exe`** (`Veil_0.2.0_x64-setup.exe`) — per-user install, no admin rights required
- **`.msi`** — standard Windows Installer

Because the installers are currently unsigned, Windows SmartScreen may show *"Windows protected your PC"*: click **More info**, then **Run anyway**.

## Build from source

### Prerequisites
- Node.js
- Rust (stable, MSVC toolchain)
- Microsoft Edge WebView2 runtime (pre-installed on Windows 11)

```bash
npm install
npm run tauri dev      # run in development mode
npm run tauri build    # build release installers
```

Installers are written to `src-tauri/target/release/bundle/nsis/` and `src-tauri/target/release/bundle/msi/`.

## Keyboard shortcuts

<details>
<summary>View all keyboard shortcuts</summary>

### Window
| Key | Action |
|---|---|
| `Ctrl+Shift+Q` | Close window |
| `Ctrl+Shift+M` | Minimize window |
| `Ctrl+Shift+F` | Toggle maximize |
| `F11` | Toggle fullscreen |
| `Alt + left-drag` | Move window |
| `Alt + right-drag` | Resize window (or drag window edges/corners) |

### Tabs
| Key | Action |
|---|---|
| `Ctrl+Shift+T` | New tab |
| `Ctrl+Shift+W` | Close active pane (or tab if last pane) |
| `Ctrl+PageDown` / `Ctrl+PageUp` | Next / previous tab |
| `Alt+1` – `Alt+9` | Jump to tab `N` |

### Panes
| Key | Action |
|---|---|
| `Ctrl+Shift+D` | Split pane right |
| `Ctrl+Shift+E` | Split pane down |
| `Ctrl+Alt+Arrows` | Move focus between panes |
| Drag pane divider | Resize split panes |

### Tools & UI
| Key | Action |
|---|---|
| `Ctrl+Shift+S` | Open shell picker (`Enter` new tab, `Shift+Enter` replace pane) |
| `Ctrl+Shift+Y` | Cycle theme |
| `Ctrl+Shift+P` | Open command palette |
| `Ctrl+Shift+H` | Toggle scrollback search *(experimental)* (`Enter` / `Shift+Enter` match, `Esc` close) |
| `Ctrl+,` | Open settings panel |
| `F1` | Toggle help overlay (`Esc` closes) |

### Terminal
| Key | Action |
|---|---|
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Increase / decrease / reset font size |
| `Ctrl+C` / `Ctrl+Shift+C` | Copy selection (or send `SIGINT` when nothing is selected) |
| `Ctrl+V` / `Ctrl+Shift+V` | Paste from clipboard |

</details>

## Shell support

| Shell | Command | Status |
|---|---|---|
| Windows PowerShell | `powershell.exe -NoLogo` | Supported |
| PowerShell 7 | `pwsh.exe -NoLogo` | Supported |
| Command Prompt | `cmd.exe` | Supported |
| Git Bash | `bash.exe --login -i` | *(experimental)* |
| WSL | `wsl.exe -d <distro>` | *(experimental — built-in tools not supported in WSL in v0.2)* |

**Recommended font:** Install [JetBrainsMono Nerd Font](https://www.nerdfonts.com/font-downloads) on Windows if your prompt uses Nerd Font glyphs. Veil prefers `"JetBrainsMono Nerd Font"` and falls back to bundled `"JetBrains Mono"`.

## Themes

| ID | Name |
|---|---|
| `catppuccin` | Catppuccin Mocha (default) |
| `everforest` | Everforest |
| `nord` | Nord |
| `tokyo-night` | Tokyo Night |
| `gruvbox` | Gruvbox |
| `rose-pine` | Rose Pine |

## Settings overview

Settings (`Ctrl+,`) are grouped into 4 sections and saved in `localStorage` (`veil:settings`):
- **Look:** `Theme`, `Atmosphere` (`0..10`, default `5`), `Border thickness` (`0..4`, default `1`), `Motion` (`on/off`, default `true`).
- **Terminal:** `Cursor style` (`block`/`bar`/`underline`, default `block`), `Cursor blink` (`on/off`, default `true`).
- **Tools:** `Linux aliases` (`on/off`, default `true` — enables `htop`, `cava`, `peaclock`, `neofetch`, and fallback `fastfetch` when not shadowed on `PATH`).
- **System info:** `Engine` (`veilfetch` default | `fastfetch`), `Preview`, `Logo` / `position`, `Separator` / `keys`, module toggles, `Follow Veil theme` / `Veil fastfetch cfg`, `Run on startup & tabs` (default `false`), and **Custom image** controls *(experimental)*.

## Architecture

```text
UI (xterm.js, tiling panes, tmux status bar, ink backdrop)
    > Tauri IPC (invoke commands + pty-output / pty-exit / veilwave-bands events)
    > Rust backend (portable-pty ConPTY, sysinfo, cpal + rustfft, fastfetch)
    > Shell process (pwsh / powershell / cmd / bash / wsl)
```

- **Built-in TUI launchers:** `pty_spawn` prepends Veil's bundled `shims/bin` (and non-shadowed `aliases/` when enabled) to the spawned shell's `PATH` only (stripping `\\?\` verbatim prefixes). Running `veiltop`, `veilwave`, or `veilclock` emits `\x1b]777;veil;<tool>\x07`, which `pane.ts` intercepts via `registerOscHandler(777, ...)` to open the full-pane overlay.
- **Custom image logos:** `veilfetch` checks `VEIL_TERM=1`, prints `\x1b]777;veil;logo;<cols>;<rows>\x07`, and reserves blank cells; `pane.ts` anchors an xterm `IMarker` + `IDecoration` `<img>` over that block.

<details>
<summary>Project structure</summary>

```text
veil/
├─ docs/                         # screenshots & capture guide
├─ src/                          # frontend (plain TypeScript + DOM, no framework)
│  ├─ main.ts                    # app entry, tab/pane state, shortcuts, shell picker
│  ├─ tabs.ts                    # tab shortcut handler (zero imports)
│  ├─ pane.ts                    # xterm.js pane lifecycle, clipboard, OSC 133/7/777, decorations
│  ├─ layout.ts                  # binary split layout tree & dividers
│  ├─ statusbar.ts               # tmux/powerline bottom status bar
│  ├─ backdrop.ts                # 30 fps ink aurora + film grain canvas
│  ├─ search.ts                  # scrollback search overlay (Ctrl+Shift+H)
│  ├─ settings.ts                # Look, Terminal, Tools & System info settings (Ctrl+,)
│  ├─ logo.ts                    # canvas PNG crop/encode & text-art fallback
│  ├─ palette.ts                 # command palette (Ctrl+Shift+P)
│  ├─ help.ts                    # shortcut help overlay (F1)
│  ├─ themes.ts                  # 6-theme loader & CSS variable applier
│  ├─ styles.css                 # layout, status bar, tool overlays, transparent xterm rules
│  ├─ tools/                     # veilclock.ts, veilwave.ts, veiltop.ts overlays
│  ├─ themes/                    # catppuccin, everforest, nord, tokyo-night, gruvbox, rose-pine
│  └─ assets/fonts/              # bundled JetBrains Mono woff2 + OFL.txt
└─ src-tauri/                    # Rust backend (Tauri 2, edition 2024)
   ├─ src/main.rs                # Windows entry point
   ├─ src/lib.rs                 # Tauri builder, invoke handler, startup corner rounding
   ├─ src/pty.rs                 # pty_spawn (shim PATH + VEIL_TERM=1), write, resize, kill
   ├─ src/shells.rs              # async list_shells detector
   ├─ src/audio.rs               # WASAPI loopback + rustfft for veilwave
   ├─ src/sysmon.rs              # sysinfo snapshot + kill for veiltop
   ├─ src/fastfetch.rs           # fastfetch detect/install, veilfetch/fastfetch config, logo storage
   ├─ src/window.rs              # win_* commands & DWM rounded corners
   ├─ src/bin/veilfetch.rs       # built-in veilfetch system-info console binary
   └─ resources/shims/           # bundled .cmd / sh launchers & aliases
```

</details>

## FAQ

<details>
<summary>Common questions</summary>

- **Why does Windows SmartScreen warn on the installer?** The NSIS and MSI installers are not code-signed yet. Click **More info** → **Run anyway**, or build from source.
- **Do I need a Nerd Font?** Not required, but installing [JetBrainsMono Nerd Font](https://www.nerdfonts.com/font-downloads) is recommended if you use icon key styles or Nerd Font prompts (Starship / Oh My Posh).
- **Why don't built-in tools run inside WSL tabs?** Veil's shims and `veilfetch.exe` target Windows shells (`PATH` + ConPTY) and are not injected into WSL's Linux environment in v0.2.
- **Why does `veilwave` show "No audio playing"?** `veilwave` captures the default Windows output device via WASAPI loopback. Ensure audio is playing on that device and not using exclusive-mode WASAPI.
- **Where are settings and configs saved?** UI preferences live in WebView `localStorage` (`veil:settings`, `veil:theme`, `veil:fontSize`, `veil:shell`). Generated configs and custom logos live in `%LOCALAPPDATA%\Veil\` (`veilfetch.json`, `fastfetch.jsonc`, `logo.png`, `logo.ansi`).

</details>

## Known limitations & roadmap

- **WSL tabs:** Built-in tools (`veilfetch`, `veilclock`, `veilwave`, `veiltop`) and Windows `fastfetch` shims are not supported inside WSL tabs in v0.2.
- **Exclusive-mode audio:** `veilwave` cannot capture audio from apps using exclusive-mode WASAPI.
- **Custom image logos *(experimental)*:** Render only inside Veil (`VEIL_TERM=1`), fall back to the built-in `veil` logo when piped or narrow; users are responsible for the copyright of any image they select.
- **Verification & Roadmap:** See [docs/TEST.md](docs/TEST.md) and [docs/BUGS.md](docs/BUGS.md) for remaining GUI/installed-release checks. Planned: full GUI verification pass for experimental items, installer artwork, and signed releases.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

- `veilfetch`, `veilclock`, `veilwave` and `veiltop` are written from scratch; inspired by `fastfetch`, `neofetch`, `peaclock`, `cava` and `htop`. No code was copied.
- [Tauri 2](https://v2.tauri.app/) (`Apache-2.0 OR MIT`) & [portable-pty](https://crates.io/crates/portable-pty) (`MIT`)
- [xterm.js](https://xtermjs.org/) (`@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-webgl`)
- [sysinfo](https://crates.io/crates/sysinfo) (`MIT`), [cpal](https://crates.io/crates/cpal) (`Apache-2.0`), [rustfft](https://crates.io/crates/rustfft) (`MIT OR Apache-2.0`)
- [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (`SIL OFL 1.1`, see [OFL.txt](src/assets/fonts/OFL.txt))
- Optional external tool: [fastfetch](https://github.com/fastfetch-cli/fastfetch)
- Color palettes: Catppuccin Mocha, Everforest, Nord, Tokyo Night, Gruvbox, Rose Pine

## License

[MIT](LICENSE) © 2026 Veil contributors
