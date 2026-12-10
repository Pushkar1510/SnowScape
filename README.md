# SnowScape

**Bring winter to your desktop.**

SnowScape is a physics-based snowfall extension for GNOME Shell. Snow drifts across your
screens, piles up along the bottom, settles on top of your application windows, rides along
when you move them, flies off when you shake them, and tumbles down when you minimize, close
or maximize a window. Your mouse, keyboard and apps keep working exactly as usual: the snow
never intercepts input.

## Features

- Natural snowfall with gravity, wind gusts and per-flake flutter, drawn on the GPU
- Snowbanks on the desktop floor and on the visible top edges of windows, with rounded
  shoulders that drape over window corners
- Interactive: snow moves with windows, sheds when shaken, falls when windows are minimized,
  closed or maximized, and re-settles on windows below or on the floor
- Overlapping windows hide the snow beneath them; each workspace keeps its own window snow
- Multi-monitor and fractional scaling support
- Top-bar menu: Snowfall on/off, Clear Snow, Preferences
- Preferences for intensity, fall speed, wind, snow depth, frame rate and more
- Battery saver (automatic on battery), pause on fullscreen, adaptive quality
- No network access, no data collection

## Requirements

- GNOME Shell 46 (e.g. Ubuntu 24.04)

## Install from a release zip

```bash
gnome-extensions install --force snowscape@pushkar1510.github.io.shell-extension.zip
```

Log out and back in (required on Wayland), then enable SnowScape:

```bash
gnome-extensions enable snowscape@pushkar1510.github.io
```

Open the settings from the snowflake menu in the top bar, or with
`gnome-extensions prefs snowscape@pushkar1510.github.io`.

## Desktop launcher (optional)

Want a one-click icon? Download `snowscape-launcher.tar.gz` from the release (or use the
`launcher/` folder of the source) and run:

```bash
tar -xzf snowscape-launcher.tar.gz && ./snowscape-launcher/install-launcher.sh
```

A **SnowScape** icon appears in the app grid; pin it to the dock. Click it to turn the
snowfall on, click again to turn it off. The first click enables the extension (log out and
back in once after installing the zip). Right-click → Preferences opens the settings.
Remove it with `./snowscape-launcher/install-launcher.sh --uninstall`.

## Uninstall

```bash
gnome-extensions disable snowscape@pushkar1510.github.io
gnome-extensions uninstall snowscape@pushkar1510.github.io
```

If GNOME Shell ever misbehaves after enabling, run
`gnome-extensions disable snowscape@pushkar1510.github.io` from a terminal (or a text console
via Ctrl+Alt+F3). See [docs/TESTING.md](docs/TESTING.md) for full recovery steps.

## Development

```bash
./scripts/validate.sh        # static validation
node --test                  # unit tests (Node.js 22+, no dependencies)
./scripts/install-dev.sh     # install into ~/.local/share/gnome-shell/extensions (not enabled)
./scripts/nested-shell.sh    # try it in an isolated nested GNOME Shell, not your live session
./scripts/package.sh         # build the release zip in dist/
```

Documentation: [requirements](docs/PRD.md) · [architecture](docs/ARCHITECTURE.md) ·
[physics](docs/PHYSICS.md) · [design](docs/DESIGN_SYSTEM.md) ·
[performance](docs/PERFORMANCE.md) · [testing](docs/TESTING.md) ·
[implementation plan](docs/IMPLEMENTATION_PLAN.md) · [release](docs/RELEASE.md) ·
[GitHub setup](docs/GITHUB_SETUP.md)

## License

SnowScape is free software, licensed under the GNU General Public License, version 2 or
(at your option) any later version. See [LICENSE](LICENSE).
