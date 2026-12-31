use std::env;

use serde::Serialize;
use sysinfo::{DiskKind, Disks, ProcessesToUpdate, System};

use super::platform;
use super::util::fmt_utc_timestamp;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfoTelemetry {
    pub os: Option<String>,
    pub host: String,
    pub kernel: Option<String>,
    pub init: Option<String>,
    pub arch: String,
    pub chassis: Option<String>,
    pub boot_mode: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UserTimeTelemetry {
    pub user: String,
    pub session: Option<String>,
    pub local_time: String,
    pub timezone: Option<String>,
    pub uptime_secs: u64,
    pub last_boot_utc: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CpuTelemetry {
    pub model: Option<String>,
    pub physical_cores: Option<usize>,
    pub logical_cores: usize,
    pub freq_mhz: Option<u64>,
    pub max_freq_mhz: Option<u64>,
    pub cache: Option<String>,
    pub flags_summary: Option<String>,
    pub temp_c: Option<f32>,
    pub load_pct: Option<f32>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GpuTelemetry {
    pub name: String,
    pub vendor: Option<String>,
    pub vram_used_mib: Option<u64>,
    pub vram_total_mib: Option<u64>,
    pub temp_c: Option<f32>,
    pub driver: Option<String>,
    pub power_w: Option<f32>,
    pub utilization_pct: Option<f32>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MemoryTelemetry {
    pub used_bytes: u64,
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub buffers_bytes: u64,
    pub cached_bytes: u64,
    pub swap_used_bytes: u64,
    pub swap_total_bytes: u64,
    pub mem_type: Option<String>,
    pub mem_speed_mt: Option<u32>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DiskTelemetry {
    pub mount_point: String,
    pub fs_type: String,
    pub kind_hint: Option<String>,
    pub used_bytes: u64,
    pub free_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DisplayTelemetry {
    pub resolution: Option<String>,
    pub refresh_rate: Option<String>,
    pub scale: Option<String>,
    pub session_type: Option<String>,
    pub desktop_wm: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct NetInterfaceTelemetry {
    pub name: String,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub speed_mbps: Option<u64>,
    pub wifi_ssid: Option<String>,
    pub rx_bytes: Option<u64>,
    pub tx_bytes: Option<u64>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AudioTelemetry {
    pub backend: Option<String>,
    pub device: Option<String>,
    pub volume_pct: Option<u32>,
    pub muted: Option<bool>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BatteryTelemetry {
    pub percent: u8,
    pub status: String,
    pub health_pct: Option<f32>,
    pub cycles: Option<u64>,
    pub power_w: Option<f32>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PerformanceTelemetry {
    pub cpu_load_pct: Option<f32>,
    pub load_avg: Option<[f64; 3]>,
    pub process_count: Option<usize>,
    pub thread_count: Option<usize>,
    pub battery: Option<BatteryTelemetry>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ExtraTelemetry {
    pub shell: Option<String>,
    pub terminal: String,
    pub font: Option<String>,
    pub packages: Option<String>,
    pub locale: Option<String>,
    pub theme: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TelemetrySnapshot {
    pub mode: String,
    pub system: SystemInfoTelemetry,
    pub user_time: UserTimeTelemetry,
    pub cpu: CpuTelemetry,
    pub gpus: Vec<GpuTelemetry>,
    pub memory: MemoryTelemetry,
    pub disks: Vec<DiskTelemetry>,
    pub display: DisplayTelemetry,
    pub network: Vec<NetInterfaceTelemetry>,
    pub audio: AudioTelemetry,
    pub performance: PerformanceTelemetry,
    pub extra: ExtraTelemetry,
}

fn is_pseudo_fs(fs_type: &str, mount_point: &str) -> bool {
    let lower = fs_type.to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "tmpfs"
            | "devtmpfs"
            | "proc"
            | "sysfs"
            | "cgroup"
            | "cgroup2"
            | "squashfs"
            | "overlay"
            | "devpts"
            | "debugfs"
            | "tracefs"
            | "securityfs"
            | "pstore"
            | "bpf"
            | "efivarfs"
            | "autofs"
            | "mqueue"
            | "hugetlbfs"
            | "fusectl"
            | "configfs"
            | "nsfs"
    ) {
        return true;
    }
    if mount_point.starts_with("/snap/")
        || mount_point.starts_with("/boot/efi")
        || mount_point.starts_with("/run/")
        || mount_point.starts_with("/sys/")
        || mount_point.starts_with("/proc/")
        || mount_point.starts_with("/dev/")
    {
        return true;
    }
    false
}

pub fn collect(
    mode: &str,
    detailed: bool,
    theme_name: Option<String>,
    font: Option<String>,
) -> TelemetrySnapshot {
    let mut sys = System::new();
    sys.refresh_cpu_all();
    sys.refresh_memory();
    let sample_load = if detailed {
        std::thread::sleep(std::time::Duration::from_millis(90));
        sys.refresh_cpu_usage();
        let cpus = sys.cpus();
        if cpus.is_empty() {
            None
        } else {
            let sum: f32 = cpus.iter().map(|c| c.cpu_usage()).sum();
            Some(sum / cpus.len() as f32)
        }
    } else {
        None
    };

    #[cfg(target_os = "windows")]
    let host_fallback = "windows";
    #[cfg(not(target_os = "windows"))]
    let host_fallback = "linux";
    let host = System::host_name().unwrap_or_else(|| host_fallback.to_string());

    #[cfg(not(target_os = "windows"))]
    let os_name = platform::os_pretty_name().or_else(System::long_os_version);
    #[cfg(target_os = "windows")]
    let os_name = System::long_os_version();

    let system = SystemInfoTelemetry {
        os: os_name,
        host,
        kernel: System::kernel_version(),
        init: platform::init_system(),
        arch: env::consts::ARCH.to_string(),
        chassis: platform::chassis_info(detailed),
        boot_mode: platform::boot_mode(detailed),
    };

    let user = env::var("USERNAME")
        .or_else(|_| env::var("USER"))
        .or_else(|_| env::var("LOGNAME"))
        .unwrap_or_else(|_| "user".to_string());
    let session = env::var("XDG_SESSION_ID")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| env::var("SESSIONNAME").ok().filter(|s| !s.trim().is_empty()));
    let (local_time, timezone) = platform::local_time_and_tz();
    let uptime_secs = System::uptime();
    let boot_epoch = System::boot_time();
    let last_boot_utc = if boot_epoch > 0 {
        Some(fmt_utc_timestamp(boot_epoch))
    } else {
        None
    };

    let user_time = UserTimeTelemetry {
        user,
        session,
        local_time,
        timezone,
        uptime_secs,
        last_boot_utc,
    };

    let (cache, flags_summary, max_freq_mhz, cpu_temp_c, phys_from_proc) =
        platform::cpu_details_extra(detailed);
    let first_cpu = sys.cpus().first();
    let cpu_model = first_cpu.map(|c| c.brand().trim().to_string()).filter(|s| !s.is_empty());
    let freq_mhz = first_cpu.map(|c| c.frequency()).filter(|&f| f > 0);
    let physical_cores = phys_from_proc.or_else(|| sys.physical_core_count());

    let cpu = CpuTelemetry {
        model: cpu_model,
        physical_cores,
        logical_cores: sys.cpus().len(),
        freq_mhz,
        max_freq_mhz,
        cache,
        flags_summary,
        temp_c: cpu_temp_c,
        load_pct: sample_load,
    };

    let gpus = platform::probe_gpus(detailed);

    let (buffers_bytes, cached_bytes, mem_type, mem_speed_mt) = platform::mem_extra(detailed);
    let memory = MemoryTelemetry {
        used_bytes: sys.used_memory(),
        total_bytes: sys.total_memory(),
        available_bytes: sys.available_memory(),
        buffers_bytes,
        cached_bytes,
        swap_used_bytes: sys.used_swap(),
        swap_total_bytes: sys.total_swap(),
        mem_type,
        mem_speed_mt,
    };

    let disk_list = Disks::new_with_refreshed_list();
    let mut disks = Vec::new();
    for d in disk_list.iter() {
        let total = d.total_space();
        if total == 0 {
            continue;
        }
        let mp = d.mount_point().to_string_lossy().into_owned();
        let fs_type = d.file_system().to_string_lossy().into_owned();
        if is_pseudo_fs(&fs_type, &mp) {
            continue;
        }
        let free = d.available_space();
        let used = total.saturating_sub(free);
        let dname = d.name().to_string_lossy().into_owned();
        let kind_hint = platform::disk_kind_hint(&dname, &mp).or_else(|| match d.kind() {
            DiskKind::SSD => Some("SSD".to_string()),
            DiskKind::HDD => Some("HDD".to_string()),
            DiskKind::Unknown(_) => None,
        });
        if !disks.iter().any(|x: &DiskTelemetry| x.mount_point == mp) {
            disks.push(DiskTelemetry {
                mount_point: mp,
                fs_type,
                kind_hint,
                used_bytes: used,
                free_bytes: free,
                total_bytes: total,
            });
        }
    }

    let (resolution, refresh_rate, scale, session_type, desktop_wm) =
        platform::display_info(detailed);
    let display = DisplayTelemetry {
        resolution,
        refresh_rate,
        scale,
        session_type,
        desktop_wm,
    };

    let network = platform::network_interfaces(detailed);
    let audio = platform::audio_info(detailed);

    let (proc_cnt_os, thread_cnt_os) = if detailed {
        platform::proc_thread_counts()
    } else {
        (None, None)
    };
    let process_count = if proc_cnt_os.is_some() {
        proc_cnt_os
    } else if detailed {
        sys.refresh_processes(ProcessesToUpdate::All, true);
        Some(sys.processes().len())
    } else {
        None
    };

    #[cfg(not(target_os = "windows"))]
    let load_avg = {
        let la = System::load_average();
        Some([la.one, la.five, la.fifteen])
    };
    #[cfg(target_os = "windows")]
    let load_avg = None;

    let battery = platform::battery_info(detailed);
    let performance = PerformanceTelemetry {
        cpu_load_pct: sample_load,
        load_avg,
        process_count,
        thread_count: thread_cnt_os,
        battery,
    };

    let extra = ExtraTelemetry {
        shell: platform::shell_with_version(),
        terminal: format!("Veil {}", env!("CARGO_PKG_VERSION")),
        font,
        packages: platform::detect_packages(),
        locale: platform::detect_locale(),
        theme: theme_name,
    };

    TelemetrySnapshot {
        mode: mode.to_string(),
        system,
        user_time,
        cpu,
        gpus,
        memory,
        disks,
        display,
        network,
        audio,
        performance,
        extra,
    }
}
