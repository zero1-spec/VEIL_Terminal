# Veil Redesign Plan (`DESIGN.md`)

## Goal
Give Veil an authentic, ricing-grade Linux tiling-WM terminal look (kitty / WezTerm on Hyprland / sway with a tmux powerline status bar) running natively on Windows 11.

## Visual & UX Changes

### 1. Window & Backdrop
- **Opaque, zero-glitch frame:** Keep `"transparent": false`, `"decorations": false`, `"shadow": false`, and DWM-matched `8px` corner radius (`0px` when maximized/fullscreen).
- **Ink backdrop (`src/backdrop.ts`):** Subtle, low-contrast 4-blob aurora + film grain over solid `--bg`, capped at 30 fps, paused on window blur/minimize, 300 ms theme cross-fade.
- **Remove dead Border glow:** Delete `borderGlow`, `--glow`, and `border-idle`/`border-running`/`border-error` animations. Replace with a crisp `1px` `--accent` outer border and clean `8px` inner padding.

### 2. Tiling-WM Panes (`src/layout.ts`, `src/styles.css`)
- **Gaps & borders:** `6px` gap between split panes, `1px` border (`--accent` on active pane, `--dim` on inactive), `6px` pane corner radius.
- **Focus dimming:** Active pane at `1.0` opacity; inactive panes dim to `0.68` opacity with a `160ms` transition.
- **Divider:** `6px` hit target with a `1px` centered line that highlights `--accent` on hover/drag.

### 3. tmux / Powerline Bottom Status Bar (`src/statusbar.ts`, `src/main.ts`)
- **Tabs move into the bottom bar:** Remove the top `#tabbar` completely so the terminal gets full height.
- **Left segments:** Active shell pill (`--accent` background, `--bg` text) + clickable tab pills (`1:pwsh`, `2:wsl`, active tab highlighted).
- **Middle segment:** Current folder (`OSC 7` cwd basename or `~`).
- **Right segments:** Last command exit code (`0` or non-zero error badge), last command duration (`42ms` / `1.2s`), and `HH:MM` clock.
- **Powerline separators:** Crisp inline SVG angled chevrons so separators render sharply with or without a Nerd Font installed.

### 4. Themes & Nerd Font (`src/themes/*.json`, `src/themes.ts`)
- Add 3 Linux-favorite themes alongside `catppuccin`, `everforest`, and `nord`:
  - `tokyo-night` (`src/themes/tokyo-night.json`)
  - `gruvbox` (`src/themes/gruvbox.json`)
  - `rose-pine` (`src/themes/rose-pine.json`)
- Font stack prefers `"JetBrainsMono Nerd Font"` (if installed/dropped into `src/assets/fonts/`) and falls back to bundled `"JetBrains Mono"`.

### 5. Working Settings, Scrollback Search & Polish
- **Settings (`Ctrl+,`):** Only working controls — `Theme` select, `Atmosphere` (`0..10`), `Motion` (`on/off`), `Cursor style` (`block`/`bar`/`underline`), `Cursor blink` (`on/off`), `Border thickness` (`0..4`), and `Reset to defaults`.
- **Scrollback search (`Ctrl+Shift+H`):** Lightweight, zero-dependency buffer search bar (`src/search.ts`) using `term.buffer.active` + `term.select` + `term.scrollToLine`.
- **Help (`F1`):** Cleaned up shortcut table (removes duplicate `Ctrl+Shift+P` entry, documents `Ctrl+Shift+H`).

---

## Veil v0.2.0 Additions

### 1. Built-in Terminal Tools (`veilclock`, `veilwave`, `veiltop`)
- **Launch mechanism:** Bundled `.cmd` and POSIX shell shims in `src-tauri/resources/shims/` are prepended to `PATH` only for shells spawned by Veil (`pty_spawn`). Each shim emits a private OSC sequence (`\x1b]777;veil;<tool>\x07`) caught by `pane.ts` (`registerOscHandler(777, ...)`), opening a full-pane DOM/canvas overlay over that pane.
- **Aliases (`htop`, `cava`, `peaclock`):** Placed in a separate `aliases/` shim dir added to `PATH` only when the `Linux aliases` setting is enabled and only for names not already present on the host `PATH` (checked at spawn time so real installed tools are never shadowed).
- **Tools:**
  - `veilclock`: 5x7 pixel-digit clock, timer, and stopwatch (`q`/`Esc` quit, `m` mode, `Space` start/pause, `r` reset, `s` seconds, `h` 12/24h).
  - `veilwave`: WASAPI loopback capture via `cpal` on `default_output_device()` + Hann-windowed `rustfft` into 32–96 log-spaced bands emitted at max 30 fps (`q`/`Esc` quit, `Up`/`Down` sensitivity, `Left`/`Right` bars, `c` color style).
  - `veiltop`: `sysinfo`-backed per-core CPU bars, memory/swap bars, uptime, sortable/filterable process table (`/` filter, `F9`/`k` kill with confirm, `q`/`Esc` quit, 1s refresh only while open).

### 2. Fastfetch Integration
- Detects `fastfetch` on `PATH`, Scoop, and WinGet paths; offers `Install with winget` (`Fastfetch-cli.Fastfetch`) if missing.
- Writes a Veil-managed JSONC config to `%LOCALAPPDATA%\Veil\fastfetch.jsonc` (never modifies `~/.config/fastfetch/`), passed via `--config` by Veil's `fastfetch` shim when enabled.
- Settings panel grouped into **Look**, **Terminal**, **Tools**, and **Fastfetch** (logo, modules, separator, key style, startup run per new tab, preview button).

### 3. `veilfetch` Built-in System Info Tool
- **Binary:** Second Rust `[[bin]]` target (`src-tauri/src/bin/veilfetch.rs`) sharing `sysinfo` from `src-tauri/Cargo.toml` (no new dependencies). Built alongside `veil.exe` and placed on `PATH` (with `\\?\` stripped) for Veil-spawned shells.
- **Fast native queries (< 300 ms):** `sysinfo` for OS, host, kernel, uptime, CPU, memory, and disk; `std::net::UdpSocket` for local IP; `user32` (`EnumDisplayDevicesW`, `GetSystemMetrics`) for GPU and resolution; `kernel32` (`GetSystemPowerStatus`, `GetConsoleScreenBufferInfo`) for battery and terminal width; direct directory counts for Scoop / WinGet / Chocolatey packages.
- **Config & theming:** Reads `%LOCALAPPDATA%\Veil\veilfetch.json` (written by Veil settings, containing logo, position, modules, separator, key style, `followTheme`, and current theme RGB/font). Supports `--config <file>`, `--logo <name>`, `--no-logo`, `--help`, `NO_COLOR`, and drops the logo on narrow/piped outputs.
- **Aliases & Settings:** `neofetch` (and `fastfetch` only when real fastfetch is not installed) alias to `veilfetch` when `Linux aliases` is ON. Settings panel adds an `Engine` selector (`veilfetch` | `fastfetch`) and Veilfetch options while keeping the existing fastfetch integration intact.

### 4. Custom Image Logo (`veilfetch` & `fastfetch`)
- **Conversion (`src/logo.ts`):** Pure HTML5 `<canvas>` + `<input type="file">` (no new dependencies). Resizes to `16..60` columns keeping aspect ratio; supports `"colour"` (half-block `▀`/`▄` with true-colour fg/bg), `"ascii"` (true-colour density ramp), and `"mono"` (theme `--accent` ramp), plus background removal (alpha `< 128` or corner-colour distance), brightness, contrast, and invert. Empty pixels emit plain spaces with default terminal background.
- **Storage (`src-tauri/src/fastfetch.rs`):** `save_custom_logo` validates `<= 200 KB` and writes `%LOCALAPPDATA%\Veil\logo.ansi`; `clear_custom_logo` removes it. `Reset to defaults` leaves `logo.ansi` untouched unless `Clear` is clicked.
- **Rendering (`veilfetch.rs`):** Reads `logo.ansi` when `logo = "custom"`, strips ANSI for visible-width measurement and `NO_COLOR` fallback, pads lines evenly with `\x1b[0m` reset, falls back silently to `"veil"` if missing/invalid, and drops on narrow/piped outputs.
- **Fastfetch:** Passes `"logo": { "type": "file", "source": "<logo.ansi>" }` when `logo = "custom"` and `logo.ansi` exists.

### 5. Real Image Logo via xterm.js Decorations (`veilfetch` + `pane.ts`)
- **Host detection (`pty.rs`):** Sets `VEIL_TERM=1` for Veil-spawned shells so `veilfetch` knows the terminal supports `OSC 777;veil;logo;<cols>;<rows>`. If `VEIL_TERM != 1`, piped, narrow, `NO_COLOR`, or `logo.png` is missing, `veilfetch` falls back to the built-in `"veil"` logo (never leaving an empty gap).
- **Image processing & storage (`src/logo.ts`, `fastfetch.rs`):** Crops the chosen image (`cover` with `cropX`/`cropY` `0..100`% and optional rounded corners), resizes to `<= 512 px` on the long side, re-encodes as PNG, and saves to `%LOCALAPPDATA%\Veil\logo.png` (validated PNG header, max `2 MB`, no path traversal). Existing text-art conversion (`logo.ansi`) is kept as the `"art"` fallback style.
- **OSC & Decoration (`veilfetch.rs`, `src/pane.ts`):** `veilfetch` prints `\x1b]777;veil;logo;<cols>;<rows>\x07` once at the top-left of the reserved blank logo box (`cols` spaces × `rows` lines). `pane.ts` catches it, anchors an `IMarker` + `IDecoration` (`width: cols, height: rows`) at that line, and renders the cached `logo.png` `<img>` inside `onRender` (`pointer-events: none`). Active decorations are capped (max 8 per pane) and disposed on clear/reset or `disposePane`.
