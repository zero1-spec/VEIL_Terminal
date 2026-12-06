# BUGS.md — Veil audit (2026-12-06)

Build evidence:
- `cargo check`: exit 0 (0 warnings, both `veil` and `veilfetch` bins)
- `cargo clippy`: 0 warnings (`-D warnings`)
- `npm run build`: exit 0 (tsc 0 errors, vite 34 modules)

## Audit Findings (2026-12-06)

| ID | Severity | File:line | Problem | Status |
|---|---|---|---|---|
| A1 | High | `src/pane.ts` | `Ctrl+C` sent `\x03` even when text was selected; `Ctrl+V` / `Ctrl+Shift+C/V` clipboard copy/paste not implemented. | Fixed (build passes, not GUI-tested) |
| A2 | Medium | `src/pane.ts` | `ResizeObserver` was not disconnected in `disposePane`, `glowTimer` was not cleared, resize lacked ~50 ms debounce, and hidden tabs (`0x0` container) could trigger `fit()`. | Fixed (build passes, not GUI-tested) |
| A3 | Medium | `src/main.ts` | `spawnShellInPane` did not `await` `listen()` promises before `invoke("pty_spawn")`, risking lost early shell output. | Fixed (build passes, not GUI-tested) |
| A4 | Medium | `src-tauri/src/shells.rs` | `list_shells` was synchronous, running `where.exe` and `wsl.exe` on the main thread. | Fixed (cargo check passes) |
| A5 | Low | `src/pane.ts` | `disposePane` could invoke `pty_kill` twice if `pane.ptyId` was not nulled immediately. | Fixed (build passes, not GUI-tested) |
| A6 | Low | `src/terminal.ts`, `window.rs`, `main.ts` | Unused `src/terminal.ts` and leftover `eprintln!` / `"DEBUG create tab failed"` logs. | Fixed (deleted `terminal.ts`, removed logs) |
| A7 | Low | `src/main.ts`, `src/help.ts` | `pickerOpen()` omitted `isSearchOpen()`, command palette omitted `Search scrollback (Ctrl+Shift+H)`, and `help.ts` lacked copy/paste rows. | Fixed (build passes, not GUI-tested) |
| A9 | High | `src-tauri/src/pty.rs`, `resources/shims/` | Tauri `resource_dir()` returned a `\\?\` verbatim path, breaking `.cmd` shims in `cmd.exe`/`powershell.exe`; shims also spawned `powershell.exe` slowly. | Fixed (`strip_verbatim_prefix` + zero-PowerShell `<NUL set /p` `.cmd` shims; not GUI-tested) |
| A10 | High | `src/pane.ts`, `src/main.ts` | `Ctrl+V` pasted twice (missing `event.preventDefault()`, so native `paste` also fired); shell-picker new tabs spawned twice on the same pane (`onData` attached twice -> doubled keys). | Fixed (`event.preventDefault()` on `Ctrl+V`, `createTab(shellOverride)` single spawn, `onDataDispose`; not GUI-tested) |
| A11 | Low | `src/settings.ts`, `src/main.ts` | Settings UI duplicated Veilfetch/Fastfetch sections, and `runAtStartup` ran on first output chunk instead of waiting for prompt settle. | Fixed (merged into `System info` section, 250 ms output-settle debounce; not GUI-tested) |

## Previously Fixed
- **B1, B3, B4:** Fixed (`npm run build` passes; `tabs.ts` has no imports and tab state lives only in `main.ts`; key auto-repeat works).
- **B2, B5–B13:** Resolved in earlier consolidation (`setTabActions`, `isAppShortcut` D/E, `renderTab` inside `tab.container`, `switchToTab`, `closePaneById`). Not yet GUI-verified by user.
