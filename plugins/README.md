# Sill plugins

A plugin adds new things your touchpad's edges and corners can do. You don't need to code: a plugin is one JSON file.

## Install a plugin

1. In Sill, open the **Plugins** tab and press **Open folder**. (It's `%APPDATA%\Sill\plugins`.)
2. Put the plugin's folder in there, with its `plugin.json` inside.
3. Press **Reload**.
4. Go to **Gestures**, pick an edge or corner, and choose the new action under **From plugins**.

> Plugins can press shortcuts and open programs. Only add plugins you trust, and read the `plugin.json` first. It's short.

## Make a plugin

Make a folder, say `my-plugin`, with a `plugin.json` in it:

```json
{
  "id": "my-plugin",
  "name": "My plugin",
  "version": "1.0.0",
  "author": "You",
  "description": "What it's for, in one line.",
  "actions": [
    {
      "id": "zoom",
      "name": "Zoom",
      "icon": "zoom",
      "every": 3,
      "up":   { "keys": "ctrl+=", "label": "Zoom in" },
      "down": { "keys": "ctrl+-", "label": "Zoom out" }
    },
    {
      "id": "history",
      "name": "Back & forward",
      "forward": { "keys": "alt+right", "label": "Forward" },
      "back":    { "keys": "alt+left",  "label": "Back" }
    },
    {
      "id": "downloads",
      "name": "Downloads",
      "icon": "explorer",
      "run": { "open": "%USERPROFILE%\\Downloads" }
    }
  ]
}
```

### Where an action can go

What you put in the action decides where it shows up:

| Put this in the action | It shows up on | It happens when you |
|---|---|---|
| `up` and/or `down` | left and right edges | slide up / down |
| `forward` and/or `back` | top and bottom edges | swipe right / left |
| `run` | the four corners | double-tap the corner |

An action can have more than one, for example `run` and `forward`/`back`.

### Steps

`up`, `down`, `forward`, `back` and `run` are each a **step**. A step can do either or both of these:

| Field | What it does | Example |
|---|---|---|
| `keys` | Presses a shortcut | `"ctrl+shift+t"` |
| `open` | Opens an app, file, folder or link, like double-clicking it | `"calc.exe"`, `"https://example.com"` |
| `args` | Command-line arguments for `open` | `"--new-window"` |
| `label` | What the overlay says (defaults to the action's `name`) | `"Zoom in"` |

In `open`:
- `%NAME%` is replaced with that environment variable, for example `%USERPROFILE%`.
- A path that starts with `./` is inside your plugin's folder. Use this to ship a script with your plugin, for example `"open": "./tidy-desktop.ps1"`.

### Key names

Join keys with `+`, for example `ctrl+alt+delete`. Names don't care about upper or lower case.

- **Modifiers:** `ctrl`, `shift`, `alt`, `win`
- **Letters and digits:** `a`–`z`, `0`–`9`
- **Function keys:** `f1`–`f24`
- **Moving around:** `up`, `down`, `left`, `right`, `home`, `end`, `pageup`, `pagedown`
- **Editing:** `tab`, `enter`, `esc`, `space`, `backspace`, `delete`, `insert`, `printscreen`
- **Symbols:** `=` (or `plus`), `-` (or `minus`), `,`, `.`, `/`, `;`, `[`, `]`, `\`, `'`, `` ` ``
- **Media:** `playpause`, `nexttrack`, `prevtrack`, `stop`, `volumeup`, `volumedown`, `volumemute`

### Other fields

| Field | Meaning |
|---|---|
| `id` | Short name with no spaces. It must not change, because the settings remember it. |
| `icon` | One of Sill's icons (see below). Defaults to a puzzle piece. |
| `description` | One line shown under the action's name. |
| `every` | For slides only: act once every this many steps. A full slide from bottom to top is about 24 steps, so `"every": 3` gives about 8 presses. Use it for things like zoom that would otherwise go too fast. |

**Icons:** `volume`, `mute`, `brightness`, `tracks`, `next`, `prev`, `playpause`, `desktops`, `tabs`, `desktop`, `taskview`, `snip`, `quick`, `notifications`, `explorer`, `search`, `lock`, `swap`, `zoom`, `plus`, `close`, `clipboard`, `emoji`, `mic`, `calc`, `settings`, `edit`, `star`, `heart`, `link`, `refresh`, `plugin`.

### If it doesn't show up

Press **Reload** in the Plugins tab. If `plugin.json` has a mistake, the plugin shows a red **Error** card that says what's wrong and on which line.

## Share your plugin

Open a pull request that adds your plugin's folder to [`plugins/community/`](community/), or post it in [Discussions](https://github.com/Threel1ne/sill/discussions). Good plugins may ship with Sill.

## Examples

The plugins that come with Sill are good starting points:

- [`browser`](browser/plugin.json): zoom, back and forward, and tab shortcuts
- [`windows-tools`](windows-tools/plugin.json): clipboard history, emoji, mic, window snapping
- [`quick-links`](quick-links/plugin.json): open folders, apps and websites
