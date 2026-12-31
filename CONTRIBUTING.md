# Contributing to Veil

Thanks for helping improve Veil!

## Running locally

1. Install prerequisites: Node.js, Rust (stable, MSVC toolchain), and Microsoft Edge WebView2 runtime.
2. Install frontend dependencies:
   ```bash
   npm install
   ```
3. Launch the app in development mode:
   ```bash
   npm run tauri dev
   ```
4. Verify builds before opening a PR:
   ```bash
   cargo check --manifest-path src-tauri/Cargo.toml
   npm run build
   ```

## Code style

- Keep changes small, focused, and free of circular imports (`src/tabs.ts`, `src/settings.ts`, and `src/help.ts` stay dependency-free of other app modules).
- Keep the xterm.js background `"rgba(0,0,0,0)"` so `#ink-backdrop` remains visible behind text.
- Run shortcut actions only on `keydown` (`keyup`/`keypress` must be swallowed without re-running actions).
- Do not add frameworks (no React/Vue) or extra dependencies without discussion.

## Reporting bugs

- Check `docs/BUGS.md` and `docs/TEST.md` first.
- Include your Windows version/build, active shell (PowerShell, CMD, Git Bash, or WSL), and steps to reproduce.
- If a check in `docs/TEST.md` fails, include the line number and what you observed.
