// Browser-compatible bridge for Tauri APIs.
// Delegates directly to @tauri-apps/api on desktop; routes to the modular
// in-browser shell (web-shell.ts) and simulations (web-sim.ts) in web preview.

import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { listen as tauriListen, type Event, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow as tauriGetCurrentWindow } from "@tauri-apps/api/window";
import { WEB_SHELLS, WebShellManager } from "./web-shell";
import { getSysmonSnapshot, killSimProcess, startAudioSim, stopAudioSim } from "./web-sim";

export type { Event, UnlistenFn };

const isTauriEnv = (): boolean =>
  typeof window !== "undefined" &&
  ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);

type EventHandler<T = unknown> = (event: Event<T>) => void;
const listeners = new Map<string, Set<EventHandler>>();
const encoder = new TextEncoder();

function emitEvent<T>(eventName: string, payload: T): void {
  const set = listeners.get(eventName);
  if (!set) return;
  const event = { event: eventName, id: 0, payload } as Event<T>;
  set.forEach((handler) => {
    try {
      handler(event);
    } catch (err) {
      console.error(`[veil-web] listener error for ${eventName}:`, err);
    }
  });
}

const shellManager = new WebShellManager({
  write: (id, text) => emitEvent<number[]>(`pty-output-${id}`, Array.from(encoder.encode(text))),
  exit: (id) => emitEvent(`pty-exit-${id}`, null),
});

let customLogoAnsi: string | null = null;
let customLogoPng: Uint8Array | null = null;

function safeSetLocalStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export async function invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (isTauriEnv()) {
    return tauriInvoke<T>(cmd, args);
  }

  switch (cmd) {
    case "list_shells":
      return WEB_SHELLS as T;

    case "pty_spawn": {
      const id = String(args?.id ?? crypto.randomUUID());
      shellManager.spawn(
        id,
        args?.program as string | null | undefined,
        Number(args?.cols ?? 80),
        Number(args?.rows ?? 24)
      );
      return id as T;
    }

    case "pty_write":
      shellManager.write(String(args?.id ?? ""), String(args?.data ?? ""));
      return undefined as T;

    case "pty_resize":
      shellManager.resize(
        String(args?.id ?? ""),
        Number(args?.cols ?? 80),
        Number(args?.rows ?? 24)
      );
      return undefined as T;

    case "pty_kill":
      shellManager.kill(String(args?.id ?? ""));
      return undefined as T;

    case "win_fullscreen":
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        // Ignore fullscreen rejection in sandboxed iframes.
      }
      return undefined as T;

    case "win_close":
    case "win_minimize":
    case "win_toggle_maximize":
    case "win_start_drag":
    case "win_start_resize":
      return undefined as T;

    case "win_info":
      return { maximized: false, fullscreen: Boolean(document.fullscreenElement) } as T;

    case "audio_start":
      startAudioSim((bands) => emitEvent<number[]>("veilwave-bands", bands));
      return undefined as T;

    case "audio_stop":
      stopAudioSim();
      return undefined as T;

    case "sysmon_snapshot":
      return getSysmonSnapshot() as T;

    case "sysmon_kill":
      return killSimProcess(Number(args?.pid ?? -1)) as T;

    case "write_veilfetch_config":
      safeSetLocalStorage("veil:veilfetchConfig", String(args?.configJson ?? "{}"));
      return undefined as T;

    case "write_fastfetch_config":
      safeSetLocalStorage("veil:fastfetchConfig", String(args?.configJson ?? "{}"));
      return undefined as T;

    case "save_custom_logo":
      customLogoAnsi = String(args?.ansi ?? "");
      return undefined as T;

    case "clear_custom_logo":
      customLogoAnsi = null;
      return undefined as T;

    case "get_custom_logo_path":
      return (customLogoAnsi ? "memory://custom-logo.ansi" : null) as T;

    case "save_custom_logo_png": {
      const bytes = args?.bytes as number[] | undefined;
      customLogoPng = bytes ? new Uint8Array(bytes) : null;
      return undefined as T;
    }

    case "load_custom_logo_png":
      if (!customLogoPng) throw new Error("No custom logo saved");
      return customLogoPng.buffer.slice(0) as T;

    case "clear_custom_logo_png":
      customLogoPng = null;
      return undefined as T;

    case "has_custom_logo_png":
      return Boolean(customLogoPng) as T;

    case "detect_fastfetch":
      return "built-in (browser)" as T;

    case "install_fastfetch":
      return "fastfetch is simulated in browser preview mode." as T;

    default:
      console.warn(`[veil-web] unhandled command: ${cmd}`);
      return undefined as T;
  }
}

export async function listen<T = unknown>(
  event: string,
  handler: EventHandler<T>
): Promise<UnlistenFn> {
  if (isTauriEnv()) {
    return tauriListen<T>(event, handler);
  }
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  const typedHandler = handler as EventHandler;
  set.add(typedHandler);
  return () => {
    set?.delete(typedHandler);
    if (set && set.size === 0) listeners.delete(event);
  };
}

export function getCurrentWindow() {
  if (isTauriEnv()) {
    return tauriGetCurrentWindow();
  }
  return {
    setBackgroundColor: async (_color: string) => {},
    isMaximized: async () => false,
    isFullscreen: async () => Boolean(document.fullscreenElement),
    onResized: async (cb: () => void): Promise<UnlistenFn> => {
      window.addEventListener("resize", cb);
      return () => window.removeEventListener("resize", cb);
    },
  };
}
