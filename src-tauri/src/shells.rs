// Shell detection (spec section 4): PowerShell, CMD, Git Bash, WSL distros on Windows; POSIX shells on Unix.
#[cfg(target_os = "windows")]
use std::io::Read;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
#[cfg(target_os = "windows")]
use std::process::{Command, Stdio};
#[cfg(target_os = "windows")]
use std::sync::mpsc;
#[cfg(target_os = "windows")]
use std::time::{Duration, Instant};
use serde::Serialize;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[cfg(target_os = "windows")]
fn run_cmd_stdout_timeout(program: &str, args: &[&str], timeout_ms: u64) -> Option<Vec<u8>> {
    let mut child = Command::new(program)
        .args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .stdin(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .ok()?;
    let (tx, rx) = mpsc::channel::<Vec<u8>>();
    if let Some(mut stdout) = child.stdout.take() {
        std::thread::spawn(move || {
            let mut buf = Vec::new();
            let _ = stdout.by_ref().take(256 * 1024).read_to_end(&mut buf);
            let _ = tx.send(buf);
        });
    } else {
        let _ = tx.send(Vec::new());
    }
    let deadline = Instant::now() + Duration::from_millis(timeout_ms);
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                if !status.success() {
                    return None;
                }
                return rx.recv_timeout(Duration::from_millis(200)).ok();
            }
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return None;
                }
                std::thread::sleep(Duration::from_millis(15));
            }
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    }
}

#[derive(Serialize, Clone)]
pub struct ShellInfo {
    pub id: String,
    pub name: String,
    pub program: String,
    pub args: Vec<String>,
}

#[cfg(target_os = "windows")]
fn pwsh_available() -> bool {
    if run_cmd_stdout_timeout("where", &["pwsh.exe"], 2000).is_some() {
        return true;
    }
    std::path::Path::new(r"C:\Program Files\PowerShell\7\pwsh.exe").exists()
}

#[cfg(target_os = "windows")]
fn find_git_bash() -> Option<String> {
    for p in [
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files (x86)\Git\bin\bash.exe",
    ] {
        if std::path::Path::new(p).exists() {
            return Some(p.to_string());
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn list_wsl_distros() -> Vec<String> {
    let Some(stdout) = run_cmd_stdout_timeout("wsl.exe", &["-l", "-q"], 2500) else {
        return Vec::new();
    };

    // wsl.exe -l -q output is UTF-16LE. Decode it properly.
    let (chunks, _) = stdout.as_chunks::<2>();
    let utf16: Vec<u16> = chunks
        .iter()
        .map(|&c| u16::from_le_bytes(c))
        .collect();
    let mut text = String::from_utf16_lossy(&utf16);

    // Strip BOM, \r, null characters.
    text = text.trim_start_matches('\u{FEFF}').to_string();
    text = text.replace(['\r', '\0'], "");

    text.lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect()
}

#[cfg(target_os = "windows")]
#[tauri::command]
pub async fn list_shells() -> Result<Vec<ShellInfo>, String> {
    let mut shells: Vec<ShellInfo> = Vec::new();

    // Windows PowerShell
    shells.push(ShellInfo {
        id: "powershell".to_string(),
        name: "Windows PowerShell".to_string(),
        program: "powershell.exe".to_string(),
        args: vec!["-NoLogo".to_string()],
    });

    // PowerShell 7
    if pwsh_available() {
        shells.push(ShellInfo {
            id: "pwsh".to_string(),
            name: "PowerShell 7".to_string(),
            program: "pwsh.exe".to_string(),
            args: vec!["-NoLogo".to_string()],
        });
    }

    // CMD
    shells.push(ShellInfo {
        id: "cmd".to_string(),
        name: "Command Prompt".to_string(),
        program: "cmd.exe".to_string(),
        args: Vec::new(),
    });

    // Git Bash
    if let Some(bash_path) = find_git_bash() {
        shells.push(ShellInfo {
            id: "git-bash".to_string(),
            name: "Git Bash".to_string(),
            program: bash_path,
            args: vec!["--login".to_string(), "-i".to_string()],
        });
    }

    // WSL distros
    for distro in list_wsl_distros() {
        shells.push(ShellInfo {
            id: format!("wsl-{}", distro),
            name: format!("WSL: {}", distro),
            program: "wsl.exe".to_string(),
            args: vec!["-d".to_string(), distro],
        });
    }

    Ok(shells)
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
pub async fn list_shells() -> Result<Vec<ShellInfo>, String> {
    use std::os::unix::fs::PermissionsExt;
    use std::path::{Path, PathBuf};

    let mut shells: Vec<ShellInfo> = Vec::new();
    let mut seen: Vec<PathBuf> = Vec::new();

    let is_exec = |p: &Path| {
        std::fs::metadata(p)
            .map(|m| m.is_file() && (m.permissions().mode() & 0o111 != 0))
            .unwrap_or(false)
    };

    fn friendly_name(id: &str) -> &str {
        match id {
            "bash" => "Bash",
            "zsh" => "Zsh",
            "fish" => "Fish",
            "dash" => "Dash",
            "sh" => "POSIX sh",
            "pwsh" => "PowerShell 7",
            other => other,
        }
    }

    let mut push_if_exists = |id: &str, name: &str, program: &str, args: Vec<String>| {
        let p = Path::new(program);
        if !is_exec(p) {
            return;
        }
        let canon = std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
        if seen.iter().any(|s| s == &canon) {
            return;
        }
        seen.push(canon);
        shells.push(ShellInfo {
            id: id.to_string(),
            name: name.to_string(),
            program: program.to_string(),
            args,
        });
    };

    if let Ok(default_shell) = std::env::var("SHELL")
        && !default_shell.is_empty()
    {
        let stem = Path::new(&default_shell)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("shell");
        push_if_exists(stem, friendly_name(stem), &default_shell, Vec::new());
    }

    for (id, name, candidates, args) in [
        ("bash", "Bash", ["/usr/bin/bash", "/bin/bash", "/usr/local/bin/bash"], vec![]),
        ("zsh", "Zsh", ["/usr/bin/zsh", "/bin/zsh", "/usr/local/bin/zsh"], vec![]),
        ("fish", "Fish", ["/usr/bin/fish", "/bin/fish", "/usr/local/bin/fish"], vec![]),
        ("dash", "Dash", ["/usr/bin/dash", "/bin/dash", "/usr/local/bin/dash"], vec![]),
        ("sh", "POSIX sh", ["/usr/bin/sh", "/bin/sh", "/usr/local/bin/sh"], vec![]),
        (
            "pwsh",
            "PowerShell 7",
            ["/usr/bin/pwsh", "/usr/local/bin/pwsh", "/snap/bin/pwsh"],
            vec!["-NoLogo".to_string()],
        ),
    ] {
        for cand in candidates {
            if is_exec(Path::new(cand)) {
                push_if_exists(id, name, cand, args.clone());
                break;
            }
        }
    }

    Ok(shells)
}
