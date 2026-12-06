// Shell detection (spec section 4): PowerShell, CMD, Git Bash, WSL distros.
use std::os::windows::process::CommandExt;
use std::process::Command;
use serde::Serialize;

const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Serialize, Clone)]
pub struct ShellInfo {
    pub id: String,
    pub name: String,
    pub program: String,
    pub args: Vec<String>,
}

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
