use std::fs;
use std::io::{self, IsTerminal, Read, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use super::encoders::{EncoderKind, RgbFrame, encode_iterm2, encode_kitty, encode_rgb_frame};
use super::platform::terminal_width;
use super::util::run_cmd_timeout;

static INTERRUPTED: AtomicBool = AtomicBool::new(false);

#[cfg(not(target_os = "windows"))]
extern "C" fn handle_sigint(_sig: i32) {
    INTERRUPTED.store(true, Ordering::SeqCst);
}

#[cfg(not(target_os = "windows"))]
unsafe extern "C" {
    fn signal(sig: i32, handler: extern "C" fn(i32)) -> usize;
    fn kill(pid: i32, sig: i32) -> i32;
}

#[cfg(target_os = "windows")]
unsafe extern "system" fn handle_ctrl_c(_ctrl_type: u32) -> i32 {
    INTERRUPTED.store(true, Ordering::SeqCst);
    1
}

#[cfg(target_os = "windows")]
#[link(name = "kernel32")]
unsafe extern "system" {
    fn SetConsoleCtrlHandler(
        handler: Option<unsafe extern "system" fn(u32) -> i32>,
        add: i32,
    ) -> i32;
}

fn install_ctrl_c_handler() {
    INTERRUPTED.store(false, Ordering::SeqCst);
    #[cfg(not(target_os = "windows"))]
    unsafe {
        // SIGINT = 2 on Linux/macOS/BSD.
        let _ = signal(2, handle_sigint);
    }
    #[cfg(target_os = "windows")]
    unsafe {
        let _ = SetConsoleCtrlHandler(Some(handle_ctrl_c), 1);
    }
}

/// RAII guard that hides the cursor during animated playback and always restores it on exit.
struct CursorGuard {
    active: bool,
}

impl CursorGuard {
    fn hide_if_tty(is_tty: bool) -> Self {
        if is_tty {
            let mut stdout = io::stdout();
            let _ = stdout.write_all(b"\x1b[?25l");
            let _ = stdout.flush();
        }
        Self { active: is_tty }
    }
}

impl Drop for CursorGuard {
    fn drop(&mut self) {
        if self.active {
            let mut stdout = io::stdout();
            let _ = stdout.write_all(b"\x1b[?25h\x1b[0m");
            let _ = stdout.flush();
        }
    }
}

#[derive(Clone, Debug)]
pub struct MediaRequest {
    pub path: String,
    pub kind: MediaKind,
    pub encoder: EncoderKind,
    pub width: Option<usize>,
    pub height: Option<usize>,
    pub fps: u32,
    pub loops: u32,
    pub no_color: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MediaKind {
    Image,
    Gif,
    Video,
}

fn target_pixel_dims(encoder: EncoderKind, cols: usize, rows: usize) -> (usize, usize) {
    match encoder {
        EncoderKind::HalfBlock => (cols.max(8), (rows * 2).max(8)),
        EncoderKind::Braille => ((cols * 2).max(8), (rows * 4).max(8)),
        EncoderKind::Ascii => (cols.max(8), rows.max(4)),
        EncoderKind::Kitty | EncoderKind::ITerm2 | EncoderKind::Sixel => {
            ((cols * 8).clamp(64, 960), (rows * 16).clamp(64, 540))
        }
        EncoderKind::Auto => (cols.max(8), (rows * 2).max(8)),
    }
}

fn parse_ppm_p6(bytes: &[u8]) -> Option<RgbFrame> {
    if bytes.len() < 11 || !bytes.starts_with(b"P6") {
        return None;
    }
    let mut i = 2usize;
    let next_token = |idx: &mut usize| -> Option<String> {
        while *idx < bytes.len() {
            let b = bytes[*idx];
            if b == b'#' {
                while *idx < bytes.len() && bytes[*idx] != b'\n' {
                    *idx += 1;
                }
            } else if b.is_ascii_whitespace() {
                *idx += 1;
            } else {
                break;
            }
        }
        let start = *idx;
        while *idx < bytes.len() && !bytes[*idx].is_ascii_whitespace() && bytes[*idx] != b'#' {
            *idx += 1;
        }
        if start == *idx {
            return None;
        }
        std::str::from_utf8(&bytes[start..*idx])
            .ok()
            .map(String::from)
    };
    let w = next_token(&mut i)?.parse::<usize>().ok()?;
    let h = next_token(&mut i)?.parse::<usize>().ok()?;
    let maxval = next_token(&mut i)?.parse::<usize>().ok()?;
    if w == 0 || h == 0 || maxval != 255 || i >= bytes.len() {
        return None;
    }
    // Single whitespace byte after maxval.
    i += 1;
    let expected = w.checked_mul(h)?.checked_mul(3)?;
    let end = i.checked_add(expected)?;
    if bytes.len() < end {
        return None;
    }
    Some(RgbFrame {
        width: w,
        height: h,
        data: bytes[i..end].to_vec(),
    })
}

fn ffmpeg_available() -> bool {
    run_cmd_timeout("ffmpeg", &["-version"], 1500, false).is_some()
}

fn decode_single_via_ffmpeg(path: &Path, w: usize, h: usize) -> Result<RgbFrame, String> {
    let scale = format!("scale={w}:{h}:flags=lanczos");
    let mut cmd = Command::new("ffmpeg");
    cmd.args([
        "-loglevel",
        "error",
        "-i",
        path.to_str().unwrap_or(""),
        "-frames:v",
        "1",
        "-vf",
        &scale,
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-",
    ])
    .stdout(Stdio::piped())
    .stderr(Stdio::null())
    .stdin(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(super::util::CREATE_NO_WINDOW);
    }

    let out = cmd
        .output()
        .map_err(|_| "ffmpeg is not installed or could not be executed".to_string())?;
    let expected = w * h * 3;
    if !out.status.success() || out.stdout.len() < expected {
        return Err(format!("ffmpeg could not decode '{}'", path.display()));
    }
    Ok(RgbFrame {
        width: w,
        height: h,
        data: out.stdout[..expected].to_vec(),
    })
}

pub fn run_media(req: &MediaRequest) -> Result<(), String> {
    let path = Path::new(&req.path);
    if !path.is_file() {
        return Err(format!("Media file not found: {}", path.display()));
    }

    let is_tty = io::stdout().is_terminal();
    let encoder = req.encoder.resolve(req.no_color, is_tty);
    let max_cols = terminal_width().unwrap_or(80).clamp(20, 200);
    let cols = req.width.unwrap_or_else(|| (max_cols.saturating_sub(2)).min(60)).clamp(8, 240);
    let rows = req.height.unwrap_or(20).clamp(4, 120);

    // Direct passthrough for static PNG/JPEG/WebP/GIF on native graphic protocols.
    if req.kind == MediaKind::Image && (encoder == EncoderKind::Kitty || encoder == EncoderKind::ITerm2) {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let raw = fs::read(path).map_err(|e| format!("Failed to read '{}': {e}", path.display()))?;
        if encoder == EncoderKind::ITerm2 && matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "gif" | "webp") {
            let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("image");
            print!("{}", encode_iterm2(&raw, cols, rows, name));
            return Ok(());
        }
        if encoder == EncoderKind::Kitty && ext == "png" {
            print!("{}", encode_kitty(&raw, true, 0, 0, cols, rows));
            return Ok(());
        }
    }

    let (pw, ph) = target_pixel_dims(encoder, cols, rows);

    // For static images or non-TTY piped output, render a single frame cleanly.
    if req.kind == MediaKind::Image || !is_tty {
        let frame = if let Ok(raw) = fs::read(path)
            && let Some(ppm) = parse_ppm_p6(&raw)
        {
            ppm.resize_nearest(pw, ph)
        } else {
            if !ffmpeg_available() {
                return Err(format!(
                    "Decoding '{}' requires `ffmpeg` on PATH (pure-Rust native mode supports P6 PPM directly, and PNG/JPEG passthrough for Kitty/iTerm2).",
                    path.display()
                ));
            }
            decode_single_via_ffmpeg(path, pw, ph)?
        };
        let rendered = encode_rgb_frame(&frame, encoder, cols, rows, req.no_color);
        print!("{rendered}");
        return Ok(());
    }

    // Animated GIF / Video streaming via ffmpeg with graceful Ctrl+C & cursor restore.
    if !ffmpeg_available() {
        return Err(
            "Animated GIF/video playback requires `ffmpeg` on PATH. Install ffmpeg (e.g. `sudo apt install ffmpeg` or `winget install Gyan.FFmpeg`) and try again."
                .to_string(),
        );
    }

    install_ctrl_c_handler();
    let _cursor_guard = CursorGuard::hide_if_tty(is_tty);

    let fps = req.fps.clamp(1, 30);
    let frame_interval = Duration::from_millis((1000 / fps) as u64);
    let frame_bytes = pw * ph * 3;
    let total_loops = req.loops.max(1);
    let infinite = req.loops == 0;
    let mut loop_idx = 0u32;
    let mut first_frame = true;

    let mut stdout = io::stdout();
    while !INTERRUPTED.load(Ordering::SeqCst) && (infinite || loop_idx < total_loops) {
        let vf = format!("fps={fps},scale={pw}:{ph}:flags=lanczos");
        let mut cmd = Command::new("ffmpeg");
        cmd.args([
            "-loglevel",
            "error",
            "-i",
            path.to_str().unwrap_or(""),
            "-vf",
            &vf,
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-",
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .stdin(Stdio::null());

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(super::util::CREATE_NO_WINDOW);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn ffmpeg: {e}"))?;
        let Some(mut pipe) = child.stdout.take() else {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Could not capture ffmpeg stdout stream".to_string());
        };

        // On Unix (where glibc signal() defaults to SA_RESTART), a blocking read_exact on
        // ffmpeg's stdout pipe would not abort on SIGINT. Terminate the child PID from a
        // watcher thread so the pipe closes immediately and CursorGuard restores the cursor.
        #[cfg(not(target_os = "windows"))]
        let child_pid = child.id();
        let done = Arc::new(AtomicBool::new(false));
        #[cfg(not(target_os = "windows"))]
        let watcher = {
            let done_ref = Arc::clone(&done);
            std::thread::spawn(move || {
                while !done_ref.load(Ordering::Acquire) {
                    if INTERRUPTED.load(Ordering::SeqCst) {
                        if child_pid > 0 && child_pid <= i32::MAX as u32 {
                            // SIGTERM = 15 on POSIX systems.
                            unsafe {
                                let _ = kill(child_pid as i32, 15);
                            }
                        }
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(25));
                }
            })
        };

        let mut buf = vec![0u8; frame_bytes];
        let mut rendered_any = false;

        while !INTERRUPTED.load(Ordering::SeqCst) {
            let start = Instant::now();
            if pipe.read_exact(&mut buf).is_err() {
                break;
            }
            rendered_any = true;
            let frame = RgbFrame {
                width: pw,
                height: ph,
                data: buf.clone(),
            };
            let rendered = encode_rgb_frame(&frame, encoder, cols, rows, req.no_color);
            if first_frame {
                let _ = stdout.write_all(b"\x1b[2J\x1b[H");
                first_frame = false;
            } else {
                let _ = stdout.write_all(b"\x1b[H");
            }
            let _ = stdout.write_all(rendered.as_bytes());
            let _ = stdout.flush();

            let elapsed = start.elapsed();
            if elapsed < frame_interval {
                std::thread::sleep(frame_interval - elapsed);
            }
        }

        // Stop and join the watcher BEFORE child.wait() so the PID cannot be recycled.
        done.store(true, Ordering::Release);
        #[cfg(not(target_os = "windows"))]
        let _ = watcher.join();

        let _ = child.kill();
        let _ = child.wait();
        if !rendered_any && !INTERRUPTED.load(Ordering::SeqCst) {
            return Err(format!("No frames decoded from '{}'", path.display()));
        }
        loop_idx += 1;
    }

    Ok(())
}
