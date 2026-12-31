#[path = "../veilfetch_mod/mod.rs"]
mod veilfetch_mod;

use std::env;
use std::path::PathBuf;

use veilfetch_mod::config::{DisplayMode, init_default_config, load_config};
use veilfetch_mod::encoders::EncoderKind;
use veilfetch_mod::logos::list_builtin_names;
use veilfetch_mod::media::{MediaKind, MediaRequest, run_media};
use veilfetch_mod::platform::terminal_width;
use veilfetch_mod::render::{render_json, render_terminal};
use veilfetch_mod::telemetry::collect;

fn print_help() {
    let logos = list_builtin_names().join(" | ");
    println!(
        "veilfetch {} - next-gen cross-OS system info for Veil",
        env!("CARGO_PKG_VERSION")
    );
    println!("Usage: veilfetch [OPTIONS]");
    println!("  --mode <mode>       Display mode: compact | detailed");
    println!("  --compact           Shortcut for --mode compact");
    println!("  --detailed          Shortcut for --mode detailed");
    println!("  --json              Emit structured telemetry snapshot as JSON");
    println!("  --config, -c <path> Use a custom JSON/JSONC config file");
    println!("  --init-config       Generate default veilfetch.jsonc template");
    println!("  --module <list>     Comma-separated module override (e.g. os,cpu,gpu,audio)");
    println!("  --logo <name>       {logos} | custom | none (or ~/.config/veil/logos/<name>.txt)");
    println!("  --no-logo           Hide logo");
    println!("  --no-color          Disable ANSI color output");
    println!("  --image <path>      Render a static image (PPM native, PNG/JPEG via ffmpeg/Kitty/iTerm2)");
    println!("  --gif <path>        Render an animated GIF (via ffmpeg; single frame when piped)");
    println!("  --video <path>      Stream video frames (via ffmpeg if installed on PATH)");
    println!("  --encoder <name>    auto | halfblock | braille | ascii | kitty | iterm | sixel");
    println!("  --width <cols>      Media output width in terminal columns");
    println!("  --height <rows>     Media output height in terminal rows");
    println!("  --fps <n>           Playback FPS for GIF/video (1-30, default 10)");
    println!("  --loops <n>         Loop count for GIF/video (0 = infinite, default 1)");
    println!("  --help, -h          Show this help");
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let mut cfg_path: Option<PathBuf> = None;
    let mut init_cfg = false;
    let mut logo_override: Option<String> = None;
    let mut mode_override: Option<DisplayMode> = None;
    let mut modules_override: Option<Vec<String>> = None;
    let mut output_json = false;
    let mut force_no_color = false;

    let mut media_path: Option<(MediaKind, String)> = None;
    let mut encoder_override: Option<EncoderKind> = None;
    let mut media_width: Option<usize> = None;
    let mut media_height: Option<usize> = None;
    let mut media_fps: u32 = 10;
    let mut media_loops: u32 = 1;

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--help" | "-h" => {
                print_help();
                return;
            }
            "--init-config" => {
                init_cfg = true;
            }
            "--compact" => {
                mode_override = Some(DisplayMode::Compact);
            }
            "--detailed" => {
                mode_override = Some(DisplayMode::Detailed);
            }
            "--mode" => {
                if let Some(v) = args.get(i + 1) {
                    mode_override = Some(DisplayMode::from_str_lossy(v));
                    i += 1;
                }
            }
            "--json" => {
                output_json = true;
            }
            "--no-logo" => {
                logo_override = Some("none".to_string());
            }
            "--no-color" => {
                force_no_color = true;
            }
            "--logo" => {
                if let Some(v) = args.get(i + 1) {
                    logo_override = Some(v.clone());
                    i += 1;
                }
            }
            "--module" | "--modules" => {
                if let Some(v) = args.get(i + 1) {
                    let parsed: Vec<String> = v
                        .split(',')
                        .map(|s| s.trim().to_ascii_lowercase())
                        .filter(|s| !s.is_empty())
                        .collect();
                    if !parsed.is_empty() {
                        modules_override = Some(parsed);
                    }
                    i += 1;
                }
            }
            "--config" | "-c" => {
                if let Some(v) = args.get(i + 1) {
                    cfg_path = Some(PathBuf::from(v));
                    i += 1;
                }
            }
            "--image" => {
                if let Some(v) = args.get(i + 1) {
                    media_path = Some((MediaKind::Image, v.clone()));
                    i += 1;
                }
            }
            "--gif" => {
                if let Some(v) = args.get(i + 1) {
                    media_path = Some((MediaKind::Gif, v.clone()));
                    i += 1;
                }
            }
            "--video" => {
                if let Some(v) = args.get(i + 1) {
                    media_path = Some((MediaKind::Video, v.clone()));
                    i += 1;
                }
            }
            "--encoder" => {
                if let Some(v) = args.get(i + 1) {
                    encoder_override = Some(EncoderKind::from_str_lossy(v));
                    i += 1;
                }
            }
            "--width" => {
                if let Some(v) = args.get(i + 1) {
                    if let Ok(n) = v.parse::<usize>() {
                        media_width = Some(n);
                    }
                    i += 1;
                }
            }
            "--height" => {
                if let Some(v) = args.get(i + 1) {
                    if let Ok(n) = v.parse::<usize>() {
                        media_height = Some(n);
                    }
                    i += 1;
                }
            }
            "--fps" => {
                if let Some(v) = args.get(i + 1) {
                    if let Ok(n) = v.parse::<u32>() {
                        media_fps = n;
                    }
                    i += 1;
                }
            }
            "--loops" => {
                if let Some(v) = args.get(i + 1) {
                    if let Ok(n) = v.parse::<u32>() {
                        media_loops = n;
                    }
                    i += 1;
                }
            }
            _ => {}
        }
        i += 1;
    }

    if init_cfg {
        match init_default_config(cfg_path) {
            Ok(path) => {
                println!("Created default config: {}", path.display());
                return;
            }
            Err(err) => {
                eprintln!("veilfetch: {err}");
                std::process::exit(1);
            }
        }
    }

    let (mut cfg, _loaded_from) = load_config(cfg_path);
    let no_color = force_no_color || env::var_os("NO_COLOR").is_some_and(|v| !v.is_empty());

    if let Some((kind, path)) = media_path {
        let encoder = encoder_override.unwrap_or_else(|| EncoderKind::from_str_lossy(&cfg.encoder));
        let req = MediaRequest {
            path,
            kind,
            encoder,
            width: media_width,
            height: media_height,
            fps: media_fps,
            loops: media_loops,
            no_color,
        };
        if let Err(err) = run_media(&req) {
            eprintln!("veilfetch: {err}");
            std::process::exit(1);
        }
        return;
    }

    if let Some(lo) = logo_override {
        cfg.logo = lo;
    }
    if let Some(mods) = modules_override {
        cfg.modules = mods;
    }

    let mode = mode_override.unwrap_or_else(|| DisplayMode::from_str_lossy(&cfg.mode));
    let detailed = mode == DisplayMode::Detailed;

    let snap = collect(
        mode.as_str(),
        detailed,
        cfg.theme_preset.clone().or_else(|| cfg.theme.name.clone()),
        cfg.font.clone(),
    );

    if output_json {
        render_json(&snap);
        return;
    }

    let pal = cfg.resolve_palette();
    let tty_width = terminal_width();
    render_terminal(&snap, &cfg, mode, &pal, no_color, tty_width);
}
