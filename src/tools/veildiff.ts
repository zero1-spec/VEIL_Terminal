// Interactive side-by-side & unified diff viewer overlay (inspired by kitty +kitten diff).

export interface DiffPayload {
  labelA: string;
  labelB: string;
  textA: string;
  textB: string;
  editable?: boolean;
}

type DiffKind = "same" | "add" | "del" | "chg";

interface DiffRow {
  kind: DiffKind;
  lineA: number | null;
  lineB: number | null;
  textA: string;
  textB: string;
}

let stagedDiff: DiffPayload | null = null;

export function stageDiffPayload(payload: DiffPayload): void {
  stagedDiff = payload;
}

export function consumeDiffPayload(): DiffPayload | null {
  const p = stagedDiff;
  stagedDiff = null;
  return p;
}

function splitLines(text: string): string[] {
  if (!text) return [];
  return text.replace(/\r\n/g, "\n").split("\n");
}

function computeDiffRows(rawA: string, rawB: string): DiffRow[] {
  const a = splitLines(rawA);
  const b = splitLines(rawB);
  const n = a.length;
  const m = b.length;

  // Bounded LCS DP for smooth performance; fall back to paired line comparison on huge files.
  if (n * m > 180_000) {
    const maxLen = Math.max(n, m);
    const out: DiffRow[] = [];
    for (let i = 0; i < maxLen; i++) {
      const la = i < n ? a[i] : null;
      const lb = i < m ? b[i] : null;
      if (la === lb) {
        out.push({ kind: "same", lineA: i + 1, lineB: i + 1, textA: la ?? "", textB: lb ?? "" });
      } else if (la === null) {
        out.push({ kind: "add", lineA: null, lineB: i + 1, textA: "", textB: lb ?? "" });
      } else if (lb === null) {
        out.push({ kind: "del", lineA: i + 1, lineB: null, textA: la, textB: "" });
      } else {
        out.push({ kind: "chg", lineA: i + 1, lineB: i + 1, textA: la, textB: lb });
      }
    }
    return out;
  }

  const dp: Int32Array[] = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const rawOps: Array<{ kind: "same" | "del" | "add"; la?: number; lb?: number; text: string }> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      rawOps.push({ kind: "same", la: i + 1, lb: j + 1, text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ kind: "del", la: i + 1, text: a[i] });
      i++;
    } else {
      rawOps.push({ kind: "add", lb: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < n) {
    rawOps.push({ kind: "del", la: i + 1, text: a[i] });
    i++;
  }
  while (j < m) {
    rawOps.push({ kind: "add", lb: j + 1, text: b[j] });
    j++;
  }

  // Pair adjacent del + add lines into "chg" rows for crisp side-by-side readability.
  const rows: DiffRow[] = [];
  let k = 0;
  while (k < rawOps.length) {
    const cur = rawOps[k];
    if (cur.kind === "del" && rawOps[k + 1]?.kind === "add") {
      const next = rawOps[k + 1];
      rows.push({
        kind: "chg",
        lineA: cur.la ?? null,
        lineB: next.lb ?? null,
        textA: cur.text,
        textB: next.text,
      });
      k += 2;
      continue;
    }
    if (cur.kind === "same") {
      rows.push({ kind: "same", lineA: cur.la ?? null, lineB: cur.lb ?? null, textA: cur.text, textB: cur.text });
    } else if (cur.kind === "del") {
      rows.push({ kind: "del", lineA: cur.la ?? null, lineB: null, textA: cur.text, textB: "" });
    } else {
      rows.push({ kind: "add", lineA: null, lineB: cur.lb ?? null, textA: "", textB: cur.text });
    }
    k++;
  }
  return rows;
}

export function openVeilDiff(
  container: HTMLElement,
  payload: DiffPayload | null,
  onClose: () => void
): () => void {
  const data: DiffPayload = payload ?? {
    labelA: "Original",
    labelB: "Modified",
    textA: "",
    textB: "",
    editable: true,
  };

  let textA = data.textA;
  let textB = data.textB;
  let unified = false;
  let editMode = Boolean(data.editable && !textA && !textB);
  let changeIndices: number[] = [];
  let activeChange = 0;
  let closed = false;

  const overlay = document.createElement("div");
  overlay.className = "veil-tool-overlay";
  overlay.tabIndex = 0;

  const header = document.createElement("div");
  header.className = "vt-header vd-header";
  const headerTitle = document.createElement("span");
  const statsBadge = document.createElement("span");
  statsBadge.className = "vd-stats";
  header.appendChild(headerTitle);
  header.appendChild(statsBadge);

  const editPane = document.createElement("div");
  editPane.className = "vd-edit-grid";
  const taA = document.createElement("textarea");
  taA.className = "vd-textarea";
  taA.placeholder = `Paste ${data.labelA} text…`;
  taA.value = textA;
  const taB = document.createElement("textarea");
  taB.className = "vd-textarea";
  taB.placeholder = `Paste ${data.labelB} text…`;
  taB.value = textB;
  const compareBtn = document.createElement("button");
  compareBtn.type = "button";
  compareBtn.className = "sticker-btn sticker-btn-accent";
  compareBtn.textContent = "Compare";
  editPane.appendChild(taA);
  editPane.appendChild(taB);
  const editBar = document.createElement("div");
  editBar.className = "vd-edit-bar";
  editBar.appendChild(compareBtn);

  const body = document.createElement("div");
  body.className = "vd-body";

  const footer = document.createElement("div");
  footer.className = "vt-footer";
  footer.textContent =
    "q/Esc quit  ·  u unified/split  ·  n/N next/prev change  ·  e edit text";

  overlay.appendChild(header);
  overlay.appendChild(editPane);
  overlay.appendChild(editBar);
  overlay.appendChild(body);
  overlay.appendChild(footer);
  container.appendChild(overlay);

  const jumpToChange = (delta: number) => {
    if (changeIndices.length === 0) return;
    activeChange = (activeChange + delta + changeIndices.length) % changeIndices.length;
    const targetRow = body.querySelector<HTMLElement>(
      `[data-change-idx="${activeChange}"]`
    );
    body.querySelectorAll(".vd-row-focus").forEach((el) => el.classList.remove("vd-row-focus"));
    if (targetRow) {
      targetRow.classList.add("vd-row-focus");
      targetRow.scrollIntoView({ block: "center" });
    }
    updateHeader();
  };

  let added = 0;
  let removed = 0;
  let changed = 0;

  const updateHeader = () => {
    const modeLabel = editMode ? "edit" : unified ? "unified" : "side-by-side";
    const pos = changeIndices.length > 0 ? ` · ${activeChange + 1}/${changeIndices.length}` : "";
    headerTitle.textContent = `veildiff  ·  ${data.labelA} ↔ ${data.labelB}  ·  ${modeLabel}${pos}`;
    statsBadge.textContent = `+${added}  -${removed}  ~${changed}`;
  };

  const render = () => {
    editPane.style.display = editMode ? "grid" : "none";
    editBar.style.display = editMode ? "flex" : "none";
    body.style.display = editMode ? "none" : "block";

    const rows = computeDiffRows(textA, textB);
    added = 0;
    removed = 0;
    changed = 0;
    changeIndices = [];

    rows.forEach((r, idx) => {
      if (r.kind === "add") added++;
      else if (r.kind === "del") removed++;
      else if (r.kind === "chg") changed++;
      if (r.kind !== "same") changeIndices.push(idx);
    });
    if (activeChange >= changeIndices.length) activeChange = 0;
    updateHeader();

    body.replaceChildren();
    if (editMode) return;

    if (rows.length === 0) {
      const empty = document.createElement("div");
      empty.className = "vd-empty";
      empty.textContent = "Both files are empty. Press e to paste text to compare.";
      body.appendChild(empty);
      return;
    }

    if (unified) {
      const list = document.createElement("div");
      list.className = "vd-unified";
      let cIdx = 0;
      for (const r of rows) {
        const marker = r.kind !== "same" ? cIdx++ : -1;
        const emitLine = (cls: string, lnA: string, lnB: string, sym: string, txt: string, tag: number) => {
          const line = document.createElement("div");
          line.className = `vd-uline ${cls}`;
          if (tag >= 0) line.dataset.changeIdx = String(tag);
          const gA = document.createElement("span");
          gA.className = "vd-ln";
          gA.textContent = lnA;
          const gB = document.createElement("span");
          gB.className = "vd-ln";
          gB.textContent = lnB;
          const s = document.createElement("span");
          s.className = "vd-sym";
          s.textContent = sym;
          const content = document.createElement("span");
          content.className = "vd-txt";
          content.textContent = txt || " ";
          line.append(gA, gB, s, content);
          list.appendChild(line);
        };
        if (r.kind === "same") {
          emitLine("same", String(r.lineA ?? ""), String(r.lineB ?? ""), " ", r.textA, -1);
        } else if (r.kind === "del") {
          emitLine("del", String(r.lineA ?? ""), "", "-", r.textA, marker);
        } else if (r.kind === "add") {
          emitLine("add", "", String(r.lineB ?? ""), "+", r.textB, marker);
        } else {
          emitLine("del", String(r.lineA ?? ""), "", "-", r.textA, marker);
          emitLine("add", "", String(r.lineB ?? ""), "+", r.textB, -1);
        }
      }
      body.appendChild(list);
    } else {
      const grid = document.createElement("div");
      grid.className = "vd-sbs";
      let cIdx = 0;
      for (const r of rows) {
        const rowEl = document.createElement("div");
        rowEl.className = `vd-sbs-row ${r.kind}`;
        if (r.kind !== "same") rowEl.dataset.changeIdx = String(cIdx++);

        const leftCell = document.createElement("div");
        leftCell.className = `vd-cell vd-left ${r.kind === "del" || r.kind === "chg" ? r.kind : r.kind === "add" ? "pad" : ""}`;
        const lNum = document.createElement("span");
        lNum.className = "vd-ln";
        lNum.textContent = r.lineA !== null ? String(r.lineA) : "";
        const lTxt = document.createElement("span");
        lTxt.className = "vd-txt";
        lTxt.textContent = r.textA || " ";
        leftCell.append(lNum, lTxt);

        const rightCell = document.createElement("div");
        rightCell.className = `vd-cell vd-right ${r.kind === "add" || r.kind === "chg" ? r.kind : r.kind === "del" ? "pad" : ""}`;
        const rNum = document.createElement("span");
        rNum.className = "vd-ln";
        rNum.textContent = r.lineB !== null ? String(r.lineB) : "";
        const rTxt = document.createElement("span");
        rTxt.className = "vd-txt";
        rTxt.textContent = r.textB || " ";
        rightCell.append(rNum, rTxt);

        rowEl.append(leftCell, rightCell);
        grid.appendChild(rowEl);
      }
      body.appendChild(grid);
    }

    if (changeIndices.length > 0) {
      const first = body.querySelector<HTMLElement>(`[data-change-idx="${activeChange}"]`);
      first?.classList.add("vd-row-focus");
    }
  };

  compareBtn.addEventListener("click", () => {
    textA = taA.value;
    textB = taB.value;
    editMode = false;
    activeChange = 0;
    render();
    overlay.focus();
  });

  const cleanup = () => {
    if (closed) return;
    closed = true;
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
    if (document.activeElement === taA || document.activeElement === taB) {
      if (e.code === "Escape" && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        textA = taA.value;
        textB = taB.value;
        editMode = false;
        render();
        overlay.focus();
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const k = e.key.toLowerCase();
    if ((k === "q" || e.code === "Escape") && !e.repeat) {
      cleanup();
      return;
    }
    if (k === "u" && !e.repeat) {
      unified = !unified;
      render();
    } else if (k === "e" && !e.repeat) {
      editMode = !editMode;
      if (editMode) {
        taA.value = textA;
        taB.value = textB;
        render();
        requestAnimationFrame(() => {
          if (!closed && editMode) taA.focus();
        });
      } else {
        textA = taA.value;
        textB = taB.value;
        render();
      }
    } else if (e.key === "n" && !e.shiftKey && !e.repeat) {
      jumpToChange(1);
    } else if ((e.key === "N" || (k === "n" && e.shiftKey)) && !e.repeat) {
      jumpToChange(-1);
    }
  };

  render();
  overlay.addEventListener("keydown", onKey);
  if (editMode) {
    requestAnimationFrame(() => {
      if (!closed && editMode) taA.focus();
    });
  } else {
    overlay.focus();
  }

  return cleanup;
}
