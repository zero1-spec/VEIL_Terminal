use std::env;
use std::net::UdpSocket;

use super::telemetry::{AudioTelemetry, BatteryTelemetry, GpuTelemetry, NetInterfaceTelemetry};
use super::util::run_cmd_timeout;

/// Shared safe NVIDIA probe via `nvidia-smi` CSV query with a short timeout.
/// No NVML headers or static libraries are required.
pub fn probe_nvidia_smi() -> Vec<GpuTelemetry> {
    let args = [
        "--query-gpu=name,memory.used,memory.total,temperature.gpu,driver_version,power.draw,utilization.gpu",
        "--format=csv,noheader,nounits",
    ];
    let Some(out) = run_cmd_timeout("nvidia-smi", &args, 350, false) else {
        return Vec::new();
    };
    let mut gpus = Vec::new();
    for line in out.lines() {
        let cols: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
        if cols.len() < 7 || cols[0].is_empty() {
            continue;
        }
        let parse_f32 = |s: &str| -> Option<f32> {
            let clean = s.trim();
            if clean.is_empty() || clean.eq_ignore_ascii_case("N/A") || clean.starts_with('[') {
                None
            } else {
                clean.parse::<f32>().ok()
            }
        };
        let parse_u64 = |s: &str| -> Option<u64> {
            let clean = s.trim();
            if clean.is_empty() || clean.eq_ignore_ascii_case("N/A") || clean.starts_with('[') {
                None
            } else {
                clean.parse::<f64>().ok().map(|v| v.max(0.0) as u64)
            }
        };
        gpus.push(GpuTelemetry {
            name: cols[0].to_string(),
            vendor: Some("NVIDIA".to_string()),
            vram_used_mib: parse_u64(cols[1]),
            vram_total_mib: parse_u64(cols[2]),
            temp_c: parse_f32(cols[3]),
            driver: {
                let d = cols[4].trim();
                if d.is_empty() || d.eq_ignore_ascii_case("N/A") {
                    None
                } else {
                    Some(d.to_string())
                }
            },
            power_w: parse_f32(cols[5]),
            utilization_pct: parse_f32(cols[6]),
        });
    }
    gpus
}

pub fn detect_primary_ip() -> Option<String> {
    let sock = UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("8.8.8.8:80").ok()?;
    Some(sock.local_addr().ok()?.ip().to_string())
}

pub fn detect_locale() -> Option<String> {
    for key in ["LC_ALL", "LC_MESSAGES", "LANG"] {
        if let Ok(val) = env::var(key) {
            let t = val.trim();
            if !t.is_empty() {
                return Some(t.to_string());
            }
        }
    }
    None
}

pub fn first_version_token(raw: &str) -> Option<String> {
    for tok in raw.split_whitespace() {
        let clean = tok.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '.' && c != '-');
        if clean.chars().next().is_some_and(|c| c.is_ascii_digit()) && clean.contains('.') {
            return Some(clean.to_string());
        }
    }
    None
}

#[cfg(target_os = "windows")]
mod os {
    use core::mem::size_of;
    use std::env;
    use std::path::PathBuf;

    use super::super::telemetry::{
        AudioTelemetry, BatteryTelemetry, GpuTelemetry, NetInterfaceTelemetry,
    };
    use super::super::util::{count_dirs, run_cmd_timeout};
    use super::{detect_primary_ip, first_version_token, probe_nvidia_smi};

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

    fn ps_query(script: &str, timeout_ms: u64) -> Option<String> {
        run_cmd_timeout(
            "powershell.exe",
            &["-NoProfile", "-NonInteractive", "-Command", script],
            timeout_ms,
            false,
        )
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

    pub fn os_pretty_name() -> Option<String> {
        None
    }

    pub fn init_system() -> Option<String> {
        Some("Win32/NT".to_string())
    }

    pub fn chassis_info(detailed: bool) -> Option<String> {
        if !detailed {
            return None;
        }
        ps_query(
            "$cs=Get-CimInstance Win32_ComputerSystem; \"$($cs.Manufacturer) $($cs.Model)\"",
            700,
        )
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
    }

    pub fn boot_mode(detailed: bool) -> Option<String> {
        if !detailed {
            return None;
        }
        ps_query(
            "if (Test-Path HKLM:\\System\\CurrentControlSet\\Control\\SecureBoot\\State) { 'UEFI' } else { 'BIOS' }",
            600,
        )
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
    }

    pub fn cpu_details_extra(
        _detailed: bool,
    ) -> (Option<String>, Option<String>, Option<u64>, Option<f32>, Option<usize>) {
        (None, None, None, None, None)
    }

    pub fn probe_gpus(detailed: bool) -> Vec<GpuTelemetry> {
        let mut gpus = probe_nvidia_smi();
        let mut dd = DisplayDeviceW {
            cb: size_of::<DisplayDeviceW>() as u32,
            device_name: [0; 32],
            device_string: [0; 128],
            state_flags: 0,
            device_id: [0; 128],
            device_key: [0; 128],
        };
        let ok = unsafe { EnumDisplayDevicesW(core::ptr::null(), 0, &mut dd, 0) };
        if ok != 0 {
            let len = dd
                .device_string
                .iter()
                .position(|&c| c == 0)
                .unwrap_or(dd.device_string.len());
            let name = String::from_utf16_lossy(&dd.device_string[..len])
                .trim()
                .to_string();
            if !name.is_empty() && !gpus.iter().any(|g| g.name.eq_ignore_ascii_case(&name)) {
                gpus.push(GpuTelemetry {
                    name,
                    vendor: None,
                    vram_used_mib: None,
                    vram_total_mib: None,
                    temp_c: None,
                    driver: None,
                    power_w: None,
                    utilization_pct: None,
                });
            }
        }
        if detailed && gpus.iter().any(|g| g.driver.is_none() || g.vram_total_mib.is_none()) {
            let script = r#"$vram = @{}; Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0*' -ErrorAction SilentlyContinue | ForEach-Object { $n = $_.DriverDesc; $qw = $_.'HardwareInformation.qwMemorySize'; if ($n -and $null -ne $qw) { $b = 0; if ($qw -is [byte[]] -and $qw.Length -ge 8) { $b = [BitConverter]::ToUInt64($qw, 0) } elseif ($qw -is [uint64] -or $qw -is [int64] -or $qw -is [uint32] -or $qw -is [int32]) { $b = [uint64]$qw }; if ($b -gt 0) { $vram[$n.ToLower()] = [math]::Round($b/1MB) } } }; Get-CimInstance Win32_VideoController | ForEach-Object { $k = if ($_.Name) { $_.Name.ToLower() } else { '' }; $mb = if ($vram.ContainsKey($k)) { $vram[$k] } else { [math]::Round($_.AdapterRAM/1MB) }; "$($_.Name)|$($_.DriverVersion)|$mb" }"#;
            if let Some(out) = ps_query(script, 900) {
                for line in out.lines() {
                    let parts: Vec<&str> = line.split('|').map(|s| s.trim()).collect();
                    if parts.len() < 3 || parts[0].is_empty() {
                        continue;
                    }
                    if let Some(existing) = gpus
                        .iter_mut()
                        .find(|g| g.name.eq_ignore_ascii_case(parts[0]))
                    {
                        if existing.driver.is_none() && !parts[1].is_empty() {
                            existing.driver = Some(parts[1].to_string());
                        }
                        if existing.vram_total_mib.is_none() {
                            if let Ok(mb) = parts[2].parse::<u64>() {
                                if mb > 0 {
                                    existing.vram_total_mib = Some(mb);
                                }
                            }
                        }
                    } else {
                        gpus.push(GpuTelemetry {
                            name: parts[0].to_string(),
                            vendor: None,
                            vram_used_mib: None,
                            vram_total_mib: parts[2].parse::<u64>().ok().filter(|&v| v > 0),
                            temp_c: None,
                            driver: Some(parts[1].to_string()).filter(|s| !s.is_empty()),
                            power_w: None,
                            utilization_pct: None,
                        });
                    }
                }
            }
        }
        gpus
    }

    pub fn mem_extra(detailed: bool) -> (u64, u64, Option<String>, Option<u32>) {
        if !detailed {
            return (0, 0, None, None);
        }
        let mut mem_type = None;
        let mut speed = None;
        if let Some(out) = ps_query(
            "$m=Get-CimInstance Win32_PhysicalMemory | Select-Object -First 1; if($m){ \"$($m.SMBIOSMemoryType)|$($m.Speed)\" }",
            700,
        ) {
            let parts: Vec<&str> = out.trim().split('|').collect();
            if parts.len() >= 2 {
                mem_type = match parts[0].trim() {
                    "20" => Some("DDR".to_string()),
                    "21" => Some("DDR2".to_string()),
                    "24" => Some("DDR3".to_string()),
                    "26" => Some("DDR4".to_string()),
                    "34" => Some("DDR5".to_string()),
                    _ => None,
                };
                speed = parts[1].trim().parse::<u32>().ok().filter(|&v| v > 0);
            }
        }
        (0, 0, mem_type, speed)
    }

    pub fn disk_kind_hint(_disk_name: &str, _mount_point: &str) -> Option<String> {
        None
    }

    pub fn display_info(
        _detailed: bool,
    ) -> (Option<String>, Option<String>, Option<String>, Option<String>, Option<String>) {
        let w = unsafe { GetSystemMetrics(0) };
        let h = unsafe { GetSystemMetrics(1) };
        let res = if w > 0 && h > 0 {
            Some(format!("{w}x{h}"))
        } else {
            None
        };
        (res, None, None, Some("win32".to_string()), Some("DWM".to_string()))
    }

    pub fn network_interfaces(detailed: bool) -> Vec<NetInterfaceTelemetry> {
        let mut out = Vec::new();
        if let Some(ip) = detect_primary_ip() {
            let mut iface = NetInterfaceTelemetry {
                name: "default".to_string(),
                ipv4: Some(ip),
                ipv6: None,
                speed_mbps: None,
                wifi_ssid: None,
                rx_bytes: None,
                tx_bytes: None,
            };
            if detailed {
                if let Some(ssid_out) = run_cmd_timeout("netsh", &["wlan", "show", "interfaces"], 450, false) {
                    for line in ssid_out.lines() {
                        let t = line.trim();
                        if t.starts_with("SSID") && !t.starts_with("BSSID") {
                            if let Some((_, val)) = t.split_once(':') {
                                let ssid = val.trim();
                                if !ssid.is_empty() {
                                    iface.wifi_ssid = Some(ssid.to_string());
                                    break;
                                }
                            }
                        }
                    }
                }
            }
            out.push(iface);
        }
        out
    }

    pub fn audio_info(detailed: bool) -> AudioTelemetry {
        let mut device = None;
        if detailed {
            device = ps_query(
                "Get-CimInstance Win32_SoundDevice | Where-Object { $_.Status -eq 'OK' } | Select-Object -First 1 -ExpandProperty Name",
                700,
            )
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        }
        AudioTelemetry {
            backend: Some("WASAPI".to_string()),
            device,
            volume_pct: None,
            muted: None,
        }
    }

    pub fn proc_thread_counts() -> (Option<usize>, Option<usize>) {
        (None, None)
    }

    pub fn battery_info(_detailed: bool) -> Option<BatteryTelemetry> {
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
        let status = if st.ac_line_status == 1 {
            "AC".to_string()
        } else {
            "Discharging".to_string()
        };
        Some(BatteryTelemetry {
            percent: st.battery_life_percent,
            status,
            health_pct: None,
            cycles: None,
            power_w: None,
        })
    }

    pub fn shell_with_version() -> Option<String> {
        let shell = env::var("VEIL_SHELL")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| env::var("COMSPEC").ok().filter(|s| !s.trim().is_empty()))?;
        let lower = shell.to_ascii_lowercase();
        if lower.contains("pwsh") {
            let ver = run_cmd_timeout("pwsh", &["--version"], 300, false)
                .and_then(|s| first_version_token(&s));
            return Some(match ver {
                Some(v) => format!("PowerShell {v}"),
                None => "PowerShell 7".to_string(),
            });
        }
        if lower.contains("powershell") {
            return Some("Windows PowerShell".to_string());
        }
        Some(shell)
    }

    pub fn detect_packages() -> Option<String> {
        let mut parts = Vec::new();
        if let Some(profile) = env::var_os("USERPROFILE") {
            let scoop = count_dirs(&PathBuf::from(profile).join("scoop").join("apps"));
            if scoop > 0 {
                parts.push(format!("{scoop} (scoop)"));
            }
        }
        if let Some(local) = env::var_os("LOCALAPPDATA") {
            let winget = count_dirs(
                &PathBuf::from(local)
                    .join("Microsoft")
                    .join("WinGet")
                    .join("Packages"),
            );
            if winget > 0 {
                parts.push(format!("{winget} (winget)"));
            }
        }
        if let Some(pd) = env::var_os("ProgramData") {
            let choco = count_dirs(&PathBuf::from(pd).join("chocolatey").join("lib"));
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

    pub fn local_time_and_tz() -> (String, Option<String>) {
        if let Some(out) = ps_query(
            "$t=(Get-Date).ToString('yyyy-MM-dd HH:mm:ss'); $z=(Get-TimeZone).Id; \"$t|$z\"",
            500,
        ) {
            if let Some((t, z)) = out.trim().split_once('|') {
                return (t.trim().to_string(), Some(z.trim().to_string()));
            }
        }
        let secs = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        (super::super::util::fmt_utc_timestamp(secs), Some("UTC".to_string()))
    }
}

#[cfg(not(target_os = "windows"))]
mod os {
    use std::collections::BTreeSet;
    use std::env;
    use std::fs;
    use std::path::{Path, PathBuf};

    use super::super::telemetry::{
        AudioTelemetry, BatteryTelemetry, GpuTelemetry, NetInterfaceTelemetry,
    };
    use super::super::util::{
        count_dirs, fmt_utc_timestamp, read_i64, read_trimmed, read_u64, run_cmd_timeout,
    };
    use super::{detect_primary_ip, first_version_token, probe_nvidia_smi};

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

    pub fn os_pretty_name() -> Option<String> {
        let raw = fs::read_to_string("/etc/os-release").ok()?;
        let mut pretty = None;
        let mut name = None;
        let mut build = None;
        for line in raw.lines() {
            if let Some(val) = line.strip_prefix("PRETTY_NAME=") {
                pretty = Some(val.trim().trim_matches('"').trim_matches('\'').to_string());
            } else if let Some(val) = line.strip_prefix("NAME=") {
                name = Some(val.trim().trim_matches('"').trim_matches('\'').to_string());
            } else if let Some(val) = line.strip_prefix("BUILD_ID=") {
                build = Some(val.trim().trim_matches('"').trim_matches('\'').to_string());
            }
        }
        let base = pretty.or(name).filter(|s| !s.is_empty())?;
        if let Some(b) = build.filter(|s| !s.is_empty() && !base.contains(s.as_str())) {
            Some(format!("{base} (build {b})"))
        } else {
            Some(base)
        }
    }

    pub fn init_system() -> Option<String> {
        if let Some(comm) = read_trimmed("/proc/1/comm") {
            return Some(comm);
        }
        if let Ok(raw) = fs::read("/proc/1/cmdline") {
            let first = raw.split(|&b| b == 0).next().unwrap_or(&[]);
            let s = String::from_utf8_lossy(first);
            let bin = Path::new(s.as_ref())
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| s.into_owned());
            if !bin.is_empty() {
                return Some(bin);
            }
        }
        None
    }

    pub fn chassis_info(_detailed: bool) -> Option<String> {
        let vendor = read_trimmed("/sys/devices/virtual/dmi/id/sys_vendor")
            .or_else(|| read_trimmed("/sys/devices/virtual/dmi/id/board_vendor"));
        let model = read_trimmed("/sys/devices/virtual/dmi/id/product_name")
            .or_else(|| read_trimmed("/sys/devices/virtual/dmi/id/board_name"));
        let is_placeholder = |s: &str| {
            let l = s.to_ascii_lowercase();
            l.is_empty()
                || l.contains("to be filled")
                || l.contains("default string")
                || l == "system product name"
                || l == "system manufacturer"
        };
        match (
            vendor.filter(|s| !is_placeholder(s)),
            model.filter(|s| !is_placeholder(s)),
        ) {
            (Some(v), Some(m)) if m.starts_with(v.as_str()) => Some(m),
            (Some(v), Some(m)) => Some(format!("{v} {m}")),
            (Some(v), None) => Some(v),
            (None, Some(m)) => Some(m),
            (None, None) => None,
        }
    }

    pub fn boot_mode(_detailed: bool) -> Option<String> {
        if Path::new("/sys/firmware/efi").exists() {
            Some("UEFI".to_string())
        } else {
            Some("BIOS".to_string())
        }
    }

    pub fn cpu_details_extra(
        detailed: bool,
    ) -> (Option<String>, Option<String>, Option<u64>, Option<f32>, Option<usize>) {
        let mut cache_summary = None;
        let mut flags_summary = None;
        let mut physical_cores = None;

        if let Ok(cpuinfo) = fs::read_to_string("/proc/cpuinfo") {
            let mut phys_pairs: BTreeSet<(String, String)> = BTreeSet::new();
            let mut cur_phys = String::new();
            let mut cur_core = String::new();
            for line in cpuinfo.lines() {
                let Some((k, v)) = line.split_once(':') else {
                    if !cur_core.is_empty() {
                        phys_pairs.insert((cur_phys.clone(), cur_core.clone()));
                        cur_phys.clear();
                        cur_core.clear();
                    }
                    continue;
                };
                let key = k.trim();
                let val = v.trim();
                if key == "physical id" {
                    cur_phys = val.to_string();
                } else if key == "core id" {
                    cur_core = val.to_string();
                } else if key == "cache size" && cache_summary.is_none() && !val.is_empty() {
                    cache_summary = Some(val.to_string());
                } else if detailed && key == "flags" && flags_summary.is_none() {
                    let interesting = [
                        "avx512f", "avx2", "avx", "sse4_2", "aes", "fma", "vmx", "svm",
                    ];
                    let found: Vec<&str> = interesting
                        .iter()
                        .copied()
                        .filter(|f| val.split_whitespace().any(|t| t == *f))
                        .collect();
                    if !found.is_empty() {
                        flags_summary = Some(found.join(" "));
                    }
                }
            }
            if !cur_core.is_empty() {
                phys_pairs.insert((cur_phys, cur_core));
            }
            if !phys_pairs.is_empty() {
                physical_cores = Some(phys_pairs.len());
            }
        }

        let max_freq_mhz = read_u64("/sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq")
            .or_else(|| read_u64("/sys/devices/system/cpu/cpu0/cpufreq/scaling_max_freq"))
            .map(|khz| khz / 1000);

        let temp_c = read_cpu_temp();

        (cache_summary, flags_summary, max_freq_mhz, temp_c, physical_cores)
    }

    fn read_cpu_temp() -> Option<f32> {
        if let Ok(entries) = fs::read_dir("/sys/class/hwmon") {
            let mut fallback = None;
            for entry in entries.flatten() {
                let path = entry.path();
                let name = read_trimmed(path.join("name")).unwrap_or_default().to_ascii_lowercase();
                let temp_path = path.join("temp1_input");
                if let Some(milli) = read_i64(&temp_path) {
                    let c = milli as f32 / 1000.0;
                    if (0.0..130.0).contains(&c) {
                        if matches!(
                            name.as_str(),
                            "coretemp" | "k10temp" | "zenpower" | "cpu_thermal" | "soc_thermal"
                        ) {
                            return Some(c);
                        }
                        if fallback.is_none() {
                            fallback = Some(c);
                        }
                    }
                }
            }
            if fallback.is_some() {
                return fallback;
            }
        }
        if let Ok(entries) = fs::read_dir("/sys/class/thermal") {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().into_owned();
                if !name.starts_with("thermal_zone") {
                    continue;
                }
                if let Some(milli) = read_i64(entry.path().join("temp")) {
                    let c = milli as f32 / 1000.0;
                    if (0.0..130.0).contains(&c) {
                        return Some(c);
                    }
                }
            }
        }
        None
    }

    fn read_drm_hwmon_temp(dev_path: &Path) -> Option<f32> {
        let hwmon_dir = dev_path.join("hwmon");
        let entries = fs::read_dir(hwmon_dir).ok()?;
        for entry in entries.flatten() {
            if let Some(milli) = read_i64(entry.path().join("temp1_input")) {
                let c = milli as f32 / 1000.0;
                if (0.0..130.0).contains(&c) {
                    return Some(c);
                }
            }
        }
        None
    }

    pub fn probe_gpus(_detailed: bool) -> Vec<GpuTelemetry> {
        let mut gpus = probe_nvidia_smi();
        let mut lspci_names: Vec<String> = Vec::new();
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
                            lspci_names.push(name);
                        }
                    }
                }
            }
        }

        if let Ok(entries) = fs::read_dir("/sys/class/drm") {
            let mut idx = 0usize;
            for entry in entries.flatten() {
                let fname = entry.file_name().to_string_lossy().into_owned();
                if !fname.starts_with("card") || fname.contains('-') {
                    continue;
                }
                let dev_path = entry.path().join("device");
                let uevent = fs::read_to_string(dev_path.join("uevent")).unwrap_or_default();
                let mut driver = None;
                let mut pci_id = None;
                for line in uevent.lines() {
                    if let Some(v) = line.strip_prefix("DRIVER=") {
                        driver = Some(v.trim().to_string());
                    } else if let Some(v) = line.strip_prefix("PCI_ID=") {
                        pci_id = Some(v.trim().to_string());
                    }
                }
                if driver.as_deref() == Some("nvidia") && !gpus.is_empty() {
                    continue;
                }
                let vendor_hex = read_trimmed(dev_path.join("vendor")).unwrap_or_default();
                let vendor = match vendor_hex.as_str() {
                    "0x10de" => Some("NVIDIA".to_string()),
                    "0x1002" => Some("AMD".to_string()),
                    "0x8086" => Some("Intel".to_string()),
                    _ => None,
                };
                let vram_total_mib =
                    read_u64(dev_path.join("mem_info_vram_total")).map(|b| b / (1024 * 1024));
                let vram_used_mib =
                    read_u64(dev_path.join("mem_info_vram_used")).map(|b| b / (1024 * 1024));
                let utilization_pct =
                    read_u64(dev_path.join("gpu_busy_percent")).map(|v| v as f32);
                let temp_c = read_drm_hwmon_temp(&dev_path);
                let name = lspci_names
                    .get(idx)
                    .cloned()
                    .or_else(|| {
                        driver.clone().map(|d| match &pci_id {
                            Some(id) => format!("{d} ({id})"),
                            None => d,
                        })
                    })
                    .unwrap_or_else(|| fname.clone());
                idx += 1;
                if !gpus.iter().any(|g| g.name.eq_ignore_ascii_case(&name)) {
                    gpus.push(GpuTelemetry {
                        name,
                        vendor,
                        vram_used_mib,
                        vram_total_mib,
                        temp_c,
                        driver,
                        power_w: None,
                        utilization_pct,
                    });
                }
            }
        }

        if gpus.is_empty() {
            for name in lspci_names {
                gpus.push(GpuTelemetry {
                    name,
                    vendor: None,
                    vram_used_mib: None,
                    vram_total_mib: None,
                    temp_c: None,
                    driver: None,
                    power_w: None,
                    utilization_pct: None,
                });
            }
        }
        gpus
    }

    pub fn mem_extra(_detailed: bool) -> (u64, u64, Option<String>, Option<u32>) {
        let mut buffers = 0u64;
        let mut cached = 0u64;
        if let Ok(raw) = fs::read_to_string("/proc/meminfo") {
            for line in raw.lines() {
                if let Some(rest) = line.strip_prefix("Buffers:") {
                    if let Some(kb) = rest.split_whitespace().next().and_then(|v| v.parse::<u64>().ok()) {
                        buffers = kb * 1024;
                    }
                } else if let Some(rest) = line.strip_prefix("Cached:") {
                    if let Some(kb) = rest.split_whitespace().next().and_then(|v| v.parse::<u64>().ok()) {
                        cached = kb * 1024;
                    }
                }
            }
        }
        (buffers, cached, None, None)
    }

    pub fn disk_kind_hint(disk_name: &str, _mount_point: &str) -> Option<String> {
        let base = disk_name.strip_prefix("/dev/").unwrap_or(disk_name);
        if base.is_empty() {
            return None;
        }
        if base.starts_with("nvme") {
            return Some("NVMe".to_string());
        }
        // Strip partition suffix (e.g., sda1 -> sda, mmcblk0p1 -> mmcblk0)
        let block = if let Some(idx) = base.find("p") {
            if base.starts_with("mmcblk") && base[idx + 1..].bytes().all(|b| b.is_ascii_digit()) {
                &base[..idx]
            } else {
                base.trim_end_matches(|c: char| c.is_ascii_digit())
            }
        } else {
            base.trim_end_matches(|c: char| c.is_ascii_digit())
        };
        let rot_path = PathBuf::from("/sys/block").join(block).join("queue/rotational");
        match read_u64(rot_path) {
            Some(0) => Some("SSD".to_string()),
            Some(1) => Some("HDD".to_string()),
            _ => None,
        }
    }

    pub fn display_info(
        _detailed: bool,
    ) -> (Option<String>, Option<String>, Option<String>, Option<String>, Option<String>) {
        let mut resolution = None;
        let mut refresh_rate = None;
        let mut scale = None;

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

        if env::var_os("DISPLAY").is_some_and(|v| !v.is_empty()) {
            if let Some(out) = run_cmd_timeout("xrandr", &["--current"], 250, false) {
                for line in out.lines() {
                    if line.contains('*') {
                        let mut parts = line.split_whitespace();
                        if let Some(res) = parts.next() {
                            resolution = Some(res.to_string());
                        }
                        for tok in parts {
                            if tok.contains('*') {
                                let clean = tok.trim_matches(|c: char| c == '*' || c == '+');
                                if !clean.is_empty() {
                                    refresh_rate = Some(format!("{clean} Hz"));
                                    break;
                                }
                            }
                        }
                        break;
                    }
                }
            }
        }

        if resolution.is_none() {
            if let Ok(entries) = fs::read_dir("/sys/class/drm") {
                for entry in entries.flatten() {
                    let status = read_trimmed(entry.path().join("status")).unwrap_or_default();
                    if status == "connected" {
                        if let Ok(modes) = fs::read_to_string(entry.path().join("modes")) {
                            if let Some(first) = modes.lines().find(|l| !l.trim().is_empty()) {
                                resolution = Some(first.trim().to_string());
                                break;
                            }
                        }
                    }
                }
            }
        }

        if let Ok(s) = env::var("GDK_SCALE") {
            let t = s.trim();
            if !t.is_empty() {
                scale = Some(format!("{t}x"));
            }
        } else if let Ok(s) = env::var("QT_SCALE_FACTOR") {
            let t = s.trim();
            if !t.is_empty() {
                scale = Some(format!("{t}x"));
            }
        }

        (resolution, refresh_rate, scale, session, de)
    }

    fn read_wifi_ssid(iface: &str) -> Option<String> {
        if let Some(out) = run_cmd_timeout("iwgetid", &["-r", iface], 200, false) {
            let s = out.trim();
            if !s.is_empty() {
                return Some(s.to_string());
            }
        }
        None
    }

    fn read_net_counters() -> std::collections::BTreeMap<String, (u64, u64)> {
        let mut map = std::collections::BTreeMap::new();
        if let Ok(raw) = fs::read_to_string("/proc/net/dev") {
            for line in raw.lines().skip(2) {
                let Some((name_part, rest)) = line.split_once(':') else {
                    continue;
                };
                let name = name_part.trim().to_string();
                let cols: Vec<&str> = rest.split_whitespace().collect();
                if cols.len() >= 9 {
                    if let (Ok(rx), Ok(tx)) = (cols[0].parse::<u64>(), cols[8].parse::<u64>()) {
                        map.insert(name, (rx, tx));
                    }
                }
            }
        }
        map
    }

    pub fn network_interfaces(detailed: bool) -> Vec<NetInterfaceTelemetry> {
        let counters = if detailed {
            read_net_counters()
        } else {
            std::collections::BTreeMap::new()
        };
        let mut ip_v4 = std::collections::BTreeMap::<String, String>::new();
        let mut ip_v6 = std::collections::BTreeMap::<String, String>::new();

        if let Some(out) = run_cmd_timeout("ip", &["-o", "addr", "show", "up"], 250, false) {
            for line in out.lines() {
                let parts: Vec<&str> = line.split_whitespace().collect();
                if parts.len() >= 4 {
                    let iface = parts[1];
                    if iface == "lo" {
                        continue;
                    }
                    let fam = parts[2];
                    let addr = parts[3].split('/').next().unwrap_or(parts[3]);
                    if fam == "inet" && !ip_v4.contains_key(iface) {
                        ip_v4.insert(iface.to_string(), addr.to_string());
                    } else if fam == "inet6"
                        && !addr.starts_with("fe80:")
                        && !ip_v6.contains_key(iface)
                    {
                        ip_v6.insert(iface.to_string(), addr.to_string());
                    }
                }
            }
        }

        let mut list = Vec::new();
        if let Ok(entries) = fs::read_dir("/sys/class/net") {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().into_owned();
                if name == "lo" {
                    continue;
                }
                let state = read_trimmed(entry.path().join("operstate")).unwrap_or_default();
                let v4 = ip_v4.get(&name).cloned();
                let v6 = ip_v6.get(&name).cloned();
                if state != "up" && v4.is_none() {
                    continue;
                }
                let speed_mbps = read_i64(entry.path().join("speed"))
                    .filter(|&v| v > 0)
                    .map(|v| v as u64);
                let is_wifi = entry.path().join("wireless").exists();
                let wifi_ssid = if is_wifi { read_wifi_ssid(&name) } else { None };
                let (rx_bytes, tx_bytes) = counters
                    .get(&name)
                    .map(|&(r, t)| (Some(r), Some(t)))
                    .unwrap_or((None, None));
                list.push(NetInterfaceTelemetry {
                    name,
                    ipv4: v4,
                    ipv6: v6,
                    speed_mbps,
                    wifi_ssid,
                    rx_bytes,
                    tx_bytes,
                });
            }
        }

        if list.is_empty() {
            if let Some(ip) = detect_primary_ip() {
                list.push(NetInterfaceTelemetry {
                    name: "default".to_string(),
                    ipv4: Some(ip),
                    ipv6: None,
                    speed_mbps: None,
                    wifi_ssid: None,
                    rx_bytes: None,
                    tx_bytes: None,
                });
            }
        }
        list
    }

    pub fn audio_info(_detailed: bool) -> AudioTelemetry {
        let mut backend = None;
        let mut device = None;
        let mut volume_pct = None;
        let mut muted = None;

        if let Some(out) = run_cmd_timeout("wpctl", &["get-volume", "@DEFAULT_AUDIO_SINK@"], 250, false) {
            backend = Some("PipeWire".to_string());
            let tokens: Vec<&str> = out.split_whitespace().collect();
            if tokens.len() >= 2 {
                if let Ok(v) = tokens[1].parse::<f32>() {
                    volume_pct = Some((v * 100.0).round() as u32);
                }
            }
            muted = Some(out.contains("[MUTED]"));
            if let Some(ins) = run_cmd_timeout("wpctl", &["inspect", "@DEFAULT_AUDIO_SINK@"], 250, false) {
                for line in ins.lines() {
                    if let Some((_, val)) = line.split_once("node.description =") {
                        let d = val.trim().trim_matches('"');
                        if !d.is_empty() {
                            device = Some(d.to_string());
                            break;
                        }
                    }
                }
            }
        } else if let Some(sink) = run_cmd_timeout("pactl", &["get-default-sink"], 250, false) {
            backend = Some("PulseAudio".to_string());
            let s = sink.trim();
            if !s.is_empty() {
                device = Some(s.to_string());
            }
            if let Some(vol) = run_cmd_timeout("pactl", &["get-sink-volume", "@DEFAULT_SINK@"], 250, false) {
                for tok in vol.split_whitespace() {
                    if let Some(num) = tok.strip_suffix('%') {
                        if let Ok(pct) = num.parse::<u32>() {
                            volume_pct = Some(pct);
                            break;
                        }
                    }
                }
            }
            if let Some(m) = run_cmd_timeout("pactl", &["get-sink-mute", "@DEFAULT_SINK@"], 250, false) {
                muted = Some(m.to_ascii_lowercase().contains("yes"));
            }
        } else if let Ok(cards) = fs::read_to_string("/proc/asound/cards") {
            backend = Some("ALSA".to_string());
            for line in cards.lines() {
                if let Some((_, rest)) = line.split_once("]:") {
                    let clean = rest.trim();
                    if !clean.is_empty() {
                        device = Some(clean.to_string());
                        break;
                    }
                }
            }
        }

        AudioTelemetry {
            backend,
            device,
            volume_pct,
            muted,
        }
    }

    pub fn proc_thread_counts() -> (Option<usize>, Option<usize>) {
        let Ok(entries) = fs::read_dir("/proc") else {
            return (None, None);
        };
        let mut procs = 0usize;
        let mut threads = 0usize;
        for entry in entries.flatten() {
            let name = entry.file_name();
            let s = name.to_string_lossy();
            if !s.bytes().all(|b| b.is_ascii_digit()) {
                continue;
            }
            procs += 1;
            if let Ok(status) = fs::read_to_string(entry.path().join("status")) {
                for line in status.lines() {
                    if let Some(rest) = line.strip_prefix("Threads:") {
                        if let Ok(t) = rest.trim().parse::<usize>() {
                            threads += t;
                        }
                        break;
                    }
                }
            }
        }
        if procs == 0 {
            (None, None)
        } else {
            (Some(procs), Some(threads))
        }
    }

    pub fn battery_info(detailed: bool) -> Option<BatteryTelemetry> {
        let entries = fs::read_dir("/sys/class/power_supply").ok()?;
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if !name.starts_with("BAT") {
                continue;
            }
            let path = entry.path();
            let pct = read_u64(path.join("capacity"))?.min(100) as u8;
            let status = read_trimmed(path.join("status")).unwrap_or_else(|| "Unknown".to_string());
            let mut health_pct = None;
            let mut cycles = None;
            let mut power_w = None;
            if detailed {
                let full = read_u64(path.join("energy_full"))
                    .or_else(|| read_u64(path.join("charge_full")));
                let design = read_u64(path.join("energy_full_design"))
                    .or_else(|| read_u64(path.join("charge_full_design")));
                if let (Some(f), Some(d)) = (full, design) {
                    if d > 0 {
                        health_pct = Some(((f as f32 / d as f32) * 100.0).min(100.0));
                    }
                }
                cycles = read_u64(path.join("cycle_count")).filter(|&c| c > 0);
                if let Some(uw) = read_i64(path.join("power_now")) {
                    power_w = Some(uw.unsigned_abs() as f32 / 1_000_000.0);
                } else if let (Some(ua), Some(uv)) =
                    (read_i64(path.join("current_now")), read_i64(path.join("voltage_now")))
                {
                    let w = (ua.unsigned_abs() as f64 * uv.unsigned_abs() as f64) / 1e12;
                    power_w = Some(w as f32);
                }
            }
            return Some(BatteryTelemetry {
                percent: pct,
                status,
                health_pct,
                cycles,
                power_w,
            });
        }
        None
    }

    pub fn shell_with_version() -> Option<String> {
        let raw = env::var("VEIL_SHELL")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| env::var("SHELL").ok().filter(|s| !s.trim().is_empty()))?;
        let name = Path::new(&raw)
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| raw.clone());
        let ver = run_cmd_timeout(&raw, &["--version"], 200, false)
            .and_then(|s| first_version_token(&s));
        Some(match ver {
            Some(v) => format!("{name} {v}"),
            None => name,
        })
    }

    pub fn detect_packages() -> Option<String> {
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
        let pacman = count_dirs(Path::new("/var/lib/pacman/local"));
        if pacman > 0 {
            parts.push(format!("{pacman} (pacman)"));
        }
        let mut flatpak = count_dirs(Path::new("/var/lib/flatpak/app"));
        if let Some(home) = env::var_os("HOME") {
            flatpak += count_dirs(
                &PathBuf::from(home)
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
                    name != "bin"
                        && name != "README"
                        && e.file_type().map(|t| t.is_dir()).unwrap_or(false)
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

    pub fn local_time_and_tz() -> (String, Option<String>) {
        let tz = env::var("TZ")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| {
                fs::read_link("/etc/localtime").ok().and_then(|p| {
                    let s = p.to_string_lossy().into_owned();
                    s.split_once("zoneinfo/").map(|(_, z)| z.to_string())
                })
            })
            .or_else(|| read_trimmed("/etc/timezone"));

        if let Some(out) = run_cmd_timeout("date", &["+%Y-%m-%d %H:%M:%S %Z"], 200, false) {
            return (out.trim().to_string(), tz);
        }
        let secs = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        (fmt_utc_timestamp(secs), tz.or_else(|| Some("UTC".to_string())))
    }
}

pub use os::{
    audio_info, battery_info, boot_mode, chassis_info, cpu_details_extra, detect_packages,
    disk_kind_hint, display_info, init_system, local_time_and_tz, mem_extra, network_interfaces,
    os_pretty_name, probe_gpus, proc_thread_counts, shell_with_version, terminal_width,
};
