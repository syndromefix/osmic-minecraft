mod game;
mod java;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WindowEvent};

pub struct AppState {
    pub close_to_tray: AtomicBool,
    /// Трей удалось создать. На Linux без libayatana-appindicator его нет — тогда «в трей» не прячемся, чтобы не потерять окно.
    pub tray_ok: AtomicBool,
    pub game: game::GameState,
}

const KEYRING_SERVICE: &str = "osmic-launcher";

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

// ---- защищённое хранилище токенов (Windows Credential Manager) ----
#[tauri::command]
fn secret_set(key: String, value: String) -> Result<(), String> {
    keyring::Entry::new(KEYRING_SERVICE, &key).map_err(err)?.set_password(&value).map_err(err)
}

#[tauri::command]
fn secret_get(key: String) -> Result<Option<String>, String> {
    match keyring::Entry::new(KEYRING_SERVICE, &key).map_err(err)?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(err(e)),
    }
}

#[tauri::command]
fn secret_delete(key: String) -> Result<(), String> {
    match keyring::Entry::new(KEYRING_SERVICE, &key).map_err(err)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(err(e)),
    }
}

// ---- окно и система ----
#[tauri::command]
fn set_close_to_tray(state: State<'_, AppState>, enabled: bool) {
    state.close_to_tray.store(enabled && state.tray_ok.load(Ordering::Relaxed), Ordering::Relaxed);
}

/// Во время игры лаунчер уходит в трей; если трея нет — просто сворачивается.
#[tauri::command]
fn hide_to_tray(app: AppHandle, state: State<'_, AppState>) {
    if let Some(w) = app.get_webview_window("main") {
        if state.tray_ok.load(Ordering::Relaxed) { let _ = w.hide(); } else { let _ = w.minimize(); }
    }
}

#[derive(serde::Serialize)]
struct UploadResult { status: u16, body: String }

/// Загрузка PNG (скин/плащ) на backend как multipart. Адрес ограничен: только https или локальный http.
#[tauri::command]
async fn api_upload(
    url: String, method: String, token: String, file_name: String, bytes: Vec<u8>,
    fields: std::collections::HashMap<String, String>,
) -> Result<UploadResult, String> {
    let local = url.starts_with("http://localhost") || url.starts_with("http://127.0.0.1");
    if !(url.starts_with("https://") || local) { return Err("Адрес API должен начинаться с https://".into()); }
    if method != "PUT" && method != "POST" { return Err("Недопустимый метод".into()); }
    if bytes.len() > 256 * 1024 { return Err("Файл слишком большой".into()); }
    let client = reqwest::Client::builder().user_agent("OSMIC-Launcher").timeout(std::time::Duration::from_secs(30)).build().map_err(err)?;
    let part = reqwest::multipart::Part::bytes(bytes).file_name(file_name).mime_str("image/png").map_err(err)?;
    let mut form = reqwest::multipart::Form::new().part("file", part);
    for (k, v) in fields { form = form.text(k, v); }
    let m = reqwest::Method::from_bytes(method.as_bytes()).map_err(err)?;
    let resp = client.request(m, &url).bearer_auth(token).multipart(form).send().await
        .map_err(|e| format!("Нет связи с сервером OSMIC: {e}"))?;
    let status = resp.status().as_u16();
    let body = resp.text().await.unwrap_or_default();
    Ok(UploadResult { status, body })
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Открыть OSMIC", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;
    let mut tray = TrayIconBuilder::new()
        .tooltip("OSMIC Launcher")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[tauri::command]
fn system_memory_mb() -> u64 {
    let mut sys = sysinfo::System::new();
    sys.refresh_memory();
    sys.total_memory() / 1024 / 1024
}

#[tauri::command]
fn default_game_dir(app: AppHandle) -> Result<String, String> {
    Ok(game::default_game_dir(&app)?.to_string_lossy().into_owned())
}

#[tauri::command]
fn open_path(app: AppHandle, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    std::fs::create_dir_all(&path).map_err(err)?;
    app.opener().open_path(path, None::<&str>).map_err(err)
}

/// Удаляет кэш манифестов Mojang. Игровые файлы, миры и настройки не затрагиваются. Возвращает освобождённые байты.
#[tauri::command]
fn clear_cache(app: AppHandle) -> Result<u64, String> {
    let dir = game::cache_dir(&app)?;
    let size = dir_size(&dir);
    if dir.exists() {
        std::fs::remove_dir_all(&dir).map_err(err)?;
    }
    Ok(size)
}

fn dir_size(p: &std::path::Path) -> u64 {
    let mut total = 0;
    if let Ok(rd) = std::fs::read_dir(p) {
        for e in rd.flatten() {
            let path = e.path();
            if path.is_dir() { total += dir_size(&path); } else if let Ok(m) = e.metadata() { total += m.len(); }
        }
    }
    total
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(AppState { close_to_tray: AtomicBool::new(true), tray_ok: AtomicBool::new(false), game: game::GameState::default() })
        .setup(|app| {
            // Linux: у безрамочных окон нет надёжного изменения размера, поэтому там — системная рамка (своя шапка в интерфейсе скрыта)
            #[cfg(target_os = "linux")]
            {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.set_decorations(true);
                }
            }
            match build_tray(app) {
                Ok(()) => app.state::<AppState>().tray_ok.store(true, Ordering::Relaxed),
                Err(e) => {
                    eprintln!("Трей недоступен ({e}). На Linux установите libayatana-appindicator3.");
                    app.state::<AppState>().close_to_tray.store(false, Ordering::Relaxed);
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let st = window.state::<AppState>();
                if st.close_to_tray.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            secret_set,
            secret_get,
            secret_delete,
            set_close_to_tray,
            hide_to_tray,
            api_upload,
            system_memory_mb,
            default_game_dir,
            open_path,
            clear_cache,
            game::game_launch,
            game::game_stop,
            game::game_is_running,
            java::java_detect,
        ])
        .run(tauri::generate_context!())
        .expect("ошибка запуска OSMIC Launcher");
}
