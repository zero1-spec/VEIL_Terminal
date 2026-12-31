# Veil: Windows 11 Terminal Emulator (Project Spec for Cline)

Is file ko project root mein `VEIL_SPEC.md` naam se rakho. Cline ko har phase ke start mein bolo: "Read VEIL_SPEC.md and .clinerules, then do Phase N only."

---

## 0. Goal

Ek **asli terminal emulator** jo Windows 11 par PowerShell, CMD, WSL distros, Git Bash aur koi bhi shell chala sake. Look: frameless, blurred (Acrylic/Mica), rounded corners, patli accent border, monospace font. **Koi title bar ya minimize/maximize/close buttons nahi.** Sab kuch keyboard shortcuts se.

## 1. Stack (fixed, change mat karna)

| Part | Choice | Kaam |
|---|---|---|
| App shell | Tauri 2 (Rust) | Frameless transparent window, small binary |
| Terminal UI | xterm.js + WebGL addon + fit addon | Rendering, Unicode, braille, selection |
| PTY | `portable-pty` crate (ConPTY) | Real shells spawn karna |
| Blur | `window-vibrancy` crate | Acrylic / Mica |
| Frontend | Vite + TypeScript (no heavy framework) | UI chhota rakho |
| Config | TOML (`config.toml`) + JSON themes | User settings |
| Font | JetBrains Mono (bundled, woff2) | Same look |

## 2. Folder structure

```
veil/
├─ .clinerules
├─ VEIL_SPEC.md
├─ src/                      # frontend
│  ├─ main.ts
│  ├─ terminal.ts            # xterm setup, one instance per pane
│  ├─ tabs.ts                # tab state
│  ├─ panes.ts               # split layout tree
│  ├─ keybindings.ts         # all shortcuts, config driven
│  ├─ theme.ts               # apply theme to CSS vars + xterm theme
│  ├─ palette.ts             # command palette (Ctrl+Shift+P)
│  ├─ styles.css
│  └─ themes/ catppuccin.json everforest.json nord.json
├─ src-tauri/
│  ├─ tauri.conf.json
│  ├─ capabilities/
│  └─ src/
│     ├─ main.rs
│     ├─ pty.rs              # spawn/write/resize/kill, events to frontend
│     ├─ shells.rs           # detect PowerShell, CMD, WSL, Git Bash
│     ├─ window.rs           # vibrancy, drag, resize, minimize/maximize/close commands
│     └─ config.rs           # load config.toml
└─ package.json
```

## 3. Look (visual spec)

- Window: `decorations: false`, `transparent: true`, `shadow: true`, default 1100x700.
- Container: `border-radius: 12px`, `border: 1px solid var(--accent)`, background `rgba(bg, 0.55)`.
- Blur: `apply_acrylic` (fallback `apply_mica`, fallback no blur). Config option `blur = "acrylic" | "mica" | "none"`.
- Padding andar 16px, scrollbar hidden ya ultra-thin.
- Bottom par optional hint bar (toggle with a shortcut): `Ctrl+Shift+T new tab · Ctrl+Shift+D split · Ctrl+Shift+P palette`.

### Themes (CSS variables + xterm ANSI colours)

```json
// catppuccin (Mocha)
{ "bg": "#1e1e2e", "fg": "#cdd6f4", "accent": "#b4befe", "cursor": "#f5e0dc",
  "selection": "#45475a", "dim": "#6c7086",
  "ansi": ["#45475a","#f38ba8","#a6e3a1","#f9e2af","#89b4fa","#f5c2e7","#94e2d5","#bac2de",
           "#585b70","#f38ba8","#a6e3a1","#f9e2af","#89b4fa","#f5c2e7","#94e2d5","#a6adc8"] }

// everforest (dark, medium)
{ "bg": "#2d353b", "fg": "#d3c6aa", "accent": "#83c092", "cursor": "#d3c6aa",
  "selection": "#475258", "dim": "#859289",
  "ansi": ["#475258","#e67e80","#a7c080","#dbbc7f","#7fbbb3","#d699b6","#83c092","#d3c6aa",
           "#475258","#e67e80","#a7c080","#dbbc7f","#7fbbb3","#d699b6","#83c092","#d3c6aa"] }

// nord
{ "bg": "#2e3440", "fg": "#d8dee9", "accent": "#88c0d0", "cursor": "#d8dee9",
  "selection": "#434c5e", "dim": "#4c566a",
  "ansi": ["#3b4252","#bf616a","#a3be8c","#ebcb8b","#81a1c1","#b48ead","#88c0d0","#e5e9f0",
           "#4c566a","#bf616a","#a3be8c","#ebcb8b","#81a1c1","#b48ead","#8fbcbb","#eceff4"] }
```

## 4. Shells (shells.rs)

Auto-detect karke profile list banao:

| Profile | Command |
|---|---|
| PowerShell 7 | `pwsh.exe` (agar PATH mein ho) |
| Windows PowerShell | `powershell.exe -NoLogo` |
| CMD | `cmd.exe` |
| WSL (default) | `wsl.exe` |
| WSL specific distro | `wsl.exe -d <name>` (list: `wsl.exe -l -q`) |
| Git Bash | `C:\Program Files\Git\bin\bash.exe --login -i` |

Dhyan do: `wsl.exe -l -q` ka output **UTF-16LE** hota hai, decode karke null characters hatao. User `config.toml` mein custom profiles bhi add kar sake:

```toml
default_profile = "powershell"
[[profiles]]
name = "dev-ubuntu"
command = "wsl.exe"
args = ["-d", "Ubuntu"]
cwd = "~"
```

## 5. PTY layer (pty.rs)

- Commands: `pty_spawn(profile, cols, rows) -> id`, `pty_write(id, data)`, `pty_resize(id, cols, rows)`, `pty_kill(id)`.
- Output ko reader thread se Tauri event `pty-output-{id}` ke through frontend bhejo (batch karo, har byte par event mat bhejo, ~8ms ya 16KB chunks).
- Shell exit par event `pty-exit-{id}` bhejo, frontend tab/pane band kare (ya "process exited" dikhaye).
- Env set karo: `TERM=xterm-256color`, `COLORTERM=truecolor`.

## 6. Keyboard shortcuts

Terminal mein plain keys shell ko jaati hain, isliye app shortcuts **Ctrl+Shift** se shuru hote hain.

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+T` | New tab (default profile) |
| `Ctrl+Shift+W` | Close pane/tab |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / previous tab |
| `Alt+1..9` | Jump to tab |
| `Ctrl+Shift+D` | Split right |
| `Ctrl+Shift+E` | Split down |
| `Alt+Arrow` | Pane focus move |
| `Ctrl+Shift+P` | Command palette (profiles, themes, actions) |
| `Ctrl+Shift+Y` | Theme cycle |
| `Ctrl+Shift+C` / `Ctrl+Shift+V` | Copy / paste |
| `Ctrl+C` | Selection ho to copy, warna SIGINT shell ko |
| `Ctrl+Shift+F` | Search in scrollback |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Font zoom in / out / reset |
| `F11` | Fullscreen toggle |
| `Ctrl+Shift+M` | Minimize |
| `Ctrl+Shift+X` | Maximize / restore |
| `Ctrl+Shift+Q` | Quit app (confirm agar running process ho) |
| `Alt + Left-drag` | Window move |
| `Alt + Right-drag` | Window resize |
| `Ctrl+Shift+H` | Toggle hint bar |

Saare keybindings `config.toml` se remap ho sakein.

## 7. Window control (window.rs)

- Tauri commands: `win_minimize`, `win_toggle_maximize`, `win_close`, `win_fullscreen`, `win_start_drag`, `win_start_resize(direction)`.
- Alt+drag: mousedown par `startDragging()` call karo.
- Frameless resize ke liye 6px invisible edge handles chaaro kinaron aur corners par.
- Win11 snap layouts (Win+Arrow) kaam karne chahiye. Test karo.

## 8. Known problems (inko dhyan mein rakho)

- Acrylic ke saath drag/resize laggy ho sakta hai, `blur = "mica"` ya `"none"` fallback do.
- Transparent window par WebView2 background transparent rakhna padta hai, warna white flash aata hai.
- Focus: `Alt` akela dabane par Windows menu focus kar sakta hai, `keydown` par preventDefault karo.
- IME/international input: xterm ko `allowProposedApi` ke saath test karo.
- ConPTY resize ke time kabhi kabhi flicker hota hai, resize ko debounce karo (~50ms).

## 9. Phases (ek time mein ek)

Har phase ke end mein **acceptance check** pass hona chahiye tabhi agle par jao.

**Phase 1: Window and look**
Blank Tauri 2 + Vite TS app, frameless transparent window, Acrylic, rounded border, theme CSS variables, bundled JetBrains Mono.
Check: `npm run tauri dev` par blurred rounded window dikhe, koi title bar na ho.

**Phase 2: One working terminal**
xterm.js + WebGL + fit, `portable-pty` se `powershell.exe` spawn, input/output/resize.
Check: `dir`, `cls`, arrow keys, Ctrl+C, window resize sab sahi chalein.

**Phase 3: Window shortcuts**
Minimize/maximize/close/fullscreen shortcuts, Alt+drag move, Alt+right-drag resize, edge resize handles.
Check: bina mouse buttons ke poori window control ho.

**Phase 4: Shell profiles**
shells.rs detection, CMD, WSL (distro list), Git Bash, `config.toml` custom profiles, new-tab with profile.
Check: PowerShell, CMD, WSL Ubuntu teeno tabs mein chalein.

**Phase 5: Tabs and splits**
Tab bar (minimal, auto-hide jab ek hi tab ho), split panes, focus movement, tab close on shell exit.

**Phase 6: Themes and config**
Catppuccin/Everforest/Nord JSON, theme cycle, command palette, font size/opacity config, config hot-reload.

**Phase 7: Quality**
Copy/paste behaviour, scrollback search, clickable URLs, hint bar, confirm-on-quit, crash-safe PTY cleanup.

**Phase 8: Package**
App icon, `tauri build` se NSIS/MSI installer, optional "Open Veil here" context menu entry, auto-start option.

**Optional Phase 9: flow-style dashboard mode**
Built-in network monitor view (`sysinfo` crate), braille graph (U+2800 block, 2x4 dots per char), pixel-block big digits.

## 10. Definition of done

- 3 shells (PowerShell, CMD, WSL) stable chalte hain, resize/scrollback/colours sahi.
- Koi visible window buttons nahi, sab shortcuts se.
- 3 themes switch hoti hain bina restart ke.
- `tauri build` installer banata hai aur fresh Windows 11 par chalta hai.

---

# Appendix A: `.clinerules` (project root mein rakho)

```
You are building Veil, a Windows 11 terminal emulator. Follow VEIL_SPEC.md.

Rules:
1. Work on ONE phase at a time. Never start the next phase unless I say so.
2. Stack is fixed: Tauri 2, xterm.js (+webgl, fit addons), portable-pty, window-vibrancy, Vite + TypeScript. Do not swap or add frameworks (no React/Vue) without asking.
3. Before writing code, list the files you will create or change. Keep changes small and focused.
4. Never rewrite a whole file when a small edit is enough.
5. After each change, run `npm run tauri dev` or `cargo check` and fix errors before continuing.
6. Never invent crate or npm API names. If unsure, check the docs or Cargo.toml / package.json versions first.
7. Do not run destructive commands (delete, git reset --hard, format). Ask first.
8. At the end of each phase, report: what works, what is not done, and how I can test it.
```

# Appendix B: Phase prompts (copy-paste)

**Phase 1**
```
Read VEIL_SPEC.md and .clinerules. Do Phase 1 only.
Create a Tauri 2 + Vite + TypeScript project. Make the window frameless and transparent with Acrylic blur via window-vibrancy, 12px rounded corners, 1px accent border, and theme CSS variables (Catppuccin default). Bundle JetBrains Mono. No terminal yet. Tell me how to test.
```

**Phase 2**
```
Do Phase 2 only. Add xterm.js (WebGL + fit addon) and portable-pty. Spawn powershell.exe, stream output to the frontend in batched events, send keystrokes back, handle resize (debounced). Keep the Phase 1 look intact.
```

**Phase 3**
```
Do Phase 3 only. Add Tauri commands for minimize/maximize/close/fullscreen and Alt+left-drag move, Alt+right-drag resize, plus invisible edge resize handles. Shortcuts as listed in section 6. Make sure Alt alone does not trigger the Windows menu.
```

**Phase 4 onwards**: same pattern, "Do Phase N only" aur spec ka relevant section mention karo.

---

# Appendix C: Cline ke saath tips

- **Model**: `gemini-flash-lite` sasta hai lekin Rust + Tauri + PTY jaise kaam mein galtiyan karega. Phase 1-2 aur Rust ke kaam (pty.rs, window.rs) ke liye `gemini-flash` ya `gemini-pro` use karo, simple UI/CSS kaam ke liye flash-lite chalega.
- **Plan mode pehle**: har phase Plan mode mein shuru karo, plan padho, phir Act par jao.
- **Auto-approve**: `Commands` aur `Edit` ka auto-approve band rakho jab tak project stable na ho. Agent galat command chala sakta hai.
- **Git**: Phase 1 se pehle `git init`, har phase ke baad commit karo. Kuch toot jaye to rollback aasan hoga.
- **Context chhota rakho**: har phase ke baad naya Cline task shuru karo, purana context lamba hone par model bhatakne lagta hai.
- **Prerequisites install karo**: Node.js LTS, Rust (rustup, MSVC toolchain), Visual Studio Build Tools (C++ workload), WebView2 runtime (Win11 mein already hota hai).
