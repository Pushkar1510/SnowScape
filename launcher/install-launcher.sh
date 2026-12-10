#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Install (or with --uninstall, remove) the SnowScape app launcher for the current user.
# No sudo; writes only under ~/.local/share. Does not enable the extension.
set -euo pipefail
cd "$(dirname "$0")"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
ID='io.github.pushkar1510.SnowScape'
BINDIR="$DATA/snowscape"
APPS="$DATA/applications"
ICONS="$DATA/icons/hicolor/scalable/apps"

if [[ "${1:-}" == '--uninstall' ]]; then
    rm -f "$APPS/$ID.desktop" "$ICONS/$ID.svg" "$BINDIR/snowscape-toggle"
    rmdir "$BINDIR" 2>/dev/null || true
    echo 'SnowScape launcher removed.'
    exit 0
fi

mkdir -p "$BINDIR" "$APPS" "$ICONS"
install -m 755 snowscape-toggle "$BINDIR/snowscape-toggle"
install -m 644 snowscape.svg "$ICONS/$ID.svg"
sed "s|@BINDIR@|$BINDIR|g" "$ID.desktop" > "$APPS/$ID.desktop"
chmod 644 "$APPS/$ID.desktop"
update-desktop-database -q "$APPS" 2>/dev/null || true
gtk-update-icon-cache -q -t "$DATA/icons/hicolor" 2>/dev/null || true
echo "SnowScape launcher installed. Find 'SnowScape' in the app grid (you can pin it to the dock)."
