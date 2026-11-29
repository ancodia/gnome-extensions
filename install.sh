#!/usr/bin/env bash
# Installs the extensions in this repo for the current user.
#
#   ./install.sh                      install every extension under extensions/
#   ./install.sh <uuid> [<uuid>...]   install only the named ones
#
# Each extension is copied to ~/.local/share/gnome-shell/extensions/<uuid>/,
# together with the helper modules from shared/ (imported as ./<name>.js).
set -euo pipefail
shopt -s nullglob

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST_BASE="$HOME/.local/share/gnome-shell/extensions"

if [[ $# -gt 0 ]]; then
    uuids=("$@")
else
    uuids=()
    for dir in "$ROOT"/extensions/*/; do
        uuids+=("$(basename "$dir")")
    done
fi

if [[ ${#uuids[@]} -eq 0 ]]; then
    echo "No extensions found in $ROOT/extensions" >&2
    exit 1
fi

for uuid in "${uuids[@]}"; do
    src="$ROOT/extensions/$uuid"
    if [[ ! -f "$src/metadata.json" ]]; then
        echo "error: $src/metadata.json not found" >&2
        exit 1
    fi

    dest="$DEST_BASE/$uuid"
    mkdir -p "$dest"
    cp "$src"/metadata.json "$dest"/
    for f in "$src"/*.js "$src"/stylesheet.css "$ROOT"/shared/*.js; do
        cp "$f" "$dest"/
    done

    schemas=("$src"/schemas/*.gschema.xml)
    if [[ ${#schemas[@]} -gt 0 ]]; then
        mkdir -p "$dest/schemas"
        cp "${schemas[@]}" "$dest/schemas/"
        glib-compile-schemas "$dest/schemas"
    fi

    echo "Installed $uuid -> $dest"

    # On Wayland a newly installed extension is unknown to the running shell
    # until the next login, so enabling can fail the first time. That's fine.
    gnome-extensions enable "$uuid" 2>/dev/null \
        || echo "  (not enabled yet: log out and back in, then run: gnome-extensions enable $uuid)"
done

echo
echo "Log out and back in so the shell picks up new or changed extensions (Wayland)."
