import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const tauriDir = path.join(rootDir, "src-tauri");
const manifestPath = path.join(tauriDir, "Cargo.toml");
const binariesDir = path.join(tauriDir, "binaries");

function parseTargetArg(argv) {
  const idx = argv.indexOf("--target");
  if (idx !== -1 && argv[idx + 1]) {
    return argv[idx + 1];
  }
  const inline = argv.find((arg) => arg.startsWith("--target="));
  if (inline) {
    return inline.slice("--target=".length);
  }
  return process.env.TAURI_ENV_TARGET_TRIPLE || "";
}

function detectHostTriple() {
  const res = spawnSync("rustc", ["-vV"], { encoding: "utf8" });
  if (res.status === 0 && res.stdout) {
    const match = /^host:\s*(\S+)/m.exec(res.stdout);
    if (match) return match[1];
  }
  if (process.platform === "win32") {
    return process.arch === "arm64"
      ? "aarch64-pc-windows-msvc"
      : "x86_64-pc-windows-msvc";
  }
  if (process.platform === "linux") {
    return process.arch === "arm64"
      ? "aarch64-unknown-linux-gnu"
      : "x86_64-unknown-linux-gnu";
  }
  if (process.platform === "darwin") {
    return process.arch === "arm64"
      ? "aarch64-apple-darwin"
      : "x86_64-apple-darwin";
  }
  throw new Error(`Unsupported platform/arch: ${process.platform}/${process.arch}`);
}

const explicitTarget = parseTargetArg(process.argv.slice(2));
const targetTriple = explicitTarget || detectHostTriple();
const isWindowsTarget = targetTriple.includes("windows");
const exeSuffix = isWindowsTarget ? ".exe" : "";

const cargoArgs = [
  "build",
  "--manifest-path",
  manifestPath,
  "--release",
  "--bin",
  "veilfetch",
];
if (explicitTarget) {
  cargoArgs.push("--target", explicitTarget);
}

console.log(`[prepare-sidecar] Building veilfetch for ${targetTriple}...`);
const build = spawnSync("cargo", cargoArgs, {
  cwd: rootDir,
  stdio: "inherit",
});
if (build.error) {
  console.error(`[prepare-sidecar] Failed to run cargo: ${build.error.message}`);
  process.exit(1);
}
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

const sourceBinary = explicitTarget
  ? path.join(tauriDir, "target", explicitTarget, "release", `veilfetch${exeSuffix}`)
  : path.join(tauriDir, "target", "release", `veilfetch${exeSuffix}`);

if (!existsSync(sourceBinary)) {
  console.error(`[prepare-sidecar] Built binary not found: ${sourceBinary}`);
  process.exit(1);
}

mkdirSync(binariesDir, { recursive: true });
const destBinary = path.join(binariesDir, `veilfetch-${targetTriple}${exeSuffix}`);
copyFileSync(sourceBinary, destBinary);

if (!isWindowsTarget && process.platform !== "win32") {
  chmodSync(destBinary, 0o755);
}

console.log(`[prepare-sidecar] Copied ${sourceBinary} -> ${destBinary}`);
