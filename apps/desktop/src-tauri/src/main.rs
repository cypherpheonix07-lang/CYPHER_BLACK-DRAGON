//! AETHER Tauri 2 Windows Companion Shell (restricted command surface only; zero arbitrary shell).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[tauri::command]
fn companion_health() -> &'static str {
    "aether-tauri-shell-ready"
}

#[tauri::command]
fn set_window_fullscreen(window: tauri::WebviewWindow, fullscreen: bool) -> Result<(), String> {
    window
        .set_fullscreen(fullscreen)
        .map_err(|err| err.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![companion_health, set_window_fullscreen])
        .run(tauri::generate_context!())
        .expect("error while running AETHER desktop shell");
}
