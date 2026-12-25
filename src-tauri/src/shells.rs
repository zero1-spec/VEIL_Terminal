// Shell detection (spec section 4): PowerShell, CMD, Git Bash, WSL distros on Windows; POSIX shells on Unix.
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
#[cfg(target_os = "windows")]
use std::process::Command;
use serde::Serialize;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Serialize, Clone)]
pub struct ShellInfo {
    pub id: String,
    pub name: String,
    pub program: String,
    pub args: Vec<String>,
}

#[cfg(target_os = "windows")]
fn pwsh_available() -> bool {
    if Command::new("where")
        .arg("pwsh.exe")
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
    {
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
    let output = match Command::new("wsl.exe")
        .arg("-l")
        .arg("-q")
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        Ok(o) => o,
        Err(_) => return Vec::new(),
    };
    if !output.status.success() {
        return Vec::new();
    }

    // wsl.exe -l -q output is UTF-16LE. Decode it properly.
    let (chunks, _) = output.stdout.as_chunks::<2>();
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
    use std::path::Path;

    let mut shells: Vec<ShellInfo> = Vec::new();
    let mut seen: Vec<String> = Vec::new();

    let mut push_if_exists = |id: &str, name: &str, program: &str, args: Vec<String>| {
        if Path::new(program).exists() && !seen.iter().any(|p| p == program) {
            seen.push(program.to_string());
            shells.push(ShellInfo {
                id: id.to_string(),
                name: name.to_string(),
                program: program.to_string(),
                args,
            });
        }
    };

    if let Ok(default_shell) = std::env::var("SHELL")
        && !default_shell.is_empty()
    {
        let stem = Path::new(&default_shell)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("shell");
        push_if_exists(stem, stem, &default_shell, Vec::new());
    }

    for (id, name, candidates) in [
        ("bash", "Bash", ["/bin/bash", "/usr/bin/bash"]),
        ("zsh", "Zsh", ["/bin/zsh", "/usr/bin/zsh"]),
        ("fish", "Fish", ["/usr/bin/fish", "/bin/fish"]),
        ("sh", "POSIX sh", ["/bin/sh", "/usr/bin/sh"]),
    ] {
        for cand in candidates {
            if Path::new(cand).exists() {
                push_if_exists(id, name, cand, Vec::new());
                break;
            }
        }
    }

    Ok(shells)
}
