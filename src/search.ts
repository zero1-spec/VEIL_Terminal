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
  const cols = Math.max(1, pane.term.cols);
  const reusableCell = buf.getNullCell();
  const out: Match[] = [];

  let row = 0;
  while (row < buf.length && out.length < MAX_MATCHES) {
    const startRow = row;
    let endRow = row;
    while (endRow + 1 < buf.length && buf.getLine(endRow + 1)?.isWrapped) {
      endRow++;
    }
    row = endRow + 1;

    // Fast path: skip exact cell-mapping pass on logical lines with no match.
    let rawJoined = "";
    for (let r = startRow; r <= endRow; r++) {
      const line = buf.getLine(r);
      if (!line) continue;
      rawJoined += line.translateToString(r === endRow);
    }
    if (!rawJoined.toLowerCase().includes(q)) continue;

    // Build folded string paired with exact buffer cell coordinates for each UTF-16 code unit.
    let folded = "";
    const unitRow: number[] = [];
    const unitCol: number[] = [];
    const unitEndCol: number[] = [];
    const unitEndRow: number[] = [];

    for (let r = startRow; r <= endRow; r++) {
      const line = buf.getLine(r);
      if (!line) continue;
      const maxCol = r === endRow
        ? line.translateToString(true).length > 0 ? line.length : 0
        : line.length;
      for (let c = 0; c < maxCol; ) {
        const cell = line.getCell(c, reusableCell);
        if (!cell) break;
        const w = cell.getWidth();
        if (w === 0) {
          c++;
          continue;
        }
        const rawCh = cell.getChars();
        const ch = rawCh.length === 0 ? " " : rawCh;
        const f = ch.toLowerCase();
        folded += f;
        for (let k = 0; k < f.length; k++) {
          unitRow.push(r);
          unitCol.push(c);
          unitEndRow.push(r);
          unitEndCol.push(c + w);
        }
        c += w;
      }
    }

    let start = 0;
    while (out.length < MAX_MATCHES) {
      const idx = folded.indexOf(q, start);
      if (idx === -1) break;
      const last = idx + q.length - 1;
      if (idx < unitRow.length && last < unitEndCol.length) {
        const mRow = unitRow[idx];
        const mCol = unitCol[idx];
        const eRow = unitEndRow[last];
        const eCol = unitEndCol[last];
        const cellLen = Math.max(1, (eRow - mRow) * cols + (eCol - mCol));
        out.push({ row: mRow, col: mCol, len: cellLen });
      }
      start = idx + Math.max(1, q.length);
    }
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
