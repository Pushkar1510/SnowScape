# SnowScape

**Bring winter to your desktop.**

SnowScape is an interactive, physics-based snowfall simulator for the GNOME desktop.
Snow falls across your screen, piles up at the bottom, settles on top of your application
windows, rides along when you move them, and tumbles off when you shake, minimize or close
them. Your mouse and keyboard keep working exactly as usual.

> **Status:** Phase 0, project foundation. The extension currently has only a
> lifecycle scaffold and **does not render snow yet**.

## Requirements

- GNOME Shell 46 (Ubuntu 24.04), Wayland session
- Node.js 22+ (development tests only)

## Development

```bash
./scripts/validate.sh        # static validation
node --test           # unit tests
./scripts/install-dev.sh     # copy into ~/.local/share/gnome-shell/extensions (not enabled)
./scripts/nested-shell.sh    # try it in a nested GNOME Shell, not your live session
```

See [docs/TESTING.md](docs/TESTING.md) for runtime testing and recovery steps.

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Physics model](docs/PHYSICS.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Performance](docs/PERFORMANCE.md)
- [Testing](docs/TESTING.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [GitHub setup](docs/GITHUB_SETUP.md)

## Uninstall

```bash
gnome-extensions disable snowscape@pushkar.github
gnome-extensions uninstall snowscape@pushkar.github
```

## License

GPL-2.0-or-later (to be confirmed before public release).
