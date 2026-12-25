// PTY layer (spec section 5): spawn/write/resize/kill, batched output events.
use std::collections::HashMap;
use std::io::{Read, Write};
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{mpsc, Mutex};
use std::time::{Duration, Instant};

use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use tauri::{AppHandle, Emitter, Manager, State};

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn strip_verbatim_prefix(p: &Path) -> PathBuf {
    let s = p.to_string_lossy();
    if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
        PathBuf::from(format!(r"\\{rest}"))
    } else if let Some(rest) = s.strip_prefix(r"\\?\") {
        let bytes = rest.as_bytes();
        if bytes.len() >= 3
            && bytes[0].is_ascii_alphabetic()
            && bytes[1] == b':'
            && bytes[2] == b'\\'
        {
            PathBuf::from(rest)
        } else {
            p.to_path_buf()
        }
    } else {
        p.to_path_buf()
    }
}

fn resolve_shims_dir(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(res_dir) = app.path().resource_dir() {
        let a = strip_verbatim_prefix(&res_dir.join("resources").join("shims"));
        if a.exists() {
            return Some(a);
        }
        let b = strip_verbatim_prefix(&res_dir.join("shims"));
        if b.exists() {
            return Some(b);
        }
    }
    let dev = strip_verbatim_prefix(
        &PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("shims"),
    );
    if dev.exists() {
        return Some(dev);
    }
    None
}

fn host_has_command(name: &str) -> bool {
    #[cfg(target_os = "windows")]
    {
        let Ok(out) = Command::new("where")
            .arg(name)
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        else {
            return false;
        };
        if !out.status.success() {
            return false;
        }
        String::from_utf8_lossy(&out.stdout).lines().any(|l| {
            let t = l.trim();
            !t.is_empty() && !t.to_ascii_lowercase().contains("\\veil\\")
        })
    }

    #[cfg(not(target_os = "windows"))]
    {
        let Ok(out) = Command::new("which").arg(name).output() else {
            return false;
        };
        if !out.status.success() {
            return false;
        }
        String::from_utf8_lossy(&out.stdout).lines().any(|l| {
            let t = l.trim();
            !t.is_empty() && !t.to_ascii_lowercase().contains("/veil/")
        })
    }
}

fn prepare_aliases_dir(src_aliases: &Path) -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("Veil"))?;
    #[cfg(not(target_os = "windows"))]
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(|d| PathBuf::from(d).join("veil"))
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config").join("veil")))?;

    let dest = strip_verbatim_prefix(&base.join("aliases"));
    std::fs::create_dir_all(&dest).ok()?;
    for name in ["htop", "cava", "peaclock", "neofetch"] {
        let cmd_dest = dest.join(format!("{name}.cmd"));
        let sh_dest = dest.join(name);
        if host_has_command(name) {
            let _ = std::fs::remove_file(&cmd_dest);
            let _ = std::fs::remove_file(&sh_dest);
        } else {
            let cmd_src = src_aliases.join(format!("{name}.cmd"));
            let sh_src = src_aliases.join(name);
            if cmd_src.exists() {
                let _ = std::fs::copy(&cmd_src, &cmd_dest);
            }
            if sh_src.exists() {
                let _ = std::fs::copy(&sh_src, &sh_dest);
            }
        }
    }
    Some(dest)
}

/// One running shell: the pty master (for resize), the writer (kept alive —
/// dropping it would send EOF to the shell) and the child process handle.
struct PtySession {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
}

/// All running shells, managed by Tauri and shared with the output threads.
#[derive(Default)]
pub struct PtyState {
    sessions: Mutex<HashMap<String, PtySession>>,
}

impl PtyState {
    /// Kill every running shell; called once when the app exits.
    pub fn kill_all(&self) {
        let mut sessions = self.sessions.lock().unwrap();
        for (_, session) in sessions.drain() {
            let mut child = session.child;
            let _ = child.kill();
        }
    }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn pty_spawn(
    app: AppHandle,
    state: State<'_, PtyState>,
    id: String,
    cols: u16,
    rows: u16,
    program: Option<String>,
    args: Option<Vec<String>>,
    linux_aliases: Option<bool>,
    use_veil_fastfetch: Option<bool>,
) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    let default_shell = "powershell.exe".to_string();
    #[cfg(not(target_os = "windows"))]
    let default_shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".to_string());

    let resolved_program = program.clone().unwrap_or(default_shell);
    let mut cmd = CommandBuilder::new(resolved_program.as_str());

    match &args {
        Some(a) => {
            for arg in a {
                cmd.arg(arg.as_str());
            }
        }
        None => {
            #[cfg(target_os = "windows")]
            cmd.arg("-NoLogo");
        }
    }

    // Start in the user's home folder.
    #[cfg(target_os = "windows")]
    let home_var = std::env::var("USERPROFILE");
    #[cfg(not(target_os = "windows"))]
    let home_var = std::env::var("HOME");
    if let Ok(home) = home_var {
        cmd.cwd(&home);
    }

    // Spec section 5: so the shell paints 256 colours / truecolour.
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    cmd.env("VEIL_TERM", "1");
    let shell_label = Path::new(&resolved_program)
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "sh".to_string());
    cmd.env("VEIL_SHELL", shell_label);

    // Prepend Veil's tool shims and exe dir (for veilfetch) to PATH for this spawned shell only.
    let mut extra_paths: Vec<PathBuf> = Vec::new();
    if let Ok(exe) = std::env::current_exe()
        && let Some(exe_dir) = exe.parent()
    {
        let clean_exe_dir = strip_verbatim_prefix(exe_dir);
        #[cfg(target_os = "windows")]
        let vf = clean_exe_dir.join("veilfetch.exe");
        #[cfg(not(target_os = "windows"))]
        let vf = clean_exe_dir.join("veilfetch");
        if vf.exists() {
            extra_paths.push(clean_exe_dir);
        } else {
            eprintln!("veil: veilfetch not found at {}", vf.display());
        }
    }
    if let Some(shims) = resolve_shims_dir(&app) {
        let bin_dir = shims.join("bin");
        if bin_dir.exists() {
            extra_paths.push(bin_dir);
        }
        if linux_aliases.unwrap_or(false) {
            let aliases_src = shims.join("aliases");
            if aliases_src.exists()
                && let Some(active_aliases) = prepare_aliases_dir(&aliases_src)
            {
                extra_paths.push(active_aliases);
            }
        }
    }
    if !extra_paths.is_empty() {
        let sep = if cfg!(target_os = "windows") { ";" } else { ":" };
        let current_path = std::env::var_os("PATH").unwrap_or_default();
        let mut joined = extra_paths
            .into_iter()
            .map(|p| strip_verbatim_prefix(&p).to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join(sep);
        if !current_path.is_empty() {
            joined.push_str(sep);
            joined.push_str(&current_path.to_string_lossy());
        }
        cmd.env("PATH", joined);
    }

    if let Some(ff_bin) = crate::fastfetch::find_fastfetch_sync() {
        let clean_bin = strip_verbatim_prefix(Path::new(&ff_bin));
        cmd.env("VEIL_FASTFETCH_BIN", clean_bin);
    } else if linux_aliases.unwrap_or(false) {
        cmd.env("VEIL_ALIAS_FASTFETCH", "1");
    }
    if use_veil_fastfetch.unwrap_or(true)
        && let Some(ff_cfg) = crate::fastfetch::veil_fastfetch_config_path()
        && ff_cfg.exists()
    {
        cmd.env("VEIL_FASTFETCH_CONFIG", strip_verbatim_prefix(&ff_cfg));
    }

    let pair = native_pty_system()
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|err| err.to_string())?;
    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|err| err.to_string())?;
    let writer = pair.master.take_writer().map_err(|err| err.to_string())?;
    let reader = pair
        .master
        .try_clone_reader()
        .map_err(|err| err.to_string())?;

    spawn_output_thread(app, id.clone(), reader);

    state.sessions.lock().unwrap().insert(
        id.clone(),
        PtySession {
            master: pair.master,
            writer,
            child,
        },
    );

    Ok(id)
}

/// Reads shell output on a blocking thread and forwards chunks to an emitter
/// thread that batches into ~16KB / ~8ms chunks before emitting an event.
fn spawn_output_thread(app: AppHandle, id: String, mut reader: Box<dyn Read + Send>) {
    let (tx, rx) = mpsc::channel::<Vec<u8>>();

    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    if tx.send(buf[..n].to_vec()).is_err() {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
    });

    std::thread::spawn(move || {
        let output_event = format!("pty-output-{id}");
        let exit_event = format!("pty-exit-{id}");
        let mut pending: Vec<u8> = Vec::with_capacity(16 * 1024);
        let mut last_flush = Instant::now();
        let mut eof = false;

        while !eof {
            match rx.recv_timeout(Duration::from_millis(8)) {
                Ok(chunk) => pending.extend_from_slice(&chunk),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => eof = true,
            }

            if !pending.is_empty()
                && (pending.len() >= 16 * 1024 || last_flush.elapsed() >= Duration::from_millis(8))
            {
                let _ = app.emit(&output_event, &pending);
                pending.clear();
                last_flush = Instant::now();
            }
        }

        if !pending.is_empty() {
            let _ = app.emit(&output_event, &pending);
        }

        if let Some(state) = app.try_state::<PtyState>() {
            state.sessions.lock().unwrap().remove(&id);
        }
        let _ = app.emit(&exit_event, ());
    });
}

#[tauri::command]
pub fn pty_write(state: State<'_, PtyState>, id: String, data: String) -> Result<(), String> {
    let mut sessions = state.sessions.lock().unwrap();
    let session = sessions
        .get_mut(&id)
        .ok_or_else(|| format!("pty {id} not found"))?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn pty_resize(state: State<'_, PtyState>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    let sessions = state.sessions.lock().unwrap();
    let session = sessions
        .get(&id)
        .ok_or_else(|| format!("pty {id} not found"))?;
    session
        .master
        .resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn pty_kill(state: State<'_, PtyState>, id: String) -> Result<(), String> {
    let mut sessions = state.sessions.lock().unwrap();
    let session = sessions
        .remove(&id)
        .ok_or_else(|| format!("pty {id} not found"))?;
    let mut child = session.child;
    child.kill().map_err(|err| err.to_string())
}
