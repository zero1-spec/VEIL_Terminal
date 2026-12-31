// Settings panel UI. Schema, persistence, and callbacks live in ./settings-state.
import {
  cloneDefaults,
  loadSettings,
  saveSettings,
  applySettings,
  buildVeilfetchJsoncPreset,
  settingsCallbacks,
  DEFAULT_VEILFETCH,
  DEFAULT_VEILFETCH_MODULES,
  VEILFETCH_MODULES,
  FASTFETCH_MODULES,
  type CursorStyle,
  type FastfetchLogo,
  type FastfetchKeyStyle,
  type VeilfetchLogo,
  type VeilfetchMode,
  type VeilfetchIconStyle,
  type VeilfetchPosition,
  type CustomLogoStyle,
  type CustomArtStyle,
  type VeilfetchModule,
  type FastfetchModule,
  type VeilSettings,
} from "./settings-state";

export * from "./settings-state";

let overlay: HTMLElement | null = null;
let onClose: (() => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

export function isSettingsOpen(): boolean {
  return overlay !== null;
}

export function setSettingsOnClose(cb: () => void): void {
  onClose = cb;
}

export function closeSettings(): void {
  if (!overlay) return;
  if (keydownHandler) {
    window.removeEventListener("keydown", keydownHandler, true);
    keydownHandler = null;
  }
  overlay.remove();
  overlay = null;
  onClose?.();
}

export function toggleSettings(): void {
  if (overlay) {
    closeSettings();
    return;
  }
  openSettings();
}

function makeSelect(options?: readonly [string, string][]): HTMLSelectElement {
  const sel = document.createElement("select");
  Object.assign(sel.style, {
    flex: "1",
    background: "var(--selection)",
    color: "var(--fg)",
    border: "1px solid var(--dim)",
    borderRadius: "6px",
    padding: "4px 8px",
    fontFamily: "inherit",
    fontSize: "12px",
    cursor: "pointer",
  });
  if (options) {
    for (const [value, label] of options) {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      sel.appendChild(opt);
    }
  }
  return sel;
}

function makeButton(label: string): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = label;
  Object.assign(btn.style, {
    background: "var(--selection)",
    color: "var(--fg)",
    border: "1px solid var(--dim)",
    borderRadius: "6px",
    padding: "4px 10px",
    fontFamily: "inherit",
    fontSize: "12px",
    cursor: "pointer",
  });
  return btn;
}

function makeRow(label: string, width = "140px", fontSize?: string): { row: HTMLDivElement; labelEl: HTMLDivElement } {
  const row = document.createElement("div");
  Object.assign(row.style, { display: "flex", alignItems: "center", gap: fontSize ? "8px" : "10px" });
  const labelEl = document.createElement("div");
  labelEl.textContent = label;
  Object.assign(labelEl.style, {
    color: "var(--fg)",
    width,
    flexShrink: "0",
    ...(fontSize ? { fontSize } : {}),
  });
  row.appendChild(labelEl);
  return { row, labelEl };
}

interface RangeControl {
  row: HTMLDivElement;
  input: HTMLInputElement;
  setValue: (v: number) => void;
}

interface ToggleControl {
  row: HTMLDivElement;
  labelEl: HTMLDivElement;
  input: HTMLInputElement;
  setChecked: (v: boolean) => void;
}

function createRangeControl(
  label: string,
  min: number,
  max: number,
  initial: number,
  onChange: (v: number) => void,
  compact = false
): RangeControl {
  const { row } = makeRow(label, compact ? "120px" : "140px", compact ? "11px" : undefined);
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.value = String(initial);
  Object.assign(input.style, {
    accentColor: "var(--accent)",
    flex: "1",
    height: compact ? "5px" : "6px",
    cursor: "pointer",
  });
  const valueEl = document.createElement("span");
  valueEl.textContent = String(initial);
  Object.assign(valueEl.style, {
    color: "var(--dim)",
    width: compact ? "30px" : "28px",
    textAlign: "right",
    flexShrink: "0",
    ...(compact ? { fontSize: "11px" } : {}),
  });
  input.addEventListener("input", () => {
    const v = Number(input.value);
    valueEl.textContent = String(v);
    onChange(v);
  });
  row.append(input, valueEl);
  return {
    row,
    input,
    setValue: (v: number) => {
      input.value = String(v);
      valueEl.textContent = String(v);
    },
  };
}

function createToggleControl(
  label: string,
  initial: boolean,
  onChange: (val: boolean) => void
): ToggleControl {
  const { row, labelEl } = makeRow(label);
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = initial;
  Object.assign(input.style, { accentColor: "var(--accent)", flexShrink: "0", cursor: "pointer" });
  const valueEl = document.createElement("span");
  valueEl.textContent = initial ? "on" : "off";
  Object.assign(valueEl.style, { color: "var(--dim)", width: "28px", textAlign: "right", flexShrink: "0" });
  input.addEventListener("change", () => {
    valueEl.textContent = input.checked ? "on" : "off";
    onChange(input.checked);
  });
  row.append(input, valueEl);
  return {
    row,
    labelEl,
    input,
    setChecked: (v: boolean) => {
      input.checked = v;
      valueEl.textContent = v ? "on" : "off";
    },
  };
}

function openSettings(): void {
  let current: VeilSettings = loadSettings();
  applySettings(current);

  const backdrop = document.createElement("div");
  Object.assign(backdrop.style, {
    position: "fixed",
    inset: "0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: "9200",
    background: "color-mix(in srgb, var(--bg) 50%, transparent)",
    pointerEvents: "auto",
  });

  const box = document.createElement("div");
  Object.assign(box.style, {
    width: "min(460px, 92vw)",
    maxHeight: "84vh",
    overflowY: "auto",
    padding: "16px",
    borderRadius: "8px",
    border: "1px solid var(--accent)",
    background: "var(--bg)",
    color: "var(--fg)",
    fontSize: "13px",
    fontFamily: "inherit",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  });

  const title = document.createElement("div");
  title.textContent = "Veil settings";
  Object.assign(title.style, { fontWeight: "bold", color: "var(--accent)", fontSize: "14px" });
  box.appendChild(title);

  const addSection = (name: string): void => {
    const h = document.createElement("div");
    h.textContent = name;
    Object.assign(h.style, {
      marginTop: "6px",
      paddingTop: "6px",
      borderTop: "1px solid var(--selection)",
      fontSize: "11px",
      color: "var(--dim)",
      textTransform: "uppercase",
      letterSpacing: "0.6px",
      fontWeight: "700",
    });
    box.appendChild(h);
  };

  const commit = (apply = true): void => {
    if (apply) applySettings(current);
    saveSettings(current);
  };

  const isOverlayAlive = () => overlay === backdrop;

  // --- LOOK ---
  addSection("Look");

  let themeSelect: HTMLSelectElement | null = null;
  if (settingsCallbacks.themeHandlers) {
    const handlers = settingsCallbacks.themeHandlers;
    const { row } = makeRow("Theme");
    const sel = makeSelect(handlers.list().map((name) => [name, name]));
    sel.value = handlers.get();
    sel.addEventListener("change", () => {
      handlers.set(sel.value);
      current.veilfetch.themePreset = sel.value as typeof current.veilfetch.themePreset;
      saveSettings(current);
      settingsCallbacks.fastfetchSync?.(current.fastfetch);
    });
    row.appendChild(sel);
    box.appendChild(row);
    themeSelect = sel;
  }

  const atmosphereCtrl = createRangeControl("Atmosphere", 0, 10, current.atmosphere, (v) => {
    current.atmosphere = v;
    commit();
  });
  const borderCtrl = createRangeControl("Border thickness", 0, 4, current.borderWidth, (v) => {
    current.borderWidth = v;
    commit();
  });
  const motionCtrl = createToggleControl("Motion", current.motion, (v) => {
    current.motion = v;
    commit();
  });
  box.append(atmosphereCtrl.row, borderCtrl.row, motionCtrl.row);

  // --- TERMINAL ---
  addSection("Terminal");

  const cursorRow = makeRow("Cursor style");
  const cursorSelect = makeSelect([
    ["block", "block"],
    ["bar", "bar"],
    ["underline", "underline"],
  ]);
  cursorSelect.value = current.cursorStyle;
  cursorSelect.addEventListener("change", () => {
    current.cursorStyle = cursorSelect.value as CursorStyle;
    commit();
  });
  cursorRow.row.appendChild(cursorSelect);
  box.appendChild(cursorRow.row);

  const blinkCtrl = createToggleControl("Cursor blink", current.cursorBlink, (v) => {
    current.cursorBlink = v;
    commit();
  });
  box.appendChild(blinkCtrl.row);

  // --- TOOLS ---
  addSection("Tools");

  const aliasCtrl = createToggleControl("Linux aliases", current.linuxAliases, (v) => {
    current.linuxAliases = v;
    commit(false);
  });
  const aliasHint = document.createElement("div");
  aliasHint.textContent = "htop, cava, peaclock, neofetch, fastfetch (never shadows installed tools)";
  Object.assign(aliasHint.style, { fontSize: "11px", color: "var(--dim)" });
  box.append(aliasCtrl.row, aliasHint);

  // --- SYSTEM INFO ---
  addSection("System info");

  const engRow = makeRow("Engine");
  const engSelect = makeSelect([
    ["veilfetch", "veilfetch (built-in)"],
    ["fastfetch", "fastfetch"],
  ]);
  engSelect.value = current.fetchEngine;
  const previewBtn = makeButton("Preview");
  previewBtn.addEventListener("click", () => {
    commit();
    closeSettings();
    settingsCallbacks.fastfetchActions?.preview(current.fetchEngine);
  });
  engRow.row.append(engSelect, previewBtn);
  box.appendChild(engRow.row);

  const ffStatusRow = document.createElement("div");
  Object.assign(ffStatusRow.style, { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" });
  const ffStatusText = document.createElement("span");
  ffStatusText.textContent = "Checking fastfetch…";
  Object.assign(ffStatusText.style, { fontSize: "11px", color: "var(--dim)" });
  const installBtn = makeButton("Install fastfetch");
  installBtn.style.display = "none";
  ffStatusRow.append(ffStatusText, installBtn);
  box.appendChild(ffStatusRow);

  const refreshFastfetchStatus = (): void => {
    const actions = settingsCallbacks.fastfetchActions;
    if (!actions) return;
    actions
      .detect()
      .then((path) => {
        if (!isOverlayAlive()) return;
        if (path) {
          ffStatusText.textContent = `Found: ${path}`;
          ffStatusText.style.color = "var(--ansi-2)";
          installBtn.style.display = "none";
        } else {
          ffStatusText.textContent = "fastfetch not found";
          ffStatusText.style.color = "var(--ansi-3)";
          installBtn.style.display = "inline-block";
        }
      })
      .catch(() => {
        if (!isOverlayAlive()) return;
        ffStatusText.textContent = "fastfetch not found";
        ffStatusText.style.color = "var(--ansi-3)";
        installBtn.style.display = "inline-block";
      });
  };

  installBtn.addEventListener("click", () => {
    const actions = settingsCallbacks.fastfetchActions;
    if (!actions) return;
    installBtn.disabled = true;
    installBtn.textContent = "Installing…";
    actions
      .install()
      .then(() => {
        if (isOverlayAlive()) refreshFastfetchStatus();
      })
      .catch((err) => {
        if (!isOverlayAlive()) return;
        ffStatusText.textContent = String(err);
        ffStatusText.style.color = "var(--ansi-1)";
      })
      .finally(() => {
        if (!isOverlayAlive()) return;
        installBtn.disabled = false;
        installBtn.textContent = "Install fastfetch";
      });
  });

  // Display mode & icon style (veilfetch)
  const modeRow = makeRow("Mode / icons");
  const modeSelect = makeSelect([
    ["compact", "compact"],
    ["detailed", "detailed"],
  ]);
  modeSelect.addEventListener("change", () => {
    current.veilfetch.mode = modeSelect.value as VeilfetchMode;
    commit();
  });
  const iconStyleSelect = makeSelect([
    ["none", "icons: none"],
    ["ascii", "icons: ascii"],
    ["nerd", "icons: nerd"],
  ]);
  iconStyleSelect.addEventListener("change", () => {
    current.veilfetch.iconStyle = iconStyleSelect.value as VeilfetchIconStyle;
    commit();
  });
  modeRow.row.append(modeSelect, iconStyleSelect);
  box.appendChild(modeRow.row);

  // Logo & position
  const logoRow = makeRow("Logo / position");
  const logoSelect = makeSelect();
  const posSelect = makeSelect([
    ["left", "left"],
    ["top", "top"],
    ["none", "none"],
  ]);
  posSelect.addEventListener("change", () => {
    current.veilfetch.position = posSelect.value as VeilfetchPosition;
    commit();
  });
  logoRow.row.append(logoSelect, posSelect);
  box.appendChild(logoRow.row);

  // Custom image logo controls
  const customBox = document.createElement("div");
  Object.assign(customBox.style, {
    display: "none",
    flexDirection: "column",
    gap: "6px",
    padding: "8px",
    borderRadius: "6px",
    border: "1px solid var(--selection)",
    background: "color-mix(in srgb, var(--selection) 35%, transparent)",
  });

  const fileRow = document.createElement("div");
  Object.assign(fileRow.style, { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" });
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/png,image/jpeg,image/webp";
  Object.assign(fileInput.style, { fontSize: "11px", flex: "1" });
  const clearLogoBtn = makeButton("Clear");
  fileRow.append(fileInput, clearLogoBtn);
  customBox.appendChild(fileRow);

  const clPreview = document.createElement("div");
  Object.assign(clPreview.style, { fontSize: "11px", color: "var(--dim)" });

  const reprocessCustom = (): void => {
    const actions = settingsCallbacks.customLogoActions;
    if (!actions) return;
    actions
      .reprocess(current.veilfetch.customLogo, clPreview)
      .then((hadImg) => {
        if (!isOverlayAlive() || hadImg) return;
        return actions.hasSaved().then((saved) => {
          if (!isOverlayAlive()) return;
          clPreview.textContent = saved
            ? "Using saved logo (choose an image to re-render with new options)"
            : "Choose a PNG, JPG, or WebP image";
        });
      })
      .catch((err) => {
        if (isOverlayAlive()) clPreview.textContent = String(err);
      });
  };

  const clStyleRow = makeRow("Render", "120px", "11px");
  const clStyleSelect = makeSelect([
    ["image", "Real image (PNG)"],
    ["art", "Text art (fallback)"],
  ]);
  clStyleSelect.value = current.veilfetch.customLogo.style;
  clStyleRow.row.appendChild(clStyleSelect);
  customBox.appendChild(clStyleRow.row);

  const clFastfetchNote = document.createElement("div");
  clFastfetchNote.textContent = "Note: Real PNG image is veilfetch-only (fastfetch uses text art if saved).";
  Object.assign(clFastfetchNote.style, { fontSize: "11px", color: "var(--ansi-3)", display: "none" });
  customBox.appendChild(clFastfetchNote);

  const updateCustomRange = (apply: (v: number) => void) => (v: number) => {
    apply(v);
    commit(false);
    reprocessCustom();
  };

  const clWidthCtrl = createRangeControl("Width (cols)", 16, 60, current.veilfetch.customLogo.width, updateCustomRange((v) => { current.veilfetch.customLogo.width = v; }), true);
  const clCropXCtrl = createRangeControl("Crop X (%)", 0, 100, current.veilfetch.customLogo.cropX, updateCustomRange((v) => { current.veilfetch.customLogo.cropX = v; }), true);
  const clCropYCtrl = createRangeControl("Crop Y (%)", 0, 100, current.veilfetch.customLogo.cropY, updateCustomRange((v) => { current.veilfetch.customLogo.cropY = v; }), true);
  const clBrightCtrl = createRangeControl("Brightness", -100, 100, current.veilfetch.customLogo.brightness, updateCustomRange((v) => { current.veilfetch.customLogo.brightness = v; }), true);
  const clContrastCtrl = createRangeControl("Contrast", -100, 100, current.veilfetch.customLogo.contrast, updateCustomRange((v) => { current.veilfetch.customLogo.contrast = v; }), true);
  customBox.append(clWidthCtrl.row, clCropXCtrl.row, clCropYCtrl.row, clBrightCtrl.row, clContrastCtrl.row);

  const clCheckRow = document.createElement("div");
  Object.assign(clCheckRow.style, { display: "flex", alignItems: "center", gap: "14px", fontSize: "11px", flexWrap: "wrap" });
  const makeClCheck = (text: string, init: boolean, onCh: (v: boolean) => void) => {
    const lbl = document.createElement("label");
    Object.assign(lbl.style, { display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" });
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = init;
    cb.style.accentColor = "var(--accent)";
    cb.addEventListener("change", () => {
      onCh(cb.checked);
      commit(false);
      reprocessCustom();
    });
    lbl.append(cb, document.createTextNode(text));
    clCheckRow.appendChild(lbl);
    return { lbl, cb };
  };
  const clRoundedChk = makeClCheck("Rounded", current.veilfetch.customLogo.rounded, (v) => { current.veilfetch.customLogo.rounded = v; });
  const clBgChk = makeClCheck("Remove bg", current.veilfetch.customLogo.removeBg, (v) => { current.veilfetch.customLogo.removeBg = v; });
  const clInvChk = makeClCheck("Invert", current.veilfetch.customLogo.invert, (v) => { current.veilfetch.customLogo.invert = v; });

  const clArtSelect = makeSelect([
    ["colour", "colour"],
    ["ascii", "ascii"],
    ["mono", "mono"],
  ]);
  clArtSelect.value = current.veilfetch.customLogo.artStyle;
  clArtSelect.addEventListener("change", () => {
    current.veilfetch.customLogo.artStyle = clArtSelect.value as CustomArtStyle;
    commit(false);
    reprocessCustom();
  });
  clCheckRow.appendChild(clArtSelect);

  const syncCustomControls = (): void => {
    const isImg = current.veilfetch.customLogo.style === "image";
    clFastfetchNote.style.display = isImg && current.fetchEngine === "fastfetch" ? "block" : "none";
    clCropXCtrl.row.style.display = isImg ? "flex" : "none";
    clCropYCtrl.row.style.display = isImg ? "flex" : "none";
    clRoundedChk.lbl.style.display = isImg ? "flex" : "none";
    clBrightCtrl.row.style.display = isImg ? "none" : "flex";
    clContrastCtrl.row.style.display = isImg ? "none" : "flex";
    clBgChk.lbl.style.display = isImg ? "none" : "flex";
    clInvChk.lbl.style.display = isImg ? "none" : "flex";
    clArtSelect.style.display = isImg ? "none" : "block";
  };

  logoSelect.addEventListener("change", () => {
    if (current.fetchEngine === "veilfetch") {
      current.veilfetch.logo = logoSelect.value as VeilfetchLogo;
    } else {
      current.fastfetch.logo = logoSelect.value as FastfetchLogo;
    }
    customBox.style.display = logoSelect.value === "custom" ? "flex" : "none";
    syncCustomControls();
    if (logoSelect.value === "custom") reprocessCustom();
    commit();
  });

  clStyleSelect.addEventListener("change", () => {
    current.veilfetch.customLogo.style = clStyleSelect.value as CustomLogoStyle;
    syncCustomControls();
    commit();
    reprocessCustom();
  });
  syncCustomControls();

  customBox.append(clCheckRow, clPreview);
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    const actions = settingsCallbacks.customLogoActions;
    if (!file || !actions) return;
    actions
      .processFile(file, current.veilfetch.customLogo, clPreview)
      .then(() => {
        if (isOverlayAlive()) applySettings(current);
      })
      .catch((err) => {
        if (isOverlayAlive()) clPreview.textContent = String(err);
      });
  });

  clearLogoBtn.addEventListener("click", () => {
    fileInput.value = "";
    settingsCallbacks.customLogoActions
      ?.clear()
      .then(() => {
        if (!isOverlayAlive()) return;
        clPreview.textContent = "Cleared saved custom logo";
        applySettings(current);
      })
      .catch((err) => {
        if (isOverlayAlive()) clPreview.textContent = String(err);
      });
  });

  box.appendChild(customBox);

  // Separator & key style
  const sepRow = makeRow("Separator / keys");
  const sepSelect = makeSelect([
    [" -> ", "->"],
    [": ", ":"],
    [" | ", "|"],
    [" ❯ ", "❯"],
  ]);
  sepSelect.addEventListener("change", () => {
    if (current.fetchEngine === "veilfetch") current.veilfetch.separator = sepSelect.value;
    else current.fastfetch.separator = sepSelect.value;
    commit();
  });
  const keyStyleSelect = makeSelect([
    ["string", "string"],
    ["icon", "icon"],
    ["both", "both"],
  ]);
  keyStyleSelect.addEventListener("change", () => {
    const ks = keyStyleSelect.value as FastfetchKeyStyle;
    if (current.fetchEngine === "veilfetch") current.veilfetch.keyStyle = ks;
    else current.fastfetch.keyStyle = ks;
    commit();
  });
  sepRow.row.append(sepSelect, keyStyleSelect);
  box.appendChild(sepRow.row);

  const modGrid = document.createElement("div");
  Object.assign(modGrid.style, {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "4px 8px",
    fontSize: "11px",
  });
  box.appendChild(modGrid);

  const presetRow = document.createElement("div");
  Object.assign(presetRow.style, { display: "flex", gap: "8px", flexWrap: "wrap" });
  const exportPresetBtn = makeButton("Export veilfetch.jsonc");
  exportPresetBtn.addEventListener("click", () => {
    const jsonc = buildVeilfetchJsoncPreset(current.veilfetch);
    const blob = new Blob([jsonc], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "veilfetch.jsonc";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const resetVfBtn = makeButton("Reset veilfetch preset");
  resetVfBtn.addEventListener("click", () => {
    current.veilfetch = {
      ...DEFAULT_VEILFETCH,
      modules: [...DEFAULT_VEILFETCH_MODULES],
      customLogo: { ...current.veilfetch.customLogo },
    };
    syncSystemInfoUI();
    commit();
  });
  presetRow.append(exportPresetBtn, resetVfBtn);
  box.appendChild(presetRow);

  const engineModeCtrl = createToggleControl("Follow Veil theme", current.veilfetch.followTheme, (v) => {
    if (current.fetchEngine === "veilfetch") current.veilfetch.followTheme = v;
    else current.fastfetch.useVeilConfig = v;
    commit();
  });
  const startupCtrl = createToggleControl("Run on startup & tabs", current.runAtStartup, (v) => {
    current.runAtStartup = v;
    current.fastfetch.runAtStartup = v;
    commit(false);
  });
  box.append(engineModeCtrl.row, startupCtrl.row);

  const syncSystemInfoUI = (): void => {
    const isVf = current.fetchEngine === "veilfetch";
    ffStatusRow.style.display = isVf ? "none" : "flex";
    if (!isVf) refreshFastfetchStatus();

    logoSelect.replaceChildren();
    const logos = isVf
      ? (["veil", "debian", "windows", "small", "none", "custom"] as const)
      : (["auto", "none", "debian", "windows", "arch", "ubuntu", "small", "custom"] as const);
    for (const l of logos) {
      const opt = document.createElement("option");
      opt.value = l;
      opt.textContent = l === "custom" ? "Custom image" : l;
      logoSelect.appendChild(opt);
    }
    logoSelect.value = isVf ? current.veilfetch.logo : current.fastfetch.logo;
    modeRow.row.style.display = isVf ? "flex" : "none";
    modeSelect.value = current.veilfetch.mode;
    iconStyleSelect.value = current.veilfetch.iconStyle;
    presetRow.style.display = isVf ? "flex" : "none";
    posSelect.style.display = isVf ? "block" : "none";
    posSelect.value = current.veilfetch.position;
    customBox.style.display = logoSelect.value === "custom" ? "flex" : "none";
    syncCustomControls();
    if (logoSelect.value === "custom") reprocessCustom();

    sepSelect.value = isVf ? current.veilfetch.separator : current.fastfetch.separator;
    keyStyleSelect.value = isVf ? current.veilfetch.keyStyle : current.fastfetch.keyStyle;

    modGrid.replaceChildren();
    const mods = isVf ? VEILFETCH_MODULES : FASTFETCH_MODULES;
    for (const mod of mods) {
      const lbl = document.createElement("label");
      Object.assign(lbl.style, { display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" });
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = isVf
        ? current.veilfetch.modules.includes(mod as VeilfetchModule)
        : current.fastfetch.modules.includes(mod as FastfetchModule);
      cb.style.accentColor = "var(--accent)";
      cb.addEventListener("change", () => {
        if (isVf) {
          const m = mod as VeilfetchModule;
          current.veilfetch.modules = cb.checked
            ? Array.from(new Set([...current.veilfetch.modules, m]))
            : current.veilfetch.modules.filter((x) => x !== m);
        } else {
          const m = mod as FastfetchModule;
          current.fastfetch.modules = cb.checked
            ? Array.from(new Set([...current.fastfetch.modules, m]))
            : current.fastfetch.modules.filter((x) => x !== m);
        }
        commit();
      });
      lbl.append(cb, document.createTextNode(mod));
      modGrid.appendChild(lbl);
    }

    engineModeCtrl.labelEl.textContent = isVf ? "Follow Veil theme" : "Veil fastfetch cfg";
    engineModeCtrl.setChecked(isVf ? current.veilfetch.followTheme : current.fastfetch.useVeilConfig);
  };

  engSelect.addEventListener("change", () => {
    current.fetchEngine = engSelect.value === "fastfetch" ? "fastfetch" : "veilfetch";
    syncSystemInfoUI();
    commit(false);
  });

  syncSystemInfoUI();

  // --- RESET ---
  const reset = makeButton("Reset to defaults");
  Object.assign(reset.style, { marginTop: "8px", alignSelf: "flex-start" });
  reset.addEventListener("click", () => {
    current = cloneDefaults();
    clStyleSelect.value = current.veilfetch.customLogo.style;
    clWidthCtrl.setValue(current.veilfetch.customLogo.width);
    clCropXCtrl.setValue(current.veilfetch.customLogo.cropX);
    clCropYCtrl.setValue(current.veilfetch.customLogo.cropY);
    clBrightCtrl.setValue(current.veilfetch.customLogo.brightness);
    clContrastCtrl.setValue(current.veilfetch.customLogo.contrast);
    clRoundedChk.cb.checked = current.veilfetch.customLogo.rounded;
    clBgChk.cb.checked = current.veilfetch.customLogo.removeBg;
    clInvChk.cb.checked = current.veilfetch.customLogo.invert;
    clArtSelect.value = current.veilfetch.customLogo.artStyle;
    atmosphereCtrl.setValue(current.atmosphere);
    borderCtrl.setValue(current.borderWidth);
    cursorSelect.value = current.cursorStyle;
    blinkCtrl.setChecked(current.cursorBlink);
    motionCtrl.setChecked(current.motion);
    aliasCtrl.setChecked(current.linuxAliases);
    engSelect.value = current.fetchEngine;
    startupCtrl.setChecked(current.runAtStartup);
    syncSystemInfoUI();
    if (themeSelect && settingsCallbacks.themeHandlers) {
      settingsCallbacks.themeHandlers.set("catppuccin");
      themeSelect.value = "catppuccin";
    }
    commit();
  });
  box.appendChild(reset);

  const hint = document.createElement("div");
  hint.textContent = "Esc or Ctrl+, to close";
  Object.assign(hint.style, { marginTop: "4px", fontSize: "11px", color: "var(--dim)" });
  box.appendChild(hint);

  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  overlay = backdrop;

  const handler = (e: KeyboardEvent) => {
    if (e.code === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSettings();
      return;
    }
    if (
      e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey &&
      !e.metaKey &&
      e.code === "Comma" &&
      e.type === "keydown"
    ) {
      e.preventDefault();
      e.stopPropagation();
      closeSettings();
    }
  };
  window.addEventListener("keydown", handler, true);
  keydownHandler = handler;

  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) closeSettings();
  });
}
