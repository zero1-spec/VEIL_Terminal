use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Deserialize;

use super::jsonc::strip_jsonc;
use super::util::{parse_hex_rgb, veil_data_dir, veil_legacy_data_dir};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DisplayMode {
    Compact,
    Detailed,
}

impl DisplayMode {
    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "detailed" | "detail" | "full" | "extended" => Self::Detailed,
            _ => Self::Compact,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Compact => "compact",
            Self::Detailed => "detailed",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum IconStyle {
    Nerd,
    Ascii,
    None,
}

impl IconStyle {
    pub fn from_config(icon_style: Option<&str>, key_style: &str) -> Self {
        if let Some(s) = icon_style {
            return match s.trim().to_ascii_lowercase().as_str() {
                "nerd" | "icon" | "both" => Self::Nerd,
                "ascii" => Self::Ascii,
                _ => Self::None,
            };
        }
        match key_style.trim().to_ascii_lowercase().as_str() {
            "icon" | "both" | "nerd" => Self::Nerd,
            "ascii" => Self::Ascii,
            _ => Self::None,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct ThemePalette {
    pub accent: [u8; 3],
    pub ping: [u8; 3],
    pub fg: [u8; 3],
    pub dim: [u8; 3],
    pub ok: [u8; 3],
    pub warn: [u8; 3],
    pub err: [u8; 3],
}

pub fn preset_palette(name: &str) -> Option<ThemePalette> {
    match name.trim().to_ascii_lowercase().as_str() {
        "catppuccin" | "catppuccin-mocha" => Some(ThemePalette {
            accent: [180, 190, 254], // #b4befe
            ping: [245, 194, 231],   // #f5c2e7
            fg: [205, 214, 244],     // #cdd6f4
            dim: [108, 112, 134],    // #6c7086
            ok: [166, 227, 161],     // #a6e3a1
            warn: [249, 226, 175],   // #f9e2af
            err: [243, 139, 168],    // #f38ba8
        }),
        "everforest" => Some(ThemePalette {
            accent: [131, 192, 146], // #83c092
            ping: [214, 153, 182],   // #d699b6
            fg: [211, 198, 170],     // #d3c6aa
            dim: [133, 146, 137],    // #859289
            ok: [167, 192, 128],     // #a7c080
            warn: [219, 188, 127],   // #dbbc7f
            err: [230, 126, 128],    // #e67e80
        }),
        "gruvbox" => Some(ThemePalette {
            accent: [254, 128, 25],  // #fe8019
            ping: [250, 189, 47],    // #fabd2f
            fg: [235, 219, 178],     // #ebdbb2
            dim: [146, 131, 116],    // #928374
            ok: [184, 187, 38],      // #b8bb26
            warn: [250, 189, 47],    // #fabd2f
            err: [251, 73, 52],      // #fb4934
        }),
        "nord" => Some(ThemePalette {
            accent: [136, 192, 208], // #88c0d0
            ping: [180, 142, 173],   // #b48ead
            fg: [216, 222, 233],     // #d8dee9
            dim: [76, 86, 106],      // #4c566a
            ok: [163, 190, 140],     // #a3be8c
            warn: [235, 203, 139],   // #ebcb8b
            err: [191, 97, 106],     // #bf616a
        }),
        "rose-pine" | "rosepine" => Some(ThemePalette {
            accent: [235, 188, 186], // #ebbcba
            ping: [196, 167, 231],   // #c4a7e7
            fg: [224, 222, 244],     // #e0def4
            dim: [110, 106, 134],    // #6e6a86
            ok: [156, 207, 216],     // #9ccfd8
            warn: [246, 193, 119],   // #f6c177
            err: [235, 111, 146],    // #eb6f92
        }),
        "tokyo-night" | "tokyonight" => Some(ThemePalette {
            accent: [122, 162, 247], // #7aa2f7
            ping: [187, 154, 247],   // #bb9af7
            fg: [192, 202, 245],     // #c0caf5
            dim: [86, 95, 137],      // #565f89
            ok: [158, 206, 106],     // #9ece6a
            warn: [224, 175, 104],   // #e0af68
            err: [247, 118, 142],    // #f7768e
        }),
        _ => None,
    }
}

#[derive(Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ThemeColors {
    pub name: Option<String>,
    pub accent: Option<[u8; 3]>,
    pub ping: Option<[u8; 3]>,
    pub fg: Option<[u8; 3]>,
    pub dim: Option<[u8; 3]>,
}

#[derive(Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ColorOverrides {
    pub accent: Option<String>,
    pub ping: Option<String>,
    pub fg: Option<String>,
    pub dim: Option<String>,
    pub ok: Option<String>,
    pub warn: Option<String>,
    pub err: Option<String>,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VeilfetchConfig {
    #[serde(default = "default_mode")]
    pub mode: String,
    #[serde(default = "default_encoder")]
    pub encoder: String,
    #[serde(default = "default_logo")]
    pub logo: String,
    #[serde(default = "default_pos")]
    pub position: String,
    #[serde(default = "default_modules")]
    pub modules: Vec<String>,
    #[serde(default = "default_sep")]
    pub separator: String,
    #[serde(default = "default_key_style")]
    pub key_style: String,
    #[serde(default)]
    pub icon_style: Option<String>,
    #[serde(default = "default_true")]
    pub follow_theme: bool,
    #[serde(default)]
    pub theme_preset: Option<String>,
    #[serde(default)]
    pub theme: ThemeColors,
    #[serde(default)]
    pub colors: ColorOverrides,
    #[serde(default)]
    pub labels: BTreeMap<String, String>,
    pub font: Option<String>,
    pub custom_logo_cols: Option<usize>,
    pub custom_logo_rows: Option<usize>,
    pub custom_logo_style: Option<String>,
}

fn default_mode() -> String {
    "compact".to_string()
}
fn default_encoder() -> String {
    "auto".to_string()
}
fn default_logo() -> String {
    "veil".to_string()
}
fn default_pos() -> String {
    "left".to_string()
}
fn default_sep() -> String {
    " -> ".to_string()
}
fn default_key_style() -> String {
    "string".to_string()
}
fn default_true() -> bool {
    true
}

pub fn default_modules() -> Vec<String> {
    vec![
        "os",
        "host",
        "kernel",
        "time",
        "uptime",
        "packages",
        "shell",
        "desktop",
        "terminal",
        "theme",
        "font",
        "cpu",
        "gpu",
        "memory",
        "storage",
        "display",
        "network",
        "audio",
        "performance",
        "battery",
        "extra",
        "colors",
    ]
    .into_iter()
    .map(String::from)
    .collect()
}

impl Default for VeilfetchConfig {
    fn default() -> Self {
        Self {
            mode: default_mode(),
            encoder: default_encoder(),
            logo: default_logo(),
            position: default_pos(),
            modules: default_modules(),
            separator: default_sep(),
            key_style: default_key_style(),
            icon_style: None,
            follow_theme: true,
            theme_preset: Some("catppuccin".to_string()),
            theme: ThemeColors::default(),
            colors: ColorOverrides::default(),
            labels: BTreeMap::new(),
            font: None,
            custom_logo_cols: None,
            custom_logo_rows: None,
            custom_logo_style: None,
        }
    }
}

impl VeilfetchConfig {
    pub fn resolve_palette(&self) -> ThemePalette {
        let base_name = self
            .theme_preset
            .as_deref()
            .or(self.theme.name.as_deref())
            .unwrap_or("catppuccin");
        let mut p = preset_palette(base_name)
            .or_else(|| preset_palette("catppuccin"))
            .unwrap();

        if self.follow_theme {
            if let Some(c) = self.theme.accent {
                p.accent = c;
            }
            if let Some(c) = self.theme.ping {
                p.ping = c;
            }
            if let Some(c) = self.theme.fg {
                p.fg = c;
            }
            if let Some(c) = self.theme.dim {
                p.dim = c;
            }
        }

        if let Some(c) = self.colors.accent.as_deref().and_then(parse_hex_rgb) {
            p.accent = c;
        }
        if let Some(c) = self.colors.ping.as_deref().and_then(parse_hex_rgb) {
            p.ping = c;
        }
        if let Some(c) = self.colors.fg.as_deref().and_then(parse_hex_rgb) {
            p.fg = c;
        }
        if let Some(c) = self.colors.dim.as_deref().and_then(parse_hex_rgb) {
            p.dim = c;
        }
        if let Some(c) = self.colors.ok.as_deref().and_then(parse_hex_rgb) {
            p.ok = c;
        }
        if let Some(c) = self.colors.warn.as_deref().and_then(parse_hex_rgb) {
            p.warn = c;
        }
        if let Some(c) = self.colors.err.as_deref().and_then(parse_hex_rgb) {
            p.err = c;
        }
        p
    }
}

pub fn default_jsonc_config_path() -> Option<PathBuf> {
    veil_data_dir().map(|d| d.join("veilfetch.jsonc"))
}

fn candidate_config_paths() -> Vec<PathBuf> {
    let mut paths = Vec::new();
    if let Some(dir) = veil_data_dir() {
        paths.push(dir.join("veilfetch.jsonc"));
        paths.push(dir.join("veilfetch.json"));
    }
    if let Some(legacy) = veil_legacy_data_dir() {
        let p_jsonc = legacy.join("veilfetch.jsonc");
        let p_json = legacy.join("veilfetch.json");
        if !paths.contains(&p_jsonc) {
            paths.push(p_jsonc);
        }
        if !paths.contains(&p_json) {
            paths.push(p_json);
        }
    }
    paths
}

pub fn load_config(path_override: Option<PathBuf>) -> (VeilfetchConfig, Option<PathBuf>) {
    let targets = match path_override {
        Some(p) => vec![p],
        None => candidate_config_paths(),
    };
    for p in targets {
        if let Ok(raw) = fs::read_to_string(&p) {
            let cleaned = strip_jsonc(&raw);
            if let Ok(cfg) = serde_json::from_str::<VeilfetchConfig>(&cleaned) {
                return (cfg, Some(p));
            }
        }
    }
    (VeilfetchConfig::default(), None)
}

pub const DEFAULT_JSONC_TEMPLATE: &str = r##"{
  // Display mode: "compact" | "detailed"
  "mode": "compact",

  // Media encoder: "auto" | "halfblock" | "braille" | "ascii" | "kitty" | "iterm" | "sixel"
  "encoder": "auto",

  // Theme preset: "catppuccin" | "everforest" | "gruvbox" | "nord" | "rose-pine" | "tokyo-night"
  "themePreset": "catppuccin",
  "followTheme": true,

  // Logo name: "veil" | "debian" | "windows" | "small" | "custom" | "none"
  // Position: "left" | "top" | "none"
  "logo": "veil",
  "position": "left",

  // Key formatting
  "separator": " -> ",
  "keyStyle": "string", // "string" | "icon" | "both"
  "iconStyle": "none",  // "nerd" | "ascii" | "none"

  // Optional hex color overrides (uncomment to customize)
  // "colors": {
  //   "accent": "#b4befe",
  //   "ping": "#f5c2e7",
  //   "fg": "#cdd6f4",
  //   "dim": "#6c7086",
  // },

  // Optional per-module label overrides
  // "labels": {
  //   "localip": "IP",
  //   "performance": "Perf",
  // },

  // Ordered list of modules to display
  // Available: os, host, kernel, init, arch, chassis, boot, user, time, uptime,
  // packages, shell, desktop, terminal, theme, font, cpu, gpu, gpu_detail,
  // memory, disk, storage, resolution, display, localip, network, audio,
  // performance, battery, extra, colors
  "modules": [
    "os",
    "host",
    "kernel",
    "time",
    "uptime",
    "packages",
    "shell",
    "desktop",
    "terminal",
    "theme",
    "font",
    "cpu",
    "gpu",
    "memory",
    "storage",
    "display",
    "network",
    "audio",
    "performance",
    "battery",
    "extra",
    "colors",
  ],
}
"##;

pub fn init_default_config(target_override: Option<PathBuf>) -> Result<PathBuf, String> {
    let path = target_override
        .or_else(default_jsonc_config_path)
        .ok_or_else(|| "Could not determine Veil config directory".to_string())?;
    if path.exists() {
        return Err(format!("Config already exists: {}", path.display()));
    }
    if let Some(parent) = path.parent()
        && !parent.as_os_str().is_empty()
    {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create config dir: {e}"))?;
    }
    write_atomic(&path, DEFAULT_JSONC_TEMPLATE.as_bytes())?;
    Ok(path)
}

fn write_atomic(path: &Path, data: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, data).map_err(|e| format!("Failed to write temp config: {e}"))?;
    if let Err(err) = fs::rename(&tmp, path) {
        let _ = fs::remove_file(&tmp);
        return Err(format!("Failed to finalize config file: {err}"));
    }
    Ok(())
}
