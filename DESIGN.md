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
