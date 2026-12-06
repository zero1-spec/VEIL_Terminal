# Veil Verification Checklist (`TEST.md`)

Run `npm run tauri dev` and verify each line below. Report any line number that fails.

1. **Startup & opaque window:** App opens frameless with `8px` rounded corners, `1px` accent border, NO white slivers at any corner or edge, and a shell prompt (`PowerShell`) ready for input.
2. **Ink backdrop:** Subtle aurora glow + faint film grain appear behind the text; text contrast is crisp and readable.
3. **tmux status bar (bottom):** Shows `λ <shell>`, `1:<shell>` tab pill, current folder (`~` or cwd), and `HH:MM` clock on the right with angled powerline chevrons. No top tab bar.
4. **Tabs (`Ctrl+Shift+T`, `Ctrl+Shift+W`, `Alt+1..9`, `Ctrl+PgUp/PgDn`):** Opening a second tab adds `2:<shell>` to the bottom status bar and highlights the active tab; clicking a tab pill switches tabs.
5. **Tiling-WM splits (`Ctrl+Shift+D` right, `Ctrl+Shift+E` down):** Splits show a `6px` gap, `1px` `--accent` border on the active pane, `1px` `--dim` border on inactive panes, and inactive panes dim to `68%` opacity. `Ctrl+Alt+Arrows` moves focus.
6. **Themes (`Ctrl+Shift+Y`):** Cycles through all 6 themes (`catppuccin`, `everforest`, `nord`, `tokyo-night`, `gruvbox`, `rose-pine`) with a 300 ms backdrop cross-fade and no white corner flash.
7. **Settings (`Ctrl+,`):** Opens a clean panel with `Theme`, `Atmosphere` (`0..10`), `Border thickness` (`0..4`), `Cursor style` (`block`/`bar`/`underline`), `Cursor blink` (`on`/`off`), `Motion` (`on`/`off`), and `Reset to defaults`. No dead `Border glow` or `Corner radius` sliders. Setting `Atmosphere` to `0` makes the background flat solid `--bg`.
8. **Scrollback search (`Ctrl+Shift+H`):** Opens the top-right search bar, highlights matches in the terminal buffer (`Enter` / `Shift+Enter` jumps next/prev, `Esc` closes).
9. **Help (`F1`):** Opens the shortcut overlay with no duplicate `Ctrl+Shift+P` row; `Esc` or `F1` closes it.
10. **Drag, resize, maximize & fullscreen:** `Alt+left-drag` move, `Alt+right-drag` resize, `Ctrl+Shift+F` maximize, and `F11` fullscreen all run smoothly with zero glitches; maximized/fullscreen corners square off cleanly.
11. **Copy & paste (`Ctrl+C`, `Ctrl+V`, `Ctrl+Shift+C/V`):** With text selected, `Ctrl+C` copies and clears selection; with no selection, `Ctrl+C` sends SIGINT (`^C`). `Ctrl+V` pastes single- and multi-line text cleanly.
12. **Shell exit & cleanup:** Typing `exit` in a shell closes its pane/tab cleanly; quitting Veil leaves no orphaned `powershell.exe`/`pwsh.exe`/`cmd.exe`/`wsl.exe` processes.
