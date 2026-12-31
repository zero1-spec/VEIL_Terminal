import type { Pane } from "./pane";

let searchEl: HTMLElement | null = null;
let inputEl: HTMLInputElement | null = null;
let countEl: HTMLElement | null = null;
let onCloseCb: (() => void) | null = null;
let getPaneCb: (() => Pane | null) | null = null;

interface Match {
  row: number;
  col: number;
  len: number;
}

let matches: Match[] = [];
let matchIdx = -1;
let windowKeyHandler: ((e: KeyboardEvent) => void) | null = null;
let searchedPane: Pane | null = null;
let searchTimer: number | null = null;
const MAX_MATCHES = 5000;

export function isSearchOpen(): boolean {
  return searchEl !== null;
}

export function setSearchHooks(
  getPane: () => Pane | null,
  onClose: () => void
): void {
  getPaneCb = getPane;
  onCloseCb = onClose;
}

function findMatches(pane: Pane, query: string): Match[] {
  if (!query) return [];
  const q = query.toLowerCase();
  const buf = pane.term.buffer.active;
  const out: Match[] = [];
  for (let row = 0; row < buf.length; row++) {
    const line = buf.getLine(row);
    if (!line) continue;
    const text = line.translateToString(true);
    const lower = text.toLowerCase();
    let start = 0;
    while (out.length < MAX_MATCHES) {
      const col = lower.indexOf(q, start);
      if (col === -1) break;
      out.push({ row, col, len: query.length });
      start = col + Math.max(1, query.length);
    }
    if (out.length >= MAX_MATCHES) break;
  }
  return out;
}

function jumpToMatch(pane: Pane, idx: number): void {
  if (matches.length === 0) {
    pane.term.clearSelection();
    if (countEl) countEl.textContent = inputEl?.value ? "0/0" : "";
    return;
  }
  matchIdx = ((idx % matches.length) + matches.length) % matches.length;
  const m = matches[matchIdx];
  pane.term.select(m.col, m.row, m.len);
  pane.term.scrollToLine(Math.max(0, m.row - Math.floor(pane.term.rows / 3)));
  if (countEl) countEl.textContent = `${matchIdx + 1}/${matches.length}`;
}

export function closeSearch(): void {
  if (!searchEl) return;
  if (searchTimer !== null) {
    window.clearTimeout(searchTimer);
    searchTimer = null;
  }
  if (windowKeyHandler) {
    window.removeEventListener("keydown", windowKeyHandler, true);
    windowKeyHandler = null;
  }
  searchedPane?.term.clearSelection();
  searchedPane = null;
  searchEl.remove();
  searchEl = null;
  inputEl = null;
  countEl = null;
  matches = [];
  matchIdx = -1;
  onCloseCb?.();
}

export function openSearch(): void {
  if (searchEl) {
    closeSearch();
    return;
  }
  const pane = getPaneCb?.();
  if (!pane) return;

  const box = document.createElement("div");
  box.id = "search-bar";
  box.setAttribute("role", "search");
  box.setAttribute("aria-label", "Scrollback search");
  Object.assign(box.style, {
    position: "fixed",
    top: "12px",
    right: "12px",
    maxWidth: "calc(100vw - 24px)",
    boxSizing: "border-box",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "6px 10px",
    borderRadius: "8px",
    border: "1px solid var(--accent)",
    background: "var(--bg)",
    color: "var(--fg)",
    zIndex: "9100",
    fontFamily: "inherit",
    fontSize: "12px",
  });

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Search scrollback…";
  input.setAttribute("aria-label", "Search query");
  Object.assign(input.style, {
    width: "min(190px, calc(100vw - 108px))",
    minWidth: "0",
    background: "var(--selection)",
    color: "var(--fg)",
    border: "1px solid var(--dim)",
    borderRadius: "4px",
    padding: "3px 6px",
    fontFamily: "inherit",
    fontSize: "12px",
    outline: "none",
  });

  const count = document.createElement("span");
  count.style.color = "var(--dim)";
  count.style.minWidth = "38px";
  count.style.textAlign = "right";

  box.appendChild(input);
  box.appendChild(count);
  document.body.appendChild(box);

  searchEl = box;
  inputEl = input;
  countEl = count;
  searchedPane = pane;

  input.addEventListener("input", () => {
    if (searchTimer !== null) window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      searchTimer = null;
      const active = getPaneCb?.();
      if (!active || !searchEl) return;
      if (searchedPane && searchedPane !== active) {
        searchedPane.term.clearSelection();
      }
      searchedPane = active;
      matches = findMatches(active, input.value);
      jumpToMatch(active, matches.length - 1);
    }, 60);
  });

  input.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.code === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
      return;
    }
    if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.code === "KeyH") {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) closeSearch();
      return;
    }
    e.stopPropagation();
    if (e.code === "Enter") {
      e.preventDefault();
      const active = getPaneCb?.();
      if (!active) return;
      if (searchTimer !== null) {
        window.clearTimeout(searchTimer);
        searchTimer = null;
        if (searchedPane && searchedPane !== active) {
          searchedPane.term.clearSelection();
        }
        searchedPane = active;
        matches = findMatches(active, input.value);
        jumpToMatch(active, matches.length - 1);
        return;
      }
      if (matches.length === 0) return;
      jumpToMatch(active, matchIdx + (e.shiftKey ? -1 : 1));
    }
  });

  const onWindowKeydown = (e: KeyboardEvent) => {
    if (e.code === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
      return;
    }
    if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.code === "KeyH" && !e.repeat) {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
    }
  };
  window.addEventListener("keydown", onWindowKeydown, true);
  windowKeyHandler = onWindowKeydown;

  input.focus();
}
