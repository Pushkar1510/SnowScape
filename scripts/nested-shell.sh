#!/usr/bin/env bash
# Launch a nested GNOME Shell 46 Wayland session in a window, for safe runtime testing.
# Does not affect the running session. Close the window to stop it.
# Note: dconf is shared with your main session; disable the extension inside the
# nested shell before closing it (gnome-extensions disable snowscape@pushkar.github).
set -euo pipefail
export MUTTER_DEBUG_DUMMY_MODE_SPECS="${MUTTER_DEBUG_DUMMY_MODE_SPECS:-1366x768}"
exec dbus-run-session -- gnome-shell --nested --wayland
