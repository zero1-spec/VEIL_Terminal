// Command palette for Veil. No imports from other src modules — no import cycle.

export interface PaletteCommand {
  id: string;
  title: string;
  hint?: string;
  run: () => void;
  onHighlight?: () => void;
  keepsPreview?: boolean;
}

let commandsGetter: (() => PaletteCommand[]) | null = null;
let onClose: (() => void) | null = null;
let onCancel: (() => void) | null = null;

let overlay: HTMLElement | null = null;
let listEl: HTMLElement | null = null;
let rows: { el: HTMLElement; cmd: PaletteCommand }[] = [];
let selected = 0;

export function setPaletteCommands(getter: () => PaletteCommand[]): void {
  commandsGetter = getter;
}

export function setPaletteOnClose(cb: () => void): void {
  onClose = cb;
}

export function setPaletteOnCancel(cb: () => void): void {
  onCancel = cb;
}

export function isPaletteOpen(): boolean {
  return overlay !== null;
}

function renderRows(query: string): void {
  if (!listEl) return;
  listEl.innerHTML = "";
  rows = [];
  const q = query.toLowerCase();

  const all = commandsGetter ? commandsGetter() : [];
  const exact: PaletteCommand[] = [];
  const fuzzy: PaletteCommand[] = [];
  for (const cmd of all) {
    const t = cmd.title.toLowerCase();
    if (q === "" || t.includes(q)) {
      exact.push(cmd);
    } else {
      let pi = 0;
      let matched = true;
      for (const ch of q) {
        pi = t.indexOf(ch, pi);
        if (pi === -1) { matched = false; break; }
        pi += 1;
      }
      if (matched) fuzzy.push(cmd);
    }
  }
  const matched = q === "" ? all : [...exact, ...fuzzy];

  if (matched.length === 0) {
    const row = document.createElement("div");
    row.style.padding = "8px 12px";
    row.style.color = "var(--dim)";
    row.style.fontSize = "12px";
    row.textContent = "No matching command";
    listEl.appendChild(row);
    selected = 0;
    return;
  }

  for (const cmd of matched) {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.flexDirection = "row";
    row.style.padding = "8px 12px";
    row.style.cursor = "pointer";
    row.style.fontSize = "13px";

    const title = document.createElement("div");
    title.textContent = cmd.title;
    title.style.color = "var(--fg)";
    title.style.flex = "1";
    row.appendChild(title);

    if (cmd.hint) {
      const hint = document.createElement("div");
      hint.textContent = cmd.hint;
      hint.style.color = "var(--dim)";
      hint.style.fontSize = "11px";
      hint.style.whiteSpace = "nowrap";
      row.appendChild(hint);
    }

    row.addEventListener("mouseenter", () => {
      const idx = rows.findIndex((r) => r.el === row);
      if (idx !== -1 && idx !== selected) setSelected(idx);
    });

    row.addEventListener("click", () => {
      closePalette(false, cmd);
      requestAnimationFrame(() => {
        try { cmd.run(); } catch (err) { console.error(err); }
      });
    });

    listEl.appendChild(row);
    rows.push({ el: row, cmd });
  }
  setSelected(0);
}

function setSelected(idx: number): void {
  if (rows.length === 0) {
    selected = 0;
    return;
  }
  selected = ((idx % rows.length) + rows.length) % rows.length;
  rows.forEach((r, i) => {
    if (i === selected) {
      r.el.style.background = "var(--accent)";
      r.el.style.color = "var(--bg)";
      r.el.querySelectorAll("div").forEach((d) => { d.style.color = "var(--bg)"; });
    } else {
      r.el.style.background = "";
      r.el.style.color = "";
      r.el.querySelectorAll("div").forEach((d) => { d.style.color = ""; });
    }
  });
  if (listEl && rows[selected]) {
    rows[selected].el.scrollIntoView({ block: "nearest" });
    rows[selected].cmd.onHighlight?.();
  }
}

function closePalette(cancelled = true, executedCmd?: PaletteCommand): void {
  if (!overlay) return;
  const meta = overlay as unknown as {
    __keydown?: (e: KeyboardEvent) => void;
    __focusout?: (ev: FocusEvent) => void;
    __focusTimer?: number;
    __input?: HTMLInputElement;
  };
  if (meta.__keydown) window.removeEventListener("keydown", meta.__keydown, true);
  if (meta.__focusout && meta.__input) {
    meta.__input.removeEventListener("focusout", meta.__focusout);
  }
  if (meta.__focusTimer !== undefined) {
    window.clearTimeout(meta.__focusTimer);
  }
  overlay.remove();
  overlay = null;
  listEl = null;
  rows = [];
  selected = 0;
  if (cancelled || !executedCmd?.keepsPreview) onCancel?.();
  onClose?.();
}

export function togglePalette(): void {
  if (overlay) {
    closePalette();
    return;
  }

  const backdrop = document.createElement("div");
  backdrop.style.position = "fixed";
  backdrop.style.inset = "0";
  backdrop.style.zIndex = "9500";
  backdrop.style.background = "color-mix(in srgb, var(--bg) 50%, transparent)";
  backdrop.style.display = "flex";
  backdrop.style.flexDirection = "column";
  backdrop.style.alignItems = "center";
  backdrop.style.justifyContent = "flex-start";
  backdrop.style.pointerEvents = "auto";

  const box = document.createElement("div");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Command palette");
  box.style.margin = "min(12vh, 80px) auto 0 auto";
  box.style.width = "min(520px, calc(100vw - 24px))";
  box.style.maxHeight = "calc(100vh - 104px)";
  box.style.boxSizing = "border-box";
  box.style.flex = "none";
  box.style.borderRadius = "12px";
  box.style.border = "1px solid var(--accent)";
  box.style.background = "color-mix(in srgb, var(--bg) 88%, transparent)";
  box.style.color = "var(--fg)";
  box.style.fontFamily = "inherit";
  box.style.fontSize = "13px";
  box.style.overflow = "hidden";
  box.style.display = "flex";
  box.style.flexDirection = "column";

  const input = document.createElement("input");
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "Type a command...";
  input.style.width = "100%";
  input.style.padding = "10px 12px";
  input.style.background = "transparent";
  input.style.border = "none";
  input.style.borderBottom = "1px solid var(--dim)";
  input.style.color = "var(--fg)";
  input.style.font = "inherit";
  input.style.outline = "none";
  input.style.userSelect = "text";
  input.style.pointerEvents = "auto";
  input.style.caretColor = "var(--accent)";
  input.autofocus = true;

  const list = document.createElement("div");
  list.style.maxHeight = "50vh";
  list.style.overflowY = "auto";

  box.appendChild(input);
  box.appendChild(list);
  backdrop.appendChild(box);
  document.body.appendChild(backdrop);

  overlay = backdrop;
  listEl = list;
  const meta = overlay as unknown as {
    __input?: HTMLInputElement;
    __focusout?: (ev: FocusEvent) => void;
    __focusTimer?: number;
    __keydown?: (e: KeyboardEvent) => void;
  };
  meta.__input = input;

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  input.focus({ preventScroll: true });
  requestAnimationFrame(() => {
    if (overlay === backdrop) input.focus();
  });
  meta.__focusTimer = window.setTimeout(() => {
    if (overlay === backdrop) input.focus();
  }, 50);

  const onFocusOut = (ev: FocusEvent) => {
    if (overlay !== backdrop) return;
    const target = ev.relatedTarget as HTMLElement | null;
    if (target && overlay.contains(target)) return;
    if (meta.__focusTimer !== undefined) window.clearTimeout(meta.__focusTimer);
    meta.__focusTimer = window.setTimeout(() => {
      meta.__focusTimer = undefined;
      if (overlay === backdrop) input.focus();
    }, 0);
  };
  meta.__focusout = onFocusOut;
  input.addEventListener("focusout", onFocusOut);

  const handler = (e: KeyboardEvent) => {
    if (e.type !== "keydown") return;
    if (e.code === "ArrowDown") {
      e.preventDefault(); e.stopPropagation();
      setSelected(selected + 1);
      return;
    }
    if (e.code === "ArrowUp") {
      e.preventDefault(); e.stopPropagation();
      setSelected(selected - 1);
      return;
    }
    if (e.code === "Enter") {
      e.preventDefault(); e.stopPropagation();
      if (rows[selected]) {
        const cmd = rows[selected].cmd;
        closePalette(false, cmd);
        requestAnimationFrame(() => {
          try { cmd.run(); } catch (err) { console.error(err); }
        });
      }
      return;
    }
    if (e.code === "Escape") {
      e.preventDefault(); e.stopPropagation();
      closePalette();
      return;
    }
    if (e.ctrlKey && e.shiftKey && e.code === "KeyP") {
      e.preventDefault(); e.stopPropagation();
      closePalette();
      return;
    }
    // All other keys reach the input so typing works.
  };
  window.addEventListener("keydown", handler, true);
  (overlay as unknown as { __keydown?: (e: KeyboardEvent) => void }).__keydown = handler;

  input.addEventListener("input", () => {
    renderRows(input.value);
  });

  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) closePalette();
  });

  box.addEventListener("mousedown", (ev) => {
    if (ev.target !== input) ev.preventDefault();
  });

  renderRows("");
}
