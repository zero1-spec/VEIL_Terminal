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
13. **Built-in tools (`veilclock`, `veilwave`, `veiltop`):** Type `veilclock`, `veilwave`, or `veiltop` in PowerShell, CMD, or Git Bash; each opens as a full-pane overlay, captures keys, and returns focus to the shell on `q`/`Esc`.
14. **Linux aliases:** With `Linux aliases` ON in Settings -> Tools, typing `peaclock`, `cava`, or `htop` opens the built-in tool unless a real program of that name is already on `PATH`.
15. **veilwave audio:** Play music/video on the default Windows output device and run `veilwave`; verify bars react (`↑`/`↓` sensitivity, `←`/`→` 32–96 bars, `c` colour style) and stop cleanly on `q`.
16. **veiltop monitor:** Run `veiltop`; verify per-core CPU, MEM, SWP, `/` filter, `c`/`m`/`p`/`n` sort, and `F9`/`k` kill confirm prompt.
17. **Fastfetch (`Ctrl+,` -> Fastfetch):** Verify detection status (or `Install with winget`), toggle modules/logo/separator, click `Preview`, and test `Run on new tab` when opening a new tab.
18. **Launchers without `\\?\`:** Run `Get-Command veiltop` in PowerShell; verify the path has no `\\?\` prefix and `veiltop`, `veilclock`, `veilwave`, `fastfetch` (and aliases `htop`, `cava`, `peaclock` when enabled) open immediately without `"The system cannot find the path specified"`.
19. **No doubled input or paste:** Open a new CMD tab from the shell picker (`Ctrl+Shift+S` -> CMD -> `Enter`) and type characters; each keystroke appears once. Press `Ctrl+V` with multi-line text in the clipboard; it pastes once.
20. **veilfetch in shells & piped:** Run `veilfetch` in PowerShell, CMD, and Git Bash; verify logos (`veil`, `windows`, `small`, `none`), theme colours, module toggles, and `veilfetch | more` (drops logo cleanly on narrow/piped output without ANSI garbage).
21. **veilfetch Engine & Run on new tab:** In Settings (`Ctrl+,`) -> Veilfetch, toggle modules/logo/position, click `Preview`, and verify `Run on new tab` runs the selected engine once per new tab (never in WSL or splits).
22. **neofetch / fastfetch aliases:** With `Linux aliases` ON, verify `neofetch` runs `veilfetch` (and `fastfetch` uses real fastfetch if installed, never shadowing it).
23. **System info auto-run (`Run on startup & tabs`):** Enable `Run on startup & tabs` in Settings (`Ctrl+,`) -> System info, restart Veil, and verify it runs once after the first tab's prompt appears and once in each new tab (`Ctrl+Shift+T` / shell picker), but NOT in splits (`Ctrl+Shift+D/E`) or WSL tabs.
24. **Custom image logo (`veilfetch` & `fastfetch`):** In Settings (`Ctrl+,`) -> System info -> Logo -> `Custom image`, test a PNG with transparency, a JPG photo, and a small icon across `colour`, `ascii`, and `mono` styles, width `16..60`, `Remove bg`, `Brightness`, `Contrast`, and `Invert`; verify live preview and `Preview` button.
25. **Custom logo edge cases:** Verify `NO_COLOR=1 veilfetch` uses ASCII fallback, narrow/piped `veilfetch | more` drops the logo, deleting `%LOCALAPPDATA%\Veil\logo.ansi` silently falls back to `veil`, and `Reset to defaults` preserves `logo.ansi` until `Clear` is clicked (test in installed release build too).
26. **Real image logo (`Custom image` -> `Real image (PNG)`):** Test with a dark photo, a transparent PNG, and a tiny icon; adjust `Width (cols)`, `Crop X/Y (%)`, and `Rounded`, then click `Preview` and verify the real image renders inside the terminal.
28. **Installed release (`veilfetch`):** In the NSIS/MSI install, verify `veilfetch.exe` is in the install folder, `veilfetch` runs, Preview works, and `Run on startup & tabs` auto-runs.
