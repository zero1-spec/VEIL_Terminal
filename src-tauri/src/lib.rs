mod audio;
mod fastfetch;
mod pty;
mod shells;
mod sysmon;
mod window;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(pty::PtyState::default())
        .manage(audio::AudioState::default())
        .manage(sysmon::SysmonState::default())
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
            window::win_start_resize,
            window::win_info,
            audio::audio_start,
            audio::audio_stop,
            sysmon::sysmon_snapshot,
            sysmon::sysmon_kill,
            fastfetch::detect_fastfetch,
            fastfetch::install_fastfetch,
            fastfetch::write_fastfetch_config,
            fastfetch::write_veilfetch_config,
            fastfetch::save_custom_logo,
            fastfetch::clear_custom_logo,
            fastfetch::get_custom_logo_path,
            fastfetch::save_custom_logo_png,
            fastfetch::load_custom_logo_png,
            fastfetch::clear_custom_logo_png,
            fastfetch::has_custom_logo_png
        ])
        .setup(|app| {
            #[cfg(target_os = "windows")]
            if let Some(win) = app.get_webview_window("main")
                && let Ok(hwnd) = win.hwnd()
            {
                window::set_corners_round(hwnd.0 as isize);
            }
            #[cfg(not(target_os = "windows"))]
            let _ = app;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // Kill every shell and stop audio capture on exit.
            if let tauri::RunEvent::Exit = event {
                app.state::<audio::AudioState>().stop_all();
                app.state::<pty::PtyState>().kill_all();
            }
        });
}
