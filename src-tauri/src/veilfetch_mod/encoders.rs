use std::env;

/// Supported terminal graphics / text-cell encoders.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EncoderKind {
    Auto,
    HalfBlock,
    Braille,
    Ascii,
    Kitty,
    ITerm2,
    Sixel,
}

impl EncoderKind {
    pub fn from_str_lossy(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "halfblock" | "half-block" | "blocks" | "unicode" => Self::HalfBlock,
            "braille" => Self::Braille,
            "ascii" | "text" => Self::Ascii,
            "kitty" => Self::Kitty,
            "iterm" | "iterm2" => Self::ITerm2,
            "sixel" => Self::Sixel,
            _ => Self::Auto,
        }
    }

    /// Resolves `Auto` to a concrete encoder using terminal environment heuristics.
    pub fn resolve(self, no_color: bool, is_tty: bool) -> Self {
        if self != Self::Auto {
            return self;
        }
        if !is_tty || no_color {
            return Self::Ascii;
        }
        if env::var_os("KITTY_WINDOW_ID").is_some_and(|v| !v.is_empty()) {
            return Self::Kitty;
        }
        let term_program = env::var("TERM_PROGRAM")
            .unwrap_or_default()
            .to_ascii_lowercase();
        if term_program.contains("iterm")
            || term_program.contains("wezterm")
            || term_program.contains("mintty")
        {
            return Self::ITerm2;
        }
        let term = env::var("TERM").unwrap_or_default().to_ascii_lowercase();
        if term.contains("kitty") || term.contains("ghostty") {
            return Self::Kitty;
        }
        if term.contains("sixel") || term_program.contains("foot") || term.contains("mlterm") {
            return Self::Sixel;
        }
        // Veil itself and modern truecolor terminals work universally with 24-bit half-blocks.
        if env::var("VEIL_TERM").is_ok_and(|v| v == "1") {
            return Self::HalfBlock;
        }
        Self::HalfBlock
    }
}

/// Owned tightly-packed RGB24 image buffer (`width * height * 3` bytes).
#[derive(Clone)]
pub struct RgbFrame {
    pub width: usize,
    pub height: usize,
    pub data: Vec<u8>,
}

impl RgbFrame {
    #[inline]
    pub fn pixel(&self, x: usize, y: usize) -> [u8; 3] {
        let cx = x.min(self.width.saturating_sub(1));
        let cy = y.min(self.height.saturating_sub(1));
        let idx = (cy * self.width + cx) * 3;
        if idx + 2 < self.data.len() {
            [self.data[idx], self.data[idx + 1], self.data[idx + 2]]
        } else {
            [0, 0, 0]
        }
    }

    pub fn resize_nearest(&self, target_w: usize, target_h: usize) -> Self {
        let tw = target_w.max(1);
        let th = target_h.max(1);
        if self.width == tw && self.height == th {
            return self.clone();
        }
        let mut out = vec![0u8; tw * th * 3];
        for y in 0..th {
            let sy = (y * self.height) / th;
            for x in 0..tw {
                let sx = (x * self.width) / tw;
                let [r, g, b] = self.pixel(sx, sy);
                let dst = (y * tw + x) * 3;
                out[dst] = r;
                out[dst + 1] = g;
                out[dst + 2] = b;
            }
        }
        Self {
            width: tw,
            height: th,
            data: out,
        }
    }
}

#[inline]
fn luma([r, g, b]: [u8; 3]) -> f32 {
    0.2126 * r as f32 + 0.7152 * g as f32 + 0.0722 * b as f32
}

/// Pure-Rust RFC 4648 base64 encoder (no external crate required).
pub fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    let mut i = 0usize;
    while i < input.len() {
        let b0 = input[i] as u32;
        let b1 = if i + 1 < input.len() { input[i + 1] as u32 } else { 0 };
        let b2 = if i + 2 < input.len() { input[i + 2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        if i + 1 < input.len() {
            out.push(TABLE[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if i + 2 < input.len() {
            out.push(TABLE[(triple & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        i += 3;
    }
    out
}

/// Encodes an RGB24 frame as Unicode half-blocks (`▀`) with 24-bit truecolor ANSI.
/// Each terminal row represents 2 vertical pixels.
pub fn encode_halfblock(frame: &RgbFrame, no_color: bool) -> String {
    if no_color {
        return encode_ascii(frame, true);
    }
    let mut out = String::with_capacity(frame.width * frame.height * 16);
    let mut y = 0usize;
    while y < frame.height {
        let mut last_fg: Option<[u8; 3]> = None;
        let mut last_bg: Option<[u8; 3]> = None;
        for x in 0..frame.width {
            let top = frame.pixel(x, y);
            let bot = if y + 1 < frame.height {
                frame.pixel(x, y + 1)
            } else {
                top
            };
            if last_fg != Some(top) {
                out.push_str(&format!("\x1b[38;2;{};{};{}m", top[0], top[1], top[2]));
                last_fg = Some(top);
            }
            if last_bg != Some(bot) {
                out.push_str(&format!("\x1b[48;2;{};{};{}m", bot[0], bot[1], bot[2]));
                last_bg = Some(bot);
            }
            out.push('▀');
        }
        out.push_str("\x1b[0m\n");
        y += 2;
    }
    out
}

/// Encodes an RGB24 frame using Unicode Braille patterns (`U+2800..U+28FF`).
/// Each terminal cell covers a 2x4 pixel block.
pub fn encode_braille(frame: &RgbFrame, no_color: bool) -> String {
    // Braille dot bit positions for (dx, dy) in 2x4 cell.
    const DOTS: [[u8; 4]; 2] = [
        [0x01, 0x02, 0x04, 0x40],
        [0x08, 0x10, 0x20, 0x80],
    ];
    let mut avg_luma = 0.0f32;
    let total_px = (frame.width * frame.height).max(1);
    for y in 0..frame.height {
        for x in 0..frame.width {
            avg_luma += luma(frame.pixel(x, y));
        }
    }
    let threshold = (avg_luma / total_px as f32).clamp(48.0, 200.0);

    let mut out = String::with_capacity((frame.width / 2 + 2) * (frame.height / 4 + 2) * 8);
    let mut y = 0usize;
    while y < frame.height {
        let mut x = 0usize;
        while x < frame.width {
            let mut bits = 0u8;
            let mut r_sum = 0u32;
            let mut g_sum = 0u32;
            let mut b_sum = 0u32;
            let mut count = 0u32;

            for dx in 0..2 {
                for dy in 0..4 {
                    if x + dx >= frame.width || y + dy >= frame.height {
                        continue;
                    }
                    let px = frame.pixel(x + dx, y + dy);
                    if luma(px) >= threshold {
                        bits |= DOTS[dx][dy];
                    }
                    r_sum += px[0] as u32;
                    g_sum += px[1] as u32;
                    b_sum += px[2] as u32;
                    count += 1;
                }
            }
            let ch = char::from_u32(0x2800 + bits as u32).unwrap_or(' ');
            if !no_color && count > 0 {
                let r = r_sum / count;
                let g = g_sum / count;
                let b = b_sum / count;
                out.push_str(&format!("\x1b[38;2;{r};{g};{b}m{ch}"));
            } else {
                out.push(ch);
            }
            x += 2;
        }
        if !no_color {
            out.push_str("\x1b[0m");
        }
        out.push('\n');
        y += 4;
    }
    out
}

/// Encodes an RGB24 frame using a perceptual ASCII luminance ramp.
pub fn encode_ascii(frame: &RgbFrame, no_color: bool) -> String {
    const RAMP: &[u8] = b" .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
    let mut out = String::with_capacity(frame.width * frame.height * if no_color { 1 } else { 12 });
    let mut y = 0usize;
    while y < frame.height {
        for x in 0..frame.width {
            let px = frame.pixel(x, y);
            let lum = (luma(px) / 255.0).clamp(0.0, 1.0);
            let idx = (lum * (RAMP.len() - 1) as f32).round() as usize;
            let ch = RAMP[idx] as char;
            if no_color {
                out.push(ch);
            } else {
                out.push_str(&format!("\x1b[38;2;{};{};{}m{ch}", px[0], px[1], px[2]));
            }
        }
        if !no_color {
            out.push_str("\x1b[0m");
        }
        out.push('\n');
        y += 1;
    }
    out
}

/// Encodes raw PNG bytes (`is_png = true`) or raw RGB24 pixels (`is_png = false`)
/// as chunked Kitty graphics protocol APC sequences (`<= 4096` bytes per chunk).
pub fn encode_kitty(
    payload: &[u8],
    is_png: bool,
    rgb_w: usize,
    rgb_h: usize,
    cols: usize,
    rows: usize,
) -> String {
    let encoded = base64_encode(payload);
    let bytes = encoded.as_bytes();
    let chunk_size = 4096usize;
    let mut out = String::with_capacity(encoded.len() + 256);
    let mut offset = 0usize;
    let mut first = true;

    while offset < bytes.len() {
        let end = (offset + chunk_size).min(bytes.len());
        let more = if end < bytes.len() { 1 } else { 0 };
        let chunk = std::str::from_utf8(&bytes[offset..end]).unwrap_or("");
        if first {
            let fmt = if is_png { 100 } else { 24 };
            if is_png {
                out.push_str(&format!(
                    "\x1b_Ga=T,f={fmt},c={cols},r={rows},q=2,m={more};{chunk}\x1b\\"
                ));
            } else {
                out.push_str(&format!(
                    "\x1b_Ga=T,f={fmt},s={rgb_w},v={rgb_h},c={cols},r={rows},q=2,m={more};{chunk}\x1b\\"
                ));
            }
            first = false;
        } else {
            out.push_str(&format!("\x1b_Gm={more};{chunk}\x1b\\"));
        }
        offset = end;
    }
    out.push('\n');
    out
}

/// Encodes raw image file bytes (PNG/JPEG/GIF/WebP) using the iTerm2 OSC 1337 inline protocol.
pub fn encode_iterm2(bytes: &[u8], cols: usize, rows: usize, inline_name: &str) -> String {
    let name_b64 = base64_encode(inline_name.as_bytes());
    let data_b64 = base64_encode(bytes);
    format!(
        "\x1b]1337;File=name={name_b64};size={};inline=1;width={cols};height={rows};preserveAspectRatio=1:{data_b64}\x07\n",
        bytes.len()
    )
}

/// Minimal quantized Sixel encoder (6-row bands, 3-3-2 RGB palette = up to 256 colors).
/// Used when `--encoder sixel` is explicitly requested or detected.
pub fn encode_sixel(frame: &RgbFrame) -> String {
    let mut out = String::with_capacity(frame.width * frame.height * 2 + 256);
    out.push_str("\x1bPq");
    // Emit a compact 64-color (2-2-2 RGB) palette for fast, broadly compatible Sixel output.
    for idx in 0..64u8 {
        let r = (((idx >> 4) & 0x03) as u32 * 100) / 3;
        let g = (((idx >> 2) & 0x03) as u32 * 100) / 3;
        let b = ((idx & 0x03) as u32 * 100) / 3;
        out.push_str(&format!("#{idx};2;{r};{g};{b}"));
    }

    let quant = |[r, g, b]: [u8; 3]| -> u8 {
        let qr = r >> 6;
        let qg = g >> 6;
        let qb = b >> 6;
        (qr << 4) | (qg << 2) | qb
    };

    let mut band_y = 0usize;
    while band_y < frame.height {
        let mut used = [false; 64];
        for dy in 0..6 {
            let y = band_y + dy;
            if y >= frame.height {
                break;
            }
            for x in 0..frame.width {
                used[quant(frame.pixel(x, y)) as usize] = true;
            }
        }
        let mut first_color = true;
        for color in 0..64u8 {
            if !used[color as usize] {
                continue;
            }
            if !first_color {
                out.push('$');
            }
            first_color = false;
            out.push_str(&format!("#{color}"));
            for x in 0..frame.width {
                let mut mask = 0u8;
                for dy in 0..6 {
                    let y = band_y + dy;
                    if y < frame.height && quant(frame.pixel(x, y)) == color {
                        mask |= 1 << dy;
                    }
                }
                out.push((63 + mask) as char);
            }
        }
        out.push('-');
        band_y += 6;
    }
    out.push_str("\x1b\\\n");
    out
}

pub fn encode_rgb_frame(
    frame: &RgbFrame,
    encoder: EncoderKind,
    cols: usize,
    rows: usize,
    no_color: bool,
) -> String {
    match encoder {
        EncoderKind::HalfBlock | EncoderKind::Auto => encode_halfblock(frame, no_color),
        EncoderKind::Braille => encode_braille(frame, no_color),
        EncoderKind::Ascii => encode_ascii(frame, no_color),
        EncoderKind::Kitty => encode_kitty(&frame.data, false, frame.width, frame.height, cols, rows),
        EncoderKind::ITerm2 => {
            // If only RGB24 pixels exist, wrap in a minimal uncompressed P6 PPM or fallback to half-block.
            let ppm = wrap_ppm_p6(frame);
            encode_iterm2(&ppm, cols, rows, "frame.ppm")
        }
        EncoderKind::Sixel => encode_sixel(frame),
    }
}

fn wrap_ppm_p6(frame: &RgbFrame) -> Vec<u8> {
    let header = format!("P6\n{} {}\n255\n", frame.width, frame.height);
    let mut out = Vec::with_capacity(header.len() + frame.data.len());
    out.extend_from_slice(header.as_bytes());
    out.extend_from_slice(&frame.data);
    out
}

#[cfg(test)]
mod tests {
    use super::base64_encode;

    #[test]
    fn base64_matches_rfc4648() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"veil"), "dmVpbA==");
    }
}
