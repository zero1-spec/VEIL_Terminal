// Simulated real-time audio spectrum (veilwave) and system monitor (veiltop)
// for browser preview mode.

export interface SimProcInfo {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
  user: string;
}

export interface SimSysmonSnapshot {
  cpus: number[];
  memUsed: number;
  memTotal: number;
  swapUsed: number;
  swapTotal: number;
  uptime: number;
  processes: SimProcInfo[];
}

const bootTime = Date.now();

export function getUptimeSeconds(): number {
  return Math.floor((Date.now() - bootTime) / 1000);
}

// --- Simulated audio spectrum (veilwave) ---
let audioTimer: number | null = null;
let audioPhase = 0;

export function startAudioSim(onBands: (bands: number[]) => void): void {
  if (audioTimer !== null) return;
  audioTimer = window.setInterval(() => {
    if (document.hidden) return;
    audioPhase += 0.14;
    const bands: number[] = [];
    for (let i = 0; i < 96; i++) {
      const freq = i / 96;
      const bass = Math.exp(-freq * 4.2) * (0.55 + 0.42 * Math.sin(audioPhase * 1.9 + freq * 4));
      const mid =
        Math.exp(-Math.pow((freq - 0.34) * 5.2, 2)) *
        (0.45 + 0.38 * Math.sin(audioPhase * 2.6 - i * 0.18));
      const high =
        Math.exp(-Math.pow((freq - 0.72) * 5.5, 2)) *
        (0.28 + 0.3 * Math.cos(audioPhase * 3.1 + i * 0.32));
      const ripple = 0.06 * Math.abs(Math.sin(audioPhase * 4.2 + i * 0.61));
      bands.push(Math.max(0.02, Math.min(1, bass + mid + high + ripple)));
    }
    onBands(bands);
  }, 33);
}

export function stopAudioSim(): void {
  if (audioTimer !== null) {
    window.clearInterval(audioTimer);
    audioTimer = null;
  }
}

// --- Simulated system monitor (veiltop) ---
let simProcs: SimProcInfo[] = [
  { pid: 1024, name: "veil.exe", cpu: 6.4, mem: 148 * 1024 * 1024, user: "user" },
  { pid: 1188, name: "xterm-webgl", cpu: 4.8, mem: 96 * 1024 * 1024, user: "user" },
  { pid: 1312, name: "powershell.exe", cpu: 1.9, mem: 74 * 1024 * 1024, user: "user" },
  { pid: 1456, name: "backdrop-canvas", cpu: 2.3, mem: 42 * 1024 * 1024, user: "user" },
  { pid: 1620, name: "vite-dev-server", cpu: 1.4, mem: 184 * 1024 * 1024, user: "user" },
  { pid: 1840, name: "veiltop", cpu: 0.9, mem: 22 * 1024 * 1024, user: "user" },
  { pid: 2012, name: "dwm.exe", cpu: 2.8, mem: 118 * 1024 * 1024, user: "system" },
  { pid: 2144, name: "explorer.exe", cpu: 0.6, mem: 162 * 1024 * 1024, user: "user" },
  { pid: 2308, name: "audio-engine", cpu: 1.2, mem: 36 * 1024 * 1024, user: "system" },
  { pid: 2516, name: "font-renderer", cpu: 0.4, mem: 28 * 1024 * 1024, user: "user" },
  { pid: 2790, name: "svchost.exe", cpu: 0.3, mem: 54 * 1024 * 1024, user: "system" },
  { pid: 3042, name: "node.exe", cpu: 3.1, mem: 212 * 1024 * 1024, user: "user" },
];

export function getSysmonSnapshot(): SimSysmonSnapshot {
  const t = performance.now() / 1000;
  const cpus = Array.from({ length: 8 }, (_, idx) => {
    const base = 14 + idx * 3;
    const wave = 18 * Math.sin(t * 0.9 + idx * 1.1) + 10 * Math.cos(t * 1.7 + idx * 0.6);
    return Math.max(2, Math.min(98, base + wave));
  });
  const memTotal = 16 * 1024 * 1024 * 1024;
  const memUsed = Math.round((6.2 + 0.35 * Math.sin(t * 0.4)) * 1024 * 1024 * 1024);
  const swapTotal = 4 * 1024 * 1024 * 1024;
  const swapUsed = Math.round(0.32 * 1024 * 1024 * 1024);
  const processes = simProcs.map((p) => ({
    ...p,
    cpu: Math.max(0.1, Number((p.cpu + Math.sin(t * 1.3 + p.pid) * 1.4).toFixed(1))),
  }));
  return {
    cpus,
    memUsed,
    memTotal,
    swapUsed,
    swapTotal,
    uptime: getUptimeSeconds() + 14820,
    processes,
  };
}

export function killSimProcess(pid: number): boolean {
  const before = simProcs.length;
  simProcs = simProcs.filter((p) => p.pid !== pid);
  return simProcs.length < before;
}
