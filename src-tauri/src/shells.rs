// Shell detection (spec section 4): PowerShell/CMD/Git Bash/WSL on Windows, POSIX shells on Linux/macOS.
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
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

    let (chunks, _) = output.stdout.as_chunks::<2>();
    let utf16: Vec<u16> = chunks
        .iter()
        .map(|&c| u16::from_le_bytes(c))
        .collect();
    let mut text = String::from_utf16_lossy(&utf16);

    text = text.trim_start_matches('\u{FEFF}').to_string();
    text = text.replace(['\r', '\0'], "");

    text.lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect()
}

#[cfg(not(target_os = "windows"))]
fn which_shell(name: &str) -> Option<String> {
    let out = Command::new("which").arg(name).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let path = String::from_utf8_lossy(&out.stdout).lines().next()?.trim().to_string();
    if path.is_empty() { None } else { Some(path) }
}

#[tauri::command]
pub async fn list_shells() -> Result<Vec<ShellInfo>, String> {
    let mut shells: Vec<ShellInfo> = Vec::new();

    #[cfg(target_os = "windows")]
    {
        shells.push(ShellInfo {
            id: "powershell".to_string(),
            name: "Windows PowerShell".to_string(),
            program: "powershell.exe".to_string(),
            args: vec!["-NoLogo".to_string()],
        });

        if pwsh_available() {
            shells.push(ShellInfo {
                id: "pwsh".to_string(),
                name: "PowerShell 7".to_string(),
                program: "pwsh.exe".to_string(),
                args: vec!["-NoLogo".to_string()],
            });
        }

        shells.push(ShellInfo {
            id: "cmd".to_string(),
            name: "Command Prompt".to_string(),
            program: "cmd.exe".to_string(),
            args: Vec::new(),
        });

        if let Some(bash_path) = find_git_bash() {
            shells.push(ShellInfo {
                id: "git-bash".to_string(),
                name: "Git Bash".to_string(),
                program: bash_path,
                args: vec!["--login".to_string(), "-i".to_string()],
            });
        }

        for distro in list_wsl_distros() {
            shells.push(ShellInfo {
                id: format!("wsl-{}", distro),
                name: format!("WSL: {}", distro),
                program: "wsl.exe".to_string(),
                args: vec!["-d".to_string(), distro],
            });
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let mut seen: Vec<String> = Vec::new();
        let mut push_shell = |id: &str, name: &str, program: String| {
            if !seen.contains(&program) {
                seen.push(program.clone());
                shells.push(ShellInfo {
                    id: id.to_string(),
                    name: name.to_string(),
                    program,
                    args: Vec::new(),
                });
            }
        };

        if let Ok(default_sh) = std::env::var("SHELL")
            && !default_sh.is_empty()
            && std::path::Path::new(&default_sh).exists()
        {
            let stem = std::path::Path::new(&default_sh)
                .file_name()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_else(|| "default".to_string());
            push_shell(&stem, &format!("{stem} (default)"), default_sh);
        }

        for (id, label) in [
            ("fish", "Fish"),
            ("zsh", "Zsh"),
            ("bash", "Bash"),
            ("sh", "POSIX sh"),
        ] {
            if let Some(path) = which_shell(id) {
                push_shell(id, label, path);
            }
        }
    }

    Ok(shells)
}
