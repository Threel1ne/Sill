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

## 1. Partner Center account (once)

1. Go to <https://storedeveloper.microsoft.com> and sign up as an **individual** developer
   with your Microsoft account. It is free for individuals. A **company** account costs money
   and needs business verification; you only need it if you want the Store to show the
   company itself as the publisher.
2. Microsoft's developer agreement requires you to be of legal age where you live. If you
   aren't, a parent or guardian has to register and accept it.
3. Microsoft verifies your identity. This can take from minutes to a few days.

## 2. Reserve the name

In Partner Center: **Apps and games > New product > MSIX or PWA app**, and reserve **Sill**.
If it is taken, try **Sill: Touchpad Edges** or **Sill Touchpad**.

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
.\build-msix.ps1 -IdentityName "<Name>" -Publisher "<Publisher>" -PublisherDisplayName "<PublisherDisplayName>"
```

It writes `dist\Sill-<version>.msix`. The Store version is the app version plus `.0`
(0.2.1 becomes 0.2.1.0). Each upload needs a higher version than the last.

**Optional: try it on your own PC first.** Build with `-TestSign`, then follow the two lines
it prints (trust the test certificate once from an admin PowerShell, then double-click the
`.msix`). Uninstall it afterwards from *Settings > Apps*. Never upload a test-signed package.

## 4. Fill in the submission

**Pricing and availability:** Free. All markets.

**Properties**
- Category: *Utilities + tools* (subcategory if offered: *Other*)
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

- *What's new in this version:* First Store release.
- *Product features* (one per line):
  - Slide the right edge for volume, the left edge for brightness
  - Swipe the bottom edge for next and previous track
  - Double-tap corners for mute, play/pause, lock, Task view and more
  - Scrolling, taps and clicks keep working normally
  - Adjustable edge size, speed and overlay
  - Plugins add your own actions
  - Free, open source, no tracking
- *Short description:* Turn your touchpad's edges into volume and brightness sliders.
- *Search terms* (max 7): touchpad, trackpad, volume, brightness, gestures, media keys, laptop
- *Screenshots:* at least one, 1366×768 or larger. `promo/sill-settings-window.png`
  (1920×1280) works. Add a screenshot of the volume overlay over your desktop if you can.
- *Store logos:* optional; the package icons are used if you skip them.

**Submission options > Restricted capabilities.** Sill declares `runFullTrust`. If asked why:

> Sill is a desktop (Win32) app packaged with MSIX. It needs full trust to read the Precision
> Touchpad through the Raw Input API, to watch mouse clicks near the touchpad edges, and to set
> the system volume and display brightness. It makes no network connections and collects no
> data.

**Notes for certification:**

> Sill runs in the system tray (bottom-right, near the clock) and opens its settings window on
> launch. Its gestures need a Precision Touchpad: slide one finger up and down along the right
> edge of the touchpad to change the volume. Without a touchpad the settings window still works
> and shows the live touchpad preview.

## 5. After it's live

- Add the Store link and badge to the website and README.
- For every new version: bump the version in `src-tauri/tauri.conf.json` and
  `src-tauri/Cargo.toml`, build the GitHub exe and the `.msix`, then create a new Store
  submission with the new package. Also update winget (`S3DLAB.Sill`).
