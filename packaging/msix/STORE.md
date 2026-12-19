# Putting Sill on the Microsoft Store

The Store package is an MSIX built by `build-msix.ps1` in this folder. The Store signs it,
so people who install from the Store get no SmartScreen warning.

What runs differently inside the package (see `src-tauri/src/package.rs`):

- **Start with Windows** uses the package's startup task. It is off until the user turns it on
  in Sill, as Store policy requires. If they switch Sill off in *Settings > Apps > Startup*,
  only they can switch it back on there.
- **Plugins** live in the package's own data folder. *Open folder* in Sill's Plugins tab
  opens it.
- Settings are kept in the package and removed when Sill is uninstalled.

## Current listing

| | |
| --- | --- |
| Store name | **Sill Touchpad** ("Sill" was taken) |
| Store ID | `9N3Z40S87WP4`, <https://apps.microsoft.com/detail/9N3Z40S87WP4> |
| Package identity name | `Threelines.SillTouchpad` |
| Publisher | `CN=AA2DF930-22D2-4F55-A36B-1319E4AF8496` |
| Publisher display name | `Threelines` |
| First submission | v0.2.2.0, sent for certification on 2026-12-19 |

Sections 1 and 2 are already done. For a new version, start at section 3.

## 1. Partner Center account (once)

1. Go to <https://storedeveloper.microsoft.com> and sign up as an **individual** developer
   with your Microsoft account. It is free for individuals. A **company** account costs money
   and needs business verification; you only need it if you want the Store to show the
   company itself as the publisher.
2. Microsoft's developer agreement requires you to be of legal age where you live. If you
   aren't, a parent or guardian has to register and accept it.
3. Microsoft verifies your identity. This can take from minutes to a few days.

## 2. Reserve the name

In Partner Center: **Apps and games > New product > MSIX or PWA app**, and reserve the name.
(Done: **Sill Touchpad**. The name must match `-DisplayName`, which defaults to it.)

Then open **Product management > Product identity** and copy these three values:

| Partner Center              | build-msix.ps1 parameter |
| --------------------------- | ------------------------ |
| Package/Identity/Name       | `-IdentityName`          |
| Package/Identity/Publisher  | `-Publisher`             |
| Package/Properties/PublisherDisplayName | `-PublisherDisplayName` |

## 3. Build the package

Needs Rust and the Windows 10/11 SDK (`makeappx.exe`, `makepri.exe`).

```powershell
cd packaging\msix
.\build-msix.ps1 -IdentityName "Threelines.SillTouchpad" -Publisher "CN=AA2DF930-22D2-4F55-A36B-1319E4AF8496" -PublisherDisplayName "Threelines"
```

It writes `dist\Sill-<version>.msix`. The Store version is the app version plus `.0`
(0.2.1 becomes 0.2.1.0). Each upload needs a higher version than the last.

**Optional: try it on your own PC first.** Build with `-TestSign`, then follow the two lines
it prints (trust the test certificate once from an admin PowerShell, then double-click the
`.msix`). Uninstall it afterwards from *Settings > Apps*. Never upload a test-signed package.

## 4. Fill in the submission

**Pricing and availability:** Free. All markets.

**Properties**
- Category: *Utilities + tools*, secondary *Productivity*
- Personal information: Partner Center only accepts **Yes** for full-trust apps (with No it
  hides the privacy URL box and keeps the section incomplete). The privacy page states that
  Sill collects nothing.
- Privacy policy URL: `https://sill.s3dlab.com/privacy/`
- Website: `https://sill.s3dlab.com/`
- Support contact: `https://github.com/Threel1ne/Sill/issues`
- System requirements: Touch screen, no. Mention a **Precision Touchpad** in the description.

**Age ratings:** answer the questionnaire. Sill has no user content, chat, purchases or
location, so it should come out as suitable for everyone.

**Packages:** upload `dist\Sill-<version>.msix`.

**Store listing (English)**

- *Description*

  > Sill turns the edges of your laptop's touchpad into controls.
  >
  > Slide along the right edge to change the volume and along the left edge for screen
  > brightness. Swipe along the bottom edge for the next or previous song, and double-tap a
  > corner to mute, play or pause, lock your PC, open Task view and more. A small overlay
  > shows the level while you slide.
  >
  > Two-finger scrolling, taps and clicks keep working as usual: Sill only reacts to single
  > fingers that start right at an edge.
  >
  > Make it yours: choose what each edge and corner does, how wide the edge zones are and how
  > fast the sliders move. Plugins (small JSON files) add new actions such as browser zoom,
  > clipboard history, snapping windows or opening your favourite apps and folders.
  >
  > Free and open source (MIT). No account, no ads, no tracking, no network connections.
  >
  > Needs a Windows Precision Touchpad (most laptops from the last several years).

- *What's new in this version:* leave blank on the first submission; describe changes in later ones.
- *Product features* (one per line):
  - Slide the right edge for volume, the left edge for brightness
  - Swipe the bottom edge for next and previous track
  - Double-tap corners for mute, play/pause, lock, Task view and more
  - Scrolling, taps and clicks keep working normally
  - Adjustable edge size, speed and overlay
  - Plugins add your own actions
  - Free, open source, no tracking
- *Short description:* Turn your touchpad's edges into volume and brightness sliders.
- *Keywords* (max 7): touchpad, trackpad, volume control, brightness, edge gestures, media controls, laptop
- *Developed by:* S3DLAB INNOVATION. *Copyright:* Copyright (c) 2026 S3DLAB INNOVATION. MIT License.
- *Screenshots:* 1366×768 or larger. The listing uses `promo/sill-settings-window.png` plus the
  six 1920×1080 shots in `promo/store/` (both folders sit next to this repo): volume overlay,
  corner actions, Feel, Look, Plugins and System.
- *Store logos:* optional; the package icons are used if you skip them.

**Submission options > Restricted capabilities.** Sill declares `runFullTrust`. If asked why:

> Sill is a desktop utility built with Rust (Tauri) and packaged as a full-trust Win32 app. It
> needs runFullTrust because its core features use standard Win32 APIs that are not available
> to sandboxed apps:
>
> - Raw Input (RegisterRawInputDevices with RIDEV_INPUTSINK) to read finger positions from the
>   Windows Precision Touchpad while other apps are in focus.
> - Core Audio (IAudioEndpointVolume) to change the system volume and mute.
> - WMI (WmiMonitorBrightnessMethods) and DDC/CI (SetMonitorBrightness) to change screen
>   brightness on laptop panels and external monitors.
> - SendInput to send media keys and shortcuts such as Task view.
> - A tray icon and a small always-on-top overlay window that shows the current level.
>
> Sill does not collect or transmit any data and makes no network connections; its settings
> stay on the PC. Source code: https://github.com/Threel1ne/Sill

**Notes for certification** (Partner Center: *Supplemental info > Additional Testing Information*):

> No account or sign-in is needed. Sill opens its settings window on first launch and keeps
> running in the system tray (bottom-right, near the clock); click the tray icon to reopen
> settings.
>
> The gestures need a Windows Precision Touchpad (most laptops). To test: slide one finger up
> and down along the right edge of the touchpad to change the volume, along the left edge for
> brightness, and swipe along the bottom edge for next/previous track. Normal two-finger
> scrolling and taps keep working.
>
> On a PC without a touchpad, the settings window still opens and shows a "No touchpad found"
> message; all settings can still be changed, and Sill starts working as soon as a touchpad is
> connected.
>
> The "Start with Windows" option uses the package's StartupTask (TaskId SillStartup).

## 5. After it's live

- Add the Store link and badge to the website and README.
- For every new version: bump the version in `src-tauri/tauri.conf.json` and
  `src-tauri/Cargo.toml`, build the GitHub exe and the `.msix`, then create a new Store
  submission with the new package. Also update winget (`S3DLAB.Sill`).
