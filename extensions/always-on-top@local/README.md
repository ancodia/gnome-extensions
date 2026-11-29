# Always on Top

A GNOME Shell extension (GNOME 45–51) that toggles always-on-top for any window.

- **Super+T** toggles always-on-top on the focused window (normal windows, dialogs, utility windows and so on).
- Windows that are on top show a blue badge next to the window controls. It follows the window's real state, so it also appears when on-top is set from the title-bar menu or by the app itself.
- If the window also has the file-window-manager pin, the two badges sit side by side.
- Disabling the extension removes the badges but doesn't change which windows are on top.

## Install

From the repo root:

```sh
./install.sh always-on-top@local
```

Then log out and back in (Wayland) and run `gnome-extensions enable always-on-top@local` if the installer didn't enable it.

## Settings

| Key | Default | Meaning |
|---|---|---|
| `toggle-shortcut` | `<Super>t` | Shortcut toggling always-on-top (empty = disabled) |

Open with `gnome-extensions prefs always-on-top@local`.
