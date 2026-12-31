// PTY layer (spec section 5): spawn/write/resize/kill, batched output events.
use std::collections::HashMap;
use std::io::{ErrorKind, Read, Write};
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
#[cfg(target_os = "windows")]
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Mutex, OnceLock};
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
    #[cfg(not(target_os = "windows"))]
    {
        for sys in [
            "/usr/lib/Veil/resources/shims",
            "/usr/lib/veil/resources/shims",
            "/usr/lib/Veil/shims",
            "/usr/lib/veil/shims",
            "/usr/share/veil/resources/shims",
            "/usr/share/veil/shims",
        ] {
            let p = PathBuf::from(sys);
            if p.exists() {
                return Some(p);
            }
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

#[cfg(target_os = "windows")]
fn host_has_command(name: &str) -> bool {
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
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .any(|l| {
            let t = l.trim();
            !t.is_empty() && !t.to_ascii_lowercase().contains("\\veil\\")
        })
}

#[cfg(not(target_os = "windows"))]
fn is_executable_file(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    std::fs::metadata(path)
        .map(|m| m.is_file() && (m.permissions().mode() & 0o111 != 0))
        .unwrap_or(false)
}

#[cfg(not(target_os = "windows"))]
fn host_has_command(name: &str) -> bool {
    let Some(path_var) = std::env::var_os("PATH") else {
        return false;
    };
    for dir in std::env::split_paths(&path_var) {
        let dir_lower = dir.to_string_lossy().to_ascii_lowercase();
        if dir_lower.contains("/veil/") || dir_lower.ends_with("/veil") {
            continue;
        }
        let cand = dir.join(name);
        if is_executable_file(&cand) {
            return true;
        }
    }
    false
}

#[cfg(target_os = "windows")]
fn veil_data_base_dir() -> Option<PathBuf> {
    let local = std::env::var_os("LOCALAPPDATA")?;
    Some(strip_verbatim_prefix(&PathBuf::from(local).join("Veil")))
}

#[cfg(not(target_os = "windows"))]
fn veil_data_base_dir() -> Option<PathBuf> {
    std::env::var_os("XDG_DATA_HOME")
        .filter(|d| !d.is_empty() && Path::new(d).is_absolute())
        .map(|d| PathBuf::from(d).join("veil"))
        .or_else(|| {
            std::env::var_os("HOME").map(|h| {
                PathBuf::from(h)
                    .join(".local")
                    .join("share")
                    .join("veil")
            })
        })
}

fn aliases_base_dir() -> Option<PathBuf> {
    veil_data_base_dir().map(|d| d.join("aliases"))
}

static SHIM_STAGE_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

fn shim_stage_lock() -> &'static Mutex<()> {
    SHIM_STAGE_LOCK.get_or_init(|| Mutex::new(()))
}

fn atomic_copy_file(src: &Path, dst: &Path, executable: bool) -> std::io::Result<()> {
    let parent = dst.parent().unwrap_or_else(|| Path::new("."));
    let fname = dst
        .file_name()
        .map(|n| n.to_string_lossy())
        .unwrap_or_default();
    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp = parent.join(format!(".{fname}.tmp-{}-{seq}", std::process::id()));
    if let Err(err) = std::fs::copy(src, &tmp) {
        let _ = std::fs::remove_file(&tmp);
        return Err(err);
    }
    #[cfg(unix)]
    if executable {
        use std::os::unix::fs::PermissionsExt;
        if let Err(err) = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o755)) {
            let _ = std::fs::remove_file(&tmp);
            return Err(err);
        }
    }
    #[cfg(not(unix))]
    let _ = executable;
    if let Err(err) = std::fs::rename(&tmp, dst) {
        let _ = std::fs::remove_file(&tmp);
        return Err(err);
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn resolve_executable_bin_dir(src_bin: &Path) -> Option<PathBuf> {
    let tool_names = ["fastfetch", "veilclock", "veiltop", "veilwave"];
    let all_exec = tool_names.iter().all(|n| {
        let p = src_bin.join(n);
        !p.exists() || is_executable_file(&p)
    });
    if all_exec {
        return Some(src_bin.to_path_buf());
    }
    let _guard = shim_stage_lock().lock().unwrap_or_else(|e| e.into_inner());
    let dest = veil_data_base_dir()?.join("bin");
    std::fs::create_dir_all(&dest).ok()?;
    for name in tool_names {
        let src = src_bin.join(name);
        if src.exists() {
            let dst = dest.join(name);
            let _ = atomic_copy_file(&src, &dst, true);
        }
    }
    Some(dest)
}

fn prepare_aliases_dir(src_aliases: &Path) -> Option<PathBuf> {
    let _guard = shim_stage_lock().lock().unwrap_or_else(|e| e.into_inner());
    let dest = aliases_base_dir()?;
    std::fs::create_dir_all(&dest).ok()?;
    for name in ["htop", "cava", "peaclock", "neofetch"] {
        let cmd_dest = dest.join(format!("{name}.cmd"));
        let sh_dest = dest.join(name);
        if host_has_command(name) {
            let _ = std::fs::remove_file(&cmd_dest);
            let _ = std::fs::remove_file(&sh_dest);
        } else {
            #[cfg(target_os = "windows")]
            {
                let cmd_src = src_aliases.join(format!("{name}.cmd"));
                if cmd_src.exists() {
                    let _ = atomic_copy_file(&cmd_src, &cmd_dest, false);
                }
            }
            let sh_src = src_aliases.join(name);
            if sh_src.exists() {
                let _ = atomic_copy_file(&sh_src, &sh_dest, true);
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
    /// Kill and reap every running shell; called once when the app exits.
    pub fn kill_all(&self) {
        let drained: Vec<PtySession> = {
            let mut sessions = self.sessions.lock().unwrap_or_else(|e| e.into_inner());
            sessions.drain().map(|(_, s)| s).collect()
        };
        for mut session in drained {
            drop(session.writer);
            let _ = session.child.kill();
            let _ = session.child.wait();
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
    // id is generated by the frontend (crypto.randomUUID) and passed in.

    let cols = cols.max(1);
    let rows = rows.max(1);

    #[cfg(target_os = "windows")]
    let default_prog = "powershell.exe".to_string();
    #[cfg(not(target_os = "windows"))]
    let default_prog = std::env::var("SHELL")
        .ok()
        .filter(|s| !s.is_empty() && Path::new(s).exists())
        .unwrap_or_else(|| {
            if Path::new("/bin/bash").exists() {
                "/bin/bash".to_string()
            } else {
                "/bin/sh".to_string()
            }
        });

    let chosen_prog = program
        .as_deref()
        .filter(|s| !s.is_empty())
        .unwrap_or(default_prog.as_str());
    let mut cmd = CommandBuilder::new(chosen_prog);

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
    if let Ok(home) = std::env::var("USERPROFILE") {
        cmd.cwd(&home);
    }
    #[cfg(not(target_os = "windows"))]
    if let Ok(home) = std::env::var("HOME") {
        cmd.cwd(&home);
    }

    // Spec section 5: so the shell paints 256 colours / truecolour.
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    cmd.env("VEIL_TERM", "1");
    #[cfg(not(target_os = "windows"))]
    {
        let lang = std::env::var("LANG").unwrap_or_default();
        let lc_all = std::env::var("LC_ALL").unwrap_or_default();
        let is_c_locale = |v: &str| v.is_empty() || v == "C" || v == "POSIX";
        if is_c_locale(&lang) && is_c_locale(&lc_all) {
            cmd.env("LANG", "C.UTF-8");
        }
    }
    let shell_label = program
        .as_deref()
        .and_then(|p| Path::new(p).file_stem())
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| {
            #[cfg(target_os = "windows")]
            {
                "powershell".to_string()
            }
            #[cfg(not(target_os = "windows"))]
            {
                Path::new(&default_prog)
                    .file_stem()
                    .map(|s| s.to_string_lossy().into_owned())
                    .unwrap_or_else(|| "sh".to_string())
            }
        });
    cmd.env("VEIL_SHELL", shell_label);

    // Prepend Veil's tool shims and exe dir (for veilfetch) to PATH for this spawned shell only.
    let mut extra_paths: Vec<PathBuf> = Vec::new();
    #[cfg(target_os = "windows")]
    let vf_name = "veilfetch.exe";
    #[cfg(not(target_os = "windows"))]
    let vf_name = "veilfetch";

    let mut found_vf = false;
    if let Ok(exe) = std::env::current_exe()
        && let Some(exe_dir) = exe.parent()
    {
        let clean_exe_dir = strip_verbatim_prefix(exe_dir);
        let vf = clean_exe_dir.join(vf_name);
        if vf.exists() {
            extra_paths.push(clean_exe_dir);
            found_vf = true;
        }
    }
    #[cfg(not(target_os = "windows"))]
    if !found_vf {
        for cand_dir in ["/usr/bin", "/usr/lib/veil", "/usr/lib/Veil"] {
            let p = PathBuf::from(cand_dir);
            if p.join(vf_name).exists() {
                extra_paths.push(p);
                found_vf = true;
                break;
            }
        }
    }
    if !found_vf {
        eprintln!("veil: {vf_name} sidecar not found");
    }
    if let Some(shims) = resolve_shims_dir(&app) {
        let bin_dir = shims.join("bin");
        if bin_dir.exists() {
            #[cfg(not(target_os = "windows"))]
            if let Some(exec_bin_dir) = resolve_executable_bin_dir(&bin_dir) {
                extra_paths.push(exec_bin_dir);
            }
            #[cfg(target_os = "windows")]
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
        #[cfg(target_os = "windows")]
        let sep = ";";
        #[cfg(not(target_os = "windows"))]
        let sep = ":";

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
    let mut child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|err| err.to_string())?;
    // Drop the slave handle in the parent so Unix EOF fires as soon as the child exits.
    drop(pair.slave);
    let writer = match pair.master.take_writer() {
        Ok(w) => w,
        Err(err) => {
            let _ = child.kill();
            let _ = child.wait();
            return Err(err.to_string());
        }
    };
    let reader = match pair.master.try_clone_reader() {
        Ok(r) => r,
        Err(err) => {
            drop(writer);
            let _ = child.kill();
            let _ = child.wait();
            return Err(err.to_string());
        }
    };

    // Insert the session BEFORE spawning the output thread so an immediate EOF
    // cannot run remove(&id) before insert(&id) and leave a dead session behind.
    state.sessions.lock().unwrap_or_else(|e| e.into_inner()).insert(
        id.clone(),
        PtySession {
            master: pair.master,
            writer,
            child,
        },
    );

    spawn_output_thread(app, id.clone(), reader);

    Ok(id)
}

/// Reads shell output on a blocking thread and forwards chunks to an emitter
/// thread that batches into ~16KB / ~8ms chunks before emitting an event.
fn spawn_output_thread(app: AppHandle, id: String, mut reader: Box<dyn Read + Send>) {
    let (tx, rx) = mpsc::channel::<Vec<u8>>();

    // Blocking reads feed the channel; the channel closing means the shell
    // exited (EOF) or the pty was killed.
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
                Err(err) if err.kind() == ErrorKind::Interrupted => continue,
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
            let recv = if pending.is_empty() {
                match rx.recv() {
                    Ok(chunk) => Ok(chunk),
                    Err(_) => Err(mpsc::RecvTimeoutError::Disconnected),
                }
            } else {
                let wait = Duration::from_millis(8).saturating_sub(last_flush.elapsed());
                if wait.is_zero() {
                    Err(mpsc::RecvTimeoutError::Timeout)
                } else {
                    rx.recv_timeout(wait)
                }
            };
            match recv {
                Ok(chunk) => {
                    if pending.is_empty() {
                        last_flush = Instant::now();
                    }
                    pending.extend_from_slice(&chunk);
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => eof = true,
            }

            // Spec section 5: batch output instead of emitting per byte.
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

        // Drop the session (closes master/writer), reap child, and tell the frontend.
        let removed = app.try_state::<PtyState>().and_then(|state| {
            state.sessions.lock().unwrap_or_else(|e| e.into_inner()).remove(&id)
        });
        if let Some(mut session) = removed {
            drop(session.writer);
            let _ = session.child.wait();
        }
        let _ = app.emit(&exit_event, ());
    });
}

#[tauri::command]
pub fn pty_write(state: State<'_, PtyState>, id: String, data: String) -> Result<(), String> {
    let mut sessions = state.sessions.lock().unwrap_or_else(|e| e.into_inner());
    let session = sessions
        .get_mut(&id)
        .ok_or_else(|| format!("pty {id} not found"))?;
    session
        .writer
        .write_all(data.as_bytes())
        .and_then(|_| session.writer.flush())
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn pty_resize(state: State<'_, PtyState>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    let sessions = state.sessions.lock().unwrap_or_else(|e| e.into_inner());
    let session = sessions
        .get(&id)
        .ok_or_else(|| format!("pty {id} not found"))?;
    session
        .master
        .resize(PtySize {
            rows: rows.max(1),
            cols: cols.max(1),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn pty_kill(state: State<'_, PtyState>, id: String) -> Result<(), String> {
    let mut session = {
        let mut sessions = state.sessions.lock().unwrap_or_else(|e| e.into_inner());
        sessions
            .remove(&id)
            .ok_or_else(|| format!("pty {id} not found"))?
    };
    drop(session.writer);
    let kill_res = session.child.kill().map_err(|err| err.to_string());
    let _ = session.child.wait();
    kill_res
}
