// Help overlay for Veil shortcuts. No imports from other src modules — no import cycle.

let overlay: HTMLElement | null = null;
let onClose: (() => void) | null = null;

export function isHelpOpen(): boolean {
  return overlay !== null;
}

export function setHelpOnClose(cb: () => void): void {
  onClose = cb;
}

function buildContent(): HTMLElement {
  const box = document.createElement("div");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Veil keyboard shortcuts");
  box.style.width = "min(560px, calc(100vw - 24px))";
  box.style.maxHeight = "calc(100vh - 32px)";
  box.style.boxSizing = "border-box";
  box.style.overflowY = "auto";
  box.style.padding = "16px";
  box.style.borderRadius = "8px";
  box.style.border = "1px solid var(--accent)";
  box.style.background = "var(--bg)";
  box.style.color = "var(--fg)";
  box.style.fontFamily = "inherit";
  box.style.fontSize = "13px";
  box.style.display = "flex";
  box.style.flexDirection = "column";
  box.style.gap = "12px";

  const title = document.createElement("h2");
  title.textContent = "Veil shortcuts";
  title.style.margin = "0 0 8px 0";
  title.style.fontSize = "18px";
  title.style.color = "var(--fg)";
  box.appendChild(title);

  const groups: [string, [string, string][]][] = [
    [
      "Window",
      [
        ["Ctrl+Shift+Q", "Close window"],
        ["Ctrl+Shift+M", "Minimize"],
        ["Ctrl+Shift+F", "Maximize"],
        ["F11", "Fullscreen"],
        ["Alt+drag", "Move window"],
        ["Alt+right-drag", "Resize window"],
      ],
    ],
    [
      "Tabs",
      [
        ["Ctrl+Shift+T", "New tab"],
        ["Ctrl+Shift+W", "Close pane or tab"],
        ["Ctrl+PageDown / PageUp", "Next or previous tab"],
        ["Alt+1 to Alt+9", "Jump to tab"],
      ],
    ],
    [
      "Panes",
      [
        ["Ctrl+Shift+D", "Split right"],
        ["Ctrl+Shift+E", "Split down"],
        ["Ctrl+Alt+Arrows", "Move focus"],
        ["drag the divider", "Resize panes"],
      ],
    ],
    [
      "Shell and look",
      [
        ["Ctrl+Shift+S", "Shell picker"],
        ["Ctrl+Shift+Y", "Cycle theme"],
        ["Ctrl+=", "Bigger font"],
        ["Ctrl+-", "Smaller font"],
        ["Ctrl+0", "Reset font"],
        ["Ctrl+C / Ctrl+Shift+C", "Copy selection (or SIGINT)"],
        ["Ctrl+V / Ctrl+Shift+V", "Paste from clipboard"],
        ["Ctrl+Shift+H", "Toggle scrollback search"],
        ["Enter / Shift+Enter", "Next / previous search match"],
        ["Esc (in search)", "Close search"],
        ["veilfetch / veilclock / veilwave / veiltop / veilmatrix", "Built-in tools (run in shell or Ctrl+Shift+P)"],
        ["veilcat [id|path] / icat", "Crisp image viewer (f fit · +/- zoom · b bg · drop file)"],
        ["veildiff [a b] / diff", "Diff viewer (u unified · n/N jump · e edit)"],
        ["config edit / show / set / export", "Kitty-style veil.conf editor & live controls"],
        ["stickers / veilfetch --sticker", "Open original veilfetch Sticker Gallery"],
        ["veilmatrix keys", "c color · m charset · ↑/↓ speed · ←/→ density · b glow · Space pause · q/Esc quit"],
        ["Ctrl+Shift+P", "Command palette"],
        ["Ctrl+,", "Settings"],
      ],
    ],
    [
      "Help",
      [
        ["F1 or Esc", "Close this help"],
      ],
    ],
  ];

  for (const [heading, items] of groups) {
    const h = document.createElement("h3");
    h.textContent = heading;
    h.style.margin = "10px 0 4px 0";
    h.style.fontSize = "12px";
    h.style.color = "var(--dim)";
    h.style.textTransform = "uppercase";
    h.style.letterSpacing = "0.5px";
    box.appendChild(h);

    const list = document.createElement("div");
    list.style.display = "grid";
    list.style.gridTemplateColumns = "repeat(auto-fit, minmax(180px, 1fr))";
    list.style.gap = "6px 12px";
    list.style.fontSize = "13px";
    for (const [key, desc] of items) {
      const k = document.createElement("div");
      k.textContent = key;
      k.style.color = "var(--accent)";
      k.style.fontFamily = '"JetBrains Mono", "Cascadia Mono", Consolas, monospace';
      k.style.fontSize = "12px";
      k.style.overflowWrap = "anywhere";
      list.appendChild(k);
      const d = document.createElement("div");
      d.textContent = desc;
      d.style.color = "var(--fg)";
      list.appendChild(d);
    }
    box.appendChild(list);
  }

  const closeHint = document.createElement("div");
  closeHint.textContent = "Press F1 or Esc to close. Click backdrop to dismiss.";
  closeHint.style.marginTop = "8px";
  closeHint.style.fontSize = "11px";
  closeHint.style.color = "var(--dim)";
  closeHint.style.fontStyle = "italic";
  box.appendChild(closeHint);

  return box;
}

export function toggleHelp(): void {
  if (overlay) {
    closeHelp();
    return;
  }

  const backdrop = document.createElement("div");
  backdrop.style.position = "fixed";
  backdrop.style.inset = "0";
  backdrop.style.zIndex = "9000";
  backdrop.style.background = "color-mix(in srgb, var(--bg) 60%, transparent)";
  backdrop.style.display = "flex";
  backdrop.style.alignItems = "center";
  backdrop.style.justifyContent = "center";
  backdrop.style.pointerEvents = "auto";

  const box = buildContent();
  box.style.maxWidth = "560px";
  box.style.maxHeight = "80vh";

  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  overlay = backdrop;

  const handler = (e: KeyboardEvent) => {
    if (e.type !== "keydown") return;
    if (e.code === "Escape" || e.code === "F1") {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) close();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  const close = () => {
    if (!overlay) return;
    window.removeEventListener("keydown", handler, true);
    overlay.remove();
    overlay = null;
    onClose?.();
  };

  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) close();
  });

  window.addEventListener("keydown", handler, true);
  (overlay as unknown as { __close?: () => void }).__close = close;
}

export function closeHelp(): void {
  if (!overlay) return;
  const close = (overlay as unknown as { __close?: () => void }).__close;
  if (close) {
    close();
  } else {
    overlay.remove();
    overlay = null;
  }
}
