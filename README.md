<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="96" alt="Sill icon: a low sun resting on a windowsill">

# Sill

**Your touchpad's edges, turned into controls.**<br>
Slide the right edge for volume, the left for brightness, swipe the bottom for the next song.
For Windows 10 and 11 laptops with a Precision Touchpad.

[**Download for Windows**](https://github.com/Threel1ne/sill/releases/latest) ·
[Website](https://sill.s3dlab.com/) ·
[Plugins](plugins#readme) ·
[Support Sill](#support-sill)

<a href="https://apps.microsoft.com/detail/9N3Z40S87WP4?mode=direct"><img src="https://get.microsoft.com/images/en-us%20dark.svg" width="200" alt="Get it from Microsoft"></a>

[![License: MIT](https://img.shields.io/badge/license-MIT-ff6a2b)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/Threel1ne/sill?color=ffb057)](https://github.com/Threel1ne/sill/releases/latest)
[![Stars](https://img.shields.io/github/stars/Threel1ne/sill?style=flat&color=ffe0b8)](https://github.com/Threel1ne/sill/stargazers)

</div>

## What it does

| Where | Gesture | Default |
|---|---|---|
| Right edge | slide up / down | Volume |
| Left edge | slide up / down | Brightness |
| Bottom edge | swipe left / right | Previous / next track |
| Top edge | swipe left / right | Off (Desktops or Tabs) |
| Corners | double-tap | Off (Mute, Play/Pause, Lock, Task view, Snip…) |

- **Fine control:** hold **Shift** while sliding for 1% steps (or turn on *Precise sliding*).
- **Pointer hold:** the cursor stays still while you slide.
- **Live trackpad:** the settings window shows your fingers in real time.
- **Overlay:** a custom HUD pill for volume, brightness and actions, in five accent colours.
- **Plugins:** add your own actions, like browser zoom, clipboard history or opening an app. [See below](#plugins).
- Two-finger scrolling, taps and clicks near the edges keep working.
- Runs in the tray, starts with Windows if you want, and never touches the network.

## Install

**From the Microsoft Store:** get [Sill Touchpad](https://apps.microsoft.com/detail/9N3Z40S87WP4) and it installs and updates like any Store app, with no SmartScreen warning.

**Or download it yourself:**

1. Download `Sill.exe` from the [latest release](https://github.com/Threel1ne/sill/releases/latest).
2. Run it. Windows SmartScreen may warn you because the app isn't signed yet: choose **More info → Run anyway**.
3. Sill opens its settings window and lives in the tray. Turn on **Start with Windows** in the System tab if you like.

## Plugins

A plugin is a folder with one `plugin.json` file. It can press shortcuts and open apps, folders and links, and its actions show up next to the built-in ones when you choose what an edge or corner does. No coding needed.

```json
{
  "id": "zoomer",
  "name": "Zoomer",
  "actions": [
    { "id": "zoom", "name": "Zoom", "icon": "zoom", "every": 3,
      "up": { "keys": "ctrl+=" }, "down": { "keys": "ctrl+-" } }
  ]
}
```

Sill comes with three plugins: **Browser**, **Windows tools** and **Quick links**. Read the [plugin guide](plugins#readme) to make your own, and share it in [`plugins/community`](plugins/community).

## Support Sill

Sill is free and open source, and always will be. If it saves you a reach for the keyboard:

- ⭐ **Star this repo.** It helps other people find Sill.
- 💛 **[Leave a tip](https://ko-fi.com/thx33lines).** Tips on Ko-fi pay for the time that goes into new features.
- 🧩 **Make a plugin** and share it.
- 🐛 **[Report a bug](https://github.com/Threel1ne/sill/issues)**, especially if your touchpad doesn't work. Say which laptop you have.

## Build

Needs Rust (MSVC toolchain). WebView2 ships with Windows 11.

```powershell
cd src-tauri
cargo build --release
```

The app is `target\release\sill.exe`. Run `cargo test` for the gesture engine and plugin tests.

If the project lives in a very long folder path, set `CARGO_TARGET_DIR` to a short folder
(for example `C:\build\sill`) to stay under Windows' 260-character path limit.

To make an installer: `cargo install tauri-cli --version "^2"` then `cargo tauri build`.

To make the Microsoft Store package (`.msix`), see [packaging/msix/STORE.md](packaging/msix/STORE.md).

## How it works

| File | Job |
|---|---|
| `src-tauri/src/touchpad.rs` | Raw Input (`RIDEV_INPUTSINK`) + HID parsing of touchpad contacts; low-level mouse hook for pointer hold |
| `src-tauri/src/engine.rs` | Gesture state machine: edge slides, swipes, corner double-taps (unit tested) |
| `src-tauri/src/system.rs` | Core Audio volume, `SendInput` keys, lock, autostart, single instance |
| `src-tauri/src/brightness.rs` | WMI brightness for laptop panels, DDC/CI fallback for monitors, on its own thread |
| `src-tauri/src/hud.rs` | Click-through, never-focused overlay window |
| `src-tauri/src/plugins.rs` | Loads `plugin.json` files and runs their shortcuts and launches |
| `src-tauri/src/package.rs` | What changes when Sill runs as a Microsoft Store package (startup task, plugins folder) |
| `packaging/msix/` | The Store package: manifest, icons, `build-msix.ps1` and the submission guide |
| `ui/` | Settings window (`index.html`) and HUD (`hud.html`) |
| `plugins/` | Bundled plugins and the plugin guide |
| `website/` | The Sill website |

Settings live in `%APPDATA%\Sill\config.json`, plugins in `%APPDATA%\Sill\plugins`.

## Known limits

- Keyboard backlight has no standard Windows API, so it isn't included.
- The first tap of a corner double-tap is also a normal click.
- Brightness needs a laptop panel or a DDC/CI-capable monitor.

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Committers and reviewers: [Threel1ne](https://github.com/Threel1ne)
- Approvers: [Threel1ne](https://github.com/Threel1ne)

`Sill.exe` is built from this repository by [GitHub Actions](.github/workflows/release.yml), and each release is approved by hand before it is signed. Privacy: this program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it ([privacy policy](https://sill.s3dlab.com/privacy/)). Full policy: [sill.s3dlab.com/code-signing](https://sill.s3dlab.com/code-signing/).

## Contributing

Pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Copyright (c) 2026 S3DLAB INNOVATION.
