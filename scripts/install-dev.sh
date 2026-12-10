#!/usr/bin/env bash
# Pack and install SnowScape into the user's extension directory. Does NOT enable it.
# A Shell started after this (e.g. scripts/nested-shell.sh) will discover it.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build
gnome-extensions pack --force --out-dir=build \
    --extra-source=src --extra-source=assets --schema=schemas/org.gnome.shell.extensions.snowscape.gschema.xml .
gnome-extensions install --force build/snowscape@pushkar1510.github.io.shell-extension.zip
echo "Installed (not enabled). Test in a nested shell: ./scripts/nested-shell.sh"
