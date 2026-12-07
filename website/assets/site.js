// Veil site layer: aurora grounds, the 3D hero, scroll reveals, card lights, keycaps,
// the live theme switcher and the typing terminal. No pause buttons: loops stop off-screen,
// in a hidden tab and under prefers-reduced-motion.

const root = document.documentElement;
root.classList.add("vx-js");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const fine = matchMedia("(pointer: fine)");
const still = () => reduce.matches;

/* ------------------------------------------------------------------ themes (src/themes/*.json) */
const THEMES = [
  // glow: a third colour from the theme's own ANSI palette, for the aurora and the headline
  { id: "catppuccin", name: "Catppuccin Mocha", bg: "#1e1e2e", fg: "#cdd6f4", accent: "#89b4fa", ping: "#cba6f7", glow: "#f5c2e7" },
  { id: "everforest", name: "Everforest", bg: "#2d353b", fg: "#d3c6aa", accent: "#83c092", ping: "#7fbbb3", glow: "#dbbc7f" },
  { id: "nord", name: "Nord", bg: "#2e3440", fg: "#d8dee9", accent: "#88c0d0", ping: "#81a1c1", glow: "#b48ead" },
  { id: "tokyo-night", name: "Tokyo Night", bg: "#1a1b26", fg: "#c0caf5", accent: "#7aa2f7", ping: "#bb9af7", glow: "#7dcfff" },
  { id: "gruvbox", name: "Gruvbox", bg: "#1d2021", fg: "#ebdbb2", accent: "#fe8019", ping: "#fabd2f", glow: "#fb4934" },
  { id: "rose-pine", name: "Rose Pine", bg: "#191724", fg: "#e0def4", accent: "#ebbcba", ping: "#c4a7e7", glow: "#31748f" },
];
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

let theme = THEMES[0];
const colours = { bg: hex(theme.bg), accent: hex(theme.accent), ping: hex(theme.ping), glow: hex(theme.glow) }; // eased by the aurora

function applyTheme(id, save = true) {
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  theme = t;
  const bg = hex(t.bg), fg = hex(t.fg);
  const s = root.style;
  s.setProperty("--p-bg", t.bg);
  s.setProperty("--p-surface", toHex(mix(bg, [0, 0, 0], 0.22)));
  s.setProperty("--p-ink", t.fg);
  s.setProperty("--p-muted", toHex(mix(fg, bg, 0.3)));
  s.setProperty("--p-accent", t.accent);
  s.setProperty("--p-action", t.accent);
  s.setProperty("--p-accent-ink", t.bg);
  s.setProperty("--p-action-ink", t.bg);
  s.setProperty("--vx-ping", t.ping);
  s.setProperty("--vx-glow", t.glow);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.bg);
  document.querySelectorAll("[data-theme]").forEach((el) => {
    if (el.matches("button")) el.setAttribute("aria-pressed", String(el.dataset.theme === t.id));
    else el.classList.toggle("is-current", el.dataset.theme === t.id);
  });
  document.querySelectorAll(".vx-themes__name").forEach((el) => (el.textContent = t.name));
  if (save) try { localStorage.setItem("veil-theme", t.id); } catch {}
  auroras.forEach((a) => a.wake());
}
function cycleTheme() {
  const i = THEMES.indexOf(theme);
  applyTheme(THEMES[(i + 1) % THEMES.length].id);
}

/* ------------------------------------------------------------------ aurora (src/backdrop.ts, made louder) */
const auroras = [];
let grainURL = "";
function makeGrain() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  const img = x.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (Math.random() * 256) | 0;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  grainURL = c.toDataURL();
  root.style.setProperty("--vx-grain", `url(${grainURL})`);
}

class Aurora {
  constructor(canvas, { mouse = false, strength = 1 } = {}) {
    this.c = canvas;
    this.x = canvas.getContext("2d");
    this.mouse = mouse;
    this.strength = strength;
    this.phase = Math.random() * 10;
    this.raf = 0;
    this.last = 0;
    this.visible = false;
    this.mx = 0.5; this.my = 0.35; this.tx = 0.5; this.ty = 0.35;
    new ResizeObserver(() => this.size()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.wake(); }).observe(canvas);
    if (mouse) {
      canvas.parentElement.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        this.tx = (e.clientX - r.left) / r.width;
        this.ty = (e.clientY - r.top) / r.height;
      });
    }
    this.size();
  }
  size() {
    // half resolution: the blobs are soft, so nobody sees the difference, and it costs a quarter
    const r = this.c.getBoundingClientRect();
    this.w = Math.max(1, Math.round(r.width / 2));
    this.h = Math.max(1, Math.round(r.height / 2));
    this.c.width = this.w; this.c.height = this.h;
    this.draw();
  }
  blob(x, y, r, rgb, a) {
    const g = this.x.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${a})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    this.x.fillStyle = g;
    this.x.fillRect(0, 0, this.w, this.h);
  }
  draw() {
    const { w, h, phase: p } = this;
    const x = this.x, k = this.strength;
    const { bg, accent, ping, glow } = colours;
    x.globalCompositeOperation = "source-over";
    x.fillStyle = `rgb(${bg[0] | 0},${bg[1] | 0},${bg[2] | 0})`;
    x.fillRect(0, 0, w, h);
    const R = Math.max(w, h) * 0.42;
    this.blob(w * (0.2 + 0.16 * Math.sin(p * 0.65)), h * (0.3 + 0.18 * Math.cos(p * 0.5)), R, accent, 0.42 * k);
    this.blob(w * (0.8 + 0.14 * Math.cos(p * 0.55)), h * (0.36 + 0.18 * Math.sin(p * 0.75)), R * 0.95, ping, 0.38 * k);
    this.blob(w * (0.55 + 0.22 * Math.sin(p * 0.42 + 1.4)), h * (0.12 + 0.12 * Math.cos(p * 0.6 + 0.8)), R * 0.7, glow, 0.26 * k);
    this.blob(w * (0.4 + 0.2 * Math.cos(p * 0.48 + 2.1)), h * (0.72 + 0.14 * Math.sin(p * 0.52 + 1.1)), R * 0.9, ping, 0.22 * k);
    if (this.mouse) this.blob(w * this.mx, h * this.my, R * 0.5, glow, 0.2 * k);
  }
  running() { return this.visible && !document.hidden && !still(); }
  wake() {
    if (this.raf) return;
    if (!this.running()) { this.draw(); return; }
    this.last = 0;
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }
  tick(now) {
    this.raf = 0;
    if (!this.running()) { this.draw(); return; }
    if (now - this.last >= 1000 / 30) {
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.033;
      this.last = now;
      this.phase += dt * 0.38;
      this.mx += (this.tx - this.mx) * 0.06;
      this.my += (this.ty - this.my) * 0.06;
      this.draw();
    }
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }
}
// ease the aurora colours toward the theme (300ms in the app; a touch longer here)
(function easeColours() {
  const k = still() ? 1 : 0.06;
  colours.bg = mix(colours.bg, hex(theme.bg), k);
  colours.accent = mix(colours.accent, hex(theme.accent), k);
  colours.ping = mix(colours.ping, hex(theme.ping), k);
  colours.glow = mix(colours.glow, hex(theme.glow), k);
  setTimeout(easeColours, 33);
})();

/* ------------------------------------------------------------------ the hero stage: tilt, parallax */
function hero() {
  const stage = document.querySelector(".vx-stage");
  if (!stage) return;
  const tilt = stage.querySelector(".vx-tilt");
  const layers = [...stage.querySelectorAll("[data-depth]")];
  let mx = 0, my = 0, cx = 0, cy = 0, raf = 0;
  const heroEl = stage.closest("section");
  if (fine.matches) {
    heroEl.addEventListener("pointermove", (e) => {
      mx = e.clientX / innerWidth - 0.5;
      my = e.clientY / innerHeight - 0.5;
      kick();
    });
    heroEl.addEventListener("pointerleave", () => { mx = my = 0; kick(); });
  }
  addEventListener("scroll", kick, { passive: true });
  function frame() {
    raf = 0;
    if (still()) { tilt.style.cssText = ""; return; }
    cx += (mx - cx) * 0.08;
    cy += (my - cy) * 0.08;
    const prog = Math.min(1, Math.max(0, scrollY / (innerHeight * 0.65)));
    tilt.style.setProperty("--rx", `${(22 * (1 - prog) - cy * 6).toFixed(2)}deg`);
    tilt.style.setProperty("--ry", `${(cx * 9).toFixed(2)}deg`);
    tilt.style.setProperty("--sc", (0.92 + 0.08 * prog).toFixed(3));
    for (const el of layers) {
      const d = +el.dataset.depth;
      el.style.setProperty("--fx", `${(cx * d * 40).toFixed(1)}px`);
      el.style.setProperty("--fy", `${(cy * d * 28 - prog * d * 70).toFixed(1)}px`);
    }
    if (Math.abs(mx - cx) > 0.001 || Math.abs(my - cy) > 0.001) kick();
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  kick();
}

/* ------------------------------------------------------------------ scroll-linked: progress, desktop zoom */
function scrollFx() {
  const bar = document.createElement("div");
  bar.className = "vx-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.append(bar);
  const zooms = [...document.querySelectorAll(".vx-zoom")];
  let raf = 0;
  const frame = () => {
    raf = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty("--p", max > 0 ? (scrollY / max).toFixed(4) : 0);
    for (const el of zooms) {
      if (still()) { el.style.removeProperty("--z"); continue; }
      const r = el.getBoundingClientRect();
      // 0 when its top meets the fold, 1 when its top reaches a quarter of the way down
      const t = Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * 0.75)));
      el.style.setProperty("--z", (0.86 + 0.14 * t).toFixed(4));
    }
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", kick);
  kick();
}

/* ------------------------------------------------------------------ reveals */
function reveals() {
  const groups = [
    "main > section:not(.hero) .section-head",
    "main > section:not(.hero) > .wrap > .grid > h2",
    "main > section:not(.hero) > .wrap > .grid > p",
    "main > section:not(.hero) .frame",
    "main > section:not(.hero) .card",
    "main > section:not(.hero) .key-group",
    "main > section:not(.hero) .steps li",
    "main > section:not(.hero) .faq__item",
    "main > section:not(.hero) .split-col > *",
    "#install h2",
    "footer.closing .closing__cta > *",
  ];
  const els = new Set();
  groups.forEach((sel) => document.querySelectorAll(sel).forEach((el) => els.add(el)));
  // stagger siblings: each one waits a beat for the one before it
  const seen = new Map();
  els.forEach((el) => {
    if (el.closest(".vx-zoom")) return; // scroll-linked instead
    const p = el.parentElement;
    const i = seen.get(p) ?? 0;
    seen.set(p, i + 1);
    el.dataset.rv = el.matches(".frame, .card") ? "scale" : "";
    el.style.setProperty("--i", Math.min(i, 6));
  });
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  document.querySelectorAll("[data-rv]").forEach((el) => io.observe(el));
}

/* ------------------------------------------------------------------ card lights */
function cardLights() {
  if (!fine.matches) return;
  document.addEventListener("pointermove", (e) => {
    const card = e.target.closest?.(".card");
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, { passive: true });
}

/* ------------------------------------------------------------------ keycaps */
function keycaps() {
  const capify = (text) => text.split(/\s*\+\s*/).filter(Boolean).map((k) => `<span class="cap">${k}</span>`).join("");
  document.querySelectorAll(".keys kbd, .vx-hint kbd, .vx-chip kbd").forEach((kbd) => {
    const text = kbd.textContent.trim();
    // "Alt+1 to Alt+9", "Ctrl+= and Ctrl+-": the joining words stay words
    const html = text.split(/\s+(to|and)\s+/).map((part, i) => (i % 2 ? `<em>${part}</em>` : capify(part))).join("");
    kbd.dataset.combo = text.toLowerCase().replace(/\s+/g, "");
    kbd.innerHTML = html;
  });
  // press a shortcut on this page and its row lights up
  const name = (e) => {
    const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    const map = { PageDown: "pagedown", PageUp: "pageup", ",": ",", "+": "=" };
    const parts = [];
    if (e.ctrlKey) parts.push("ctrl");
    if (e.altKey) parts.push("alt");
    if (e.shiftKey) parts.push("shift");
    parts.push((map[k] || k).toLowerCase());
    return parts.join("+");
  };
  addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === "Y" || e.key === "y")) { e.preventDefault(); cycleTheme(); }
    const combo = name(e);
    document.querySelectorAll(".keys kbd").forEach((kbd) => {
      if (kbd.dataset.combo === combo || kbd.dataset.combo === combo.replace("alt+", "ctrl+")) {
        const li = kbd.closest("li");
        li.classList.add("is-hit");
        setTimeout(() => li.classList.remove("is-hit"), 260);
      }
    });
  });
}

/* ------------------------------------------------------------------ marquee: a second copy for the loop */
function marquee() {
  document.querySelectorAll(".vx-marquee__row").forEach((row) => {
    const track = row.querySelector(".vx-marquee__track");
    const copy = track.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    copy.querySelectorAll("img").forEach((i) => (i.alt = ""));
    row.append(copy);
  });
}

/* ------------------------------------------------------------------ the install terminal types */
function terminal() {
  const body = document.querySelector("#install .term__body");
  if (!body) return;
  const lines = [...body.querySelectorAll(".ln")];
  // each line's text nodes, kept to type back in
  const src = lines.map((ln) => {
    const nodes = [];
    const walk = document.createTreeWalker(ln, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) nodes.push([walk.currentNode, walk.currentNode.nodeValue]);
    return nodes;
  });
  const caret = document.createElement("span");
  caret.className = "caret";
  let run = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function play() {
    const id = ++run;
    src.forEach((nodes) => nodes.forEach(([n]) => (n.nodeValue = "")));
    lines.forEach((ln) => (ln.style.visibility = "hidden"));
    for (let i = 0; i < lines.length; i++) {
      if (id !== run) return;
      const ln = lines[i];
      ln.style.visibility = "";
      ln.append(caret);
      const typed = ln.classList.contains("out") || ln.classList.contains("opt");
      for (const [n, text] of src[i]) {
        if (typed) { n.nodeValue = text; continue; }
        for (let c = 1; c <= text.length; c++) {
          if (id !== run) return;
          n.nodeValue = text.slice(0, c);
          await sleep(text[c - 1] === " " ? 16 : 18 + Math.random() * 30);
        }
      }
      await sleep(typed ? 160 : 420);
    }
  }
  function showAll() {
    run++;
    src.forEach((nodes) => nodes.forEach(([n, t]) => (n.nodeValue = t)));
    lines.forEach((ln) => (ln.style.visibility = ""));
    lines[lines.length - 1].append(caret);
  }
  if (still()) { showAll(); }
  else {
    new IntersectionObserver(([e]) => { if (e.isIntersecting) play(); else showAll(); }, { threshold: 0.35 }).observe(body);
  }
  // copy the clone command
  const btn = document.querySelector(".term__copy");
  btn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy);
      btn.textContent = "Copied";
    } catch { btn.textContent = "Select and copy"; }
    setTimeout(() => (btn.textContent = "Copy clone"), 1800);
  });
  // the status bar's clock, like Veil's
  const clock = document.querySelector(".term__status .r");
  const tick = () => { if (clock) clock.textContent = new Date().toTimeString().slice(0, 5); };
  tick();
  setInterval(tick, 10000);
}

/* ------------------------------------------------------------------ boot */
makeGrain();
document.querySelectorAll("canvas.vx-aurora").forEach((c) => auroras.push(new Aurora(c, { mouse: c.closest(".hero") !== null && fine.matches, strength: c.closest(".hero") ? 1 : 0.8 })));
document.addEventListener("visibilitychange", () => auroras.forEach((a) => a.wake()));
reduce.addEventListener?.("change", () => auroras.forEach((a) => a.wake()));
document.querySelectorAll("[data-theme]").forEach((el) => el.addEventListener("click", () => applyTheme(el.dataset.theme)));
let saved = null;
try { saved = localStorage.getItem("veil-theme"); } catch {}
applyTheme(saved || "catppuccin", false);
hero();
scrollFx();
marquee();
keycaps();
reveals();
cardLights();
terminal();
