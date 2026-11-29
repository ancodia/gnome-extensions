# File Window Manager

A GNOME Shell extension (GNOME 45–50) that keeps file manager windows under control.

- The panel indicator shows how many file manager windows are open (and how many are kept).
- The menu lists each window with a **keep open** switch, a jump button and a close button.
- **Close all except kept** closes every window not marked keep-open.
- Optional **auto-close**:
  - a max-window limit: when more non-kept windows are open, the oldest close first;
  - an idle timeout: non-kept windows not focused for N minutes are closed.
- Kept windows are never closed by the extension.
- A keyboard shortcut (default `<Super><Alt>k`) toggles keep-open on the focused file manager window.

## Install

From the repo root:

```sh
./install.sh file-window-manager@local
```

Then log out and back in (on Wayland, new extensions load only at login) and run:

```sh
gnome-extensions enable file-window-manager@local
```

## Settings

Open from the indicator menu (**Settings…**) or `gnome-extensions prefs file-window-manager@local`.

| Key | Default | Meaning |
|---|---|---|
| `auto-close` | `false` | Master switch for automatic closing |
| `max-windows` | `3` | Max non-kept windows; oldest closed beyond this (0 = no limit) |
| `idle-minutes` | `0` | Close non-kept windows unfocused this long (0 = off) |
| `file-manager-classes` | Nautilus, Nemo, Thunar, PCManFM, Dolphin, Caja | Window classes / app IDs treated as file managers |
| `toggle-keep-shortcut` | `<Super><Alt>k` | Shortcut toggling keep-open (empty = disabled) |

To find a window's class, press Alt+F2, run `lg`, and open the Windows tab.

## How it works

- `extension.js` tracks every window, classifying it as a file manager by class, instance, GTK application id or desktop app id. Dialogs, transient and skip-taskbar windows are ignored.
- Closing sends a normal close request, so apps can still show a confirmation. A request the app ignores expires after 5 seconds, after which the window can be retried by auto-close or "Close all".
- The idle check runs every 30 seconds.
- `prefs.js` is the Adwaita preferences window; `schemas/` holds the GSettings schema.

## Development

Edit the files, run `./install.sh` from the repo root, then restart the session (Wayland) or press Alt+F2 → `r` (X11). Watch for errors with:

```sh
journalctl -f -o cat /usr/bin/gnome-shell
```
