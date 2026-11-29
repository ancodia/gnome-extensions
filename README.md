# gnome-extensions

My custom GNOME Shell extensions.

| Extension | What it does |
|---|---|
| [`file-window-manager@local`](extensions/file-window-manager@local/README.md) | Counts open file manager windows, closes them automatically or on demand, and lets you keep chosen ones open. |
| [`always-on-top@local`](extensions/always-on-top@local/README.md) | Super+T toggles always-on-top on the focused window; on-top windows get a badge. |

## Layout

```
install.sh        shared installer
shared/           helper modules copied into every installed extension
extensions/<uuid>/  one directory per extension (extension.js, metadata.json, schemas/, ...)
```

## Install

```sh
./install.sh                          # every extension
./install.sh file-window-manager@local   # only the named ones
```

The script copies each extension (plus the modules in `shared/`) to `~/.local/share/gnome-shell/extensions/<uuid>/`, compiles its GSettings schema and tries to enable it. On Wayland, log out and back in afterwards; new or changed extensions are only picked up at login.

## GNOME Shell upgrades

After a GNOME Shell upgrade an extension can show as disabled in Extensions Manager even though its toggle is on. `gnome-extensions info <uuid>` then reports `State: OUT OF DATE`. GNOME refuses to load an extension whose `metadata.json` doesn't list the running shell's major version in `shell-version`. This happened with the 50 to 51 upgrade.

Two fixes:

- **Turn off version validation** (used on this machine). One command, covers every extension and future upgrades:

  ```sh
  gsettings set org.gnome.shell disable-extension-version-validation true
  ```

  This is global, so it applies to all extensions, not just these. An extension that really is incompatible then shows as `ERROR` instead of being skipped silently.

- **Per extension**: add the new major version to `shell-version` in the extension's `metadata.json` and run `./install.sh` again.

Either way, log out and back in afterwards.

## Development

Edit the files, run `./install.sh`, then restart the session (Wayland) or press Alt+F2 → `r` (X11). Watch for errors with:

```sh
journalctl -f -o cat /usr/bin/gnome-shell
```
