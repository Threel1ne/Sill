//! Screen brightness.
//!
//! Laptop panels are driven through WMI (WmiMonitorBrightnessMethods);
//! external monitors fall back to DDC/CI. Setting brightness can take tens of
//! milliseconds, so it runs on its own thread: the gesture thread only updates
//! a cached level and the worker applies the newest value.

use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use windows::core::{w, BOOL, BSTR, PCWSTR};
use windows::Win32::Devices::Display::*;
use windows::Win32::Foundation::{HANDLE, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, HDC, HMONITOR};
use windows::Win32::System::Com::*;
use windows::Win32::System::Rpc::{RPC_C_AUTHN_WINNT, RPC_C_AUTHZ_NONE};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::System::Wmi::*;

use crate::system::snap;

pub struct Brightness {
    level: AtomicI32,
    supported: AtomicBool,
    ready: AtomicBool,
    pending: Mutex<Option<i32>>,
    cv: Condvar,
}

impl Brightness {
    pub fn start() -> Arc<Self> {
        let b = Arc::new(Self {
            level: AtomicI32::new(50),
            supported: AtomicBool::new(false),
            ready: AtomicBool::new(false),
            pending: Mutex::new(None),
            cv: Condvar::new(),
        });
        let worker = b.clone();
        let _ = std::thread::Builder::new()
            .name("sill-brightness".into())
            .spawn(move || unsafe { worker.run() });
        b
    }

    pub fn supported(&self) -> bool {
        self.supported.load(Ordering::Relaxed)
    }

    /// One step in `dir`. Returns the new percentage, or None if this
    /// machine has no controllable display.
    pub fn adjust(&self, dir: i32, step: i32) -> Option<i32> {
        if !self.supported() {
            return None;
        }
        let next = snap(self.level.load(Ordering::Relaxed), dir, step);
        self.level.store(next, Ordering::Relaxed);
        if let Ok(mut p) = self.pending.lock() {
            *p = Some(next);
        }
        self.cv.notify_one();
        Some(next)
    }

    unsafe fn run(&self) {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let backend = match Wmi::open() {
            Some(w) => Backend::Wmi(w),
            None => {
                let ddc = ddc_open();
                if ddc.is_empty() {
                    self.ready.store(true, Ordering::Relaxed);
                    return;
                }
                Backend::Ddc(ddc)
            }
        };
        if let Some(cur) = backend.get() {
            self.level.store(cur, Ordering::Relaxed);
        }
        self.supported.store(true, Ordering::Relaxed);
        self.ready.store(true, Ordering::Relaxed);

        let mut last_set = Instant::now() - Duration::from_secs(60);
        loop {
            let Ok(guard) = self.pending.lock() else { return };
            let Ok((mut guard, _)) = self.cv.wait_timeout_while(guard, Duration::from_secs(4), |p| p.is_none())
            else {
                return;
            };
            match guard.take() {
                Some(v) => {
                    drop(guard);
                    backend.set(v);
                    last_set = Instant::now();
                }
                None => {
                    drop(guard);
                    // Idle: pick up changes made with the keyboard or Windows.
                    if last_set.elapsed() > Duration::from_secs(2) {
                        if let Some(cur) = backend.get() {
                            self.level.store(cur, Ordering::Relaxed);
                        }
                    }
                }
            }
        }
    }
}

enum Backend {
    Wmi(Wmi),
    Ddc(Vec<Ddc>),
}

impl Backend {
    unsafe fn get(&self) -> Option<i32> {
        match self {
            Backend::Wmi(w) => w.get(),
            Backend::Ddc(list) => list.first().and_then(|d| d.get()),
        }
    }

    unsafe fn set(&self, v: i32) {
        match self {
            Backend::Wmi(w) => w.set(v),
            Backend::Ddc(list) => list.iter().for_each(|d| d.set(v)),
        }
    }
}

// ---------------------------------------------------------------- WMI

struct Wmi {
    svc: IWbemServices,
    path: BSTR,
    input: IWbemClassObject,
}

unsafe fn first(svc: &IWbemServices, query: &str) -> Option<IWbemClassObject> {
    let en = svc
        .ExecQuery(
            &BSTR::from("WQL"),
            &BSTR::from(query),
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None,
        )
        .ok()?;
    let mut objs = [None];
    let mut got = 0u32;
    en.Next(WBEM_INFINITE, &mut objs, &mut got).ok().ok()?;
    if got == 0 {
        return None;
    }
    objs[0].take()
}

impl Wmi {
    unsafe fn open() -> Option<Self> {
        let loc: IWbemLocator = CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER).ok()?;
        let svc = loc
            .ConnectServer(&BSTR::from("ROOT\\WMI"), &BSTR::new(), &BSTR::new(), &BSTR::new(), 0, &BSTR::new(), None)
            .ok()?;
        let _ = CoSetProxyBlanket(
            &svc,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            PCWSTR::null(),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        );

        let obj = first(&svc, "SELECT * FROM WmiMonitorBrightnessMethods WHERE Active=TRUE")?;
        let mut v = VARIANT::default();
        obj.Get(w!("__PATH"), 0, &mut v, None, None).ok()?;
        let path = BSTR::try_from(&v).ok()?;

        let mut class = None;
        svc.GetObject(&BSTR::from("WmiMonitorBrightnessMethods"), WBEM_GENERIC_FLAG_TYPE(0), None, Some(&mut class), None)
            .ok()?;
        let mut sig = None;
        class?.GetMethod(w!("WmiSetBrightness"), 0, &mut sig, std::ptr::null_mut()).ok()?;
        let input = sig?.SpawnInstance(0).ok()?;

        let wmi = Self { svc, path, input };
        wmi.get()?;
        Some(wmi)
    }

    unsafe fn get(&self) -> Option<i32> {
        let obj = first(&self.svc, "SELECT CurrentBrightness FROM WmiMonitorBrightness WHERE Active=TRUE")?;
        let mut v = VARIANT::default();
        obj.Get(w!("CurrentBrightness"), 0, &mut v, None, None).ok()?;
        i32::try_from(&v).ok()
    }

    unsafe fn set(&self, level: i32) {
        let timeout = VARIANT::from(0i32);
        let value = VARIANT::from(level.clamp(0, 100) as u8);
        if self.input.Put(w!("Timeout"), 0, &timeout, 0).is_err() || self.input.Put(w!("Brightness"), 0, &value, 0).is_err() {
            return;
        }
        let _ = self.svc.ExecMethod(
            &self.path,
            &BSTR::from("WmiSetBrightness"),
            WBEM_GENERIC_FLAG_TYPE(0),
            None,
            &self.input,
            None,
            None,
        );
    }
}

// ---------------------------------------------------------------- DDC/CI

struct Ddc {
    handle: HANDLE,
    min: u32,
    max: u32,
}

impl Ddc {
    unsafe fn get(&self) -> Option<i32> {
        let (mut lo, mut cur, mut hi) = (0u32, 0u32, 0u32);
        (GetMonitorBrightness(self.handle, &mut lo, &mut cur, &mut hi) != 0)
            .then(|| ((cur - self.min) as f32 * 100.0 / (self.max - self.min) as f32).round() as i32)
    }

    unsafe fn set(&self, pct: i32) {
        let raw = self.min + ((self.max - self.min) as f32 * pct.clamp(0, 100) as f32 / 100.0).round() as u32;
        SetMonitorBrightness(self.handle, raw);
    }
}

unsafe extern "system" fn collect(m: HMONITOR, _: HDC, _: *mut RECT, lp: LPARAM) -> BOOL {
    (*(lp.0 as *mut Vec<HMONITOR>)).push(m);
    BOOL::from(true)
}

unsafe fn ddc_open() -> Vec<Ddc> {
    let mut monitors: Vec<HMONITOR> = Vec::new();
    let _ = EnumDisplayMonitors(None, None, Some(collect), LPARAM(&mut monitors as *mut _ as isize));
    let mut out = Vec::new();
    for m in monitors {
        let mut n = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(m, &mut n).is_err() || n == 0 {
            continue;
        }
        let mut arr = vec![PHYSICAL_MONITOR::default(); n as usize];
        if GetPhysicalMonitorsFromHMONITOR(m, &mut arr).is_err() {
            continue;
        }
        for pm in arr {
            let (mut lo, mut cur, mut hi) = (0u32, 0u32, 0u32);
            if GetMonitorBrightness(pm.hPhysicalMonitor, &mut lo, &mut cur, &mut hi) != 0 && hi > lo {
                out.push(Ddc { handle: pm.hPhysicalMonitor, min: lo, max: hi });
            }
        }
    }
    out
}
