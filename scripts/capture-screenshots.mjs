#!/usr/bin/env node
/**
 * Reusable Playwright screenshot capture script for VEIL_Terminal.
 *
 * Usage:
 *   npm i -D playwright && npx playwright install chromium
 *   npm run screenshots
 *   # or: node scripts/capture-screenshots.mjs
 *
 * Optional env vars:
 *   BASE_URL=http://127.0.0.1:3000   Reuse an already-running server instead of spawning Vite.
 *   PORT=4173                        Port used when spawning the local Vite preview/dev server.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "docs", "screenshots");
const VIEWPORT = { width: 1280, height: 720 };
const PORT = Number(process.env.PORT || 4173);
const EXTERNAL_URL = process.env.BASE_URL || "";

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    console.error(
      [
        "Playwright is not installed.",
        "Install it once with:",
        "  npm i -D playwright && npx playwright install chromium",
        "Then re-run:",
        "  npm run screenshots",
      ].join("\n")
    );
    process.exit(1);
  }
}

async function waitForServer(url, timeoutMs = 25_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for Vite server at ${url}`);
}

function startViteServer() {
  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  if (!existsSync(viteBin)) {
    throw new Error("vite binary not found in node_modules. Run `npm install` first.");
  }
  const hasDist = existsSync(path.join(ROOT, "dist", "index.html"));
  const modeArgs = hasDist
    ? ["preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"]
    : ["--host", "127.0.0.1", "--port", String(PORT), "--strictPort"];

  console.log(`Starting Vite ${hasDist ? "preview" : "dev"} server on http://127.0.0.1:${PORT} ...`);
  const child = spawn(process.execPath, [viteBin, ...modeArgs], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stderr.on("data", (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) console.error(`[vite] ${msg}`);
  });
  return child;
}

async function stopServer(child) {
  if (!child || child.killed || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // Ignore already exited.
      }
      resolve();
    }, 3_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      child.kill("SIGTERM");
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

async function focusActiveTerminal(page) {
  await page.waitForSelector(".pane.active", { timeout: 10_000 });
  const textarea = page.locator(".pane.active .xterm-helper-textarea");
  if ((await textarea.count()) > 0) {
    await textarea.focus();
  } else {
    await page.locator(".pane.active").click();
  }
}

async function runShellCommand(page, cmd, waitMs = 350) {
  await focusActiveTerminal(page);
  await page.keyboard.type(cmd, { delay: 8 });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(waitMs);
}

async function saveShot(page, filename) {
  const target = path.join(OUT_DIR, filename);
  await page.screenshot({ path: target, type: "png" });
  console.log(`Captured docs/screenshots/${filename}`);
}

async function main() {
  const { chromium } = await loadPlaywright();
  mkdirSync(OUT_DIR, { recursive: true });

  const baseUrl = EXTERNAL_URL || `http://127.0.0.1:${PORT}`;
  const server = EXTERNAL_URL ? null : startViteServer();

  const onSignal = async () => {
    await stopServer(server);
    process.exit(130);
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  let browser;
  try {
    await waitForServer(baseUrl);

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      localStorage.clear();
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector(".pane.active .xterm-rows", { timeout: 10_000 });
    await page.waitForTimeout(500);

    // 1. Hero: default theme with veilfetch
    await runShellCommand(page, "clear", 150);
    await runShellCommand(page, "veilfetch", 450);
    await saveShot(page, "hero-veilfetch.png");

    // 2. Sticker Gallery modal
    await runShellCommand(page, "stickers", 300);
    await page.waitForSelector(".sticker-dialog", { timeout: 5_000 });
    await page.waitForTimeout(300);
    await saveShot(page, "stickers.png");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);

    // 3. veilmatrix digital rain
    await runShellCommand(page, "veilmatrix", 250);
    await page.waitForSelector(".vm-canvas", { timeout: 5_000 });
    await page.waitForTimeout(900);
    await saveShot(page, "veilmatrix.png");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);

    // 4. veilcat showing a built-in sticker
    await runShellCommand(page, "veilcat cyber-cat", 300);
    await page.waitForSelector(".vcat-stage .vcat-media", { timeout: 5_000 });
    await page.waitForTimeout(350);
    await saveShot(page, "veilcat.png");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);

    // 5. veildiff side-by-side view using two generated VFS config files
    const v1Lines = [
      "# Veil config",
      "font_size 14",
      "font_ligatures true",
      "opacity 100",
      "padding 8",
      "theme catppuccin",
      "cursor_style block",
      "cursor_blink true",
    ];
    const v2Lines = [
      "# Veil config (Hyprland)",
      "font_size 15",
      "font_ligatures true",
      "opacity 92",
      "padding 12",
      "theme nord",
      "accent #88c0d0",
      "cursor_style bar",
      "cursor_blink true",
    ];
    await runShellCommand(page, `echo "${v1Lines[0]}" > v1.conf`, 80);
    for (const line of v1Lines.slice(1)) {
      await runShellCommand(page, `echo "${line}" >> v1.conf`, 60);
    }
    await runShellCommand(page, `echo "${v2Lines[0]}" > v2.conf`, 80);
    for (const line of v2Lines.slice(1)) {
      await runShellCommand(page, `echo "${line}" >> v2.conf`, 60);
    }
    await runShellCommand(page, "veildiff v1.conf v2.conf", 300);
    await page.waitForSelector(".vd-sbs", { timeout: 5_000 });
    await page.waitForTimeout(300);
    await saveShot(page, "veildiff.png");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);

    // 6. config edit modal
    await runShellCommand(page, "config edit", 300);
    await page.waitForSelector(".conf-dialog", { timeout: 5_000 });
    await page.waitForTimeout(250);
    await saveShot(page, "config-editor.png");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);

    // 7. Split panes with alternate theme (nord)
    await runShellCommand(page, "theme nord", 300);
    await runShellCommand(page, "clear", 150);
    await runShellCommand(page, "veilfetch", 400);
    await page.keyboard.press("Control+Shift+D");
    await page.waitForTimeout(600);
    await runShellCommand(page, "config show", 400);
    await page.waitForTimeout(300);
    await saveShot(page, "splits-themes.png");

    await context.close();
    console.log("All screenshots captured successfully into docs/screenshots/.");
  } finally {
    process.removeListener("SIGINT", onSignal);
    process.removeListener("SIGTERM", onSignal);
    if (browser) await browser.close().catch(() => {});
    await stopServer(server);
  }
}

main().catch((err) => {
  console.error("Screenshot capture failed:", err);
  process.exit(1);
});
