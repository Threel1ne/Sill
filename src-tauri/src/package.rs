//! Differences when Sill runs as a Microsoft Store (MSIX) package.
//!
//! A packaged app's registry and AppData writes are redirected into the
//! package, so two things work differently there:
//! - "Start with Windows" uses the package's StartupTask (declared in
//!   packaging/msix/AppxManifest.xml) instead of the HKCU Run key.
//! - Plugins live in the package's LocalState folder, a real folder that
//!   File Explorer can open, instead of %APPDATA%\Sill\plugins.
//!
//! Outside a package every function here falls back or does nothing.

use std::path::PathBuf;
use std::sync::OnceLock;

use windows::core::HSTRING;
use windows::ApplicationModel::Activation::ActivationKind;
use windows::ApplicationModel::{AppInstance, StartupTask, StartupTaskState};
use windows::Storage::ApplicationData;
use windows::Win32::Foundation::APPMODEL_ERROR_NO_PACKAGE;
use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;

/// Must match the TaskId in AppxManifest.xml.
const STARTUP_TASK: &str = "SillStartup";

pub fn is_packaged() -> bool {
    static PACKAGED: OnceLock<bool> = OnceLock::new();
    *PACKAGED.get_or_init(|| {
        let mut len = 0u32;
        unsafe { GetCurrentPackageFullName(&mut len, None) != APPMODEL_ERROR_NO_PACKAGE }
    })
}

/// The package's own data folder (LocalState), if packaged.
pub fn local_folder() -> Option<PathBuf> {
    if !is_packaged() {
        return None;
    }
    let path = ApplicationData::Current().ok()?.LocalFolder().ok()?.Path().ok()?;
    Some(PathBuf::from(path.to_string_lossy()))
}

fn startup_task() -> Option<StartupTask> {
    StartupTask::GetAsync(&HSTRING::from(STARTUP_TASK)).ok()?.join().ok()
}

pub fn startup_enabled() -> bool {
    startup_task()
        .and_then(|t| t.State().ok())
        .is_some_and(|s| s == StartupTaskState::Enabled || s == StartupTaskState::EnabledByPolicy)
}

/// Turns the startup task on or off. Windows may refuse to turn it on if the
/// user switched Sill off in Settings > Apps > Startup; then they must turn it
/// on there.
pub fn set_startup(on: bool) {
    if let Some(task) = startup_task() {
        if on {
            let _ = task.RequestEnableAsync().and_then(|op| op.join());
        } else {
            let _ = task.Disable();
        }
    }
}

/// True when Windows started the package at sign-in through the startup task.
pub fn launched_at_startup() -> bool {
    is_packaged()
        && AppInstance::GetActivatedEventArgs()
            .ok()
            .and_then(|args| args.Kind().ok())
            == Some(ActivationKind::StartupTask)
}
