mod pty;
mod window;
mod shells;

use tauri::Manager;

#[cfg(target_os = "windows")]
const ACRYLIC_TINT: (u8, u8, u8, u8) = (30, 30, 46, 125);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(pty::PtyState::default())
        .invoke_handler(tauri::generate_handler![
            pty::pty_spawn,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_kill,
            shells::list_shells,
            window::win_close,
            window::win_minimize,
            window::win_toggle_maximize,
            window::win_fullscreen,
            window::win_start_drag,
            window::win_start_resize
        ])
        .setup(|app| {
            // Windows defined in tauri.conf.json exist by the time this hook runs.
            #[cfg(target_os = "windows")]
            {
                use window_vibrancy::{apply_acrylic, apply_mica};

                let window = app
                    .get_webview_window("main")
                    .expect("main window is defined in tauri.conf.json");
                // Spec section 3: acrylic first, then mica, then no blur.
                match apply_acrylic(&window, Some(ACRYLIC_TINT)) {
                    Ok(()) => eprintln!("[veil] window blur: acrylic"),
                    Err(err) => {
                        eprintln!("[veil] acrylic unavailable ({err:?}), trying mica");
                        match apply_mica(&window, Some(true)) {
                            Ok(()) => eprintln!("[veil] window blur: mica"),
                            Err(err) => {
                                eprintln!("[veil] mica unavailable ({err:?}), running without blur");
                            }
                        }
                    }
                }
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // Kill every shell so quitting leaves no orphaned processes.
            if let tauri::RunEvent::Exit = event {
                app.state::<pty::PtyState>().kill_all();
            }
        });
}
