//! Reads Windows Precision Touchpad contacts through the Raw Input API.
//!
//! A message-only window registers for HID digitizer / touch pad input
//! (usage page 0x0D, usage 0x05) with RIDEV_INPUTSINK, so contacts arrive
//! even while Sill is in the background. Each HID report is decoded with the
//! device's preparsed data into finger contacts, assembled into frames and
//! handed to the gesture engine.
//!
//! RIDEV_DEVNOTIFY also reports touchpads being plugged in or removed, so a
//! desktop PC without one simply waits, and starts working the moment one
//! (for example a Bluetooth touchpad) is connected.

use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::Instant;

use serde_json::json;
use tauri::Emitter;
use windows::core::w;
use windows::Win32::Devices::HumanInterfaceDevice::*;
use windows::Win32::Foundation::*;
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::Input::*;
use windows::Win32::UI::WindowsAndMessaging::*;

use crate::actions;
use crate::engine::{Contact, Engine, Out, Params};
use crate::system::Volume;
use crate::Shared;

const PAGE_GENERIC: u16 = 0x01;
const PAGE_DIGITIZER: u16 = 0x0D;
const USAGE_TOUCHPAD: u16 = 0x05;
const U_TIP: u16 = 0x42;
const U_CONTACT_ID: u16 = 0x51;
const U_CONTACT_COUNT: u16 = 0x54;
const U_X: u16 = 0x30;
const U_Y: u16 = 0x31;

/// While true, the low-level mouse hook swallows real pointer movement.
static HOLD: AtomicBool = AtomicBool::new(false);
/// Milliseconds (since CLOCK) of the last touchpad frame; the hold expires
/// on its own if frames stop arriving, so the pointer can never get stuck.
static LAST_FRAME_MS: AtomicU64 = AtomicU64::new(0);
static CLOCK: OnceLock<Instant> = OnceLock::new();

fn now_ms() -> u64 {
    CLOCK.get_or_init(Instant::now).elapsed().as_millis() as u64
}

struct Link {
    id: u16,
    x: (i32, i32),
    y: (i32, i32),
    has_id: bool,
}

struct Device {
    preparsed: Vec<u64>,
    links: Vec<Link>,
    count_link: Option<u16>,
}

struct Reader {
    shared: Arc<Shared>,
    devices: HashMap<isize, Option<Device>>,
    engine: Engine,
    frame: Vec<Contact>,
    expected: usize,
    saved: POINT,
    outs: Vec<Out>,
    volume: Volume,
    last_mirror: Instant,
}

thread_local! {
    static READER: RefCell<Option<Reader>> = const { RefCell::new(None) };
}

pub fn spawn(shared: Arc<Shared>) {
    let _ = std::thread::Builder::new()
        .name("sill-touchpad".into())
        .spawn(move || unsafe { run(shared) });
}

unsafe fn run(shared: Arc<Shared>) {
    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    READER.with(|r| {
        *r.borrow_mut() = Some(Reader {
            shared,
            devices: HashMap::new(),
            engine: Engine::default(),
            frame: Vec::new(),
            expected: 0,
            saved: POINT::default(),
            outs: Vec::new(),
            volume: Volume::default(),
            last_mirror: Instant::now(),
        })
    });

    let Ok(module) = GetModuleHandleW(None) else { return };
    let hinst: HINSTANCE = module.into();
    let class = w!("SillTouchpadSink");
    let wc = WNDCLASSW {
        lpfnWndProc: Some(wndproc),
        hInstance: hinst,
        lpszClassName: class,
        ..Default::default()
    };
    RegisterClassW(&wc);
    let Ok(hwnd) = CreateWindowExW(
        WINDOW_EX_STYLE::default(),
        class,
        w!("Sill"),
        WINDOW_STYLE::default(),
        0,
        0,
        0,
        0,
        Some(HWND_MESSAGE),
        None,
        Some(hinst),
        None,
    ) else {
        return;
    };

    let rid = [RAWINPUTDEVICE {
        usUsagePage: PAGE_DIGITIZER,
        usUsage: USAGE_TOUCHPAD,
        dwFlags: RIDEV_INPUTSINK | RIDEV_DEVNOTIFY,
        hwndTarget: hwnd,
    }];
    if let Err(e) = RegisterRawInputDevices(&rid, std::mem::size_of::<RAWINPUTDEVICE>() as u32) {
        eprintln!("sill: could not register for touchpad input: {e}");
        return;
    }

    let mut msg = MSG::default();
    while GetMessageW(&mut msg, None, 0, 0).as_bool() {
        let _ = TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
}

unsafe extern "system" fn wndproc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if msg == WM_INPUT || msg == WM_INPUT_DEVICE_CHANGE {
        READER.with(|r| {
            if let Ok(mut guard) = r.try_borrow_mut() {
                if let Some(reader) = guard.as_mut() {
                    if msg == WM_INPUT {
                        reader.on_input(HRAWINPUT(lp.0 as _));
                    } else {
                        reader.on_device_change(wp.0 as u32, HANDLE(lp.0 as _));
                    }
                }
            }
        });
    }
    DefWindowProcW(hwnd, msg, wp, lp)
}

impl Reader {
    /// A touchpad was plugged in (GIDC_ARRIVAL) or removed (GIDC_REMOVAL).
    fn on_device_change(&mut self, change: u32, device: HANDLE) {
        let removed = change == GIDC_REMOVAL;
        if removed {
            self.devices.remove(&(device.0 as isize));
            let mut outs = Vec::new();
            self.engine.reset(&mut outs);
            self.frame.clear();
            self.expected = 0;
            HOLD.store(false, Ordering::Relaxed);
        }
        let now = present_except(removed.then_some(device));
        crate::touchpad_changed(&self.shared, now);
    }

    unsafe fn on_input(&mut self, h: HRAWINPUT) {
        let header = std::mem::size_of::<RAWINPUTHEADER>() as u32;
        let mut size = 0u32;
        GetRawInputData(h, RID_INPUT, None, &mut size, header);
        if size == 0 {
            return;
        }
        let mut buf = vec![0u64; (size as usize).div_ceil(8)];
        if GetRawInputData(h, RID_INPUT, Some(buf.as_mut_ptr() as *mut c_void), &mut size, header) == u32::MAX {
            return;
        }
        let raw = &*(buf.as_ptr() as *const RAWINPUT);
        if raw.header.dwType != RIM_TYPEHID.0 {
            return;
        }

        let key = raw.header.hDevice.0 as isize;
        if !self.devices.contains_key(&key) {
            let dev = load_device(raw.header.hDevice);
            self.devices.insert(key, dev);
        }

        let hid = &raw.data.hid;
        let n = hid.dwSizeHid as usize;
        let base = hid.bRawData.as_ptr() as *mut u8;
        for i in 0..hid.dwCount as usize {
            let report = std::slice::from_raw_parts_mut(base.add(i * n), n);
            let parsed = match self.devices.get(&key) {
                Some(Some(dev)) => parse(dev, report),
                _ => return,
            };
            self.on_report(parsed);
        }
    }

    fn on_report(&mut self, (count, contacts): (Option<usize>, Vec<Contact>)) {
        match count {
            // No contact-count usage: every report is a whole frame.
            None => {
                self.process(&contacts);
            }
            Some(count) => {
                // Hybrid mode: the first report of a frame carries the total,
                // later reports of the same frame carry 0.
                if count > 0 {
                    self.frame.clear();
                    self.expected = count;
                }
                if self.expected == 0 {
                    return;
                }
                let room = self.expected.saturating_sub(self.frame.len());
                self.frame.extend(contacts.into_iter().take(room));
                if self.frame.len() >= self.expected {
                    let frame = std::mem::take(&mut self.frame);
                    self.expected = 0;
                    self.process(&frame);
                }
            }
        }
    }

    fn process(&mut self, frame: &[Contact]) {
        LAST_FRAME_MS.store(now_ms(), Ordering::Relaxed);
        if !self.shared.touchpad.load(Ordering::Relaxed) {
            crate::touchpad_changed(&self.shared, true);
        }

        let cfg = self.shared.cfg.read().map(|c| c.clone()).unwrap_or_default();
        let held = |vk: VIRTUAL_KEY| unsafe { GetAsyncKeyState(vk.0 as i32) } < 0;
        let fine = cfg.precise || held(VK_SHIFT);
        let key_ok = match cfg.require_key.as_str() {
            "ctrl" => held(VK_CONTROL),
            "alt" => held(VK_MENU),
            _ => true,
        };
        let (wx, wy) = cfg.strip();
        let params = Params {
            left: cfg.left != "none",
            right: cfg.right != "none",
            top: cfg.top != "none",
            bottom: cfg.bottom != "none",
            corners: [cfg.tl != "none", cfg.tr != "none", cfg.bl != "none", cfg.br != "none"],
            wx,
            wy,
            active: cfg.active_area.clamp(0.1, 1.0),
            key_ok,
        };

        let mut outs = std::mem::take(&mut self.outs);
        outs.clear();
        if cfg.enabled {
            self.engine.frame(frame, &params, &mut outs);
        } else {
            self.engine.reset(&mut outs);
        }

        for out in outs.drain(..) {
            match out {
                Out::TouchStart => unsafe {
                    let _ = GetCursorPos(&mut self.saved);
                },
                Out::HoldStart => {
                    if cfg.hold_pointer {
                        HOLD.store(true, Ordering::Relaxed);
                        unsafe {
                            let _ = SetCursorPos(self.saved.x, self.saved.y);
                        }
                    }
                }
                Out::TouchEnd => HOLD.store(false, Ordering::Relaxed),
                other => actions::perform(&self.shared, &cfg, &mut self.volume, fine, other),
            }
        }
        self.outs = outs;

        // Live mirror for the settings window.
        if self.shared.mirror.load(Ordering::Relaxed) {
            let lifted = !frame.iter().any(|c| c.tip);
            if lifted || self.last_mirror.elapsed().as_millis() >= 14 {
                self.last_mirror = Instant::now();
                let pts: Vec<_> = frame
                    .iter()
                    .filter(|c| c.tip)
                    .map(|c| json!({ "id": c.id, "x": c.x, "y": c.y }))
                    .collect();
                let _ = self.shared.app.emit_to("main", "touch", pts);
            }
        }
    }
}

unsafe fn load_device(h: HANDLE) -> Option<Device> {
    let mut size = 0u32;
    GetRawInputDeviceInfoW(Some(h), RIDI_PREPARSEDDATA, None, &mut size);
    if size == 0 {
        return None;
    }
    let mut preparsed = vec![0u64; (size as usize).div_ceil(8)];
    if GetRawInputDeviceInfoW(Some(h), RIDI_PREPARSEDDATA, Some(preparsed.as_mut_ptr() as *mut c_void), &mut size)
        == u32::MAX
    {
        return None;
    }
    let pp = PHIDP_PREPARSED_DATA(preparsed.as_ptr() as _);

    let mut caps = HIDP_CAPS::default();
    if HidP_GetCaps(pp, &mut caps) != HIDP_STATUS_SUCCESS {
        return None;
    }
    let mut n = caps.NumberInputValueCaps;
    let mut vcaps = vec![HIDP_VALUE_CAPS::default(); n as usize];
    if HidP_GetValueCaps(HidP_Input, vcaps.as_mut_ptr(), &mut n, pp) != HIDP_STATUS_SUCCESS {
        return None;
    }

    let mut links: Vec<Link> = Vec::new();
    let mut count_link = None;
    for vc in &vcaps[..n as usize] {
        let usage = if vc.IsRange {
            vc.Anonymous.Range.UsageMin
        } else {
            vc.Anonymous.NotRange.Usage
        };
        let range = (vc.LogicalMin, vc.LogicalMax);
        let id = vc.LinkCollection;
        match (vc.UsagePage, usage) {
            (PAGE_DIGITIZER, U_CONTACT_COUNT) => count_link = Some(id),
            (PAGE_GENERIC, U_X) => link_mut(&mut links, id).x = range,
            (PAGE_GENERIC, U_Y) => link_mut(&mut links, id).y = range,
            (PAGE_DIGITIZER, U_CONTACT_ID) => link_mut(&mut links, id).has_id = true,
            _ => {}
        }
    }
    links.retain(|l| l.x.1 > l.x.0 && l.y.1 > l.y.0);
    links.sort_by_key(|l| l.id);
    if links.is_empty() {
        return None;
    }
    Some(Device { preparsed, links, count_link })
}

fn link_mut(links: &mut Vec<Link>, id: u16) -> &mut Link {
    let i = match links.iter().position(|l| l.id == id) {
        Some(i) => i,
        None => {
            links.push(Link { id, x: (0, 0), y: (0, 0), has_id: false });
            links.len() - 1
        }
    };
    &mut links[i]
}

unsafe fn parse(dev: &Device, report: &mut [u8]) -> (Option<usize>, Vec<Contact>) {
    let pp = PHIDP_PREPARSED_DATA(dev.preparsed.as_ptr() as _);
    let value = |page: u16, link: u16, usage: u16, report: &[u8]| -> Option<u32> {
        let mut v = 0u32;
        (HidP_GetUsageValue(HidP_Input, page, Some(link), usage, &mut v, pp, report) == HIDP_STATUS_SUCCESS)
            .then_some(v)
    };

    let count = dev
        .count_link
        .map(|l| value(PAGE_DIGITIZER, l, U_CONTACT_COUNT, report).unwrap_or(0) as usize);

    let mut contacts = Vec::with_capacity(dev.links.len());
    for l in &dev.links {
        let (Some(x), Some(y)) = (value(PAGE_GENERIC, l.id, U_X, report), value(PAGE_GENERIC, l.id, U_Y, report))
        else {
            continue;
        };
        let id = if l.has_id {
            value(PAGE_DIGITIZER, l.id, U_CONTACT_ID, report).unwrap_or(l.id as u32)
        } else {
            l.id as u32
        };
        let mut usages = [0u16; 32];
        let mut len = usages.len() as u32;
        let tip = HidP_GetUsages(HidP_Input, PAGE_DIGITIZER, Some(l.id), usages.as_mut_ptr(), &mut len, pp, report)
            == HIDP_STATUS_SUCCESS
            && usages[..len as usize].contains(&U_TIP);
        contacts.push(Contact { id, tip, x: norm(x, l.x), y: norm(y, l.y) });
    }
    (count, contacts)
}

fn norm(v: u32, (min, max): (i32, i32)) -> f32 {
    ((v as i64 - min as i64) as f32 / (max as i64 - min as i64) as f32).clamp(0.0, 1.0)
}

/// Is there a Precision Touchpad attached?
pub fn present() -> bool {
    present_except(None)
}

/// Like `present`, but ignores `skip`: a device that is being removed can
/// still show up in the list while Windows tells us it is gone.
fn present_except(skip: Option<HANDLE>) -> bool {
    unsafe {
        let mut count = 0u32;
        let sz = std::mem::size_of::<RAWINPUTDEVICELIST>() as u32;
        GetRawInputDeviceList(None, &mut count, sz);
        if count == 0 {
            return false;
        }
        let mut list = vec![RAWINPUTDEVICELIST::default(); count as usize];
        let got = GetRawInputDeviceList(Some(list.as_mut_ptr()), &mut count, sz);
        if got == u32::MAX {
            return false;
        }
        list[..got as usize].iter().filter(|d| d.dwType == RIM_TYPEHID && Some(d.hDevice) != skip).any(|d| {
            let mut info = RID_DEVICE_INFO { cbSize: std::mem::size_of::<RID_DEVICE_INFO>() as u32, ..Default::default() };
            let mut size = info.cbSize;
            GetRawInputDeviceInfoW(Some(d.hDevice), RIDI_DEVICEINFO, Some(&mut info as *mut _ as *mut c_void), &mut size)
                != u32::MAX
                && info.Anonymous.hid.usUsagePage == PAGE_DIGITIZER
                && info.Anonymous.hid.usUsage == USAGE_TOUCHPAD
        })
    }
}

/// Low-level mouse hook on its own thread, used to hold the pointer still
/// while a slide is in progress.
pub fn spawn_hook() {
    let _ = std::thread::Builder::new().name("sill-pointer".into()).spawn(|| unsafe {
        let module = GetModuleHandleW(None).ok();
        let hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), module.map(HINSTANCE::from), 0);
        if hook.is_err() {
            return;
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            DispatchMessageW(&msg);
        }
    });
}

unsafe extern "system" fn mouse_proc(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if code >= 0
        && wp.0 as u32 == WM_MOUSEMOVE
        && HOLD.load(Ordering::Relaxed)
        && now_ms().saturating_sub(LAST_FRAME_MS.load(Ordering::Relaxed)) < 150
    {
        let info = &*(lp.0 as *const MSLLHOOKSTRUCT);
        if info.flags & LLMHF_INJECTED == 0 {
            return LRESULT(1);
        }
    }
    CallNextHookEx(None, code, wp, lp)
}
