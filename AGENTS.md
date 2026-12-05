# Veil agent rules

You are building Veil, a Windows 11 terminal emulator. Follow VEIL_SPEC.md in the project root.

Rules:
1. Work on ONE phase at a time. Never start the next phase unless I say so.
2. Stack is fixed: Tauri 2, xterm.js (+webgl, fit addons), portable-pty, window-vibrancy, Vite + TypeScript. Do not swap or add frameworks (no React/Vue) without asking.
3. Before writing code, list the files you will create or change. Keep changes small and focused.
4. Never rewrite a whole file; small edits only.
5. After each change, run `npm run tauri dev` or `cargo check` and fix errors before continuing.
6. Never invent crate or npm API names. If unsure, check the docs or Cargo.toml / package.json versions first.
7. Terminal background must ALWAYS be transparent. Never set an opaque xterm theme.background. (buildXtermTheme returns background "rgba(0,0,0,0)", styles.css sets transparent !important on .xterm/.xterm-viewport/.xterm-screen/.xterm-rows, pane.ts keeps allowTransparency: true.)
8. Do not run destructive commands (delete, git reset --hard, format). Ask first.
9. No circular imports. tabs.ts has no imports; tab state lives only in main.ts.
10. xterm calls the custom key handler for keydown, keyup and keypress. Shortcut actions must run only on e.type === "keydown"; keyup/keypress must be swallowed without running the action.
11. Never claim a GUI feature works without running the app: say "builds, not tested in the window".
12. At the end of every task STOP and wait.
