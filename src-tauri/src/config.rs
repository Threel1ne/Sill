use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use crate::engine::{Corner, Edge};

/// Everything the user can change. Stored as JSON in %APPDATA%\Sill\config.json.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct Config {
    pub enabled: bool,
    /// Vertical edges: "volume" | "brightness" | "none"
    pub left: String,
    pub right: String,
    /// Horizontal edges: "tracks" | "desktops" | "tabs" | "none"
    pub top: String,
    pub bottom: String,
    /// Corner double-tap actions.
    pub tl: String,
    pub tr: String,
    pub bl: String,
    pub br: String,
    /// "thin" | "normal" | "wide"
    pub edge_width: String,
    /// Fraction of the side edges (from the bottom) where a slide may start.
    pub active_area: f32,
    /// Always move in 1% steps.
    pub precise: bool,
    /// Keep the pointer still while sliding.
    pub hold_pointer: bool,
    /// "none" | "ctrl" | "alt"
    pub require_key: String,
    pub hud: bool,
    /// "bottom" | "top"
    pub hud_position: String,
    /// "ember" | "tide" | "moss" | "bloom" | "frost"
    pub accent: String,
    pub autostart: bool,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            enabled: true,
            left: "brightness".into(),
            right: "volume".into(),
            top: "none".into(),
            bottom: "tracks".into(),
            tl: "none".into(),
            tr: "none".into(),
            bl: "none".into(),
            br: "none".into(),
            edge_width: "normal".into(),
            active_area: 1.0,
            precise: false,
            hold_pointer: true,
            require_key: "none".into(),
            hud: true,
            hud_position: "bottom".into(),
            accent: "ember".into(),
            autostart: false,
        }
    }
}

impl Config {
    pub fn edge(&self, e: Edge) -> &str {
        match e {
            Edge::Left => &self.left,
            Edge::Right => &self.right,
            Edge::Top => &self.top,
            Edge::Bottom => &self.bottom,
        }
    }

    pub fn corner(&self, c: Corner) -> &str {
        match c {
            Corner::TopLeft => &self.tl,
            Corner::TopRight => &self.tr,
            Corner::BottomLeft => &self.bl,
            Corner::BottomRight => &self.br,
        }
    }

    /// Edge strip thickness as a fraction of the pad: (sides, top/bottom).
    pub fn strip(&self) -> (f32, f32) {
        match self.edge_width.as_str() {
            "thin" => (0.05, 0.07),
            "wide" => (0.10, 0.14),
            _ => (0.07, 0.10),
        }
    }
}

fn path() -> PathBuf {
    let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join("Sill").join("config.json")
}

pub fn load() -> Config {
    std::fs::read_to_string(path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save(c: &Config) {
    let p = path();
    if let Some(dir) = p.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(s) = serde_json::to_string_pretty(c) {
        let _ = std::fs::write(p, s);
    }
}
