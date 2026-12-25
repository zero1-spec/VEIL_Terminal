#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn veil_config_dir() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        return std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("Veil"));
    }
    #[cfg(not(target_os = "windows"))]
    {
        if let Some(xdg) = std::env::var_os("XDG_CONFIG_HOME") {
            return Some(PathBuf::from(xdg).join("veil"));
        }
        std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config").join("veil"))
    }
}

pub fn find_fastfetch_sync() -> Option<String> {
    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = Command::new("where")
            .arg("fastfetch.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            && out.status.success()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                let trimmed = line.trim();
                if !trimmed.is_empty() && !trimmed.to_ascii_lowercase().contains("\\veil\\") {
                    return Some(trimmed.to_string());
                }
            }
        }

        if let Some(profile) = std::env::var_os("USERPROFILE") {
            let scoop = PathBuf::from(profile)
                .join("scoop")
                .join("shims")
                .join("fastfetch.exe");
            if scoop.exists() {
                return Some(scoop.to_string_lossy().into_owned());
            }
        }

        if let Some(local) = std::env::var_os("LOCALAPPDATA") {
            let local_pb = PathBuf::from(&local);
            let winget_link = local_pb
                .join("Microsoft")
                .join("WinGet")
                .join("Links")
                .join("fastfetch.exe");
            if winget_link.exists() {
                return Some(winget_link.to_string_lossy().into_owned());
            }

            let pkg_dir = local_pb.join("Microsoft").join("WinGet").join("Packages");
            if let Ok(entries) = std::fs::read_dir(&pkg_dir) {
                for entry in entries.flatten() {
                    let name = entry.file_name();
                    if name.to_string_lossy().starts_with("Fastfetch-cli.Fastfetch") {
                        let candidate = entry.path().join("fastfetch.exe");
                        if candidate.exists() {
                            return Some(candidate.to_string_lossy().into_owned());
                        }
                        if let Ok(sub) = std::fs::read_dir(entry.path()) {
                            for s in sub.flatten() {
                                let nested = s.path().join("fastfetch.exe");
                                if nested.exists() {
                                    return Some(nested.to_string_lossy().into_owned());
                                }
                            }
                        }
                    }
                }
            }
        }

        None
    }

    #[cfg(not(target_os = "windows"))]
    {
        if let Ok(out) = Command::new("which").arg("fastfetch").output()
            && out.status.success()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                let trimmed = line.trim();
                if !trimmed.is_empty() && !trimmed.to_ascii_lowercase().contains("/veil/") {
                    return Some(trimmed.to_string());
                }
            }
        }
        None
    }
}

pub fn veil_fastfetch_config_path() -> Option<PathBuf> {
    veil_config_dir().map(|d| d.join("fastfetch.jsonc"))
}

#[tauri::command]
pub async fn detect_fastfetch() -> Option<String> {
    find_fastfetch_sync()
}

#[tauri::command]
pub async fn install_fastfetch() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        let out = Command::new("winget")
            .args([
                "install",
                "--id",
                "Fastfetch-cli.Fastfetch",
                "--accept-source-agreements",
                "--accept-package-agreements",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("Failed to run winget: {e}"))?;

        if out.status.success() {
            Ok(find_fastfetch_sync().unwrap_or_else(|| "installed".to_string()))
        } else {
            let stderr = String::from_utf8_lossy(&out.stderr);
            let stdout = String::from_utf8_lossy(&out.stdout);
            Err(format!(
                "winget failed ({}): {}{}",
                out.status,
                stdout.trim(),
                stderr.trim()
            ))
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        if let Some(found) = find_fastfetch_sync() {
            return Ok(found);
        }
        Err("Install fastfetch using your package manager (e.g. `sudo pacman -S fastfetch`).".to_string())
    }
}

#[tauri::command]
pub async fn write_fastfetch_config(config_json: String) -> Result<String, String> {
    let path = veil_fastfetch_config_path()
        .ok_or_else(|| "Config directory is not set".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, config_json).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn write_veilfetch_config(config_json: String) -> Result<String, String> {
    let dir = veil_config_dir().ok_or_else(|| "Config directory is not set".to_string())?;
    let path = dir.join("veilfetch.json");
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, config_json).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

fn custom_logo_path_pb() -> Option<PathBuf> {
    veil_config_dir().map(|d| d.join("logo.ansi"))
}

#[tauri::command]
pub async fn save_custom_logo(ansi: String) -> Result<String, String> {
    const MAX_LOGO_BYTES: usize = 200 * 1024;
    if ansi.len() > MAX_LOGO_BYTES {
        return Err(format!(
            "Custom logo is too large ({} bytes, max {MAX_LOGO_BYTES})",
            ansi.len()
        ));
    }
    let path = custom_logo_path_pb().ok_or_else(|| "Config directory is not set".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, ansi).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn clear_custom_logo() -> Result<(), String> {
    if let Some(path) = custom_logo_path_pb()
        && path.exists()
    {
        std::fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn get_custom_logo_path() -> Option<String> {
    custom_logo_path_pb()
        .filter(|p| p.exists())
        .map(|p| p.to_string_lossy().into_owned())
}

fn custom_logo_png_pb() -> Option<PathBuf> {
    veil_config_dir().map(|d| d.join("logo.png"))
}

#[tauri::command]
pub async fn save_custom_logo_png(bytes: Vec<u8>) -> Result<String, String> {
    const MAX_PNG_BYTES: usize = 2 * 1024 * 1024;
    const PNG_SIG: &[u8; 8] = b"\x89PNG\r\n\x1a\n";
    if bytes.len() > MAX_PNG_BYTES {
        return Err(format!(
            "Custom logo PNG is too large ({} bytes, max {MAX_PNG_BYTES})",
            bytes.len()
        ));
    }
    if bytes.len() < 8 || &bytes[..8] != PNG_SIG {
        return Err("Invalid PNG data".to_string());
    }
    let path = custom_logo_png_pb().ok_or_else(|| "Config directory is not set".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn load_custom_logo_png() -> Result<tauri::ipc::Response, String> {
    let path = custom_logo_png_pb().ok_or_else(|| "Config directory is not set".to_string())?;
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub async fn clear_custom_logo_png() -> Result<(), String> {
    if let Some(path) = custom_logo_png_pb()
        && path.exists()
    {
        std::fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn has_custom_logo_png() -> bool {
    custom_logo_png_pb().is_some_and(|p| p.exists())
}
