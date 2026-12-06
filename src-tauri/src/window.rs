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
pub fn set_corners_round(hwnd: isize) {
    if windows_build() < 22000 {
        return;
    }
    let value: u32 = 2;
    let _hr = unsafe {
        DwmSetWindowAttribute(
            hwnd,
            33,
            &value as *const u32 as *const core::ffi::c_void,
            core::mem::size_of::<u32>() as u32,
        )
    };
}

#[cfg(not(target_os = "windows"))]
fn windows_build() -> u32 {
    0
}

#[tauri::command]
pub fn win_info() -> u32 {
    windows_build()
}
