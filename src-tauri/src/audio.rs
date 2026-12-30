use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::SampleFormat;
use rustfft::{num_complex::Complex, FftPlanner};
use tauri::{AppHandle, Emitter, State};

const FFT_SIZE: usize = 2048;
const NUM_BANDS: usize = 96;
const MIN_FRAME_MS: u64 = 33; // max 30 fps

struct AudioHandle {
    stop: Arc<AtomicBool>,
    join: Option<JoinHandle<()>>,
}

#[derive(Default)]
pub struct AudioState {
    inner: Mutex<Option<AudioHandle>>,
}

impl AudioState {
    pub fn stop_all(&self) {
        if let Ok(mut guard) = self.inner.lock()
            && let Some(mut handle) = guard.take()
        {
            handle.stop.store(true, Ordering::Relaxed);
            if let Some(j) = handle.join.take() {
                let _ = j.join();
            }
        }
    }
}

fn compute_bands(
    samples: &[f32],
    sample_rate: f32,
    fft: &Arc<dyn rustfft::Fft<f32>>,
    hann: &[f32],
    scratch: &mut [Complex<f32>],
) -> Vec<f32> {
    for i in 0..FFT_SIZE {
        scratch[i] = Complex {
            re: samples[i] * hann[i],
            im: 0.0,
        };
    }
    fft.process(scratch);

    let nyquist = sample_rate * 0.5;
    let min_freq = 20.0_f32;
    let max_freq = nyquist.min(16000.0).max(min_freq + 100.0);
    let log_min = min_freq.ln();
    let log_max = max_freq.ln();
    let half = FFT_SIZE / 2;

    let mut bands = Vec::with_capacity(NUM_BANDS);
    for b in 0..NUM_BANDS {
        let f0 = (log_min + (log_max - log_min) * (b as f32 / NUM_BANDS as f32)).exp();
        let f1 = (log_min + (log_max - log_min) * ((b + 1) as f32 / NUM_BANDS as f32)).exp();
        let bin0 = ((f0 / sample_rate) * FFT_SIZE as f32).floor() as usize;
        let bin1 = ((f1 / sample_rate) * FFT_SIZE as f32).ceil() as usize;
        let lo = bin0.clamp(1, half - 1);
        let hi = bin1.clamp(lo + 1, half);

        let mut peak = 0.0_f32;
        for item in &scratch[lo..hi] {
            let mag = (item.re * item.re + item.im * item.im).sqrt() / (FFT_SIZE as f32 * 0.5);
            if mag > peak {
                peak = mag;
            }
        }
        // Log-compressed visual level clamped to 0..1.
        let level = (1.0 + peak * 40.0).ln() / 41.0_f32.ln();
        bands.push(level.clamp(0.0, 1.0));
    }
    bands
}

struct FftContext {
    sample_rate: f32,
    fft: Arc<dyn rustfft::Fft<f32>>,
    hann: Vec<f32>,
    ring: Arc<Mutex<Vec<f32>>>,
    last_emit: Arc<Mutex<Instant>>,
    scratch: Vec<Complex<f32>>,
}

fn emit_from_mono(app: &AppHandle, mono: &[f32], ctx: &mut FftContext) {
    let Ok(mut r) = ctx.ring.lock() else {
        return;
    };
    r.extend_from_slice(mono);
    if r.len() < FFT_SIZE {
        return;
    }
    let excess = r.len() - FFT_SIZE;
    if excess > 0 {
        r.drain(0..excess);
    }
    let Ok(mut ts) = ctx.last_emit.lock() else {
        return;
    };
    if ts.elapsed() < Duration::from_millis(MIN_FRAME_MS) {
        return;
    }
    *ts = Instant::now();
    let bands = compute_bands(&r, ctx.sample_rate, &ctx.fft, &ctx.hann, &mut ctx.scratch);
    let _ = app.emit("veilwave-bands", bands);
}

#[tauri::command]
pub fn audio_start(app: AppHandle, state: State<'_, AudioState>) -> Result<(), String> {
    state.stop_all();

    let stop = Arc::new(AtomicBool::new(false));
    let stop_thread = Arc::clone(&stop);
    let (ready_tx, ready_rx) = std::sync::mpsc::channel::<Result<(), String>>();

    let join = std::thread::spawn(move || {
        let host = cpal::default_host();
        #[cfg(target_os = "windows")]
        let (device, supported) = {
            let device = match host.default_output_device() {
                Some(d) => d,
                None => {
                    let _ = ready_tx.send(Err("No default output audio device found".to_string()));
                    return;
                }
            };
            let supported = match device.default_output_config() {
                Ok(c) => c,
                Err(e) => {
                    let _ = ready_tx.send(Err(format!("Audio config error: {e}")));
                    return;
                }
            };
            (device, supported)
        };

        #[cfg(not(target_os = "windows"))]
        let (device, supported) = {
            let preferred = host.input_devices().ok().and_then(|devs| {
                let mut list: Vec<_> = devs.collect();
                for needle in ["monitor", "loopback", "pipewire", "pulse", "default"] {
                    if let Some(idx) = list.iter().position(|d| {
                        d.name()
                            .map(|n| n.to_ascii_lowercase().contains(needle))
                            .unwrap_or(false)
                    }) {
                        return Some(list.swap_remove(idx));
                    }
                }
                list.into_iter().next()
            });
            let device = match preferred.or_else(|| host.default_input_device()) {
                Some(d) => d,
                None => {
                    let _ = ready_tx.send(Err(
                        "No audio capture/monitor device found (check PipeWire/PulseAudio/ALSA)".to_string(),
                    ));
                    return;
                }
            };
            let supported = match device.default_input_config() {
                Ok(c) => c,
                Err(e) => {
                    let _ = ready_tx.send(Err(format!("Audio input config error: {e}")));
                    return;
                }
            };
            (device, supported)
        };

        let sample_rate = supported.sample_rate().0 as f32;
        if sample_rate <= 0.0 || !sample_rate.is_finite() {
            let _ = ready_tx.send(Err("Invalid audio sample rate reported by device".to_string()));
            return;
        }
        let channels = supported.channels().max(1) as usize;
        let sample_format = supported.sample_format();
        let config: cpal::StreamConfig = supported.into();

        let mut planner = FftPlanner::<f32>::new();
        let fft = planner.plan_fft_forward(FFT_SIZE);
        let hann: Vec<f32> = (0..FFT_SIZE)
            .map(|i| {
                0.5 * (1.0 - (2.0 * std::f32::consts::PI * i as f32 / (FFT_SIZE - 1) as f32).cos())
            })
            .collect();

        let ring = Arc::new(Mutex::new(Vec::<f32>::with_capacity(FFT_SIZE * 2)));
        let last_emit = Arc::new(Mutex::new(Instant::now() - Duration::from_millis(MIN_FRAME_MS)));

        let app_err = app.clone();
        let err_fn = move |err: cpal::StreamError| {
            let _ = app_err.emit("veilwave-error", format!("Audio stream error: {err}"));
        };

        let make_ctx = || FftContext {
            sample_rate,
            fft: Arc::clone(&fft),
            hann: hann.clone(),
            ring: Arc::clone(&ring),
            last_emit: Arc::clone(&last_emit),
            scratch: vec![Complex { re: 0.0, im: 0.0 }; FFT_SIZE],
        };

        let stream_res = match sample_format {
            SampleFormat::F32 => {
                let mut ctx = make_ctx();
                let app_c = app.clone();
                device.build_input_stream(
                    &config,
                    move |data: &[f32], _| {
                        let mono: Vec<f32> = data
                            .chunks(channels)
                            .map(|frame| frame.iter().sum::<f32>() / channels as f32)
                            .collect();
                        emit_from_mono(&app_c, &mono, &mut ctx);
                    },
                    err_fn,
                    None,
                )
            }
            SampleFormat::I16 => {
                let mut ctx = make_ctx();
                let app_c = app.clone();
                device.build_input_stream(
                    &config,
                    move |data: &[i16], _| {
                        let mono: Vec<f32> = data
                            .chunks(channels)
                            .map(|frame| {
                                frame.iter().map(|&s| s as f32 / i16::MAX as f32).sum::<f32>()
                                    / channels as f32
                            })
                            .collect();
                        emit_from_mono(&app_c, &mono, &mut ctx);
                    },
                    err_fn,
                    None,
                )
            }
            SampleFormat::U16 => {
                let mut ctx = make_ctx();
                let app_c = app.clone();
                device.build_input_stream(
                    &config,
                    move |data: &[u16], _| {
                        let mono: Vec<f32> = data
                            .chunks(channels)
                            .map(|frame| {
                                frame
                                    .iter()
                                    .map(|&s| (s as f32 - 32768.0) / 32768.0)
                                    .sum::<f32>()
                                    / channels as f32
                            })
                            .collect();
                        emit_from_mono(&app_c, &mono, &mut ctx);
                    },
                    err_fn,
                    None,
                )
            }
            other => {
                let _ = ready_tx.send(Err(format!("Unsupported audio sample format: {other:?}")));
                return;
            }
        };

        let stream = match stream_res {
            Ok(s) => s,
            Err(e) => {
                let _ = ready_tx.send(Err(format!("Could not open loopback stream: {e}")));
                return;
            }
        };

        if let Err(e) = stream.play() {
            let _ = ready_tx.send(Err(format!("Could not start loopback stream: {e}")));
            return;
        }

        let _ = ready_tx.send(Ok(()));

        while !stop_thread.load(Ordering::Relaxed) {
            std::thread::sleep(Duration::from_millis(50));
        }
    });

    match ready_rx.recv_timeout(Duration::from_secs(3)) {
        Ok(Ok(())) => {
            if let Ok(mut guard) = state.inner.lock() {
                *guard = Some(AudioHandle {
                    stop,
                    join: Some(join),
                });
            }
            Ok(())
        }
        Ok(Err(e)) => {
            stop.store(true, Ordering::Relaxed);
            let _ = join.join();
            Err(e)
        }
        Err(_) => {
            stop.store(true, Ordering::Relaxed);
            let _ = join.join();
            Err("Timed out starting audio loopback".to_string())
        }
    }
}

#[tauri::command]
pub fn audio_stop(state: State<'_, AudioState>) -> Result<(), String> {
    state.stop_all();
    Ok(())
}
