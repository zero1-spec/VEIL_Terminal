// Layout tree: a tab owns a tree of split nodes and leaf panes.
// A node is either a leaf { pane } or a split { direction, ratio, a, b }.
import { Pane, createPane } from "./pane";

export type LayoutDirection = "row" | "column";

export interface LeafNode {
  type: "leaf";
  paneId: string;
}

export interface SplitNode {
  type: "split";
  direction: LayoutDirection;
  ratio: number;
  a: LayoutNode;
  b: LayoutNode;
}

export type LayoutNode = LeafNode | SplitNode;

export interface Tab {
  id: string;
  root: LayoutNode;
  panes: Map<string, Pane>;
  activePaneId: string | null;
  container: HTMLElement;
}

let tabCounter = 0;

export function createTab(): Tab {
  const id = `tab-${++tabCounter}`;
  const container = document.createElement("div");
  container.className = "tab";
  container.style.position = "absolute";
  container.style.inset = "0";
  container.style.width = "100%";
  container.style.height = "100%";
  container.style.minWidth = "0";
  container.style.minHeight = "0";
  container.style.display = "flex";
  container.style.flexDirection = "column";
  return { id, root: null as unknown as LayoutNode, panes: new Map(), activePaneId: null, container };
}

export function createLeafTab(parent: HTMLElement): Tab {
  const tab = createTab();
  const pane = createPane(tab.container);
  const root: LeafNode = { type: "leaf", paneId: pane.id };
  tab.root = root;
  tab.panes.set(pane.id, pane);
  tab.activePaneId = pane.id;
  parent.appendChild(tab.container);
  return tab;
}

export function renderTab(tab: Tab): void {
  // Only re-render INSIDE this tab. Never touch the parent (#panes) or other tabs.
  renderNodeInto(tab.root, tab.panes, tab.container);
  updatePaneBorders(tab);
}

function renderNodeInto(node: LayoutNode, panes: Map<string, Pane>, container: HTMLElement): void {
  container.replaceChildren();

  if (node.type === "leaf") {
    const pane = panes.get(node.paneId);
    if (pane) {
      container.appendChild(pane.container);
    }
  } else {
    const isRow = node.direction === "row";

    const flexContainer = document.createElement("div");
    flexContainer.style.display = "flex";
    flexContainer.style.flexDirection = isRow ? "row" : "column";
    flexContainer.style.flex = "1 1 auto";
    flexContainer.style.width = "100%";
    flexContainer.style.height = "100%";
    flexContainer.style.minWidth = "0";
    flexContainer.style.minHeight = "0";

    // Node A
    const aContainer = document.createElement("div");
    aContainer.style.flex = `${node.ratio} 1 0`;
    aContainer.style.minWidth = "80px";
    aContainer.style.minHeight = "80px";
    aContainer.style.overflow = "hidden";
    aContainer.style.position = "relative";
    renderNodeInto(node.a, panes, aContainer);
    flexContainer.appendChild(aContainer);

    // Divider (6px hit area, 1px centered line)
    const divider = document.createElement("div");
    divider.className = "divider";
    divider.style.flex = "0 0 auto";
    divider.style.width = isRow ? "6px" : "auto";
    divider.style.height = isRow ? "auto" : "6px";
    divider.style.cursor = isRow ? "col-resize" : "row-resize";
    divider.style.position = "relative";
    divider.style.background = "transparent";
    divider.style.touchAction = "none";
    divider.style.zIndex = "5";

    const line = document.createElement("div");
    line.className = "divider-line";
    line.style.position = "absolute";
    line.style.left = isRow ? "2px" : "0";
    line.style.top = isRow ? "0" : "2px";
    line.style.width = isRow ? "1px" : "100%";
    line.style.height = isRow ? "100%" : "1px";
    line.style.background = "var(--dim)";
    divider.appendChild(line);

    let dragging = false;
    let capturedId = 0;
    const setLine = (color: string) => { if (!dragging) line.style.background = color; };
    divider.addEventListener("pointerenter", () => setLine("var(--accent)"));
    divider.addEventListener("pointerleave", () => setLine("var(--dim)"));

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      divider.removeEventListener("pointermove", move);
      divider.removeEventListener("pointerup", endDrag);
      divider.removeEventListener("pointercancel", endDrag);
      try {
        if (divider.hasPointerCapture?.(capturedId)) {
          divider.releasePointerCapture(capturedId);
        }
      } catch {
        // Ignore if capture was already released.
      }
      capturedId = 0;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      line.style.background = "var(--accent)";
    };

    const move = (ev: PointerEvent) => {
      const rect = flexContainer.getBoundingClientRect();
      const total = (isRow ? rect.width : rect.height) - 8;
      if (total < 160) return;
      const pos = (isRow ? ev.clientX - rect.left : ev.clientY - rect.top) - 4;
      let ratio = pos / total;
      const min = 80 / total;
      const max = 1 - min;
      if (ratio < min) ratio = min;
      if (ratio > max) ratio = max;
      node.ratio = ratio;
      aContainer.style.flex = `${ratio} 1 0`;
      bContainer.style.flex = `${1 - ratio} 1 0`;
    };

    divider.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      dragging = true;
      capturedId = ev.pointerId;
      divider.setPointerCapture(capturedId);
      divider.addEventListener("pointermove", move);
      divider.addEventListener("pointerup", endDrag);
      divider.addEventListener("pointercancel", endDrag);
      document.body.style.cursor = isRow ? "col-resize" : "row-resize";
      document.body.style.userSelect = "none";
    });

    flexContainer.appendChild(divider);

    // Node B
    const bContainer = document.createElement("div");
    bContainer.style.flex = `${1 - node.ratio} 1 0`;
    bContainer.style.minWidth = "80px";
    bContainer.style.minHeight = "80px";
    bContainer.style.overflow = "hidden";
    bContainer.style.position = "relative";
    renderNodeInto(node.b, panes, bContainer);
    flexContainer.appendChild(bContainer);

    container.appendChild(flexContainer);
  }
}

export function updatePaneBorders(tab: Tab): void {
  const paneCount = tab.panes.size;
  const showBorders = paneCount >= 2;
  tab.panes.forEach((pane) => {
    const isActive = pane.id === tab.activePaneId;
    pane.container.style.boxSizing = "border-box";
    if (showBorders) {
      pane.container.style.border = `1px solid ${isActive ? "var(--accent)" : "var(--dim)"}`;
      pane.container.style.borderRadius = "6px";
      pane.container.style.padding = "4px";
    } else {
      pane.container.style.border = "none";
      pane.container.style.borderRadius = "0";
      pane.container.style.padding = "0";
    }
  });
}

export function setActivePane(tab: Tab, paneId: string): void {
  tab.panes.forEach((pane) => {
    if (pane.id === paneId) {
      pane.container.classList.add("active");
      pane.term.focus();
    } else {
      pane.container.classList.remove("active");
    }
  });
  tab.activePaneId = paneId;
  updatePaneBorders(tab);
}

export function getPane(tab: Tab, paneId: string): Pane | undefined {
  return tab.panes.get(paneId);
}

// Find the path from root to the node containing the given paneId.
export function findPanePath(root: LayoutNode, paneId: string): { node: LayoutNode; childIndex: 0 | 1 }[] | null {
  if (root.type === "leaf") {
    return root.paneId === paneId ? [] : null;
  }
  const down = findPanePath(root.a, paneId);
  if (down !== null) return [{ node: root, childIndex: 0 }, ...down];
  const downB = findPanePath(root.b, paneId);
  if (downB !== null) return [{ node: root, childIndex: 1 }, ...downB];
  return null;
}

// Get the neighbour pane in the given direction, or null.
export function getNeighbourPane(tab: Tab, direction: "left" | "right" | "up" | "down"): Pane | null {
  if (!tab.activePaneId) return null;
  const path = findPanePath(tab.root, tab.activePaneId);
  if (!path || path.length === 0) return null;

  const targetAxis: LayoutDirection = direction === "left" || direction === "right" ? "row" : "column";
  const wantFromChild: 0 | 1 = direction === "right" || direction === "down" ? 0 : 1;

  // Walk up the path to find the nearest split matching the requested axis and direction.
  for (let i = path.length - 1; i >= 0; i--) {
    const { node, childIndex } = path[i];
    if (node.type !== "split") continue;
    if (node.direction !== targetAxis || childIndex !== wantFromChild) continue;

    const sibling = wantFromChild === 0 ? node.b : node.a;
    if (sibling.type === "leaf") {
      return tab.panes.get(sibling.paneId) ?? null;
    }
    return getExtremeLeaf(tab, sibling, targetAxis, wantFromChild === 0);
  }
  return null;
}

function getExtremeLeaf(
  tab: Tab,
  node: LayoutNode,
  axis: LayoutDirection,
  enterFromStart: boolean
): Pane | null {
  let current: LayoutNode = node;
  while (current.type === "split") {
    if (current.direction === axis) {
      // Entering a sibling from the start (left/top) picks its near edge (a); from end picks (b).
      current = enterFromStart ? current.a : current.b;
    } else {
      current = current.a;
    }
  }
  return tab.panes.get(current.paneId) ?? null;
}

// Split the leaf pane with the given id. direction: "row" (side by side) or "column" (stacked).
export function splitPane(tab: Tab, paneId: string, direction: LayoutDirection, newPane: Pane): boolean {
  const path = findPanePath(tab.root, paneId);
  if (!path) return false;

  const newLeaf: LeafNode = {
    type: "leaf",
    paneId: newPane.id,
  };

  const newSplit: SplitNode = {
    type: "split",
    direction,
    ratio: 0.5,
    a: { type: "leaf", paneId },
    b: newLeaf,
  };

  if (path.length === 0) {
    tab.root = newSplit;
  } else {
    const { node: parent, childIndex } = path[path.length - 1];
    if (parent.type !== "split") return false;
    if (childIndex === 0) parent.a = newSplit;
    else parent.b = newSplit;
  }

  tab.panes.set(newPane.id, newPane);
  tab.activePaneId = newPane.id;

  renderTab(tab);
  return true;
}

// Remove the leaf with paneId from the layout tree, collapsing splits as needed.
export function removeLeaf(node: LayoutNode, paneId: string): LayoutNode | null {
  if (node.type === "leaf") {
    return node.paneId === paneId ? null : node;
  }
  const a = removeLeaf(node.a, paneId);
  const b = removeLeaf(node.b, paneId);
  if (a === null) return b;
  if (b === null) return a;
  return { type: "split", direction: node.direction, ratio: node.ratio, a, b };
}

// Close a pane. Returns "tab-closed" if no panes remain, "pane-closed" otherwise.
export function closePane(tab: Tab, paneId: string): "tab-closed" | "pane-closed" | "not-found" {
  if (!tab.panes.has(paneId)) return "not-found";

  tab.panes.delete(paneId);

  if (tab.panes.size === 0) {
    return "tab-closed";
  }

  tab.root = removeLeaf(tab.root, paneId)!;

  if (tab.activePaneId === null || tab.activePaneId === paneId || !tab.panes.has(tab.activePaneId)) {
    const first = tab.panes.values().next().value;
    if (first) tab.activePaneId = first.id;
  }

  renderTab(tab);
  return "pane-closed";
}
