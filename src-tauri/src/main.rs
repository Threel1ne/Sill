#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod actions;
mod brightness;
mod config;
mod engine;
mod hud;
mod package;
mod plugins;
mod system;
mod touchpad;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, RwLock};

use serde_json::{json, Value};
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent, Wry};

use config::Config;

pub struct Shared {
    pub app: AppHandle,
    pub cfg: RwLock<Config>,
    /// The settings window is open and wants live touch data.
    pub mirror: AtomicBool,
    /// A Precision Touchpad is connected. Kept up to date as touchpads are
    /// plugged in and removed.
    pub touchpad: AtomicBool,
    pub brightness: Arc<brightness::Brightness>,
    pub hud: hud::Hud,
    pub plugins: RwLock<Vec<plugins::Plugin>>,
    pause_item: Mutex<Option<CheckMenuItem<Wry>>>,
}

impl Shared {
    fn config(&self) -> Config {
        self.cfg.read().map(|c| c.clone()).unwrap_or_default()
    }

    fn apply(&self, next: Config) {
        let prev = self.config();
        if prev.autostart != next.autostart {
            system::set_autostart(next.autostart);
        }
        if let Ok(item) = self.pause_item.lock() {
            if let Some(item) = item.as_ref() {
                let _ = item.set_checked(!next.enabled);
            }
        }
        config::save(&next);
        if let Ok(mut c) = self.cfg.write() {
            *c = next.clone();
        }
        let _ = self.app.emit_to("main", "config", next);
    }
}

/// Called when a touchpad is connected or removed. Tells the settings window,
/// updates the tray tooltip and, when one arrives, shows a short notice.
pub fn touchpad_changed(shared: &Shared, now: bool) {
    let before = shared.touchpad.swap(now, Ordering::Relaxed);
    if before == now {
        return;
    }
    let _ = shared.app.emit_to("main", "touchpad", now);
    set_tray_tooltip(&shared.app, now);
    if now {
        actions::notice(shared, &shared.config(), "touchpad", "Touchpad ready");
    }
}

fn set_tray_tooltip(app: &AppHandle, touchpad: bool) {
    if let Some(tray) = app.tray_by_id("sill") {
        let _ = tray.set_tooltip(Some(if touchpad { "Sill" } else { "Sill · No touchpad found" }));
    }
}

type S<'a> = State<'a, Arc<Shared>>;

#[tauri::command]
fn get_state(shared: S) -> Value {
    json!({
        "config": shared.config(),
        "version": env!("CARGO_PKG_VERSION"),
        "brightness": shared.brightness.supported(),
        "touchpad": shared.touchpad.load(Ordering::Relaxed),
        "autostart": system::autostart_enabled(),
        "plugins": shared.plugins.read().map(|p| p.clone()).unwrap_or_default(),
    })
}

/// Reads the plugins folder again and returns what it found.
#[tauri::command]
fn reload_plugins(shared: S) -> Vec<plugins::Plugin> {
    let list = plugins::load();
    if let Ok(mut p) = shared.plugins.write() {
        *p = list.clone();
    }
    list
}

#[tauri::command]
fn open_plugins_folder() {
    let dir = plugins::folder();
    let _ = std::fs::create_dir_all(&dir);
    plugins::open(&dir.to_string_lossy(), "");
}

/// Opens one of Sill's own web pages. Only these links can be opened from the window.
#[tauri::command]
fn open_link(which: String) {
    let url = match which.as_str() {
        "github" => REPO,
        "tip" => TIP,
        "plugins" => "https://github.com/Threel1ne/sill/tree/main/plugins#readme",
        "issues" => "https://github.com/Threel1ne/sill/issues",
        _ => return,
    };
    plugins::open(url, "");
}

const REPO: &str = "https://github.com/Threel1ne/sill";
/// Where the "Leave a tip" buttons go.
const TIP: &str = "https://ko-fi.com/thx33lines";

#[tauri::command]
fn set_config(shared: S, config: Config) {
    shared.apply(config);
}

#[tauri::command]
fn preview_hud(shared: S, kind: String) {
    let cfg = shared.config();
    match kind.as_str() {
        "volume" => actions::level(&shared, &cfg, "volume", 64, false, false),
        "brightness" => actions::level(&shared, &cfg, "brightness", 72, false, true),
        _ => actions::notice(&shared, &cfg, "next", "Next track"),
    }
}

#[tauri::command]
fn hide_main(app: AppHandle) {
    hide_settings(&app);
}

#[tauri::command]
fn minimize_main(app: AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.minimize();
    }
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

fn show_settings(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
    if let Some(shared) = app.try_state::<Arc<Shared>>() {
        shared.mirror.store(true, Ordering::Relaxed);
    }
}

fn hide_settings(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
    }
    if let Some(shared) = app.try_state::<Arc<Shared>>() {
        shared.mirror.store(false, Ordering::Relaxed);
    }
}

fn build_tray(app: &tauri::App, shared: &Arc<Shared>) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Sill", true, None::<&str>)?;
    let pause = CheckMenuItem::with_id(app, "pause", "Pause", true, !shared.config().enabled, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Sill", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &pause, &PredefinedMenuItem::separator(app)?, &quit])?;
    if let Ok(mut slot) = shared.pause_item.lock() {
        *slot = Some(pause);
    }

    let mut tray = TrayIconBuilder::with_id("sill")
        .tooltip(if shared.touchpad.load(Ordering::Relaxed) { "Sill" } else { "Sill · No touchpad found" })
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_settings(app),
            "pause" => {
                if let Some(shared) = app.try_state::<Arc<Shared>>() {
                    let mut c = shared.config();
                    c.enabled = !c.enabled;
                    shared.apply(c);
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_settings(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

fn main() {
    if !system::single_instance() {
        return;
    }
    let hidden = std::env::args().any(|a| a == "--hidden") || package::launched_at_startup();

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_state, set_config, preview_hud, hide_main, minimize_main, quit, reload_plugins, open_plugins_folder, open_link])
        .setup(move |app| {
            let mut cfg = config::load();
            cfg.autostart = system::autostart_enabled();
            let shared = Arc::new(Shared {
                app: app.handle().clone(),
                cfg: RwLock::new(cfg),
                mirror: AtomicBool::new(false),
                touchpad: AtomicBool::new(touchpad::present()),
                brightness: brightness::Brightness::start(),
                hud: hud::Hud::default(),
                plugins: RwLock::new(plugins::load()),
                pause_item: Mutex::new(None),
            });
            app.manage(shared.clone());

            if let Some(w) = app.get_webview_window("hud") {
                shared.hud.attach(&w);
            }
            hud::spawn_timer(shared.clone());
            touchpad::spawn(shared.clone());
            touchpad::spawn_hook();
            build_tray(app, &shared)?;

            if !hidden {
                show_settings(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    hide_settings(window.app_handle());
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("failed to start Sill")
        .run(|_, event| {
            if let RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() {
                    api.prevent_exit();
                }
            }
        });
}
