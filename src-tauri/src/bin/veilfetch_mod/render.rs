use std::env;
use std::fs;

use super::config::{DisplayMode, IconStyle, ThemePalette, VeilfetchConfig};
use super::logos::resolve_logo;
use super::telemetry::{GpuTelemetry, TelemetrySnapshot};
use super::util::{
    bold, dim_style, fmt_bytes_auto, fmt_freq_mhz, fmt_gib, fmt_uptime, reset, rgb, strip_ansi,
    veil_data_dir, veil_legacy_data_dir,
};

fn find_logo_file(filename: &str) -> Option<std::path::PathBuf> {
    if let Some(dir) = veil_data_dir() {
        let p = dir.join(filename);
        if p.exists() {
            return Some(p);
        }
    }
    if let Some(dir) = veil_legacy_data_dir() {
        let p = dir.join(filename);
        if p.exists() {
            return Some(p);
        }
    }
    None
}

fn has_custom_logo_png() -> bool {
    let Some(path) = find_logo_file("logo.png") else {
        return false;
    };
    fs::metadata(path)
        .map(|m| m.len() > 8 && m.len() <= 2 * 1024 * 1024)
        .unwrap_or(false)
}

fn load_custom_logo(no_color: bool) -> Option<Vec<(String, usize)>> {
    let path = find_logo_file("logo.ansi")?;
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
                    .map(|ch| {
                        if ch == '▀' || ch == '▄' || ch == '█' {
                            '#'
                        } else {
                            ch
                        }
                    })
                    .collect();
                (ascii, width)
            } else {
                (line.to_string(), width)
            }
        })
        .collect();
    if lines.is_empty() { None } else { Some(lines) }
}

pub fn logo_lines(name: &str) -> Vec<String> {
    resolve_logo(name)
}

fn module_meta(module: &str) -> (&'static str, &'static str, &'static str) {
    // (nerd_icon, ascii_tag, default_label)
    match module {
        "os" => ("󰍹", "[O]", "OS"),
        "host" => ("󰌢", "[H]", "Host"),
        "kernel" => ("󰒋", "[K]", "Kernel"),
        "init" => ("󰒓", "[I]", "Init"),
        "arch" => ("󰘚", "[A]", "Arch"),
        "chassis" => ("󰟀", "[B]", "Chassis"),
        "boot" => ("󰐥", "[U]", "Boot"),
        "user" => ("󰀄", "[@]", "User"),
        "time" => ("󰃰", "[T]", "Time"),
        "uptime" => ("󰥔", "[+]", "Uptime"),
        "packages" => ("󰏖", "[P]", "Packages"),
        "shell" => ("", "[$]", "Shell"),
        "desktop" => ("󰍹", "[D]", "DE/WM"),
        "terminal" => ("", "[>]", "Terminal"),
        "theme" => ("󰏘", "[*]", "Theme"),
        "font" => ("󰛖", "[F]", "Font"),
        "cpu" => ("󰻠", "[C]", "CPU"),
        "gpu" => ("󰢮", "[G]", "GPU"),
        "gpu_detail" => ("󰢮", "[G]", "GPU Detail"),
        "memory" => ("󰍛", "[M]", "Memory"),
        "disk" => ("󰋊", "[/]", "Disk"),
        "storage" => ("󰋊", "[/]", "Storage"),
        "resolution" | "display" => ("󰍺", "[S]", "Display"),
        "localip" => ("󰩟", "[N]", "Local IP"),
        "network" => ("󰖩", "[N]", "Network"),
        "audio" => ("󰕾", "[V]", "Audio"),
        "performance" => ("󰓅", "[%]", "Perf"),
        "battery" => ("󰁹", "[=]", "Battery"),
        "extra" => ("󰋼", "[i]", "Extra"),
        _ => ("•", "[-]", "Info"),
    }
}

fn format_key(module: &str, cfg: &VeilfetchConfig, icon_style: IconStyle) -> String {
    let (nerd, ascii, default_label) = module_meta(module);
    let label = cfg
        .labels
        .get(module)
        .map(String::as_str)
        .unwrap_or(if default_label == "Info" { module } else { default_label });

    if cfg.icon_style.is_none() && cfg.key_style == "icon" {
        return nerd.to_string();
    }
    match icon_style {
        IconStyle::Nerd => format!("{nerd} {label}"),
        IconStyle::Ascii => format!("{ascii} {label}"),
        IconStyle::None => label.to_string(),
    }
}

fn fmt_gpu_compact(g: &GpuTelemetry) -> String {
    let mut parts = vec![g.name.clone()];
    if let (Some(used), Some(total)) = (g.vram_used_mib, g.vram_total_mib) {
        if total > 0 {
            parts.push(format!("{used}/{total} MiB"));
        }
    } else if let Some(total) = g.vram_total_mib {
        if total > 0 {
            parts.push(format!("{total} MiB"));
        }
    }
    if let Some(t) = g.temp_c {
        parts.push(format!("{t:.0}°C"));
    }
    parts.join(" · ")
}

fn fmt_gpu_detailed(g: &GpuTelemetry) -> String {
    let mut meta = Vec::new();
    if let (Some(used), Some(total)) = (g.vram_used_mib, g.vram_total_mib) {
        if total > 0 {
            meta.push(format!("VRAM {used}/{total} MiB"));
        }
    } else if let Some(total) = g.vram_total_mib {
        if total > 0 {
            meta.push(format!("VRAM {total} MiB"));
        }
    }
    if let Some(util) = g.utilization_pct {
        meta.push(format!("util {util:.0}%"));
    }
    if let Some(t) = g.temp_c {
        meta.push(format!("{t:.0}°C"));
    }
    if let Some(w) = g.power_w {
        meta.push(format!("{w:.1}W"));
    }
    if let Some(ref drv) = g.driver {
        meta.push(format!("drv {drv}"));
    }
    if meta.is_empty() {
        g.name.clone()
    } else {
        format!("{} [{}]", g.name, meta.join(", "))
    }
}

fn push_kv(
    lines: &mut Vec<String>,
    key: String,
    val: String,
    cfg: &VeilfetchConfig,
    pal: &ThemePalette,
    no_color: bool,
) {
    lines.push(format!(
        "{}{}{}{}{}{}{}{}{}",
        bold(no_color),
        rgb(pal.accent, no_color),
        key,
        reset(no_color),
        rgb(pal.dim, no_color),
        cfg.separator,
        rgb(pal.fg, no_color),
        val,
        reset(no_color)
    ));
}

fn build_info_lines(
    snap: &TelemetrySnapshot,
    cfg: &VeilfetchConfig,
    mode: DisplayMode,
    pal: &ThemePalette,
    no_color: bool,
) -> Vec<String> {
    let detailed = mode == DisplayMode::Detailed;
    let icon_style = IconStyle::from_config(cfg.icon_style.as_deref(), &cfg.key_style);
    let mut lines = Vec::new();

    // Header: user@host
    lines.push(format!(
        "{}{}{}{}{}{}{}{}",
        bold(no_color),
        rgb(pal.accent, no_color),
        snap.user_time.user,
        reset(no_color),
        bold(no_color),
        rgb(pal.ping, no_color),
        format!("@{}", snap.system.host),
        reset(no_color),
    ));
    let bar_len = snap.user_time.user.chars().count() + snap.system.host.chars().count() + 1;
    lines.push(format!(
        "{}{}{}",
        rgb(pal.dim, no_color),
        "-".repeat(bar_len),
        reset(no_color)
    ));

    let push_section = |out: &mut Vec<String>, title: &str| {
        if detailed {
            out.push(format!(
                "{}{}── {title} ──{}",
                dim_style(no_color),
                rgb(pal.ping, no_color),
                reset(no_color)
            ));
        }
    };

    let mut emitted_section_sys = false;
    let mut emitted_section_hw = false;
    let mut emitted_section_io = false;
    let mut emitted_section_extra = false;

    for m in &cfg.modules {
        if m == "colors" {
            if !no_color {
                let mut bar = String::new();
                for c in 0..8 {
                    bar.push_str(&format!("\x1b[4{c}m   "));
                }
                bar.push_str("\x1b[0m");
                lines.push(String::new());
                lines.push(bar);
            }
            continue;
        }

        if detailed {
            match m.as_str() {
                "os" | "host" | "kernel" | "init" | "arch" | "chassis" | "boot" | "user" | "time"
                | "uptime" => {
                    if !emitted_section_sys {
                        push_section(&mut lines, "System");
                        emitted_section_sys = true;
                    }
                }
                "cpu" | "gpu" | "gpu_detail" | "memory" | "disk" | "storage" | "display"
                | "resolution" => {
                    if !emitted_section_hw {
                        push_section(&mut lines, "Hardware");
                        emitted_section_hw = true;
                    }
                }
                "network" | "localip" | "audio" | "performance" | "battery" => {
                    if !emitted_section_io {
                        push_section(&mut lines, "I/O & Perf");
                        emitted_section_io = true;
                    }
                }
                "packages" | "shell" | "desktop" | "terminal" | "theme" | "font" | "extra" => {
                    if !emitted_section_extra {
                        push_section(&mut lines, "Environment");
                        emitted_section_extra = true;
                    }
                }
                _ => {}
            }
        }

        match m.as_str() {
            "os" => {
                if let Some(ref os) = snap.system.os {
                    let v = if detailed {
                        let mut bits = vec![os.clone(), snap.system.arch.clone()];
                        if let Some(ref init) = snap.system.init {
                            bits.push(format!("init:{init}"));
                        }
                        if let Some(ref boot) = snap.system.boot_mode {
                            bits.push(boot.clone());
                        }
                        bits.join(" · ")
                    } else {
                        format!("{os} {}", snap.system.arch)
                    };
                    push_kv(&mut lines, format_key(m, cfg, icon_style), v, cfg, pal, no_color);
                }
            }
            "host" => {
                let v = if detailed {
                    snap.system
                        .chassis
                        .clone()
                        .unwrap_or_else(|| snap.system.host.clone())
                } else {
                    snap.system.host.clone()
                };
                push_kv(&mut lines, format_key(m, cfg, icon_style), v, cfg, pal, no_color);
            }
            "kernel" => {
                if let Some(ref k) = snap.system.kernel {
                    push_kv(&mut lines, format_key(m, cfg, icon_style), k.clone(), cfg, pal, no_color);
                }
            }
            "init" => {
                if let Some(ref init) = snap.system.init {
                    push_kv(&mut lines, format_key(m, cfg, icon_style), init.clone(), cfg, pal, no_color);
                }
            }
            "arch" => {
                push_kv(&mut lines, format_key(m, cfg, icon_style), snap.system.arch.clone(), cfg, pal, no_color);
            }
            "chassis" => {
                if let Some(ref ch) = snap.system.chassis {
                    push_kv(&mut lines, format_key(m, cfg, icon_style), ch.clone(), cfg, pal, no_color);
                }
            }
            "boot" => {
                if let Some(ref b) = snap.system.boot_mode {
                    push_kv(&mut lines, format_key(m, cfg, icon_style), b.clone(), cfg, pal, no_color);
                }
            }
            "user" => {
                let v = match &snap.user_time.session {
                    Some(sess) => format!("{} (session {sess})", snap.user_time.user),
                    None => snap.user_time.user.clone(),
                };
                push_kv(&mut lines, format_key(m, cfg, icon_style), v, cfg, pal, no_color);
            }
            "time" => {
                let mut v = snap.user_time.local_time.clone();
                if let Some(ref tz) = snap.user_time.timezone {
                    if !v.contains(tz) {
                        v.push_str(&format!(" ({tz})"));
                    }
                }
                if detailed {
                    if let Some(ref boot) = snap.user_time.last_boot_utc {
                        v.push_str(&format!(" · boot {boot}"));
                    }
                }
                push_kv(&mut lines, format_key(m, cfg, icon_style), v, cfg, pal, no_color);
            }
            "uptime" => {
                push_kv(
                    &mut lines,
                    format_key(m, cfg, icon_style),
                    fmt_uptime(snap.user_time.uptime_secs),
                    cfg,
                    pal,
                    no_color,
                );
            }
            "packages" => {
                if let Some(ref p) = snap.extra.packages {
                    push_kv(&mut lines, format_key(m, cfg, icon_style), p.clone(), cfg, pal, no_color);
                }
            }
            "shell" => {
                if let Some(ref s) = snap.extra.shell {
                    push_kv(&mut lines, format_key(m, cfg, icon_style), s.clone(), cfg, pal, no_color);
                }
            }
            "desktop" => {
                let mut parts = Vec::new();
                if let Some(ref de) = snap.display.desktop_wm {
                    parts.push(de.clone());
                }
                if let Some(ref st) = snap.display.session_type {
                    parts.push(st.clone());
                }
                if !parts.is_empty() {
                    push_kv(
                        &mut lines,
                        format_key(m, cfg, icon_style),
                        parts.join(" · "),
                        cfg,
                        pal,
                        no_color,
                    );
                }
            }
            "terminal" => {
                push_kv(
                    &mut lines,
                    format_key(m, cfg, icon_style),
                    snap.extra.terminal.clone(),
                    cfg,
                    pal,
                    no_color,
                );
            }
            "theme" => {
                if let Some(ref t) = snap.extra.theme {
                    push_kv(&mut lines, format_key(m, cfg, icon_style), t.clone(), cfg, pal, no_color);
                }
            }
            "font" => {
                if let Some(ref f) = snap.extra.font {
                    push_kv(&mut lines, format_key(m, cfg, icon_style), f.clone(), cfg, pal, no_color);
                }
            }
            "cpu" => {
                if let Some(ref model) = snap.cpu.model {
                    let core_str = match snap.cpu.physical_cores {
                        Some(p) if detailed => format!("{p}P/{}L", snap.cpu.logical_cores),
                        _ => format!("{}", snap.cpu.logical_cores),
                    };
                    let mut parts = vec![format!("{model} ({core_str})")];
                    if let Some(f) = snap.cpu.freq_mhz {
                        if let Some(max) = snap.cpu.max_freq_mhz {
                            if detailed {
                                parts.push(format!("{} / {}", fmt_freq_mhz(f), fmt_freq_mhz(max)));
                            } else {
                                parts.push(fmt_freq_mhz(max));
                            }
                        } else {
                            parts.push(fmt_freq_mhz(f));
                        }
                    } else if let Some(max) = snap.cpu.max_freq_mhz {
                        parts.push(fmt_freq_mhz(max));
                    }
                    if let Some(t) = snap.cpu.temp_c {
                        let tc = if t >= 85.0 {
                            pal.err
                        } else if t >= 70.0 {
                            pal.warn
                        } else {
                            pal.ok
                        };
                        parts.push(format!("{}{t:.0}°C{}{}", rgb(tc, no_color), reset(no_color), rgb(pal.fg, no_color)));
                    }
                    push_kv(
                        &mut lines,
                        format_key(m, cfg, icon_style),
                        parts.join(" · "),
                        cfg,
                        pal,
                        no_color,
                    );
                    if detailed {
                        let mut sub = Vec::new();
                        if let Some(ref cache) = snap.cpu.cache {
                            sub.push(format!("cache {cache}"));
                        }
                        if let Some(ref flags) = snap.cpu.flags_summary {
                            sub.push(format!("flags {flags}"));
                        }
                        if !sub.is_empty() {
                            push_kv(
                                &mut lines,
                                "  └─ CPU Spec".to_string(),
                                sub.join(" · "),
                                cfg,
                                pal,
                                no_color,
                            );
                        }
                    }
                }
            }
            "gpu" | "gpu_detail" => {
                let use_detail = detailed || m == "gpu_detail";
                for (idx, g) in snap.gpus.iter().enumerate() {
                    let key = if snap.gpus.len() > 1 {
                        format!("{} {}", format_key(m, cfg, icon_style), idx + 1)
                    } else {
                        format_key(m, cfg, icon_style)
                    };
                    let val = if use_detail {
                        fmt_gpu_detailed(g)
                    } else {
                        fmt_gpu_compact(g)
                    };
                    push_kv(&mut lines, key, val, cfg, pal, no_color);
                }
            }
            "memory" => {
                let mem = &snap.memory;
                if mem.total_bytes > 0 {
                    let pct = (mem.used_bytes as f64 / mem.total_bytes as f64) * 100.0;
                    let mut val = format!(
                        "{} / {} ({pct:.0}%)",
                        fmt_gib(mem.used_bytes),
                        fmt_gib(mem.total_bytes)
                    );
                    if detailed {
                        let mut extras = Vec::new();
                        if mem.available_bytes > 0 {
                            extras.push(format!("avail {}", fmt_gib(mem.available_bytes)));
                        }
                        if mem.buffers_bytes > 0 {
                            extras.push(format!("buf {}", fmt_bytes_auto(mem.buffers_bytes)));
                        }
                        if mem.cached_bytes > 0 {
                            extras.push(format!("cache {}", fmt_bytes_auto(mem.cached_bytes)));
                        }
                        if let Some(ref mt) = mem.mem_type {
                            match mem.mem_speed_mt {
                                Some(sp) => extras.push(format!("{mt}-{sp}")),
                                None => extras.push(mt.clone()),
                            }
                        }
                        if !extras.is_empty() {
                            val.push_str(&format!(" [{}]", extras.join(", ")));
                        }
                    }
                    push_kv(&mut lines, format_key(m, cfg, icon_style), val, cfg, pal, no_color);
                    if detailed && mem.swap_total_bytes > 0 {
                        let spct = (mem.swap_used_bytes as f64 / mem.swap_total_bytes as f64) * 100.0;
                        push_kv(
                            &mut lines,
                            "  └─ Swap".to_string(),
                            format!(
                                "{} / {} ({spct:.0}%)",
                                fmt_gib(mem.swap_used_bytes),
                                fmt_gib(mem.swap_total_bytes)
                            ),
                            cfg,
                            pal,
                            no_color,
                        );
                    }
                }
            }
            "disk" | "storage" => {
                if !detailed && m == "disk" {
                    if let Some(d) = snap.disks.first() {
                        let pct = (d.used_bytes as f64 / d.total_bytes as f64) * 100.0;
                        let mut val = format!(
                            "{} / {} ({pct:.0}%)",
                            fmt_gib(d.used_bytes),
                            fmt_gib(d.total_bytes)
                        );
                        if let Some(ref kind) = d.kind_hint {
                            val.push_str(&format!(" [{kind}]"));
                        }
                        push_kv(&mut lines, format_key(m, cfg, icon_style), val, cfg, pal, no_color);
                    }
                } else {
                    let limit = if detailed { snap.disks.len() } else { 1.min(snap.disks.len()) };
                    for d in snap.disks.iter().take(limit) {
                        let pct = (d.used_bytes as f64 / d.total_bytes as f64) * 100.0;
                        let mut tags = vec![d.fs_type.clone()];
                        if let Some(ref kind) = d.kind_hint {
                            tags.push(kind.clone());
                        }
                        let val = format!(
                            "{} / {} ({pct:.0}%) · free {} [{}]",
                            fmt_gib(d.used_bytes),
                            fmt_gib(d.total_bytes),
                            fmt_gib(d.free_bytes),
                            tags.join(", ")
                        );
                        let key = if detailed {
                            format!("{} ({})", format_key(m, cfg, icon_style), d.mount_point)
                        } else {
                            format_key(m, cfg, icon_style)
                        };
                        push_kv(&mut lines, key, val, cfg, pal, no_color);
                    }
                }
            }
            "resolution" | "display" => {
                let d = &snap.display;
                let mut parts = Vec::new();
                if let Some(ref res) = d.resolution {
                    parts.push(match &d.refresh_rate {
                        Some(hz) => format!("{res} @ {hz}"),
                        None => res.clone(),
                    });
                }
                if let Some(ref scale) = d.scale {
                    parts.push(format!("scale {scale}"));
                }
                if detailed {
                    if let Some(ref st) = d.session_type {
                        parts.push(st.clone());
                    }
                    if let Some(ref wm) = d.desktop_wm {
                        parts.push(wm.clone());
                    }
                }
                if !parts.is_empty() {
                    push_kv(
                        &mut lines,
                        format_key(m, cfg, icon_style),
                        parts.join(" · "),
                        cfg,
                        pal,
                        no_color,
                    );
                }
            }
            "localip" | "network" => {
                let limit = if detailed { snap.network.len() } else { 1.min(snap.network.len()) };
                for iface in snap.network.iter().take(limit) {
                    let mut parts = Vec::new();
                    if let Some(ref v4) = iface.ipv4 {
                        parts.push(v4.clone());
                    }
                    if detailed {
                        if let Some(ref v6) = iface.ipv6 {
                            parts.push(v6.clone());
                        }
                    }
                    if let Some(ref ssid) = iface.wifi_ssid {
                        parts.push(format!("WiFi:{ssid}"));
                    }
                    if let Some(spd) = iface.speed_mbps {
                        parts.push(format!("{spd} Mbps"));
                    }
                    if detailed {
                        if let (Some(rx), Some(tx)) = (iface.rx_bytes, iface.tx_bytes) {
                            parts.push(format!(
                                "RX {} / TX {}",
                                fmt_bytes_auto(rx),
                                fmt_bytes_auto(tx)
                            ));
                        }
                    }
                    if !parts.is_empty() {
                        let key = if detailed || m == "network" {
                            format!("{} ({})", format_key(m, cfg, icon_style), iface.name)
                        } else {
                            format_key(m, cfg, icon_style)
                        };
                        push_kv(
                            &mut lines,
                            key,
                            parts.join(" · "),
                            cfg,
                            pal,
                            no_color,
                        );
                    }
                }
            }
            "audio" => {
                let a = &snap.audio;
                let mut parts = Vec::new();
                if let Some(ref dev) = a.device {
                    parts.push(dev.clone());
                }
                if let Some(ref be) = a.backend {
                    parts.push(be.clone());
                }
                if let Some(vol) = a.volume_pct {
                    let mute_tag = if a.muted == Some(true) { " muted" } else { "" };
                    parts.push(format!("{vol}%{mute_tag}"));
                }
                if !parts.is_empty() {
                    push_kv(
                        &mut lines,
                        format_key(m, cfg, icon_style),
                        parts.join(" · "),
                        cfg,
                        pal,
                        no_color,
                    );
                }
            }
            "performance" => {
                let p = &snap.performance;
                let mut parts = Vec::new();
                if let Some(load) = p.cpu_load_pct {
                    parts.push(format!("CPU {load:.1}%"));
                }
                if let Some([one, five, fifteen]) = p.load_avg {
                    parts.push(format!("load {one:.2}/{five:.2}/{fifteen:.2}"));
                }
                if let Some(procs) = p.process_count {
                    match p.thread_count {
                        Some(th) if detailed => parts.push(format!("{procs} procs / {th} thr")),
                        _ => parts.push(format!("{procs} procs")),
                    }
                }
                if !parts.is_empty() {
                    push_kv(
                        &mut lines,
                        format_key(m, cfg, icon_style),
                        parts.join(" · "),
                        cfg,
                        pal,
                        no_color,
                    );
                }
            }
            "battery" => {
                if let Some(ref b) = snap.performance.battery {
                    let mut val = format!("{}% ({})", b.percent, b.status);
                    if detailed {
                        let mut extras = Vec::new();
                        if let Some(h) = b.health_pct {
                            extras.push(format!("health {h:.0}%"));
                        }
                        if let Some(c) = b.cycles {
                            extras.push(format!("{c} cycles"));
                        }
                        if let Some(w) = b.power_w {
                            extras.push(format!("{w:.1}W"));
                        }
                        if !extras.is_empty() {
                            val.push_str(&format!(" [{}]", extras.join(", ")));
                        }
                    }
                    push_kv(&mut lines, format_key(m, cfg, icon_style), val, cfg, pal, no_color);
                }
            }
            "extra" => {
                if detailed {
                    let mut parts = Vec::new();
                    if let Some(ref loc) = snap.extra.locale {
                        parts.push(format!("locale {loc}"));
                    }
                    if let Some(ref term_f) = snap.extra.font {
                        parts.push(format!("font {term_f}"));
                    }
                    if !parts.is_empty() {
                        push_kv(
                            &mut lines,
                            format_key(m, cfg, icon_style),
                            parts.join(" · "),
                            cfg,
                            pal,
                            no_color,
                        );
                    }
                } else if let Some(ref loc) = snap.extra.locale {
                    push_kv(
                        &mut lines,
                        format_key(m, cfg, icon_style),
                        loc.clone(),
                        cfg,
                        pal,
                        no_color,
                    );
                }
            }
            _ => {}
        }
    }

    lines
}

enum LogoKind {
    None,
    Builtin(Vec<String>),
    Custom(Vec<(String, usize)>),
    RealImage { cols: usize, rows: usize },
}

pub fn render_json(snap: &TelemetrySnapshot) {
    match serde_json::to_string_pretty(snap) {
        Ok(json) => println!("{json}"),
        Err(err) => {
            eprintln!("veilfetch: failed to serialize telemetry JSON: {err}");
            std::process::exit(1);
        }
    }
}

pub fn render_terminal(
    snap: &TelemetrySnapshot,
    cfg: &VeilfetchConfig,
    mode: DisplayMode,
    pal: &ThemePalette,
    no_color: bool,
    tty_width: Option<usize>,
) {
    let info_lines = build_info_lines(snap, cfg, mode, pal, no_color);
    let pos_none = cfg.position.eq_ignore_ascii_case("none");
    let show_logo = !pos_none && cfg.logo != "none" && tty_width.is_some_and(|w| w >= 68);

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

    let is_top = cfg.position.eq_ignore_ascii_case("top");
    match logo {
        LogoKind::None => {
            for line in info_lines {
                println!("{line}");
            }
        }
        LogoKind::Builtin(lines) if is_top => {
            for l in &lines {
                println!("{}{}{}", rgb(pal.accent, no_color), l, reset(no_color));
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
                        rgb(pal.accent, no_color),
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
        LogoKind::Custom(lines) if is_top => {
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
        LogoKind::RealImage { cols, rows } if is_top => {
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
