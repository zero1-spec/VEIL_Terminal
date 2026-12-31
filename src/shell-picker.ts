// Shell picker overlay. No imports from other src modules — no import cycle.

export interface ShellPickerItem {
  id: string;
  name: string;
  program: string;
  args: string[];
}

export interface ShellPickerCallbacks {
  onSelect: (shell: ShellPickerItem, replaceActive: boolean) => void;
  onClose?: () => void;
}

let pickerEl: HTMLElement | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;
let activeOnClose: (() => void) | null = null;

export function isShellPickerOpen(): boolean {
  return pickerEl !== null;
}

export function closeShellPicker(): void {
  if (!pickerEl) return;
  if (keydownHandler) {
    window.removeEventListener("keydown", keydownHandler, true);
    keydownHandler = null;
  }
  pickerEl.remove();
  pickerEl = null;
  const cb = activeOnClose;
  activeOnClose = null;
  cb?.();
}

export function openShellPicker(
  shells: ShellPickerItem[],
  callbacks: ShellPickerCallbacks
): void {
  if (pickerEl) return;

  const backdrop = document.createElement("div");
  backdrop.className = "shell-picker-backdrop";
  Object.assign(backdrop.style, {
    position: "fixed",
    inset: "0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: "9400",
    background: "color-mix(in srgb, var(--bg) 45%, transparent)",
  });

  const list = document.createElement("div");
  list.className = "shell-picker";
  list.setAttribute("role", "dialog");
  list.setAttribute("aria-modal", "true");
  list.setAttribute("aria-label", "Select shell");
  Object.assign(list.style, {
    position: "relative",
    width: "min(320px, calc(100vw - 24px))",
    maxHeight: "calc(100vh - 48px)",
    boxSizing: "border-box",
    overflowY: "auto",
    padding: "12px",
    border: "1px solid var(--accent)",
    borderRadius: "12px",
    background: "color-mix(in srgb, var(--bg) 90%, transparent)",
    color: "var(--fg)",
    fontFamily: '"JetBrains Mono", monospace',
    fontSize: "13px",
    zIndex: "9401",
  });

  const title = document.createElement("div");
  title.textContent = "Select shell";
  Object.assign(title.style, {
    marginBottom: "10px",
    fontWeight: "bold",
    color: "var(--accent)",
  });
  list.appendChild(title);

  const selectShell = (shell: ShellPickerItem, replaceActive: boolean) => {
    closeShellPicker();
    callbacks.onSelect(shell, replaceActive);
  };

  if (shells.length === 0) {
    const empty = document.createElement("div");
    empty.textContent = "No shells detected";
    Object.assign(empty.style, {
      color: "var(--dim)",
      padding: "6px 0",
    });
    list.appendChild(empty);
  } else {
    shells.forEach((shell, idx) => {
      const item = document.createElement("div");
      item.className = `shell-item${idx === 0 ? " selected" : ""}`;
      item.dataset.shellId = shell.id;
      item.textContent = `${idx + 1}. ${shell.name}`;
      Object.assign(item.style, {
        padding: "8px 10px",
        marginBottom: "6px",
        borderRadius: "6px",
        cursor: "pointer",
      });
      item.addEventListener("mouseenter", () => {
        list.querySelectorAll<HTMLElement>(".shell-item").forEach((el) => el.classList.remove("selected"));
        item.classList.add("selected");
      });
      item.addEventListener("click", (ev) => {
        ev.stopPropagation();
        selectShell(shell, ev.shiftKey);
      });
      list.appendChild(item);
    });
  }

  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) closeShellPicker();
  });

  backdrop.appendChild(list);
  document.body.appendChild(backdrop);
  pickerEl = backdrop;
  activeOnClose = callbacks.onClose ?? null;

  keydownHandler = (event: KeyboardEvent) => {
    if (!pickerEl || event.type !== "keydown") return;
    event.preventDefault();
    event.stopPropagation();

    if (event.key === "Escape" && !event.repeat) {
      closeShellPicker();
      return;
    }

    if (event.key === "Enter" && !event.repeat) {
      const selected = list.querySelector<HTMLElement>(".shell-item.selected");
      const shell = shells.find((s) => s.id === selected?.dataset.shellId);
      if (shell) selectShell(shell, event.shiftKey);
      return;
    }

    if (event.key >= "1" && event.key <= "9" && !event.repeat) {
      const idx = parseInt(event.key, 10) - 1;
      if (shells[idx]) selectShell(shells[idx], event.shiftKey);
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const items = list.querySelectorAll<HTMLElement>(".shell-item");
      if (items.length === 0) return;
      const current = Math.max(0, Array.from(items).findIndex((el) => el.classList.contains("selected")));
      const next =
        event.key === "ArrowDown"
          ? (current + 1) % items.length
          : (current - 1 + items.length) % items.length;
      items[current]?.classList.remove("selected");
      items[next]?.classList.add("selected");
      items[next]?.scrollIntoView({ block: "nearest" });
    }
  };
  window.addEventListener("keydown", keydownHandler, true);
}
