# Veil

A fast, keyboard-driven, Linux-inspired tiling terminal for Windows 10 & 11.

![Windows 10/11](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4)
![Tauri 2](https://img.shields.io/badge/Tauri-2-FFC131)
![Rust](https://img.shields.io/badge/Rust-edition%202024-DEA584)
![TypeScript](https://img.shields.io/badge/TypeScript-5%2F6-3178C6)
![License: MIT](https://img.shields.io/badge/License-MIT-green)

<p align="center">
  <img src="docs/screenshot.png" alt="Veil terminal with tmux-style status bar" width="48%">
  <img src="docs/tilt-veil.png" alt="Veil terminal window" width="48%">
</p>

## Features

- **Real Windows & WSL shells** via `portable-pty` (ConPTY): Windows PowerShell, PowerShell 7, Command Prompt, Git Bash, and WSL distros.
- **Frameless, keyboard-first window**: no title-bar buttons; `8px` DWM-matched rounded corners (`0px` when maximized or fullscreen); move and resize with `Alt` + drag.
- **Ink backdrop** *(experimental — not yet GUI-tested)*: opaque theme base with a 30 fps canvas aurora (`bg`, `accent`, `ping`) and subtle film grain that pauses when unfocused or minimized.
- **tmux / powerline bottom status bar** *(experimental)*: shows active shell, clickable tab pills, current folder (`OSC 7`), last command exit code and duration (`OSC 133`), and clock.
- **Tiling-WM split panes** *(experimental)*: horizontal/vertical splits with `6px` gaps, `1px` active/inactive borders, and inactive pane dimming (`68%`).
- **6 built-in themes**: Catppuccin Mocha, Everforest, Nord, Tokyo Night, Gruvbox, and Rose Pine, with 300 ms backdrop cross-fade and `localStorage` persistence.
- **Scrollback search** *(experimental)*: zero-dependency buffer search (`Ctrl+Shift+H`) with `Enter` / `Shift+Enter` navigation.
- **Built-in terminal tools** *(experimental — not yet GUI-tested)*: `veilfetch` (fast native system-info CLI), `veilclock` (pixel clock/timer/stopwatch), `veilwave` (WASAPI loopback audio visualizer), and `veiltop` (system & process monitor), plus optional `neofetch`/`fastfetch`/`peaclock`/`cava`/`htop` aliases.
- **Fastfetch integration** *(experimental)*: auto-detects or installs `fastfetch` via `winget`, manages `%LOCALAPPDATA%\Veil\fastfetch.jsonc` without touching `~/.config/fastfetch/`, and supports startup preview per new tab.
- **Command palette, shell picker, settings & help**: `Ctrl+Shift+P` palette, `Ctrl+Shift+S` shell picker, `Ctrl+,` settings (Look, Terminal, Tools, Fastfetch), and `F1` help overlay.
- **Terminal copy/paste** *(experimental)*: `Ctrl+C` copies when text is selected (otherwise sends `SIGINT`), `Ctrl+V` / `Ctrl+Shift+V` pastes single- or multi-line text.

> Note: Features marked *experimental* compile and build cleanly, but have not yet been verified in a live GUI session.

## Install

Download an installer from [GitHub Releases](https://github.com/zero1-spec/VEIL_Terminal/releases/latest):
- **NSIS `.exe`** (per-user install, no admin rights required) — download `Veil_0.2.0_x64-setup.exe`
- **`.msi`** installer

Because the installers are currently unsigned, Windows SmartScreen may show *"Windows protected your PC"*: click **More info**, then **Run anyway**.

## Build from source

### Prerequisites
- Node.js
- Rust (stable, MSVC toolchain)
- Microsoft Edge WebView2 runtime (pre-installed on Windows 11)

### Commands
```bash
npm install
npm run tauri dev      # run in development mode
npm run tauri build    # build release installers
```

Installers are output to `src-tauri/target/release/bundle/nsis/` and `src-tauri/target/release/bundle/msi/`.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Ctrl+Shift+Q` | Close window |
| `Ctrl+Shift+M` | Minimize window |
| `Ctrl+Shift+F` | Toggle maximize |
| `F11` | Toggle fullscreen |
| `Alt + left-drag` | Move window |
| `Alt + right-drag` | Resize window (or drag window edges/corners) |
| `Ctrl+Shift+T` | New tab |
| `Ctrl+Shift+W` | Close active pane (or tab if last pane) |
| `Ctrl+PageDown` / `Ctrl+PageUp` | Next / previous tab |
| `Alt+1` – `Alt+9` | Jump to tab `N` |
| `Ctrl+Shift+D` | Split pane right |
| `Ctrl+Shift+E` | Split pane down |
| `Ctrl+Alt+Arrows` | Move focus between panes |
| Drag pane divider | Resize split panes |
| `Ctrl+Shift+S` | Open shell picker |
| `Ctrl+Shift+Y` | Cycle theme |
| `Ctrl+Shift+H` | Toggle scrollback search (`Enter` / `Shift+Enter` next/prev, `Esc` close) |
| `Ctrl+Shift+P` | Open command palette |
| `Ctrl+,` | Open settings panel |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Increase / decrease / reset font size |
| `Ctrl+C` / `Ctrl+Shift+C` | Copy selection (or send `SIGINT` when nothing is selected) |
| `Ctrl+V` / `Ctrl+Shift+V` | Paste from clipboard |
| `F1` | Toggle help overlay (`Esc` closes) |

## Built-in tools *(experimental)*

Type a tool name in PowerShell, PowerShell 7, Command Prompt, or Git Bash (or launch from `Ctrl+Shift+P`). With **Linux aliases** enabled in Settings → Tools, `neofetch`, `fastfetch` (if real `fastfetch` is not installed), `peaclock`, `cava`, and `htop` also work unless a real installed program of that name is already on `PATH`.

<p align="center">
  <img src="docs/veil-tools.png" alt="veiltop, veilclock and veilwave running in Veil split panes" width="90%">
</p>

| Tool | Description | Keys / Flags |
|---|---|---|
| `veilfetch` | Fast native system-info CLI (`%LOCALAPPDATA%\Veil\veilfetch.json`) | `--config <file>`, `--logo <veil\|windows\|small\|none\|custom>`, `--no-logo`, `--help` |
| `veilclock` | Pixel-digit clock, timer, stopwatch | `q`/`Esc` quit, `m` mode, `Space` start/pause, `r` reset, `s` seconds, `h` 12/24h, `↑`/`↓` timer minutes |
| `veilwave` | Live WASAPI loopback audio visualizer (32–96 bands) | `q`/`Esc` quit, `↑`/`↓` sensitivity, `←`/`→` bar count, `c` colour style |
| `veiltop` | System monitor (per-core CPU, MEM, SWP, processes) | `q`/`Esc` quit, `↑`/`↓` select, `/` filter, `c`/`m`/`p`/`n` sort, `F9`/`k` kill (with confirm) |

<p align="center">
  <img src="docs/veiltop.png" alt="veiltop system monitor" width="32%">
  <img src="docs/veilclock.png" alt="veilclock pixel clock" width="32%">
  <img src="docs/veilwave.png" alt="veilwave audio visualizer" width="32%">
</p>

## System info (`veilfetch` & `fastfetch`) *(experimental)*

Open Settings (`Ctrl+,`) → **System info** to choose the engine (`veilfetch (built-in)` default, or `fastfetch`), configure logo (including **Custom image** PNG/JPG/WebP saved as `%LOCALAPPDATA%\Veil\logo.png` with crop/rounded corners and rendered inline via xterm.js decorations, or `"art"` text fallback in `logo.ansi`), position, modules, separator, and key style, toggle **Run on startup & tabs**, or click **Preview**. When `fastfetch` is selected, Veil detects it (`PATH`, Scoop, WinGet) or offers `Install with winget` (`Fastfetch-cli.Fastfetch`) and writes its managed config to `%LOCALAPPDATA%\Veil\fastfetch.jsonc` without touching `~/.config/fastfetch/`.

## Shell support

| Shell | Command | Notes |
|---|---|---|
| Windows PowerShell | `powershell.exe -NoLogo` | Always available on Windows |
| PowerShell 7 | `pwsh.exe -NoLogo` | Detected via `where pwsh.exe` or standard install path |
| Command Prompt | `cmd.exe` | Always available on Windows |
| Git Bash | `bash.exe --login -i` | Detected in `Program Files\Git` |
| WSL | `wsl.exe -d <distro>` | Distros parsed from `wsl.exe -l -q` (UTF-16LE) |

**Recommended font:** Install [JetBrainsMono Nerd Font](https://www.nerdfonts.com/font-downloads) on Windows if your shell prompt (Starship, Oh My Posh) uses Nerd Font glyphs. Veil prefers `"JetBrainsMono Nerd Font"` and falls back to bundled `"JetBrains Mono"`.

## Themes

| ID | Name |
|---|---|
| `catppuccin` | Catppuccin Mocha (default) |
| `everforest` | Everforest |
| `nord` | Nord |
| `tokyo-night` | Tokyo Night |
| `gruvbox` | Gruvbox |
| `rose-pine` | Rose Pine |

## Architecture & project structure

```text
UI (xterm.js, tiling panes, tmux status bar, ink backdrop)
    <-> Tauri IPC (invoke commands + pty-output/pty-exit events)
    <-> Rust backend (portable-pty ConPTY, shell detection, window control)
    <-> Shell process (pwsh / powershell / cmd / bash / wsl)
```

```text
veil/
├─ docs/                         # screenshot instructions
├─ src/                          # frontend (plain TypeScript + DOM, no framework)
│  ├─ main.ts                    # app entry, tab/pane state, shortcuts, shell picker
│  ├─ tabs.ts                    # tab shortcut handler (no imports)
│  ├─ pane.ts                    # xterm.js pane lifecycle, clipboard, OSC 133/7, resize
│  ├─ layout.ts                  # binary split layout tree & dividers
│  ├─ statusbar.ts               # tmux/powerline bottom status bar
│  ├─ backdrop.ts                # 30 fps ink aurora + film grain canvas
│  ├─ search.ts                  # scrollback search overlay (Ctrl+Shift+H)
│  ├─ settings.ts                # Look, Terminal, Tools & System info settings (Ctrl+,)
│  ├─ logo.ts                    # Canvas image-to-ANSI converter for custom logos
│  ├─ tools/                     # built-in veilclock, veilwave, veiltop overlays
│  ├─ palette.ts                 # command palette (Ctrl+Shift+P)
│  ├─ help.ts                    # shortcut help overlay (F1)
│  ├─ themes.ts                  # theme loader & CSS variable applier
│  ├─ styles.css                 # layout, status bar, transparent xterm rules
│  ├─ themes/                    # 6 theme JSON files
│  └─ assets/fonts/              # bundled JetBrains Mono woff2 + OFL.txt
└─ src-tauri/                    # Rust backend (Tauri 2, edition 2024)
   ├─ src/main.rs                # Windows entry point
   ├─ src/lib.rs                 # Tauri builder, invoke handler, startup corner rounding
   ├─ src/bin/veilfetch.rs       # built-in veilfetch system-info console binary
   ├─ src/pty.rs                 # pty_spawn (shim PATH + env), write, resize, kill
   ├─ src/shells.rs              # async list_shells detector
   ├─ src/audio.rs               # WASAPI loopback + rustfft for veilwave
   ├─ src/sysmon.rs              # sysinfo snapshot + kill for veiltop
   ├─ src/fastfetch.rs           # fastfetch detect, winget install, JSONC writer
   ├─ resources/shims/           # bundled .cmd / sh launchers & aliases
   └─ src/window.rs              # win_* commands & DWM rounded corners
```

## Known limitations & roadmap

- **Custom image logos:** Real PNG logos (`%LOCALAPPDATA%\Veil\logo.png`) render only inside Veil (`VEIL_TERM=1`), are not supported in WSL tabs, and fall back to the built-in `veil` logo when piped, narrow, or with `NO_COLOR`. The user is responsible for the copyright of any image they select.
- **WSL tabs:** Built-in tools (`veilfetch`, `veilclock`, `veilwave`, `veiltop`) and Windows `fastfetch` shims are not supported inside WSL tabs in v0.2.
- **Exclusive-mode audio:** `veilwave` uses WASAPI loopback on the default Windows output device and cannot capture audio from apps using exclusive-mode WASAPI.
- Many interactive UI features are not yet GUI-verified on Windows 11 — see [TEST.md](TEST.md) and [BUGS.md](BUGS.md).
- Planned: GUI verification pass, installer artwork, and signed releases.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

- [Tauri 2](https://v2.tauri.app/) & [portable-pty](https://crates.io/crates/portable-pty)
- [xterm.js](https://xtermjs.org/) (`@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-webgl`)
- [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL OFL 1.1, see `src/assets/fonts/OFL.txt`)
- Color palettes: Catppuccin Mocha, Everforest, Nord, Tokyo Night, Gruvbox, Rose Pine
- `veilfetch` is written from scratch; inspired by fastfetch and neofetch. No code copied.

## License

[MIT](LICENSE) © 2026 Veil contributors
