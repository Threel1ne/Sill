//! Maps gestures to what actually happens on the system.

use serde_json::json;
use tauri::Emitter;
use windows::Win32::UI::Input::KeyboardAndMouse::*;

use crate::config::Config;
use crate::engine::Out;
use crate::plugins;
use crate::system::{lock, press, Volume};
use crate::Shared;

pub fn perform(shared: &Shared, cfg: &Config, volume: &mut Volume, fine: bool, out: Out) {
    let step = if fine { 1 } else { 4 };
    match out {
        Out::Step { edge, dir } => {
            flash(shared, edge.name());
            match cfg.edge(edge) {
                "volume" => {
                    if let Some((v, muted)) = volume.adjust(dir, step) {
                        level(shared, cfg, "volume", v, muted, fine);
                    }
                }
                "brightness" => match shared.brightness.adjust(dir, step) {
                    Some(v) => level(shared, cfg, "brightness", v, false, fine),
                    None => notice(shared, cfg, "brightness", "No dimmable display"),
                },
                other if plugins::is_plugin(other) => plugins::slide(shared, cfg, edge, dir, other),
                _ => {}
            }
        }
        Out::Swipe { edge, dir } => {
            flash(shared, edge.name());
            let fwd = dir > 0;
            match cfg.edge(edge) {
                "tracks" => {
                    press(&[if fwd { VK_MEDIA_NEXT_TRACK } else { VK_MEDIA_PREV_TRACK }]);
                    notice(shared, cfg, if fwd { "next" } else { "prev" }, if fwd { "Next track" } else { "Previous track" });
                }
                "desktops" => {
                    press(&[VK_CONTROL, VK_LWIN, if fwd { VK_RIGHT } else { VK_LEFT }]);
                    notice(shared, cfg, "desktops", if fwd { "Next desktop" } else { "Previous desktop" });
                }
                "tabs" => {
                    if fwd {
                        press(&[VK_CONTROL, VK_TAB]);
                    } else {
                        press(&[VK_CONTROL, VK_SHIFT, VK_TAB]);
                    }
                    notice(shared, cfg, "tabs", if fwd { "Next tab" } else { "Previous tab" });
                }
                other if plugins::is_plugin(other) => plugins::swipe(shared, cfg, dir, other),
                _ => {}
            }
        }
        Out::Corner(c) => {
            flash(shared, c.name());
            run_corner(shared, cfg, volume, cfg.corner(c));
        }
        Out::TouchEnd => plugins::reset_slides(),
        Out::TouchStart | Out::HoldStart => {}
    }
}

pub fn run_corner(shared: &Shared, cfg: &Config, volume: &mut Volume, action: &str) {
    let combo = |keys: &[VIRTUAL_KEY], icon: &str, label: &str| {
        press(keys);
        notice(shared, cfg, icon, label);
    };
    match action {
        "mute" => {
            if let Some((v, muted)) = volume.toggle_mute() {
                level(shared, cfg, "volume", v, muted, false);
            }
        }
        "playpause" => combo(&[VK_MEDIA_PLAY_PAUSE], "playpause", "Play / Pause"),
        "next" => combo(&[VK_MEDIA_NEXT_TRACK], "next", "Next track"),
        "prev" => combo(&[VK_MEDIA_PREV_TRACK], "prev", "Previous track"),
        "desktop" => combo(&[VK_LWIN, VK_D], "desktop", "Show desktop"),
        "taskview" => combo(&[VK_LWIN, VK_TAB], "taskview", "Task view"),
        "snip" => combo(&[VK_LWIN, VK_SHIFT, VK_S], "snip", "Snip"),
        "quick" => combo(&[VK_LWIN, VK_A], "quick", "Quick settings"),
        "notifications" => combo(&[VK_LWIN, VK_N], "notifications", "Notifications"),
        "explorer" => combo(&[VK_LWIN, VK_E], "explorer", "File Explorer"),
        "search" => combo(&[VK_LWIN, VK_S], "search", "Search"),
        "lock" => lock(),
        other if plugins::is_plugin(other) => plugins::tap(shared, cfg, other),
        _ => {}
    }
}

pub fn level(shared: &Shared, cfg: &Config, kind: &str, value: i32, muted: bool, fine: bool) {
    if !cfg.hud {
        return;
    }
    shared.hud.show(
        &shared.app,
        cfg.hud_position == "top",
        json!({ "kind": kind, "value": value, "muted": muted, "fine": fine, "accent": cfg.accent }),
    );
}

pub fn notice(shared: &Shared, cfg: &Config, icon: &str, label: &str) {
    if !cfg.hud {
        return;
    }
    shared.hud.show(
        &shared.app,
        cfg.hud_position == "top",
        json!({ "kind": "action", "icon": icon, "label": label, "accent": cfg.accent }),
    );
}

fn flash(shared: &Shared, target: &str) {
    if shared.mirror.load(std::sync::atomic::Ordering::Relaxed) {
        let _ = shared.app.emit_to("main", "gesture", json!({ "target": target }));
    }
}
