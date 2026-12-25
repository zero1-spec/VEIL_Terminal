export interface StatusTabItem {
  index: number;
  title: string;
  active: boolean;
  onClick: () => void;
}

export interface StatusBarState {
  shellName: string;
  tabs: StatusTabItem[];
  folder: string;
  lastExitCode: number | null;
  lastDuration: string | null;
}

function chevronSvg(fgVar: string, bgVar: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 8 24");
  svg.setAttribute("width", "8");
  svg.setAttribute("height", "24");
  svg.style.display = "block";
  svg.style.flexShrink = "0";
  svg.style.background = bgVar;
  const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  poly.setAttribute("points", "0,0 8,12 0,24");
  poly.setAttribute("fill", fgVar);
  svg.appendChild(poly);
  return svg;
}

function chevronLeftSvg(fgVar: string, bgVar: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 8 24");
  svg.setAttribute("width", "8");
  svg.setAttribute("height", "24");
  svg.style.display = "block";
  svg.style.flexShrink = "0";
  svg.style.background = bgVar;
  const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  poly.setAttribute("points", "8,0 0,12 8,24");
  poly.setAttribute("fill", fgVar);
  svg.appendChild(poly);
  return svg;
}

function formatClock(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function createStatusBar(): {
  el: HTMLElement;
  render: (state: StatusBarState) => void;
  dispose: () => void;
} {
  const bar = document.createElement("div");
  bar.id = "statusbar";

  const left = document.createElement("div");
  left.className = "sb-left";

  const center = document.createElement("div");
  center.className = "sb-center";

  const right = document.createElement("div");
  right.className = "sb-right";

  bar.appendChild(left);
  bar.appendChild(center);
  bar.appendChild(right);

  let lastState: StatusBarState | null = null;

  const render = (state: StatusBarState) => {
    lastState = state;
    left.replaceChildren();
    center.replaceChildren();
    right.replaceChildren();

    // Left: shell badge + tab pills
    const shellSeg = document.createElement("span");
    shellSeg.className = "sb-seg sb-shell";
    shellSeg.textContent = `λ ${state.shellName}`;
    left.appendChild(shellSeg);
    left.appendChild(chevronSvg("var(--accent)", "transparent"));

    state.tabs.forEach((t, idx) => {
      const tabBtn = document.createElement("button");
      tabBtn.type = "button";
      tabBtn.className = t.active ? "sb-tab active" : "sb-tab";
      tabBtn.textContent = `${idx + 1}:${t.title}`;
      tabBtn.addEventListener("click", t.onClick);
      left.appendChild(tabBtn);
    });

    // Center: current folder
    const folderSeg = document.createElement("span");
    folderSeg.className = "sb-folder";
    folderSeg.textContent = state.folder;
    center.appendChild(folderSeg);

    // Right: exit code + duration + clock
    if (state.lastExitCode !== null) {
      const isErr = state.lastExitCode !== 0;
      const exitColor = isErr ? "var(--ansi-1)" : "var(--ansi-2)";
      right.appendChild(chevronLeftSvg(exitColor, "transparent"));
      const exitSeg = document.createElement("span");
      exitSeg.className = "sb-seg";
      exitSeg.style.background = exitColor;
      exitSeg.style.color = "var(--bg)";
      exitSeg.style.fontWeight = "700";
      exitSeg.textContent = isErr ? `✗ ${state.lastExitCode}` : "✓ 0";
      right.appendChild(exitSeg);
    }

    if (state.lastDuration) {
      const durSeg = document.createElement("span");
      durSeg.className = "sb-seg sb-dur";
      durSeg.textContent = state.lastDuration;
      right.appendChild(durSeg);
    }

    right.appendChild(chevronLeftSvg("var(--selection)", "transparent"));
    const clockSeg = document.createElement("span");
    clockSeg.className = "sb-seg sb-clock";
    clockSeg.textContent = formatClock();
    right.appendChild(clockSeg);
  };

  // Refresh clock once per 30s (negligible CPU).
  const clockTimer = window.setInterval(() => {
    if (lastState && !document.hidden) {
      render(lastState);
    }
  }, 30000);

  return {
    el: bar,
    render,
    dispose: () => window.clearInterval(clockTimer),
  };
}
