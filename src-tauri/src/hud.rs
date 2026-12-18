//! The on-screen pill that shows volume / brightness / actions.
//!
//! The HUD is a transparent, click-through Tauri window. It is shown with
//! SW_SHOWNOACTIVATE-style calls so it never steals focus from the app the
//! user is working in.

use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::Value;
use tauri::{AppHandle, Emitter, WebviewWindow};
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::UI::WindowsAndMessaging::*;

use crate::Shared;

const LINGER: Duration = Duration::from_millis(1300);
const FADE: Duration = Duration::from_millis(240);

#[derive(Default)]
pub struct Hud {
    hwnd: AtomicIsize,
    visible: AtomicBool,
    deadline: Mutex<Option<Instant>>,
}

impl Hud {
    pub fn attach(&self, w: &WebviewWindow) {
        let _ = w.set_ignore_cursor_events(true);
        if let Ok(h) = w.hwnd() {
            let hwnd = HWND(h.0 as _);
            self.hwnd.store(hwnd.0 as isize, Ordering::Relaxed);
            unsafe {
                let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                let add = (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TOPMOST).0 as isize;
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex | add);
            }
        }
    }

    pub fn show(&self, app: &AppHandle, top: bool, payload: Value) {
        let _ = app.emit_to("hud", "hud", payload);
        let raw = self.hwnd.load(Ordering::Relaxed);
        if raw == 0 {
            return;
        }
        let hwnd = HWND(raw as _);
        unsafe {
            let mut pt = POINT::default();
            let _ = GetCursorPos(&mut pt);
            let mon = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
            let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
            let _ = GetMonitorInfoW(mon, &mut mi);
            let work = mi.rcWork;
            let mut r = RECT::default();
            let _ = GetWindowRect(hwnd, &mut r);
            let (w, h) = (r.right - r.left, r.bottom - r.top);
            let x = work.left + (work.right - work.left - w) / 2;
            let y = if top { work.top + h / 4 } else { work.bottom - h - h / 3 };
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                x,
                y,
                0,
                0,
                SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_ASYNCWINDOWPOS,
            );
        }
        self.visible.store(true, Ordering::Relaxed);
        if let Ok(mut d) = self.deadline.lock() {
            *d = Some(Instant::now() + LINGER);
        }
    }

    fn expired(&self) -> bool {
        self.deadline.lock().map(|d| d.is_some_and(|t| Instant::now() >= t)).unwrap_or(false)
    }
}

/// Fades the HUD out once it has been idle for a moment.
pub fn spawn_timer(shared: Arc<Shared>) {
    let _ = std::thread::Builder::new().name("sill-hud".into()).spawn(move || loop {
        std::thread::sleep(Duration::from_millis(50));
        let hud = &shared.hud;
        if !hud.visible.load(Ordering::Relaxed) || !hud.expired() {
            continue;
        }
        let _ = shared.app.emit_to("hud", "hud-hide", ());
        std::thread::sleep(FADE);
        if hud.expired() {
            hud.visible.store(false, Ordering::Relaxed);
            let raw = hud.hwnd.load(Ordering::Relaxed);
            if raw != 0 {
                unsafe {
                    let _ = ShowWindowAsync(HWND(raw as _), SW_HIDE);
                }
            }
        }
    });
}
