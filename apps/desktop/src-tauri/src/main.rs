//! AETHER Tauri 2 Windows Companion Shell (restricted command surface only; zero arbitrary shell).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[tauri::command]
fn companion_health() -> &'static str {
    "aether-tauri-shell-ready"
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![companion_health])
        .run(tauri::generate_context!())
        .expect("error while running AETHER desktop shell");
}
