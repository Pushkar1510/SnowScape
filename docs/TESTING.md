# SnowScape — Testing

Always distinguish **static validation**, **automated unit tests** and **runtime
tests**. Never report a runtime test as passed unless it was actually run.

## 1. Static validation — `scripts/validate.sh`

- `metadata.json` parses and has the required fields: uuid, name, description,
  shell-version contains "46", settings-schema.
- `glib-compile-schemas --strict --dry-run schemas/` succeeds.
- `node --check` parses every `.js` file as an ES module.
- `src/core/` and `src/utils/` contain no `gi://` or `resource://` imports
  (an architecture rule).

## 2. Automated tests — `node --test`

- Node.js 22 built-in `node:test` and `node:assert`. No npm dependencies.
- They cover only pure modules (`src/core`, `src/utils`) plus metadata/schema sanity checks.
- Planned suites: particle pool invariants, deterministic stepping with a seeded RNG,
  heightmap deposit/relax mass conservation, resampling conservation, release budget
  bounding, occlusion segment subtraction.

Run all checks: `./scripts/validate.sh && node --test`

## 3. Runtime testing — nested GNOME Shell (preferred)

GNOME Shell 46 supports a nested Wayland compositor that runs inside your session.
It does not touch the real session:

```bash
./scripts/install-dev.sh                 # installs into ~/.local/share/gnome-shell/extensions (does NOT enable)
./scripts/nested-shell.sh                # nested shell with SnowScape enabled ONLY inside it
SNOWSCAPE_DEBUG=1 ./scripts/nested-shell.sh 2>&1 | grep -i snowscape   # with debug + frame stats
```

How isolation works:
- `dbus-run-session` gives the nested shell its own session bus.
- `XDG_CONFIG_HOME` points at a throwaway dconf database
  (`$XDG_RUNTIME_DIR/snowscape-nested-config`), so `enabled-extensions` and SnowScape settings
  set for the nested shell never touch the real session.
- **Never run `gnome-extensions enable` from a normal terminal.** It talks to the real
  session's Shell and dconf.
- Change settings live from a terminal **opened inside the nested shell** (it inherits the
  isolated config):
  `GSETTINGS_SCHEMA_DIR=~/.local/share/gnome-shell/extensions/snowscape@pushkar1510.github.io/schemas gsettings set org.gnome.shell.extensions.snowscape snow-intensity 1.0`
- A newly installed extension is only discovered by a Shell started after the install.
  Re-run `install-dev.sh`, then restart the nested shell after code changes.
- **Do not use GNOME Settings inside the nested shell.** Power mode, Wi-Fi, Bluetooth and similar
  controls act on the real machine through system services (the power profile was changed
  this way once). Also avoid mounting drives from the nested dock.
- The script points D-Bus-activated apps at the nested display (`snowscape-nested`) and
  binds Super+F11 to toggle fullscreen. Both changes are in the nested session only.
- Ubuntu's desktop-icons extension (DING) crash-loops when nested, so the script disables it
  inside the nested config.

## 4. Manual test checklist (grows each phase)

- [ ] Extension enables without errors in the nested shell log
- [ ] Extension disables without errors; no actors remain (Looking Glass → Actors)
- [ ] Enable/disable 20× → no warnings, no RSS growth
- [ ] Clicks, typing, dragging and drag-and-drop work normally over the snow layer (Phase 1+)
- [ ] Snow appears over windows but under the top panel and popup menus (Phase 1)
- [ ] Opening the overview hides snow; closing it resumes (Phase 1)
- [ ] No trails or smearing (the DrawingArea is cleared every frame) (Phase 1)
- [ ] `gsettings set org.gnome.shell.extensions.snowscape snow-intensity 1.0` (and
      `wind-strength -1`, `fall-speed 2`, `max-fps 30`) apply live (Phase 1). Inside the nested shell use
      `GSETTINGS_SCHEMA_DIR=~/.local/share/gnome-shell/extensions/snowscape@pushkar1510.github.io/schemas`
- [ ] Snow piles up at the bottom as a smooth bank with a soft top highlight (Phase 2). Speed it up with
      `snow-intensity 1.0`
- [ ] The bank stops growing at `max-snow-depth`; lowering it trims the bank live (Phase 2)
- [ ] `floor-accumulation false` removes the bank and flakes fall off-screen (Phase 2)
- [ ] Bank sits on top of a bottom dock if the dock is moved to the bottom (Phase 2)
- [ ] Snow settles on the top edge of a Files window and moves with it (Phase 3)
- [ ] Overlap two windows: no snow on the part of the lower window's edge that is covered (Phase 3)
- [ ] Minimize, close, or switch workspace: that window's snow disappears with it, no errors (Phase 3)
- [ ] Maximized or fullscreen windows get no snow (Phase 3)
- [ ] Debug line reports `windows N tracked / M with snow`; N drops when windows close (no leak) (Phase 3)
- [ ] Super+F11 (nested script binds it) fullscreen hides and pauses snow on that monitor; leaving fullscreen restores it (Phase 6)
- [ ] Battery saver "Always on" → debug line shows ~30 fps and `(battery saver)` (Phase 6)
- [ ] `SNOWSCAPE_MONITORS=2` and `SNOWSCAPE_SCALE=1.25` render correctly (Phase 6)
- [ ] Debug timing: `... debug-logging true`, then wait 60 s for a `frames:` log line (Phase 1)

## 5. Recovery

If the Shell misbehaves after enabling in the main session:

1. `gnome-extensions disable snowscape@pushkar1510.github.io` (from any terminal, or a TTY via
   Ctrl+Alt+F3 then log in).
2. Or `gsettings set org.gnome.shell disable-user-extensions true` (re-enable later
   with `false`).
3. Remove it: `gnome-extensions uninstall snowscape@pushkar1510.github.io`, or delete
   `~/.local/share/gnome-shell/extensions/snowscape@pushkar1510.github.io`.
4. Logs: `journalctl --user -b -o cat | grep -i snowscape`.
