# SnowScape — Release Guide

## Building

```bash
./scripts/package.sh   # validates, runs tests, builds dist/<uuid>.shell-extension.zip
```

The zip contains only runtime files: `extension.js`, `prefs.js`, `metadata.json`,
`stylesheet.css`, `src/`, `assets/`, `schemas/` (with compiled schemas from
`gnome-extensions pack`) and `LICENSE`. The script fails if docs, tests or scripts slip in.

## extensions.gnome.org review checklist (v1.0.0)

Checked against the EGO review guidelines as of GNOME 46. Static checks only, unless noted.

| Guideline | Status |
|-----------|--------|
| Nothing created or connected before `enable()`; module scope holds only classes and plain constants | ✅ (only `GObject.registerClass` and a plain `Set` of enum values) |
| Everything created in `enable()` is destroyed or disconnected in `disable()` | ✅ central Disposer, reverse order; verified repeatedly in the nested shell |
| No main-loop sources left running (`GLib.timeout_add`/`idle_add`) | ✅ none used; animation uses a `Clutter.Timeline` stopped in `disable()` |
| No legacy `imports.*`, ES modules only | ✅ |
| `prefs.js` imports no Shell/St/Clutter/Meta | ✅ (unit-tested) |
| No `eval`, remote code, spawning processes or network access | ✅ |
| Logging kept minimal | ✅ debug output only behind the `debug-logging` setting; one warning if UPower is unavailable |
| GSettings schema id `org.gnome.shell.extensions.*` with a matching path | ✅ |
| `metadata.json`: uuid, name, description, `shell-version`, `url`, `settings-schema` | ✅ |
| UUID uses a namespace the author controls | ✅ `snowscape@pushkar1510.github.io` (GitHub user Pushkar1510) |
| No `session-modes` (extension disabled on the lock screen) | ✅ |
| Input never intercepted | ✅ all actors `reactive: false`; no input regions or struts |
| License compatible with GNOME Shell (GPL-2.0-or-later) | ✅ `LICENSE`, SPDX headers |
| No unnecessary files in the zip | ✅ enforced by `package.sh` |

## Release steps

1. Update `version-name` in `metadata.json` and the `CHANGELOG.md` heading.
2. `./scripts/package.sh`
3. Install the zip in the nested shell (`gnome-extensions install --force dist/…zip`, then
   `./scripts/nested-shell.sh`) and run the manual checklist in `docs/TESTING.md` §4.
4. Commit, tag `vX.Y.Z`, push the tag (personal account only, see `docs/GITHUB_SETUP.md`).
5. Optional: upload the zip at https://extensions.gnome.org/upload/ (the owner does this;
   extensions.gnome.org sets its own integer version).

## Known limitations at 1.0.0

- GNOME Shell 46 only (`shell-version: ["46"]`); other versions untested.
- Real-session CPU/memory figures not yet measured (nested-shell figures in PERFORMANCE.md).
- Window corner radius assumed to be 10 px; apps with square or larger corners look
  slightly different.
- Snow on monitors is reset when monitors are added or removed.
