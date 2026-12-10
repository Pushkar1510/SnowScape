#!/usr/bin/env bash
# Launch a nested GNOME Shell 46 Wayland session in a window, with SnowScape enabled
# ONLY inside it. Close the window (or Ctrl+C here) to stop it.
#
# Isolation: the nested shell gets its own D-Bus session bus (dbus-run-session) and its
# own dconf database (XDG_CONFIG_HOME points at a throwaway directory), so nothing here
# changes your real session's settings or enabled extensions.
#
# Usage: ./scripts/nested-shell.sh            # run
#        SNOWSCAPE_DEBUG=1 ./scripts/nested-shell.sh   # also print debug + frame stats
#        SNOWSCAPE_SIZE=1920x1080 ./scripts/nested-shell.sh
#        SNOWSCAPE_INTENSITY=1.0 ./scripts/nested-shell.sh   # heavy snow (faster banks)
#        SNOWSCAPE_MONITORS=2 ./scripts/nested-shell.sh      # two virtual monitors
#        SNOWSCAPE_SCALE=1.25 ./scripts/nested-shell.sh      # fractional scaling
set -euo pipefail

UUID=snowscape@pushkar1510.github.io
EXT_DIR="$HOME/.local/share/gnome-shell/extensions/$UUID"
[ -d "$EXT_DIR" ] || { echo "Not installed. Run ./scripts/install-dev.sh first." >&2; exit 1; }

export XDG_CONFIG_HOME="${XDG_RUNTIME_DIR:-/tmp}/snowscape-nested-config"
mkdir -p "$XDG_CONFIG_HOME"
export MUTTER_DEBUG_DUMMY_MODE_SPECS="${SNOWSCAPE_SIZE:-1366x768}"
export MUTTER_DEBUG_NUM_DUMMY_MONITORS="${SNOWSCAPE_MONITORS:-1}"
[ -n "${SNOWSCAPE_SCALE:-}" ] && export MUTTER_DEBUG_DUMMY_MONITOR_SCALES="$SNOWSCAPE_SCALE"
export SNOWSCAPE_UUID="$UUID" SNOWSCAPE_SCHEMAS="$EXT_DIR/schemas" SNOWSCAPE_INTENSITY="${SNOWSCAPE_INTENSITY:-0.5}"
if [ "${SNOWSCAPE_DEBUG:-0}" = 1 ]; then
    export G_MESSAGES_DEBUG="GNOME Shell"
fi

echo "Isolated nested config: $XDG_CONFIG_HOME"
exec dbus-run-session -- bash -c '
    set -e
    gsettings set org.gnome.shell enabled-extensions "[\"$SNOWSCAPE_UUID\"]"
    gsettings set org.gnome.shell disabled-extensions "[\"ding@rastersoft.com\"]"
    # Test helper (isolated config only): Super+F11 toggles fullscreen for any window.
    gsettings set org.gnome.desktop.wm.keybindings toggle-fullscreen "[\"<Super>F11\"]"
    GSETTINGS_SCHEMA_DIR="$SNOWSCAPE_SCHEMAS" gsettings set \
        org.gnome.shell.extensions.snowscape debug-logging "$([ "${SNOWSCAPE_DEBUG:-0}" = 1 ] && echo true || echo false)"
    GSETTINGS_SCHEMA_DIR="$SNOWSCAPE_SCHEMAS" gsettings set \
        org.gnome.shell.extensions.snowscape snow-intensity "$SNOWSCAPE_INTENSITY"
    # Apps started via D-Bus activation (Preferences, Settings, ...) get the environment of
    # this private bus, which still points at the host display. Point it at the nested
    # display instead; this updates only the private bus created by dbus-run-session.
    dbus-update-activation-environment WAYLAND_DISPLAY=snowscape-nested
    exec gnome-shell --nested --wayland --wayland-display snowscape-nested
'
