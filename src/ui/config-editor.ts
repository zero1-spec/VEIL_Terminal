// In-app veil.conf editor modal. Zero imports from other src modules — no import cycle.

export interface ConfigEditorCallbacks {
  getText: () => string;
  applyText: (text: string) => { ok: boolean; errors: string[]; normalized?: string };
  resetDefaults: () => string;
  exportFile: (currentText?: string) => { ok: boolean; error?: string } | void;
  onClose?: () => void;
}

let overlay: HTMLElement | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;
let callbacksRef: ConfigEditorCallbacks | null = null;

export function setConfigEditorCallbacks(cb: ConfigEditorCallbacks): void {
  callbacksRef = cb;
}

export function isConfigEditorOpen(): boolean {
  return overlay !== null;
}

export function closeConfigEditor(): void {
  if (!overlay) return;
  if (keydownHandler) {
    window.removeEventListener("keydown", keydownHandler, true);
    keydownHandler = null;
  }
  overlay.remove();
  overlay = null;
  callbacksRef?.onClose?.();
}

export function openConfigEditor(): void {
  if (overlay) {
    closeConfigEditor();
    return;
  }
  const cb = callbacksRef;
  if (!cb) return;

  const backdrop = document.createElement("div");
  backdrop.className = "conf-backdrop";

  const dialog = document.createElement("div");
  dialog.className = "conf-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", "Edit veil.conf");

  const header = document.createElement("div");
  header.className = "conf-header";
  const titleWrap = document.createElement("div");
  const title = document.createElement("div");
  title.className = "conf-title";
  title.textContent = "veil.conf editor";
  const sub = document.createElement("div");
  sub.className = "conf-sub";
  sub.textContent = "Kitty-style key-value config · Linux target: ~/.config/veil/veil.conf";
  titleWrap.appendChild(title);
  titleWrap.appendChild(sub);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "sticker-btn";
  closeBtn.textContent = "Esc";
  closeBtn.addEventListener("click", closeConfigEditor);
  header.appendChild(titleWrap);
  header.appendChild(closeBtn);
  dialog.appendChild(header);

  const textarea = document.createElement("textarea");
  textarea.className = "conf-textarea";
  textarea.spellcheck = false;
  textarea.setAttribute("aria-label", "veil.conf contents");
  textarea.value = cb.getText();
  dialog.appendChild(textarea);

  const status = document.createElement("div");
  status.className = "conf-status";
  status.textContent = "Ctrl+Enter to apply live.";
  dialog.appendChild(status);

  const actions = document.createElement("div");
  actions.className = "conf-actions";

  const applyBtn = document.createElement("button");
  applyBtn.type = "button";
  applyBtn.className = "sticker-btn sticker-btn-accent";
  applyBtn.textContent = "Apply & Save";

  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.accept = ".conf,.txt,text/plain";
  importInput.style.display = "none";

  const importBtn = document.createElement("button");
  importBtn.type = "button";
  importBtn.className = "sticker-btn";
  importBtn.textContent = "Import veil.conf";
  importBtn.addEventListener("click", () => importInput.click());

  const exportBtn = document.createElement("button");
  exportBtn.type = "button";
  exportBtn.className = "sticker-btn";
  exportBtn.textContent = "Export veil.conf";
  exportBtn.addEventListener("click", () => {
    const res = cb.exportFile(textarea.value);
    if (res && !res.ok) {
      status.textContent = res.error ?? "Export failed.";
      status.className = "conf-status err";
      return;
    }
    status.textContent = "Exported veil.conf.";
    status.className = "conf-status ok";
  });

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "sticker-btn";
  resetBtn.textContent = "Reset defaults";
  resetBtn.addEventListener("click", () => {
    textarea.value = cb.resetDefaults();
    status.textContent = "Reset to default veil.conf.";
    status.className = "conf-status ok";
  });

  const runApply = () => {
    const res = cb.applyText(textarea.value);
    if (!res.ok) {
      status.textContent = res.errors.join(" · ");
      status.className = "conf-status err";
      return;
    }
    if (res.normalized) textarea.value = res.normalized;
    status.textContent = "Applied & saved veil.conf.";
    status.className = "conf-status ok";
  };

  applyBtn.addEventListener("click", runApply);

  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      textarea.value = text;
      runApply();
    } catch (err) {
      status.textContent = `Import failed: ${err instanceof Error ? err.message : String(err)}`;
      status.className = "conf-status err";
    }
  });

  actions.appendChild(applyBtn);
  actions.appendChild(importInput);
  actions.appendChild(importBtn);
  actions.appendChild(exportBtn);
  actions.appendChild(resetBtn);
  dialog.appendChild(actions);

  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  overlay = backdrop;

  const handler = (e: KeyboardEvent) => {
    if (e.type !== "keydown") return;
    if (e.code === "Escape" && !e.repeat) {
      e.preventDefault();
      e.stopPropagation();
      closeConfigEditor();
      return;
    }
    if (e.ctrlKey && e.code === "Enter" && !e.repeat) {
      e.preventDefault();
      e.stopPropagation();
      runApply();
    }
  };
  window.addEventListener("keydown", handler, true);
  keydownHandler = handler;

  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) closeConfigEditor();
  });

  requestAnimationFrame(() => {
    if (overlay === backdrop) textarea.focus();
  });
}
