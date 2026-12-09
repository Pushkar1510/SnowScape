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
./scripts/nested-shell.sh                # dbus-run-session -- gnome-shell --nested --wayland
# inside the nested shell's terminal:
gnome-extensions enable snowscape@pushkar.github
journalctl -f -o cat /usr/bin/gnome-shell   # or watch the nested shell's stdout
```

Notes:
- A newly installed extension is only discovered by a Shell that starts **after** the
  install. The nested shell satisfies this, so the main session never needs a restart.
- `gnome-extensions enable` writes to the user's dconf, which is **shared** with the main
  session. Disable it again inside the nested shell before closing it, or run the nested shell
  with a separate dconf profile (see `scripts/nested-shell.sh`).
- Set the window size with `MUTTER_DEBUG_DUMMY_MODE_SPECS=1366x768`.

## 4. Manual test checklist (grows each phase)

- [ ] Extension enables without errors in the nested shell log
- [ ] Extension disables without errors; no actors remain (Looking Glass → Actors)
- [ ] Enable/disable 20× → no warnings, no RSS growth
- [ ] Clicks, typing, dragging and drag-and-drop work normally over the snow layer (Phase 1+)

## 5. Recovery

If the Shell misbehaves after enabling in the main session:

1. `gnome-extensions disable snowscape@pushkar.github` (from any terminal, or a TTY via
   Ctrl+Alt+F3 then log in).
2. Or `gsettings set org.gnome.shell disable-user-extensions true` (re-enable later
   with `false`).
3. Remove it: `gnome-extensions uninstall snowscape@pushkar.github`, or delete
   `~/.local/share/gnome-shell/extensions/snowscape@pushkar.github`.
4. Logs: `journalctl --user -b -o cat | grep -i snowscape`.
