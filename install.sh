#!/usr/bin/env bash
# Installs the extension for the current user.
set -euo pipefail

UUID="file-window-manager@local"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="$HOME/.local/share/gnome-shell/extensions/$UUID"

mkdir -p "$DEST/schemas"
cp "$SRC"/metadata.json "$SRC"/extension.js "$SRC"/prefs.js "$SRC"/stylesheet.css "$DEST"/
cp "$SRC"/schemas/*.gschema.xml "$DEST/schemas/"
glib-compile-schemas "$DEST/schemas"

echo "Installed to $DEST"
echo
echo "Next:"
echo "  1. Log out and back in (GNOME on Wayland only loads new extensions at login)."
echo "  2. gnome-extensions enable $UUID"
