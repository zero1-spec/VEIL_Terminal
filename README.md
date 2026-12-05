# Veil

A fast, transparent, keyboard-driven terminal for Windows.

Tauri 2 · xterm.js · Rust · TypeScript · Windows

![Veil screenshot](docs/screenshot.png)
<!-- TODO: add docs/screenshot.png -->

## Software structure

```
veil/
├─ src/                          # frontend (plain TypeScript + DOM, no framework)
│  ├─ main.ts                    # app entry, DOM setup, shortcuts, shell picker, footer
│  ├─ tabs.ts                    # tab shortcut handling (imports nothing)
│  ├─ pane.ts                    # xterm pane lifecycle, PTY wiring per pane
│  ├─ layout.ts                  # split layout tree (leaf / split nodes)
│  ├─ terminal.ts                # xterm Terminal + FitAddon handles
│  ├─ themes.ts                  # 3 themes, CSS variables, xterm theme
│  ├─ help.ts                    # help overlay (F1)
│  ├─ palette.ts                 # command palette (Ctrl+Shift+P)
│  ├─ styles.css                 # fonts, layout, transparent xterm rules
│  ├─ themes/catppuccin.json
│  ├─ themes/everforest.json
│  ├─ themes/nord.json
│  └─ assets/fonts/              # JetBrains Mono woff2 files
├─ src-tauri/                    # backend (Rust, edition 2024)
│  ├─ src/main.rs                # windows_subsystem entry, calls veil_lib::run()
│  ├─ src/lib.rs                 # Tauri builder, PtyState, acrylic/mica blur
│  ├─ src/pty.rs                 # pty_spawn/write/resize/kill, pty-output/pty-exit events
│  ├─ src/shells.rs              # list_shells: PowerShell, CMD, Git Bash, WSL
│  ├─ src/window.rs              # win_close/minimize/maximize/fullscreen/drag/resize
│  └─ tauri.conf.json
├─ index.html
├─ package.json
├─ vite.config.ts
├─ tsconfig.json
└─ Cargo.toml
```

Frontend holds xterm.js terminals inside panes; tabs hold a layout tree of split nodes and leaf panes. Backend spawns real shells via portable-pty (ConPTY), detects shells, and exposes window commands. Frontend and backend talk through Tauri invoke commands (`pty_spawn`, `pty_write`, `pty_resize`, `pty_kill`, `list_shells`, `win_*`) and Tauri events `pty-output-{id}` and `pty-exit-{id}`.

```
UI (tabs, panes, xterm.js)
     <-> Tauri IPC (invoke + events)
     <-> Rust (PTY, shells, window commands)
     <-> shell process
```

## Tech stack

| Technology | Used for |
|---|---|
| Tauri 2 | App shell, frameless transparent window, IPC |
| Rust (edition 2024) | Backend: PTY, shell detection, window commands |
| portable-pty 0.9 | Real shell spawning via ConPTY |
| window-vibrancy 0.8 | Acrylic / Mica window blur |
| @tauri-apps/api ^2 | Frontend Tauri bindings |
| @tauri-apps/plugin-opener ^2 | Open URLs externally |
| @xterm/xterm ^6.0.0 | Terminal rendering |
| @xterm/addon-fit ^0.11.0 | Fit terminal to pane |
| @xterm/addon-webgl ^0.19.0 | GPU-accelerated rendering |
| Vite ^8.0.16 | Dev server and build |
| TypeScript ~6.0.3 | Frontend language |
| JetBrains Mono | Bundled monospace font (SIL OFL 1.1) |

## Specifications

### Window
Frameless (`decorations: false`), transparent (`transparent: true`), acrylic blur with mica fallback, 12px rounded border with 1px accent border, drag and resize with Alt. Default size 1100x700.

### Terminal
Shells detected by `shells.rs`: Windows PowerShell (`powershell.exe -NoLogo`), PowerShell 7 (`pwsh.exe -NoLogo`), CMD (`cmd.exe`), Git Bash (`bash.exe --login -i`), WSL distros (`wsl.exe -d <name>`). `TERM=xterm-256color`, `COLORTERM=truecolor`. WSL distro list is read as UTF-16LE and null characters are stripped.

### Features
Tabs, split panes with draggable dividers, themes (Catppuccin Mocha, Everforest, Nord) with saved choice, shell picker, command palette, font size control, help overlay, footer hint.

### Shortcuts

| Key | Action |
|---|---|
| Ctrl+Shift+Q | Close window |
| Ctrl+Shift+M | Minimize |
| Ctrl+Shift+F | Toggle maximize |
| F11 | Toggle fullscreen |
| Alt + left-drag | Move window |
| Alt + right-drag | Resize window |
| Ctrl+Shift+T | New tab |
| Ctrl+Shift+W | Close pane or tab |
| Ctrl+PageDown / PageUp | Next / previous tab |
| Alt+1 to Alt+9 | Jump to tab N |
| Ctrl+Shift+D | Split right |
| Ctrl+Shift+E | Split down |
| Ctrl+Alt+Arrows | Move pane focus |
| drag divider | Resize panes |
| Ctrl+Shift+S | Shell picker |
| Ctrl+Shift+Y | Cycle theme |
| Ctrl+= | Bigger font |
| Ctrl+- | Smaller font |
| Ctrl+0 | Reset font |
| Ctrl+Shift+P | Command palette |
| F1 | Show help |
| Esc | Close help |

### Settings (localStorage)
- `veil:shell` — saved default shell id
- `veil:fontSize` — saved font size
- `veil:theme` — saved theme name

### System requirements
Windows 10 or 11, WebView2 runtime.

## Install

Download from GitHub Releases: the NSIS setup `.exe` (installs per user, no admin rights needed) or the `.msi`.

The installer is unsigned, so Windows SmartScreen may show "Unknown publisher": click More info, then Run anyway.

## Build from source

Prerequisites: Node.js, Rust (stable, MSVC toolchain), WebView2 runtime.

Commands:
- `npm install`
- `npm run tauri dev` — run in development mode
- `npm run tauri build` — build release installers

Installers appear in `src-tauri/target/release/bundle/nsis` and `src-tauri/target/release/bundle/msi`.

Tip: if the NSIS or WiX download times out during `tauri build`, download the tools manually and retry.

## Project status and roadmap

| Area | Status |
|---|---|
| Window look (frameless, transparent, acrylic blur) | Code exists, build passes |
| PTY and xterm.js terminal | Code exists, build passes |
| Window shortcuts and Alt drag/resize | Code exists, build passes |
| Themes (Catppuccin, Everforest, Nord) | Code exists, build passes |
| Shell picker (PowerShell, CMD, Git Bash, WSL) | Code exists, build passes |
| Tabs | Code exists, build passes |
| Split panes | Code exists, not wired to UI |
| Command palette, font size, help overlay, footer | Code exists, not GUI-tested |
| Installer (NSIS / MSI) | Configured in tauri.conf.json, not built |

Ideas (planned, not done):
- Mouse tab bar buttons
- Settings file
- More themes
- Installer artwork

## Contributing and license

Issues and pull requests welcome.

License: not chosen yet

## Credits

xterm.js, Tauri, JetBrains Mono (SIL OFL 1.1, see src/assets/fonts/OFL.txt), Catppuccin, Everforest and Nord color palettes.


