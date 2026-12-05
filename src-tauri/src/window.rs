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
