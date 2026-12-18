//! Plugins add new things the edges and corners can do.
//!
//! A plugin is a folder in %APPDATA%\Sill\plugins with a plugin.json inside.
//! Each action in it presses a shortcut and/or opens an app, file, folder or
//! link. Slide actions go on the left and right edges, swipe actions on the top
//! and bottom edges, and tap actions on the corners. The format is documented
//! in plugins/README.md in the repository.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use windows::core::{HSTRING, PCWSTR};
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use crate::config::Config;
use crate::engine::Edge;
use crate::system::press;
use crate::Shared;

/// Plugins that come with Sill. They are copied into the plugins folder the
/// first time Sill runs, so people have something to start from.
const BUNDLED: &[(&str, &str)] = &[
    ("browser", include_str!("../../plugins/browser/plugin.json")),
    ("windows-tools", include_str!("../../plugins/windows-tools/plugin.json")),
    ("quick-links", include_str!("../../plugins/quick-links/plugin.json")),
];

const FOLDER_README: &str = "Sill plugins\r\n\
\r\n\
Each folder here is one plugin, with a plugin.json inside.\r\n\
After adding or changing one, press Reload in Sill's Plugins tab.\r\n\
\r\n\
How to write a plugin: https://github.com/Threel1ne/sill/tree/main/plugins#readme\r\n\
\r\n\
Plugins can press shortcuts and open programs. Only add plugins you trust.\r\n";

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Plugin {
    pub id: String,
    pub name: String,
    pub version: String,
    pub author: String,
    pub description: String,
    pub actions: Vec<Action>,
    /// Set when plugin.json could not be read, so the settings window can say why.
    pub error: Option<String>,
    #[serde(skip)]
    pub dir: PathBuf,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Action {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub description: String,
    /// Corner double-tap.
    pub run: Option<Step>,
    /// Top or bottom edge: swipe right / left.
    pub forward: Option<Step>,
    pub back: Option<Step>,
    /// Left or right edge: slide up / down.
    pub up: Option<Step>,
    pub down: Option<Step>,
    /// Slides only: act once every this many steps. 0 or 1 means every step.
    pub every: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Step {
    /// A shortcut such as "ctrl+shift+t".
    pub keys: Option<String>,
    /// An app, file, folder or link to open. "./" means the plugin's folder.
    pub open: Option<String>,
    /// Command-line arguments for `open`.
    pub args: Option<String>,
    /// What the overlay says. Defaults to the action's name.
    pub label: Option<String>,
}

pub fn folder() -> PathBuf {
    if let Some(dir) = crate::package::local_folder() {
        return dir.join("plugins");
    }
    let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join("Sill").join("plugins")
}

/// Reads every plugin in the plugins folder, creating it with the bundled
/// plugins the first time.
pub fn load() -> Vec<Plugin> {
    let dir = folder();
    if !dir.exists() {
        seed(&dir);
    }
    let mut out = Vec::new();
    let Ok(entries) = std::fs::read_dir(&dir) else { return out };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let folder_name = entry.file_name().to_string_lossy().into_owned();
        let Ok(text) = std::fs::read_to_string(path.join("plugin.json")) else { continue };
        out.push(match parse(&text) {
            Ok(mut p) => {
                if p.id.is_empty() {
                    p.id = folder_name;
                }
                if p.name.is_empty() {
                    p.name = p.id.clone();
                }
                p.dir = path;
                p
            }
            Err(e) => Plugin { id: folder_name.clone(), name: folder_name, error: Some(e), dir: path, ..Default::default() },
        });
    }
    out.sort_by_key(|p| p.name.to_lowercase());
    out
}

fn parse(text: &str) -> Result<Plugin, String> {
    let mut p: Plugin = serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(|e| format!("plugin.json: {e}"))?;
    p.error = None;
    p.actions.retain(|a| !a.id.is_empty());
    for a in &mut p.actions {
        if a.name.is_empty() {
            a.name = a.id.clone();
        }
    }
    Ok(p)
}

fn seed(dir: &Path) {
    for (name, json) in BUNDLED {
        let d = dir.join(name);
        if std::fs::create_dir_all(&d).is_ok() {
            let _ = std::fs::write(d.join("plugin.json"), json);
        }
    }
    let _ = std::fs::write(dir.join("README.txt"), FOLDER_README);
}

/// Looks up "plugin:<plugin id>:<action id>".
fn find(shared: &Shared, reference: &str) -> Option<(PathBuf, Action)> {
    let (pid, aid) = reference.strip_prefix("plugin:")?.split_once(':')?;
    let list = shared.plugins.read().ok()?;
    let p = list.iter().find(|p| p.id == pid)?;
    let a = p.actions.iter().find(|a| a.id == aid)?;
    Some((p.dir.clone(), a.clone()))
}

pub fn is_plugin(reference: &str) -> bool {
    reference.starts_with("plugin:")
}

/// Steps counted towards `every`, one counter per edge.
static SLIDE_STEPS: Mutex<[u32; 4]> = Mutex::new([0; 4]);

pub fn reset_slides() {
    if let Ok(mut s) = SLIDE_STEPS.lock() {
        *s = [0; 4];
    }
}

pub fn slide(shared: &Shared, cfg: &Config, edge: Edge, dir: i32, reference: &str) {
    let Some((root, a)) = find(shared, reference) else { return };
    let i = match edge {
        Edge::Left => 0,
        Edge::Right => 1,
        Edge::Top => 2,
        Edge::Bottom => 3,
    };
    let fire = SLIDE_STEPS.lock().map_or(true, |mut s| {
        s[i] += 1;
        if s[i] >= a.every.max(1) {
            s[i] = 0;
            true
        } else {
            false
        }
    });
    if fire {
        if let Some(step) = if dir > 0 { &a.up } else { &a.down } {
            perform(shared, cfg, &root, &a, step);
        }
    }
}

pub fn swipe(shared: &Shared, cfg: &Config, dir: i32, reference: &str) {
    let Some((root, a)) = find(shared, reference) else { return };
    if let Some(step) = if dir > 0 { &a.forward } else { &a.back } {
        perform(shared, cfg, &root, &a, step);
    }
}

pub fn tap(shared: &Shared, cfg: &Config, reference: &str) {
    let Some((root, a)) = find(shared, reference) else { return };
    if let Some(step) = &a.run {
        perform(shared, cfg, &root, &a, step);
    }
}

fn perform(shared: &Shared, cfg: &Config, root: &Path, a: &Action, step: &Step) {
    if let Some(keys) = step.keys.as_deref().and_then(parse_keys) {
        press(&keys);
    }
    if let Some(target) = &step.open {
        open(&resolve(root, target), step.args.as_deref().unwrap_or(""));
    }
    let label = step.label.as_deref().unwrap_or(&a.name);
    let icon = if a.icon.is_empty() { "plugin" } else { &a.icon };
    crate::actions::notice(shared, cfg, icon, label);
}

/// Opens an app, file, folder or link the way double-clicking it would.
pub fn open(target: &str, args: &str) -> bool {
    let verb = HSTRING::from("open");
    let file = HSTRING::from(target);
    let params = HSTRING::from(args);
    let params = if args.is_empty() { PCWSTR::null() } else { PCWSTR(params.as_ptr()) };
    let r = unsafe { ShellExecuteW(None, PCWSTR(verb.as_ptr()), PCWSTR(file.as_ptr()), params, PCWSTR::null(), SW_SHOWNORMAL) };
    r.0 as isize > 32
}

/// Expands %VARIABLES% and makes "./x" relative to the plugin's folder.
fn resolve(root: &Path, target: &str) -> String {
    let t = expand_env(target);
    match t.strip_prefix("./").or_else(|| t.strip_prefix(".\\")) {
        Some(rest) => root.join(rest).to_string_lossy().into_owned(),
        None => t,
    }
}

fn expand_env(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(i) = rest.find('%') {
        out.push_str(&rest[..i]);
        let after = &rest[i + 1..];
        match after.find('%') {
            Some(j) => {
                let name = &after[..j];
                match std::env::var(name) {
                    Ok(v) if !name.is_empty() => out.push_str(&v),
                    _ => {
                        out.push('%');
                        out.push_str(name);
                        out.push('%');
                    }
                }
                rest = &after[j + 1..];
            }
            None => {
                out.push('%');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

/// Turns "ctrl+shift+t" into virtual keys. Returns None if any part is unknown.
pub fn parse_keys(s: &str) -> Option<Vec<VIRTUAL_KEY>> {
    let s = s.replace("++", "+plus");
    let keys: Option<Vec<_>> = s.split('+').filter(|p| !p.trim().is_empty()).map(vk).collect();
    keys.filter(|k| !k.is_empty())
}

fn vk(name: &str) -> Option<VIRTUAL_KEY> {
    let n = name.trim().to_ascii_lowercase();
    let k = match n.as_str() {
        "ctrl" | "control" => VK_CONTROL,
        "shift" => VK_SHIFT,
        "alt" => VK_MENU,
        "win" | "windows" | "super" => VK_LWIN,
        "tab" => VK_TAB,
        "enter" | "return" => VK_RETURN,
        "esc" | "escape" => VK_ESCAPE,
        "space" => VK_SPACE,
        "backspace" => VK_BACK,
        "delete" | "del" => VK_DELETE,
        "insert" | "ins" => VK_INSERT,
        "home" => VK_HOME,
        "end" => VK_END,
        "pageup" | "pgup" => VK_PRIOR,
        "pagedown" | "pgdn" => VK_NEXT,
        "up" => VK_UP,
        "down" => VK_DOWN,
        "left" => VK_LEFT,
        "right" => VK_RIGHT,
        "printscreen" | "prtsc" => VK_SNAPSHOT,
        "plus" | "=" => VK_OEM_PLUS,
        "minus" | "-" => VK_OEM_MINUS,
        "comma" | "," => VK_OEM_COMMA,
        "period" | "." => VK_OEM_PERIOD,
        "/" => VK_OEM_2,
        ";" => VK_OEM_1,
        "[" => VK_OEM_4,
        "]" => VK_OEM_6,
        "\\" => VK_OEM_5,
        "'" => VK_OEM_7,
        "`" => VK_OEM_3,
        "volumeup" => VK_VOLUME_UP,
        "volumedown" => VK_VOLUME_DOWN,
        "volumemute" => VK_VOLUME_MUTE,
        "playpause" => VK_MEDIA_PLAY_PAUSE,
        "nexttrack" => VK_MEDIA_NEXT_TRACK,
        "prevtrack" => VK_MEDIA_PREV_TRACK,
        "stop" => VK_MEDIA_STOP,
        _ => {
            let b = n.as_bytes();
            if b.len() == 1 && b[0].is_ascii_alphanumeric() {
                return Some(VIRTUAL_KEY(b[0].to_ascii_uppercase() as u16));
            }
            let f = n.strip_prefix('f')?.parse::<u16>().ok()?;
            return (1..=24).contains(&f).then(|| VIRTUAL_KEY(VK_F1.0 + f - 1));
        }
    };
    Some(k)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_parse() {
        assert_eq!(parse_keys("ctrl+shift+t"), Some(vec![VK_CONTROL, VK_SHIFT, VIRTUAL_KEY(b'T' as u16)]));
        assert_eq!(parse_keys("Win + ."), Some(vec![VK_LWIN, VK_OEM_PERIOD]));
        assert_eq!(parse_keys("ctrl++"), Some(vec![VK_CONTROL, VK_OEM_PLUS]));
        assert_eq!(parse_keys("ctrl+-"), Some(vec![VK_CONTROL, VK_OEM_MINUS]));
        assert_eq!(parse_keys("f11"), Some(vec![VK_F11]));
        assert_eq!(parse_keys("ctrl+banana"), None);
        assert_eq!(parse_keys(""), None);
    }

    #[test]
    fn env_expands() {
        std::env::set_var("SILL_TEST_DIR", "C:\\x");
        assert_eq!(expand_env("%SILL_TEST_DIR%\\y"), "C:\\x\\y");
        assert_eq!(expand_env("a%20b"), "a%20b");
        assert_eq!(expand_env("%NOPE_NOT_SET%"), "%NOPE_NOT_SET%");
        assert_eq!(resolve(Path::new("C:\\p"), "./run.bat"), "C:\\p\\run.bat");
    }

    #[test]
    fn bundled_plugins_are_valid() {
        for (name, json) in BUNDLED {
            let p = parse(json).unwrap_or_else(|e| panic!("{name}: {e}"));
            assert_eq!(&p.id, name);
            assert!(!p.actions.is_empty(), "{name} has no actions");
            for a in &p.actions {
                let steps = [&a.run, &a.forward, &a.back, &a.up, &a.down];
                assert!(steps.iter().any(|s| s.is_some()), "{name}/{} does nothing", a.id);
                for s in steps.into_iter().flatten() {
                    if let Some(k) = &s.keys {
                        assert!(parse_keys(k).is_some(), "{name}/{}: bad keys {k}", a.id);
                    }
                }
            }
        }
    }

    #[test]
    fn broken_json_reports_error() {
        assert!(parse("{ nope").is_err());
        assert!(parse("\u{feff}{\"id\":\"x\",\"actions\":[]}").is_ok());
    }
}
