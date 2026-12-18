# Contributing to Sill

Thanks for helping. Sill is small on purpose, so the best changes are focused ones.

## Ways to help

- **Plugins.** The easiest way to add a feature. Read the [plugin guide](plugins#readme) and add your plugin to `plugins/community/` in a pull request.
- **Touchpad reports.** If Sill doesn't see your touchpad, open an issue with your laptop model. Different touchpads report touches differently.
- **Code.** Bug fixes and improvements to the gesture engine, the overlay and the settings window.

## Building

You need Rust with the MSVC toolchain on Windows 10 or 11.

```powershell
cd src-tauri
cargo test
cargo build --release
```

The settings window is plain HTML, CSS and JavaScript in `ui/`. You can open `ui/index.html` in a browser to work on it: it uses a stand-in backend when it isn't running inside Sill.

## Pull requests

- Keep each pull request to one change.
- Run `cargo test` and `cargo clippy` before you push.
- New gesture behaviour needs a test in `src-tauri/src/engine.rs`.
- Sill never touches the network. Please keep it that way.

By contributing you agree that your work is released under the [MIT License](LICENSE).
