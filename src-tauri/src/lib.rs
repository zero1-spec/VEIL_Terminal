mod pty;
mod window;
mod shells;

use tauri::Manager;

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
            window::win_start_resize,
            window::win_set_blur,
            window::win_info
        ])
        .setup(|_app| {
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
