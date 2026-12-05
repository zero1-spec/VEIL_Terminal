// Window control commands (spec section 7): minimize, maximize, close, fullscreen, drag, resize.
use tauri::Window;
use tauri_runtime::ResizeDirection;

#[tauri::command]
pub fn win_close(window: Window) -> Result<(), String> {
    window.close().map_err(|err| err.to_string())
}

#[tauri::command]
pub fn win_minimize(window: Window) -> Result<(), String> {
    window.minimize().map_err(|err| err.to_string())
}

#[tauri::command]
pub fn win_toggle_maximize(window: Window) -> Result<(), String> {
    if window.is_maximized().map_err(|err| err.to_string())? {
        window.unmaximize().map_err(|err| err.to_string())
    } else {
        window.maximize().map_err(|err| err.to_string())
    }
}

#[tauri::command]
pub fn win_fullscreen(window: Window) -> Result<(), String> {
    let fullscreen = window.is_fullscreen().map_err(|err| err.to_string())?;
    window.set_fullscreen(!fullscreen).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn win_start_drag(window: Window) -> Result<(), String> {
    window.start_dragging().map_err(|err| err.to_string())
}

#[tauri::command]
pub fn win_start_resize(window: Window, direction: String) -> Result<(), String> {
    let dir = match direction.as_str() {
        "east" => ResizeDirection::East,
        "west" => ResizeDirection::West,
        "north" => ResizeDirection::North,
        "south" => ResizeDirection::South,
        "north-east" => ResizeDirection::NorthEast,
        "north-west" => ResizeDirection::NorthWest,
        "south-east" => ResizeDirection::SouthEast,
        "south-west" => ResizeDirection::SouthWest,
        _ => return Err(format!("unknown resize direction: {direction}")),
    };
    window.start_resize_dragging(dir).map_err(|err| err.to_string())
}

#[cfg(target_os = "windows")]
use window_vibrancy::{apply_blur, clear_blur};

#[cfg(target_os = "windows")]
#[link(name = "dwmapi")]
unsafe extern "system" {
    fn DwmSetWindowAttribute(hwnd: isize, attr: u32, value: *const core::ffi::c_void, size: u32) -> i32;
}

#[cfg(target_os = "windows")]
#[link(name = "ntdll")]
unsafe extern "system" {
    fn RtlGetVersion(info: *mut OsVersionInfoW) -> i32;
}

#[cfg(target_os = "windows")]
#[repr(C)]
struct OsVersionInfoW {
    size: u32,
    major: u32,
    minor: u32,
    build: u32,
    platform: u32,
    csd: [u16; 128],
}

#[cfg(target_os = "windows")]
fn windows_build() -> u32 {
    let mut info = OsVersionInfoW {
        size: core::mem::size_of::<OsVersionInfoW>() as u32,
        major: 0,
        minor: 0,
        build: 0,
        platform: 0,
        csd: [0; 128],
    };
    if unsafe { RtlGetVersion(&mut info) } != 0 {
        return 0;
    }
    info.build
}

#[cfg(target_os = "windows")]
fn set_corners_round(hwnd: isize) {
    if windows_build() < 22000 {
        return;
    }
    let value: u32 = 2;
    let hr = unsafe {
        DwmSetWindowAttribute(
            hwnd,
            33,
            &value as *const u32 as *const core::ffi::c_void,
            core::mem::size_of::<u32>() as u32,
        )
    };
    eprintln!("[veil] corner preference hr={hr}");
}

#[cfg(target_os = "windows")]
fn set_backdrop(hwnd: isize, kind: u32) -> bool {
    if windows_build() < 22621 {
        return false;
    }
    let value: u32 = kind;
    let hr = unsafe {
        DwmSetWindowAttribute(
            hwnd,
            38,
            &value as *const u32 as *const core::ffi::c_void,
            core::mem::size_of::<u32>() as u32,
        )
    };
    hr == 0
}

#[cfg(not(target_os = "windows"))]
fn windows_build() -> u32 {
    0
}

#[tauri::command]
pub fn win_set_blur(window: Window, enabled: bool, alpha: Option<u8>) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let hwnd = window.hwnd().map_err(|err| err.to_string())?.0 as isize;
        set_corners_round(hwnd);
        // Turn off any DWM system backdrop (1 = DWMSBT_NONE): it draws its own tint
        // that the transparency slider cannot change.
        if windows_build() >= 22621 {
            set_backdrop(hwnd, 1);
        }
        if enabled {
            // Not apply_acrylic: on build 22523+ window-vibrancy switches it to the DWM
            // backdrop and ignores the tint. apply_blur keeps the tint, so the slider's
            // alpha reaches the window on Windows 10 1809+ and Windows 11.
            let tint = (24, 24, 37, alpha.unwrap_or(110));
            apply_blur(&window, Some(tint)).map_err(|err| err.to_string())?;
        } else {
            let _ = clear_blur(&window);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn win_info() -> u32 {
    windows_build()
}
