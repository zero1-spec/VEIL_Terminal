use std::env;
use std::fs;
use std::net::UdpSocket;
use std::path::{Path, PathBuf};

use serde::Deserialize;
use sysinfo::{Disks, System};

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ThemeColors {
    name: Option<String>,
    accent: Option<[u8; 3]>,
    ping: Option<[u8; 3]>,
    fg: Option<[u8; 3]>,
    dim: Option<[u8; 3]>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct VeilfetchConfig {
    #[serde(default = "default_logo")]
    logo: String,
    #[serde(default = "default_pos")]
    position: String,
    #[serde(default = "default_modules")]
    modules: Vec<String>,
    #[serde(default = "default_sep")]
    separator: String,
    #[serde(default = "default_key_style")]
    key_style: String,
    #[serde(default = "default_true")]
    follow_theme: bool,
    #[serde(default)]
    theme: ThemeColors,
    font: Option<String>,
    custom_logo_cols: Option<usize>,
    custom_logo_rows: Option<usize>,
    custom_logo_style: Option<String>,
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
fn default_modules() -> Vec<String> {
    vec![
        "os",
        "host",
        "kernel",
        "uptime",
        "packages",
        "shell",
        "terminal",
        "theme",
        "font",
        "cpu",
        "gpu",
        "memory",
        "disk",
        "battery",
        "localip",
        "resolution",
        "colors",
    ]
    .into_iter()
    .map(String::from)
    .collect()
}

impl Default for VeilfetchConfig {
    fn default() -> Self {
        Self {
            logo: default_logo(),
            position: default_pos(),
            modules: default_modules(),
            separator: default_sep(),
            key_style: default_key_style(),
            follow_theme: true,
            theme: ThemeColors::default(),
            font: None,
            custom_logo_cols: None,
            custom_logo_rows: None,
            custom_logo_style: None,
        }
    }
}

#[cfg(target_os = "windows")]
mod win {
    use core::mem::size_of;

    #[repr(C)]
    struct DisplayDeviceW {
        cb: u32,
        device_name: [u16; 32],
        device_string: [u16; 128],
        state_flags: u32,
        device_id: [u16; 128],
        device_key: [u16; 128],
    }

    #[repr(C)]
    struct SystemPowerStatus {
        ac_line_status: u8,
        battery_flag: u8,
        battery_life_percent: u8,
        system_status_flag: u8,
        battery_life_time: u32,
        battery_full_life_time: u32,
    }

    #[repr(C)]
    struct ConsoleScreenBufferInfo {
        dw_size: [i16; 2],
        dw_cursor_position: [i16; 2],
        w_attributes: u16,
        sr_window: [i16; 4],
        dw_maximum_window_size: [i16; 2],
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetSystemMetrics(index: i32) -> i32;
        fn EnumDisplayDevicesW(
            device: *const u16,
            dev_num: u32,
            display_device: *mut DisplayDeviceW,
            flags: u32,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetSystemPowerStatus(status: *mut SystemPowerStatus) -> i32;
        fn GetStdHandle(std_handle: i32) -> isize;
        fn GetConsoleScreenBufferInfo(
            handle: isize,
            info: *mut ConsoleScreenBufferInfo,
        ) -> i32;
    }

    pub fn gpu_name() -> Option<String> {
        let mut dd = DisplayDeviceW {
            cb: size_of::<DisplayDeviceW>() as u32,
            device_name: [0; 32],
            device_string: [0; 128],
            state_flags: 0,
            device_id: [0; 128],
            device_key: [0; 128],
        };
        let ok = unsafe { EnumDisplayDevicesW(core::ptr::null(), 0, &mut dd, 0) };
        if ok == 0 {
            return None;
        }
        let len = dd
            .device_string
            .iter()
            .position(|&c| c == 0)
            .unwrap_or(dd.device_string.len());
        let s = String::from_utf16_lossy(&dd.device_string[..len]).trim().to_string();
        if s.is_empty() { None } else { Some(s) }
    }

    pub fn resolution() -> Option<String> {
        let w = unsafe { GetSystemMetrics(0) };
        let h = unsafe { GetSystemMetrics(1) };
        if w > 0 && h > 0 {
            Some(format!("{w}x{h}"))
        } else {
            None
        }
    }

    pub fn battery() -> Option<String> {
        let mut st = SystemPowerStatus {
            ac_line_status: 0,
            battery_flag: 0,
            battery_life_percent: 255,
            system_status_flag: 0,
            battery_life_time: 0,
            battery_full_life_time: 0,
        };
        if unsafe { GetSystemPowerStatus(&mut st) } == 0 {
            return None;
        }
        if st.battery_flag == 128 || st.battery_flag == 255 || st.battery_life_percent > 100 {
            return None;
        }
        let state = if st.ac_line_status == 1 {
            "AC"
        } else {
            "Discharging"
        };
        Some(format!("{}% ({state})", st.battery_life_percent))
    }

    pub fn terminal_width() -> Option<usize> {
        let handle = unsafe { GetStdHandle(-11) };
        if handle == 0 || handle == -1 {
            return None;
        }
        let mut info = ConsoleScreenBufferInfo {
            dw_size: [0; 2],
            dw_cursor_position: [0; 2],
            w_attributes: 0,
            sr_window: [0; 4],
            dw_maximum_window_size: [0; 2],
        };
        if unsafe { GetConsoleScreenBufferInfo(handle, &mut info) } == 0 {
            return None;
        }
        let w = info.sr_window[2] - info.sr_window[0] + 1;
        if w > 0 { Some(w as usize) } else { None }
    }
}

#[cfg(not(target_os = "windows"))]
mod win {
    use std::env;
    use std::fs;
    use std::io::Read;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    fn run_cmd_timeout(program: &str, args: &[&str], timeout_ms: u64, inherit_stdin: bool) -> Option<String> {
        let mut cmd = Command::new(program);
        cmd.args(args)
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        if inherit_stdin {
            cmd.stdin(Stdio::inherit());
        } else {
            cmd.stdin(Stdio::null());
        }
        let mut child = cmd.spawn().ok()?;
        let deadline = Instant::now() + Duration::from_millis(timeout_ms);
        loop {
            match child.try_wait() {
                Ok(Some(status)) => {
                    let mut out = String::new();
                    if let Some(mut stdout) = child.stdout.take() {
                        let _ = stdout.read_to_string(&mut out);
                    }
                    return if status.success() && !out.trim().is_empty() {
                        Some(out)
                    } else {
                        None
                    };
                }
                Ok(None) => {
                    if Instant::now() >= deadline {
                        let _ = child.kill();
                        let _ = child.wait();
                        return None;
                    }
                    std::thread::sleep(Duration::from_millis(10));
                }
                Err(_) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return None;
                }
            }
        }
    }

    pub fn os_name() -> Option<String> {
        if let Ok(raw) = fs::read_to_string("/etc/os-release") {
            for line in raw.lines() {
                if let Some(val) = line.strip_prefix("PRETTY_NAME=") {
                    let cleaned = val.trim().trim_matches('"').trim_matches('\'').trim();
                    if !cleaned.is_empty() {
                        return Some(cleaned.to_string());
                    }
                }
            }
        }
        None
    }

    pub fn desktop() -> Option<String> {
        let de = env::var("XDG_CURRENT_DESKTOP")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| env::var("DESKTOP_SESSION").ok().filter(|s| !s.trim().is_empty()))
            .or_else(|| env::var("XDG_SESSION_DESKTOP").ok().filter(|s| !s.trim().is_empty()));
        let session = env::var("XDG_SESSION_TYPE")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| {
                if env::var_os("WAYLAND_DISPLAY").is_some_and(|v| !v.is_empty()) {
                    Some("wayland".to_string())
                } else if env::var_os("DISPLAY").is_some_and(|v| !v.is_empty()) {
                    Some("x11".to_string())
                } else {
                    None
                }
            });
        match (de, session) {
            (Some(d), Some(s)) => Some(format!("{d} ({s})")),
            (Some(d), None) => Some(d),
            (None, Some(s)) => Some(s),
            (None, None) => None,
        }
    }

    pub fn gpu_name() -> Option<String> {
        if let Some(out) = run_cmd_timeout("lspci", &["-mm"], 250, false) {
            for line in out.lines() {
                if line.contains("\"VGA compatible controller\"")
                    || line.contains("\"3D controller\"")
                    || line.contains("\"Display controller\"")
                {
                    let fields: Vec<&str> = line
                        .split('"')
                        .enumerate()
                        .filter_map(|(i, s)| if i % 2 == 1 { Some(s) } else { None })
                        .collect();
                    if fields.len() >= 3 {
                        let name = format!("{} {}", fields[1], fields[2]).trim().to_string();
                        if !name.is_empty() {
                            return Some(name);
                        }
                    }
                }
            }
        }
        if let Ok(entries) = fs::read_dir("/sys/class/drm") {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().into_owned();
                if !name.starts_with("card") || name.contains('-') {
                    continue;
                }
                let uevent_path = entry.path().join("device").join("uevent");
                if let Ok(uevent) = fs::read_to_string(uevent_path) {
                    let mut driver = None;
                    let mut pci_id = None;
                    for line in uevent.lines() {
                        if let Some(v) = line.strip_prefix("DRIVER=") {
                            driver = Some(v.trim().to_string());
                        } else if let Some(v) = line.strip_prefix("PCI_ID=") {
                            pci_id = Some(v.trim().to_string());
                        }
                    }
                    if let Some(drv) = driver {
                        return Some(match pci_id {
                            Some(id) => format!("{drv} ({id})"),
                            None => drv,
                        });
                    }
                }
            }
        }
        None
    }

    pub fn resolution() -> Option<String> {
        if let Ok(entries) = fs::read_dir("/sys/class/drm") {
            for entry in entries.flatten() {
                let status_path = entry.path().join("status");
                let status = fs::read_to_string(status_path).unwrap_or_default();
                if status.trim() == "connected" {
                    let modes_path = entry.path().join("modes");
                    if let Ok(modes) = fs::read_to_string(modes_path)
                        && let Some(first) = modes.lines().find(|l| !l.trim().is_empty())
                    {
                        return Some(first.trim().to_string());
                    }
                }
            }
        }
        if env::var_os("DISPLAY").is_some_and(|v| !v.is_empty())
            && let Some(out) = run_cmd_timeout("xrandr", &["--current"], 250, false)
        {
            for line in out.lines() {
                if line.contains('*')
                    && let Some(res) = line.split_whitespace().next()
                {
                    return Some(res.to_string());
                }
            }
        }
        None
    }

    pub fn battery() -> Option<String> {
        let entries = fs::read_dir("/sys/class/power_supply").ok()?;
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if !name.starts_with("BAT") {
                continue;
            }
            let cap = fs::read_to_string(entry.path().join("capacity")).ok()?;
            let status = fs::read_to_string(entry.path().join("status"))
                .unwrap_or_else(|_| "Unknown".to_string());
            let pct = cap.trim();
            if !pct.is_empty() {
                return Some(format!("{pct}% ({})", status.trim()));
            }
        }
        None
    }

    pub fn terminal_width() -> Option<usize> {
        if let Some(cols) = env::var("COLUMNS")
            .ok()
            .and_then(|s| s.trim().parse::<usize>().ok())
            .filter(|&w| w > 0)
        {
            return Some(cols);
        }
        if let Some(out) = run_cmd_timeout("stty", &["size"], 150, true) {
            let mut parts = out.split_whitespace();
            let _rows = parts.next();
            if let Some(cols) = parts.next().and_then(|c| c.parse::<usize>().ok())
                && cols > 0
            {
                return Some(cols);
            }
        }
        None
    }
}

#[cfg(target_os = "windows")]
fn veil_data_dir() -> Option<PathBuf> {
    env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("Veil"))
}

#[cfg(not(target_os = "windows"))]
fn veil_data_dir() -> Option<PathBuf> {
    env::var_os("XDG_CONFIG_HOME")
        .filter(|d| !d.is_empty() && Path::new(d).is_absolute())
        .map(|d| PathBuf::from(d).join("veil"))
        .or_else(|| env::var_os("HOME").map(|h| PathBuf::from(h).join(".config").join("veil")))
}

fn default_config_path() -> Option<PathBuf> {
    veil_data_dir().map(|d| d.join("veilfetch.json"))
}

fn load_config(path_override: Option<PathBuf>) -> VeilfetchConfig {
    let path = path_override.or_else(default_config_path);
    let Some(p) = path else {
        return VeilfetchConfig::default();
    };
    let Ok(raw) = fs::read_to_string(p) else {
        return VeilfetchConfig::default();
    };
    serde_json::from_str::<VeilfetchConfig>(&raw).unwrap_or_default()
}

fn count_dirs(path: PathBuf) -> usize {
    let Ok(entries) = fs::read_dir(path) else {
        return 0;
    };
    entries
        .flatten()
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
        .count()
}

#[cfg(target_os = "windows")]
fn detect_packages() -> Option<String> {
    let mut parts = Vec::new();
    if let Some(profile) = env::var_os("USERPROFILE") {
        let scoop = count_dirs(PathBuf::from(profile).join("scoop").join("apps"));
        if scoop > 0 {
            parts.push(format!("{scoop} (scoop)"));
        }
    }
    if let Some(local) = env::var_os("LOCALAPPDATA") {
        let winget = count_dirs(
            PathBuf::from(local)
                .join("Microsoft")
                .join("WinGet")
                .join("Packages"),
        );
        if winget > 0 {
            parts.push(format!("{winget} (winget)"));
        }
    }
    if let Some(pd) = env::var_os("ProgramData") {
        let choco = count_dirs(PathBuf::from(pd).join("chocolatey").join("lib"));
        if choco > 0 {
            parts.push(format!("{choco} (choco)"));
        }
    }
    if parts.is_empty() {
        None
    } else {
        Some(parts.join(", "))
    }
}

#[cfg(not(target_os = "windows"))]
fn detect_packages() -> Option<String> {
    let mut parts = Vec::new();
    if let Ok(status) = fs::read_to_string("/var/lib/dpkg/status") {
        let dpkg = status
            .lines()
            .filter(|l| *l == "Status: install ok installed")
            .count();
        if dpkg > 0 {
            parts.push(format!("{dpkg} (dpkg)"));
        }
    }
    let pacman = count_dirs(PathBuf::from("/var/lib/pacman/local"));
    if pacman > 0 {
        parts.push(format!("{pacman} (pacman)"));
    }
    let mut flatpak = count_dirs(PathBuf::from("/var/lib/flatpak/app"));
    if let Some(home) = env::var_os("HOME") {
        flatpak += count_dirs(
            PathBuf::from(home)
                .join(".local")
                .join("share")
                .join("flatpak")
                .join("app"),
        );
    }
    if flatpak > 0 {
        parts.push(format!("{flatpak} (flatpak)"));
    }
    if let Ok(entries) = fs::read_dir("/snap") {
        let snap = entries
            .flatten()
            .filter(|e| {
                let name = e.file_name();
                name != "bin" && name != "README" && e.file_type().map(|t| t.is_dir()).unwrap_or(false)
            })
            .count();
        if snap > 0 {
            parts.push(format!("{snap} (snap)"));
        }
    }
    if parts.is_empty() {
        None
    } else {
        Some(parts.join(", "))
    }
}

fn detect_local_ip() -> Option<String> {
    let sock = UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("8.8.8.8:80").ok()?;
    let addr = sock.local_addr().ok()?;
    Some(addr.ip().to_string())
}

fn fmt_uptime(sec: u64) -> String {
    let d = sec / 86400;
    let h = (sec % 86400) / 3600;
    let m = (sec % 3600) / 60;
    if d > 0 {
        format!("{d}d {h}h {m}m")
    } else if h > 0 {
        format!("{h}h {m}m")
    } else {
        format!("{m}m")
    }
}

fn fmt_gb(bytes: u64) -> String {
    format!("{:.1} GiB", bytes as f64 / (1024.0 * 1024.0 * 1024.0))
}

fn rgb(c: [u8; 3], no_color: bool) -> String {
    if no_color {
        String::new()
    } else {
        format!("\x1b[38;2;{};{};{}m", c[0], c[1], c[2])
    }
}

fn bold(no_color: bool) -> &'static str {
    if no_color { "" } else { "\x1b[1m" }
}

fn reset(no_color: bool) -> &'static str {
    if no_color { "" } else { "\x1b[0m" }
}

fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\x1b' && chars.peek() == Some(&'[') {
            chars.next();
            for nc in chars.by_ref() {
                if ('@'..='~').contains(&nc) {
                    break;
                }
            }
        } else {
            out.push(c);
        }
    }
    out
}

fn has_custom_logo_png() -> bool {
    let Some(path) = veil_data_dir().map(|d| d.join("logo.png")) else {
        return false;
    };
    fs::metadata(path)
        .map(|m| m.len() > 8 && m.len() <= 2 * 1024 * 1024)
        .unwrap_or(false)
}

fn load_custom_logo(no_color: bool) -> Option<Vec<(String, usize)>> {
    let path = veil_data_dir().map(|d| d.join("logo.ansi"))?;
    let meta = fs::metadata(&path).ok()?;
    if meta.len() == 0 || meta.len() > 200 * 1024 {
        return None;
    }
    let raw = fs::read_to_string(&path).ok()?;
    let lines: Vec<(String, usize)> = raw
        .lines()
        .map(|line| {
            let plain = strip_ansi(line);
            let width = plain.chars().count();
            if no_color {
                let ascii: String = plain
                    .chars()
                    .map(|ch| if ch == '▀' || ch == '▄' || ch == '█' { '#' } else { ch })
                    .collect();
                (ascii, width)
            } else {
                (line.to_string(), width)
            }
        })
        .collect();
    if lines.is_empty() { None } else { Some(lines) }
}

fn logo_lines(name: &str) -> Vec<&'static str> {
    match name {
        "none" => Vec::new(),
        "small" => vec![
            r"  __   __   ",
            r"  \ \ / /   ",
            r"   \ V /    ",
            r"    \_/     ",
        ],
        "windows" => vec![
            "  ████████  ████████  ",
            "  ████████  ████████  ",
            "  ████████  ████████  ",
            "                      ",
            "  ████████  ████████  ",
            "  ████████  ████████  ",
            "  ████████  ████████  ",
        ],
        "debian" => vec![
            r#"       _,met$$$$$gg.          "#,
            r#"    ,g$$$$$$$$$$$$$$$P.       "#,
            r#"  ,g$$P"     """Y$$.".        "#,
            r#" ,$$P'              `$$$.     "#,
            r#"',$$P       ,ggs.     `$$b:   "#,
            r#"`d$$'     ,$P"'   .    $$$    "#,
            r#" $$P      d$'     ,    $$P    "#,
            r#" $$:      $$.   -    ,d$$'    "#,
            r#" $$;      Y$b._   _,d$P'      "#,
            r#" Y$$.    `.`"Y$$$$P"'         "#,
            r#" `$$b      "-.__              "#,
            r#"  `Y$$                        "#,
        ],
        _ => vec![
            r"  ██╗   ██╗███████╗██╗██╗      ",
            r"  ██║   ██║██╔════╝██║██║      ",
            r"  ██║   ██║█████╗  ██║██║      ",
            r"  ╚██╗ ██╔╝██╔══╝  ██║██║      ",
            r"   ╚████╔╝ ███████╗██║███████╗ ",
            r"    ╚═══╝  ╚══════╝╚═╝╚══════╝ ",
        ],
    }
}

fn key_label(module: &str, style: &str) -> String {
    let (icon, text) = match module {
        "os" => ("󰍹", "OS"),
        "host" => ("󰌢", "Host"),
        "kernel" => ("󰒋", "Kernel"),
        "uptime" => ("󰥔", "Uptime"),
        "packages" => ("󰏖", "Packages"),
        "shell" => ("", "Shell"),
        "desktop" => ("󰍹", "DE/WM"),
        "terminal" => ("", "Terminal"),
        "theme" => ("󰏘", "Theme"),
        "font" => ("󰛖", "Font"),
        "cpu" => ("󰻠", "CPU"),
        "gpu" => ("󰢮", "GPU"),
        "memory" => ("󰍛", "Memory"),
        "disk" => ("󰋊", "Disk"),
        "battery" => ("󰁹", "Battery"),
        "localip" => ("󰩟", "Local IP"),
        "resolution" => ("󰍺", "Resolution"),
        _ => ("•", module),
    };
    match style {
        "icon" => icon.to_string(),
        "both" => format!("{icon} {text}"),
        _ => text.to_string(),
    }
}

fn print_help() {
    println!("veilfetch {} - fast built-in system info for Veil", env!("CARGO_PKG_VERSION"));
    println!("Usage: veilfetch [OPTIONS]");
    println!("  --config <file>   Use a custom veilfetch JSON config");
    println!("  --logo <name>     veil | debian | windows | small | none");
    println!("  --no-logo         Hide logo");
    println!("  --help            Show this help");
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let mut cfg_path: Option<PathBuf> = None;
    let mut logo_override: Option<String> = None;

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--help" | "-h" => {
                print_help();
                return;
            }
            "--no-logo" => {
                logo_override = Some("none".to_string());
            }
            "--logo" => {
                if let Some(v) = args.get(i + 1) {
                    logo_override = Some(v.clone());
                    i += 1;
                }
            }
            "--config" | "-c" => {
                if let Some(v) = args.get(i + 1) {
                    cfg_path = Some(PathBuf::from(v));
                    i += 1;
                }
            }
            _ => {}
        }
        i += 1;
    }

    let mut cfg = load_config(cfg_path);
    if let Some(lo) = logo_override {
        cfg.logo = lo;
    }

    let no_color = env::var_os("NO_COLOR").is_some_and(|v| !v.is_empty());
    let tty_width = win::terminal_width();
    let show_logo = cfg.logo != "none" && tty_width.is_some_and(|w| w >= 68);

    let accent = if cfg.follow_theme {
        cfg.theme.accent.unwrap_or([180, 190, 254])
    } else {
        [180, 190, 254]
    };
    let ping = if cfg.follow_theme {
        cfg.theme.ping.unwrap_or([245, 194, 231])
    } else {
        [245, 194, 231]
    };
    let fg = if cfg.follow_theme {
        cfg.theme.fg.unwrap_or([205, 214, 244])
    } else {
        [205, 214, 244]
    };
    let dim = if cfg.follow_theme {
        cfg.theme.dim.unwrap_or([108, 112, 134])
    } else {
        [108, 112, 134]
    };

    let mut sys = System::new();
    sys.refresh_cpu_all();
    sys.refresh_memory();

    let mut info_lines: Vec<String> = Vec::new();
    let user = env::var("USERNAME")
        .or_else(|_| env::var("USER"))
        .or_else(|_| env::var("LOGNAME"))
        .unwrap_or_else(|_| "user".to_string());
    #[cfg(target_os = "windows")]
    let host_fallback = "windows";
    #[cfg(not(target_os = "windows"))]
    let host_fallback = "linux";
    let host = System::host_name().unwrap_or_else(|| host_fallback.to_string());
    info_lines.push(format!(
        "{}{}{}{}@{}{}{}{}{}",
        bold(no_color),
        rgb(accent, no_color),
        user,
        reset(no_color),
        bold(no_color),
        rgb(ping, no_color),
        host,
        reset(no_color),
        ""
    ));
    info_lines.push(format!(
        "{}{}{}",
        rgb(dim, no_color),
        "-".repeat(user.chars().count() + host.chars().count() + 1),
        reset(no_color)
    ));

    let mut disks: Option<Disks> = None;

    for m in &cfg.modules {
        if m == "colors" {
            if !no_color {
                let mut bar = String::new();
                for c in 0..8 {
                    bar.push_str(&format!("\x1b[4{}m   ", c));
                }
                bar.push_str("\x1b[0m");
                info_lines.push(String::new());
                info_lines.push(bar);
            }
            continue;
        }
        let val: Option<String> = match m.as_str() {
            "os" => {
                #[cfg(not(target_os = "windows"))]
                {
                    win::os_name().or_else(System::long_os_version)
                }
                #[cfg(target_os = "windows")]
                {
                    System::long_os_version()
                }
            }
            "host" => System::host_name(),
            "kernel" => System::kernel_version(),
            "uptime" => Some(fmt_uptime(System::uptime())),
            "packages" => detect_packages(),
            "shell" => env::var("VEIL_SHELL")
                .ok()
                .filter(|s| !s.is_empty())
                .or_else(|| env::var("COMSPEC").ok().filter(|s| !s.is_empty()))
                .or_else(|| {
                    env::var("SHELL")
                        .ok()
                        .filter(|s| !s.is_empty())
                        .map(|s| {
                            Path::new(&s)
                                .file_name()
                                .map(|n| n.to_string_lossy().into_owned())
                                .unwrap_or(s)
                        })
                }),
            "desktop" => {
                #[cfg(not(target_os = "windows"))]
                {
                    win::desktop()
                }
                #[cfg(target_os = "windows")]
                {
                    None
                }
            }
            "terminal" => Some(format!("Veil {}", env!("CARGO_PKG_VERSION"))),
            "theme" => cfg.theme.name.clone(),
            "font" => cfg.font.clone(),
            "cpu" => sys.cpus().first().map(|c| {
                let brand = c.brand().trim();
                format!("{brand} ({})", sys.cpus().len())
            }),
            "gpu" => win::gpu_name(),
            "memory" => {
                let total = sys.total_memory();
                let used = sys.used_memory();
                if total > 0 {
                    let pct = (used as f64 / total as f64) * 100.0;
                    Some(format!("{} / {} ({pct:.0}%)", fmt_gb(used), fmt_gb(total)))
                } else {
                    None
                }
            }
            "disk" => {
                let list = disks.get_or_insert_with(Disks::new_with_refreshed_list);
                let d = list
                    .iter()
                    .find(|d| {
                        let mp = d.mount_point().to_string_lossy();
                        #[cfg(target_os = "windows")]
                        {
                            mp.starts_with("C:")
                        }
                        #[cfg(not(target_os = "windows"))]
                        {
                            mp == "/"
                        }
                    })
                    .or_else(|| list.first());
                d.and_then(|disk| {
                    let total = disk.total_space();
                    if total == 0 {
                        return None;
                    }
                    let used = total.saturating_sub(disk.available_space());
                    let pct = (used as f64 / total as f64) * 100.0;
                    Some(format!("{} / {} ({pct:.0}%)", fmt_gb(used), fmt_gb(total)))
                })
            }
            "battery" => win::battery(),
            "localip" => detect_local_ip(),
            "resolution" => win::resolution(),
            _ => None,
        };

        if let Some(v) = val {
            let k = key_label(m, &cfg.key_style);
            info_lines.push(format!(
                "{}{}{}{}{}{}{}{}{}",
                bold(no_color),
                rgb(accent, no_color),
                k,
                reset(no_color),
                rgb(dim, no_color),
                cfg.separator,
                rgb(fg, no_color),
                v,
                reset(no_color)
            ));
        }
    }

    enum LogoKind {
        None,
        Builtin(Vec<&'static str>),
        Custom(Vec<(String, usize)>),
        RealImage { cols: usize, rows: usize },
    }

    let is_veil_term = env::var("VEIL_TERM").is_ok_and(|v| v == "1");
    let use_art_style = cfg.custom_logo_style.as_deref() == Some("art");

    let logo = if !show_logo {
        LogoKind::None
    } else if cfg.logo == "custom" {
        if !use_art_style && is_veil_term && !no_color && has_custom_logo_png() {
            let cols = cfg.custom_logo_cols.unwrap_or(28).clamp(16, 60);
            let rows = cfg.custom_logo_rows.unwrap_or(14).clamp(4, 30);
            LogoKind::RealImage { cols, rows }
        } else {
            match load_custom_logo(no_color) {
                Some(lines) => LogoKind::Custom(lines),
                None => LogoKind::Builtin(logo_lines("veil")),
            }
        }
    } else {
        let lines = logo_lines(&cfg.logo);
        if lines.is_empty() {
            LogoKind::None
        } else {
            LogoKind::Builtin(lines)
        }
    };

    match logo {
        LogoKind::None => {
            for line in info_lines {
                println!("{line}");
            }
        }
        LogoKind::Builtin(lines) if cfg.position == "top" => {
            for l in &lines {
                println!("{}{}{}", rgb(accent, no_color), l, reset(no_color));
            }
            println!();
            for line in info_lines {
                println!("{line}");
            }
        }
        LogoKind::Builtin(lines) => {
            let logo_w = lines.iter().map(|l| l.chars().count()).max().unwrap_or(0);
            let rows = lines.len().max(info_lines.len());
            for r in 0..rows {
                let left = if r < lines.len() {
                    let pad = logo_w.saturating_sub(lines[r].chars().count());
                    format!(
                        "{}{}{}{}",
                        rgb(accent, no_color),
                        lines[r],
                        " ".repeat(pad),
                        reset(no_color)
                    )
                } else {
                    " ".repeat(logo_w)
                };
                let right = info_lines.get(r).map(String::as_str).unwrap_or("");
                println!("{left}  {right}");
            }
        }
        LogoKind::Custom(lines) if cfg.position == "top" => {
            for (l, _) in &lines {
                println!("{l}{}", reset(no_color));
            }
            println!();
            for line in info_lines {
                println!("{line}");
            }
        }
        LogoKind::Custom(lines) => {
            let logo_w = lines.iter().map(|(_, w)| *w).max().unwrap_or(0);
            let rows = lines.len().max(info_lines.len());
            for r in 0..rows {
                let left = if r < lines.len() {
                    let (ref line, vis_w) = lines[r];
                    let pad = logo_w.saturating_sub(vis_w);
                    format!("{line}{}{}", reset(no_color), " ".repeat(pad))
                } else {
                    " ".repeat(logo_w)
                };
                let right = info_lines.get(r).map(String::as_str).unwrap_or("");
                println!("{left}  {right}");
            }
        }
        LogoKind::RealImage { cols, rows } if cfg.position == "top" => {
            print!("\x1b]777;veil;logo;{cols};{rows}\x07");
            for _ in 0..rows {
                println!();
            }
            println!();
            for line in info_lines {
                println!("{line}");
            }
        }
        LogoKind::RealImage { cols, rows } => {
            let total_rows = rows.max(info_lines.len());
            let blank = " ".repeat(cols);
            for r in 0..total_rows {
                let prefix = if r == 0 {
                    format!("\x1b]777;veil;logo;{cols};{rows}\x07")
                } else {
                    String::new()
                };
                let right = info_lines.get(r).map(String::as_str).unwrap_or("");
                println!("{prefix}{blank}  {right}");
            }
        }
    }
}
