//! Volume (Core Audio), synthetic key presses, lock screen, autostart and
//! single-instance guard.

use std::time::{Duration, Instant};

use windows::core::{w, HSTRING};
use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS, ERROR_SUCCESS};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};
use windows::Win32::System::Registry::*;
use windows::Win32::System::Shutdown::LockWorkStation;
use windows::Win32::System::Threading::CreateMutexW;
use windows::Win32::UI::Input::KeyboardAndMouse::*;

// ---------------------------------------------------------------- volume

/// Default speaker volume. Lives on the touchpad thread (COM MTA).
#[derive(Default)]
pub struct Volume {
    ep: Option<(IAudioEndpointVolume, Instant)>,
}

impl Volume {
    fn endpoint(&mut self) -> Option<IAudioEndpointVolume> {
        // Re-resolve the default device every few seconds so switching to
        // headphones is picked up.
        if let Some((ep, at)) = &self.ep {
            if at.elapsed() < Duration::from_secs(3) {
                return Some(ep.clone());
            }
        }
        let ep = unsafe {
            let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let dev = en.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
            dev.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok()?
        };
        self.ep = Some((ep.clone(), Instant::now()));
        Some(ep)
    }

    /// Moves the volume one step in `dir`, snapping to multiples of `step` percent.
    /// Returns (percent, muted).
    pub fn adjust(&mut self, dir: i32, step: i32) -> Option<(i32, bool)> {
        let ep = self.endpoint()?;
        unsafe {
            let cur = (ep.GetMasterVolumeLevelScalar().ok()? * 100.0).round() as i32;
            let next = snap(cur, dir, step);
            ep.SetMasterVolumeLevelScalar(next as f32 / 100.0, std::ptr::null()).ok()?;
            let mut muted = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
            if dir > 0 && muted {
                let _ = ep.SetMute(false, std::ptr::null());
                muted = false;
            }
            Some((next, muted))
        }
    }

    pub fn toggle_mute(&mut self) -> Option<(i32, bool)> {
        let ep = self.endpoint()?;
        unsafe {
            let muted = !ep.GetMute().ok()?.as_bool();
            ep.SetMute(muted, std::ptr::null()).ok()?;
            let cur = (ep.GetMasterVolumeLevelScalar().ok()? * 100.0).round() as i32;
            Some((cur, muted))
        }
    }
}

/// Next value on a `step` grid in direction `dir`, clamped to 0..=100.
pub fn snap(cur: i32, dir: i32, step: i32) -> i32 {
    let step = step.max(1);
    let next = if dir > 0 {
        (cur.div_euclid(step) + 1) * step
    } else {
        let c = cur + step - 1;
        (c.div_euclid(step) - 1) * step
    };
    next.clamp(0, 100)
}

// ---------------------------------------------------------------- keys

fn key(vk: VIRTUAL_KEY, up: bool) -> INPUT {
    let mut flags = KEYBD_EVENT_FLAGS(0);
    if up {
        flags |= KEYEVENTF_KEYUP;
    }
    if matches!(vk, VK_LEFT | VK_RIGHT | VK_UP | VK_DOWN | VK_LWIN) {
        flags |= KEYEVENTF_EXTENDEDKEY;
    }
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT { wVk: vk, wScan: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 },
        },
    }
}

/// Presses the keys in order, then releases them in reverse.
pub fn press(keys: &[VIRTUAL_KEY]) {
    let mut inputs: Vec<INPUT> = keys.iter().map(|k| key(*k, false)).collect();
    inputs.extend(keys.iter().rev().map(|k| key(*k, true)));
    unsafe {
        SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}

pub fn lock() {
    unsafe {
        let _ = LockWorkStation();
    }
}

// ---------------------------------------------------------------- autostart

const RUN_KEY: windows::core::PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
const RUN_NAME: windows::core::PCWSTR = w!("Sill");

pub fn set_autostart(on: bool) {
    if crate::package::is_packaged() {
        // Off the UI thread: turning the task on waits for Windows.
        std::thread::spawn(move || crate::package::set_startup(on));
        return;
    }
    unsafe {
        if on {
            let Ok(exe) = std::env::current_exe() else { return };
            let cmd = format!("\"{}\" --hidden", exe.display());
            let wide: Vec<u16> = cmd.encode_utf16().chain(std::iter::once(0)).collect();
            let _ = RegSetKeyValueW(
                HKEY_CURRENT_USER,
                RUN_KEY,
                RUN_NAME,
                REG_SZ.0,
                Some(wide.as_ptr() as *const _),
                (wide.len() * 2) as u32,
            );
        } else {
            let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN_KEY, RUN_NAME);
        }
    }
}

pub fn autostart_enabled() -> bool {
    if crate::package::is_packaged() {
        return crate::package::startup_enabled();
    }
    unsafe { RegGetValueW(HKEY_CURRENT_USER, RUN_KEY, RUN_NAME, RRF_RT_REG_SZ, None, None, None) == ERROR_SUCCESS }
}

// ---------------------------------------------------------------- instance

/// Returns false if another copy of Sill is already running.
pub fn single_instance() -> bool {
    unsafe {
        let name = HSTRING::from("Local\\SillTouchpadEdges");
        match CreateMutexW(None, true, &name) {
            Ok(_handle) => {
                GetLastError() != ERROR_ALREADY_EXISTS
            }
            Err(_) => true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::snap;

    #[test]
    fn snapping() {
        assert_eq!(snap(37, 1, 4), 40);
        assert_eq!(snap(40, 1, 4), 44);
        assert_eq!(snap(37, -1, 4), 36);
        assert_eq!(snap(36, -1, 4), 32);
        assert_eq!(snap(98, 1, 4), 100);
        assert_eq!(snap(2, -1, 4), 0);
        assert_eq!(snap(50, 1, 1), 51);
        assert_eq!(snap(50, -1, 1), 49);
    }
}
