import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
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

const sourceBinary = explicitTarget
  ? path.join(tauriDir, "target", explicitTarget, "release", `veilfetch${exeSuffix}`)
  : path.join(tauriDir, "target", "release", `veilfetch${exeSuffix}`);

mkdirSync(binariesDir, { recursive: true });
const destBinary = path.join(binariesDir, `veilfetch-${targetTriple}${exeSuffix}`);
let createdPlaceholder = false;

try {
  // tauri_build::build() in build.rs asserts that externalBin exists even when
  // compiling only the veilfetch binary from the same Cargo package.
  if (!existsSync(destBinary)) {
    writeFileSync(destBinary, "");
    createdPlaceholder = true;
  }

  console.log(`[prepare-sidecar] Building veilfetch for ${targetTriple}...`);
  const build = spawnSync("cargo", cargoArgs, {
    cwd: rootDir,
    stdio: "inherit",
  });
  if (build.error) {
    throw new Error(`Failed to run cargo: ${build.error.message}`);
  }
  if (build.status !== 0) {
    const err = new Error(`cargo build exited with status ${build.status ?? 1}`);
    err.exitCode = build.status ?? 1;
    throw err;
  }

  if (!existsSync(sourceBinary)) {
    throw new Error(`Built binary not found: ${sourceBinary}`);
  }
  if (statSync(sourceBinary).size === 0) {
    throw new Error(`Built binary is empty: ${sourceBinary}`);
  }

  copyFileSync(sourceBinary, destBinary);

  if (!isWindowsTarget && process.platform !== "win32") {
    chmodSync(destBinary, 0o755);
  }

  console.log(`[prepare-sidecar] Copied ${sourceBinary} -> ${destBinary}`);
} catch (err) {
  if (createdPlaceholder && existsSync(destBinary)) {
    try {
      unlinkSync(destBinary);
    } catch {
      // Ignore cleanup error so the original failure is preserved.
    }
  }
  console.error(`[prepare-sidecar] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(typeof err?.exitCode === "number" ? err.exitCode : 1);
}
