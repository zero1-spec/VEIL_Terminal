import { invoke } from "../core/tauri-bridge";

interface ProcInfo {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
  user: string;
}

interface SysmonSnapshot {
  cpus: number[];
  memUsed: number;
  memTotal: number;
  swapUsed: number;
  swapTotal: number;
  uptime: number;
  processes: ProcInfo[];
}

type SortKey = "cpu" | "mem" | "pid" | "name";

function fmtBytes(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)}G`;
  const mb = bytes / (1024 * 1024);
  return `${Math.round(mb)}M`;
}

function fmtUptime(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s}s`;
}

export function openVeilTop(
  container: HTMLElement,
  onClose: () => void
): () => void {
  const overlay = document.createElement("div");
  overlay.className = "veil-tool-overlay";
  overlay.tabIndex = 0;

  const header = document.createElement("div");
  header.className = "vt-header";

  const meters = document.createElement("div");
  meters.className = "vtop-meters";

  const filterBar = document.createElement("div");
  filterBar.className = "vtop-filter";
  filterBar.style.display = "none";

  const filterInput = document.createElement("input");
  filterInput.type = "text";
  filterInput.placeholder = "Filter processes…";
  filterBar.appendChild(filterInput);

  const confirmBar = document.createElement("div");
  confirmBar.className = "vtop-confirm";
  confirmBar.style.display = "none";

  const tableWrap = document.createElement("div");
  tableWrap.className = "vtop-table-wrap";

  const footer = document.createElement("div");
  footer.className = "vt-footer";
  footer.textContent =
    "q/Esc quit  ·  ↑/↓ select  ·  / filter  ·  c/m/p/n sort (CPU/MEM/PID/Name)  ·  F9/k kill";

  overlay.appendChild(header);
  overlay.appendChild(meters);
  overlay.appendChild(filterBar);
  overlay.appendChild(confirmBar);
  overlay.appendChild(tableWrap);
  overlay.appendChild(footer);
  container.appendChild(overlay);

  let sortKey: SortKey = "cpu";
  let filterText = "";
  let selectedIdx = 0;
  let pendingKill: ProcInfo | null = null;
  let lastSnap: SysmonSnapshot | null = null;
  let visibleProcs: ProcInfo[] = [];
  let closed = false;

  const makeMeter = (label: string, pct: number, rightText: string) => {
    const row = document.createElement("div");
    row.className = "vtop-meter-row";
    const lbl = document.createElement("span");
    lbl.className = "vtop-meter-lbl";
    lbl.textContent = label;
    const track = document.createElement("div");
    track.className = "vtop-meter-track";
    const fill = document.createElement("div");
    fill.className = "vtop-meter-fill";
    fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    if (pct > 85) fill.style.background = "var(--ansi-1)";
    else if (pct > 60) fill.style.background = "var(--ansi-3)";
    track.appendChild(fill);
    const val = document.createElement("span");
    val.className = "vtop-meter-val";
    val.textContent = rightText;
    row.appendChild(lbl);
    row.appendChild(track);
    row.appendChild(val);
    return row;
  };

  const render = () => {
    if (!lastSnap) return;
    header.textContent = `veiltop  ·  uptime ${fmtUptime(lastSnap.uptime)}  ·  tasks ${lastSnap.processes.length}  ·  sort ${sortKey.toUpperCase()}`;

    meters.replaceChildren();
    const cpuGrid = document.createElement("div");
    cpuGrid.className = "vtop-cpu-grid";
    lastSnap.cpus.forEach((pct, i) => {
      cpuGrid.appendChild(makeMeter(`C${i}`, pct, `${pct.toFixed(0)}%`));
    });
    meters.appendChild(cpuGrid);

    const memPct = lastSnap.memTotal > 0 ? (lastSnap.memUsed / lastSnap.memTotal) * 100 : 0;
    meters.appendChild(
      makeMeter("MEM", memPct, `${fmtBytes(lastSnap.memUsed)} / ${fmtBytes(lastSnap.memTotal)}`)
    );
    const swapPct = lastSnap.swapTotal > 0 ? (lastSnap.swapUsed / lastSnap.swapTotal) * 100 : 0;
    meters.appendChild(
      makeMeter("SWP", swapPct, `${fmtBytes(lastSnap.swapUsed)} / ${fmtBytes(lastSnap.swapTotal)}`)
    );

    const q = filterText.trim().toLowerCase();
    visibleProcs = lastSnap.processes
      .filter((p) => !q || p.name.toLowerCase().includes(q) || String(p.pid).includes(q))
      .sort((a, b) => {
        if (sortKey === "cpu") return b.cpu - a.cpu;
        if (sortKey === "mem") return b.mem - a.mem;
        if (sortKey === "pid") return a.pid - b.pid;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 120);

    if (visibleProcs.length === 0) {
      selectedIdx = 0;
    } else {
      selectedIdx = Math.max(0, Math.min(visibleProcs.length - 1, selectedIdx));
    }

    const table = document.createElement("table");
    table.className = "vtop-table";
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const col of ["PID", "USER", "CPU%", "MEM", "NAME"]) {
      const th = document.createElement("th");
      th.textContent = col;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    visibleProcs.forEach((p, idx) => {
      const tr = document.createElement("tr");
      if (idx === selectedIdx) tr.className = "selected";
      const cells = [
        String(p.pid),
        p.user || "-",
        p.cpu.toFixed(1),
        fmtBytes(p.mem),
        p.name,
      ];
      for (const value of cells) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.appendChild(td);
      }
      tr.addEventListener("click", () => {
        selectedIdx = idx;
        render();
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    tableWrap.replaceChildren(table);
    const selRow = tbody.children[selectedIdx] as HTMLElement | undefined;
    selRow?.scrollIntoView({ block: "nearest" });
  };

  let refreshing = false;
  const refresh = async () => {
    if (closed || refreshing || document.hidden) return;
    refreshing = true;
    try {
      lastSnap = await invoke<SysmonSnapshot>("sysmon_snapshot");
      if (!closed) render();
    } catch (err) {
      header.textContent = `veiltop  ·  error: ${err}`;
    } finally {
      refreshing = false;
    }
  };

  void refresh();
  const interval = window.setInterval(() => void refresh(), 1000);

  const cleanup = () => {
    if (closed) return;
    closed = true;
    window.clearInterval(interval);
    overlay.removeEventListener("keydown", onKey);
    overlay.remove();
    onClose();
  };

  filterInput.addEventListener("input", () => {
    filterText = filterInput.value;
    selectedIdx = 0;
    render();
  });

  filterInput.addEventListener("keydown", (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.code === "Escape" || e.code === "Enter") {
      e.preventDefault();
      if (e.code === "Escape") {
        filterInput.value = "";
        filterText = "";
        filterBar.style.display = "none";
        render();
      }
      overlay.focus();
    }
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.type !== "keydown") return;
    if (document.activeElement === filterInput) return;
    if (
      e.code === "F1" ||
      (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === "Comma") ||
      (e.ctrlKey && e.shiftKey && e.code === "KeyP")
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    if (pendingKill) {
      const k = e.key.toLowerCase();
      if ((k === "y" || e.code === "Enter") && !e.repeat) {
        const pid = pendingKill.pid;
        pendingKill = null;
        confirmBar.style.display = "none";
        invoke("sysmon_kill", { pid })
          .then(() => refresh())
          .catch(console.error);
      } else if ((k === "n" || e.code === "Escape") && !e.repeat) {
        pendingKill = null;
        confirmBar.style.display = "none";
      }
      return;
    }

    const k = e.key.toLowerCase();
    if ((k === "q" || e.code === "Escape") && !e.repeat) {
      cleanup();
      return;
    }
    if (e.code === "ArrowDown") {
      if (visibleProcs.length > 0) {
        selectedIdx = Math.min(visibleProcs.length - 1, selectedIdx + 1);
        render();
      }
    } else if (e.code === "ArrowUp") {
      selectedIdx = Math.max(0, selectedIdx - 1);
      render();
    } else if (e.key === "/") {
      filterBar.style.display = "flex";
      filterInput.focus();
    } else if (k === "c") {
      sortKey = "cpu";
      render();
    } else if (k === "m") {
      sortKey = "mem";
      render();
    } else if (k === "p") {
      sortKey = "pid";
      render();
    } else if (k === "n") {
      sortKey = "name";
      render();
    } else if (e.code === "F9" || k === "k") {
      const target = visibleProcs[selectedIdx];
      if (target) {
        pendingKill = target;
        confirmBar.style.display = "block";
        confirmBar.textContent = `Kill PID ${target.pid} (${target.name})?  [y] Confirm  [n/Esc] Cancel`;
      }
    }
  };

  overlay.addEventListener("keydown", onKey);
  overlay.focus();
  return cleanup;
}
