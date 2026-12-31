// Crisp inline/overlay image viewer inspired by kitty +kitten icat.
// Supports built-in Veil stickers, custom uploaded stickers, data URLs,
// local file upload, and drag-and-drop PNG/JPG/WebP/SVG inspection.

import {
  CUSTOM_STICKER_ID,
  DEFAULT_STICKER_ID,
  createStickerSvgElement,
  getCustomStickerDataUrl,
  getCustomStickerName,
  getStickerPreset,
} from "../ui/stickers";

export interface CatPayload {
  kind: "sticker" | "data-url" | "svg-text" | "empty";
  label: string;
  target?: string;
  data?: string;
  format?: string;
}

let stagedCat: CatPayload | null = null;

export function stageCatPayload(payload: CatPayload): void {
  stagedCat = payload;
}

export function consumeCatPayload(): CatPayload | null {
  const p = stagedCat;
  stagedCat = null;
  return p;
}

type BgMode = "transparent" | "dark" | "light";
const BG_MODES: BgMode[] = ["transparent", "dark", "light"];

export function openVeilCat(
  container: HTMLElement,
  payload: CatPayload | null,
  onClose: () => void
): () => void {
  let fitMode = true;
  let zoom = 1.0;
  let bgMode: BgMode = "dark";
  let currentLabel = payload?.label ?? "Drop an image or click Open";
  let currentFormat = payload?.format ?? "—";
  let currentDims = "—";
  let objectUrl: string | null = null;
  let closed = false;

  const overlay = document.createElement("div");
  overlay.className = "veil-tool-overlay vcat-overlay";
  overlay.tabIndex = 0;

  const header = document.createElement("div");
  header.className = "vt-header vcat-header";
  const headerInfo = document.createElement("span");
  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "sticker-btn";
  openBtn.textContent = "Open file";
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/png,image/jpeg,image/webp,image/svg+xml";
  fileInput.style.display = "none";
  openBtn.addEventListener("click", () => fileInput.click());
  header.append(headerInfo, fileInput, openBtn);

  const stage = document.createElement("div");
  stage.className = `vcat-stage vcat-bg-${bgMode}`;

  const footer = document.createElement("div");
  footer.className = "vt-footer";
  footer.textContent =
    "q/Esc quit  ·  f fit/actual  ·  +/- zoom  ·  0 reset zoom  ·  b background  ·  drop PNG/JPG/WebP/SVG";

  overlay.append(header, stage, footer);
  container.appendChild(overlay);

  const updateHeader = () => {
    const scaleStr = fitMode ? `fit (${Math.round(zoom * 100)}%)` : `actual (${Math.round(zoom * 100)}%)`;
    headerInfo.textContent =
      `veilcat  ·  ${currentLabel}  ·  ${currentFormat}  ·  ${currentDims}  ·  ${scaleStr}  ·  bg:${bgMode}`;
  };

  const revokeObjectUrl = () => {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
  };

  const applyScaleToContent = () => {
    const el = stage.firstElementChild as HTMLElement | SVGElement | null;
    if (!el || el.classList.contains("vcat-drop-hint")) return;
    if (fitMode) {
      el.style.maxWidth = "100%";
      el.style.maxHeight = "100%";
      el.style.width = "auto";
      el.style.height = "auto";
      el.style.transform = zoom === 1 ? "" : `scale(${zoom})`;
    } else {
      el.style.maxWidth = "none";
      el.style.maxHeight = "none";
      el.style.width = "";
      el.style.height = "";
      el.style.transform = zoom === 1 ? "" : `scale(${zoom})`;
    }
    el.style.transformOrigin = "center center";
    updateHeader();
  };

  const showDropPrompt = (message?: string) => {
    revokeObjectUrl();
    currentFormat = "—";
    currentDims = "—";
    stage.replaceChildren();
    const hint = document.createElement("div");
    hint.className = "vcat-drop-hint";
    hint.textContent =
      message ?? "Drop a PNG, JPG, WebP, or SVG here — or click Open file above.";
    stage.appendChild(hint);
    updateHeader();
  };

  const showImageSrc = (src: string, label: string, format: string) => {
    currentLabel = label;
    currentFormat = format;
    currentDims = "loading…";
    stage.replaceChildren();
    const img = document.createElement("img");
    img.className = "vcat-media";
    img.alt = label;
    img.onload = () => {
      if (closed || !img.isConnected) return;
      currentDims = `${img.naturalWidth}×${img.naturalHeight}px`;
      applyScaleToContent();
    };
    img.onerror = () => {
      if (closed || !img.isConnected) return;
      showDropPrompt(`Could not decode image: ${label}`);
    };
    img.src = src;
    stage.appendChild(img);
    applyScaleToContent();
  };

  const showFile = (file: File) => {
    revokeObjectUrl();
    objectUrl = URL.createObjectURL(file);
    const fmt = (file.type.replace("image/", "") || file.name.split(".").pop() || "image").toUpperCase();
    zoom = 1.0;
    showImageSrc(objectUrl, file.name, fmt);
  };

  const renderPayload = (p: CatPayload | null) => {
    if (!p || p.kind === "empty") {
      showDropPrompt();
      return;
    }
    if (p.kind === "data-url" && p.data && p.data.startsWith("data:image/")) {
      showImageSrc(p.data, p.label, p.format ?? "DATA URL");
      return;
    }
    if (p.kind === "svg-text" && p.data) {
      // Raster-safe <img> data URI avoids executing any embedded SVG scripts.
      const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(p.data)}`;
      showImageSrc(encoded, p.label, "SVG");
      return;
    }
    if (p.kind === "sticker") {
      const id = (p.target ?? DEFAULT_STICKER_ID).toLowerCase();
      if (id === CUSTOM_STICKER_ID) {
        const customUrl = getCustomStickerDataUrl();
        if (customUrl) {
          showImageSrc(customUrl, getCustomStickerName(), "CUSTOM");
          return;
        }
        showDropPrompt("No custom sticker uploaded yet. Open the Sticker Gallery or drop an image.");
        return;
      }
      const preset = getStickerPreset(id);
      if (!preset && id !== DEFAULT_STICKER_ID) {
        showDropPrompt(`Unknown sticker or path '${p.label}'. Drop a local image or pass a sticker id.`);
        return;
      }
      currentLabel = preset ? preset.name : "Default Veil Logo";
      currentFormat = "SVG";
      currentDims = "64×64 vector";
      const svg = createStickerSvgElement(preset ? preset.id : DEFAULT_STICKER_ID, 240);
      svg.classList.add("vcat-media");
      stage.replaceChildren(svg);
      applyScaleToContent();
      return;
    }
    showDropPrompt();
  };

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (file) showFile(file);
  });

  const onDragOver = (ev: DragEvent) => {
    ev.preventDefault();
    stage.classList.add("drag-over");
  };
  const onDragLeave = () => {
    stage.classList.remove("drag-over");
  };
  const onDrop = (ev: DragEvent) => {
    ev.preventDefault();
    stage.classList.remove("drag-over");
    const file = ev.dataTransfer?.files?.[0];
    const isImage =
      file &&
      (file.type.startsWith("image/") ||
        (!file.type && /\.(png|jpe?g|webp|svg)$/i.test(file.name)));
    if (file && isImage) {
      showFile(file);
    } else if (file) {
      showDropPrompt(`Unsupported file type: ${file.type || file.name}`);
    }
  };
  overlay.addEventListener("dragover", onDragOver);
  overlay.addEventListener("dragleave", onDragLeave);
  overlay.addEventListener("drop", onDrop);

  const cleanup = () => {
    if (closed) return;
    closed = true;
    revokeObjectUrl();
    overlay.removeEventListener("dragover", onDragOver);
    overlay.removeEventListener("dragleave", onDragLeave);
    overlay.removeEventListener("drop", onDrop);
    overlay.removeEventListener("keydown", onKey);
    overlay.remove();
    onClose();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.type !== "keydown") return;
    if (
      e.code === "F1" ||
      (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === "Comma") ||
      (e.ctrlKey && e.shiftKey && e.code === "KeyP")
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const k = e.key.toLowerCase();
    if ((k === "q" || e.code === "Escape") && !e.repeat) {
      cleanup();
    } else if (k === "f" && !e.repeat) {
      fitMode = !fitMode;
      applyScaleToContent();
    } else if (k === "b" && !e.repeat) {
      bgMode = BG_MODES[(BG_MODES.indexOf(bgMode) + 1) % BG_MODES.length];
      stage.className = `vcat-stage vcat-bg-${bgMode}`;
      updateHeader();
    } else if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd") {
      zoom = Math.min(4, Math.round((zoom + 0.25) * 100) / 100);
      applyScaleToContent();
    } else if (e.key === "-" || e.code === "NumpadSubtract") {
      zoom = Math.max(0.25, Math.round((zoom - 0.25) * 100) / 100);
      applyScaleToContent();
    } else if (e.key === "0" && !e.repeat) {
      zoom = 1.0;
      fitMode = true;
      applyScaleToContent();
    }
  };

  renderPayload(payload);
  overlay.addEventListener("keydown", onKey);
  overlay.focus();
  return cleanup;
}
