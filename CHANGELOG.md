# Changelog

All notable changes to SnowScape are documented here. Format: Keep a Changelog.

## [Unreleased]

### Changed — rendering (option B)
- Flakes are now drawn on the GPU as Cogl textured quads from one soft sprite texture,
  replacing full-screen Cairo repainting. Debug stats now report simulation and paint cost separately.

### Added — Phase 1 (snowfall rendering)
- Pure simulation core: `ParticlePool` (fixed-capacity typed arrays), `Wind` (smooth
  gusts and shear), `World` (fixed 1/60 s timestep, terminal velocity, flutter, wrap-around,
  bounded spawning), plus `utils/Random` (seeded) and `utils/Disposer`.
- Rendering: `FrameClock` (Clutter.Timeline on the stage frame clock, FPS cap, error
  containment, 60 s timing stats) and `SnowLayer` (non-reactive St.DrawingArea per monitor,
  banded Cairo fills).
- `MonitorTracker`, `Settings` wrapper, `SnowController` composition root.
- Settings keys: `snow-intensity`, `fall-speed`, `wind-strength`, `max-fps`.
- Snow layer pauses while the overview is open.
- 10 new unit tests (15 total); `scripts/bench.mjs` and `scripts/bench-gjs.js` microbenchmarks.
- Isolated nested-shell testing (own D-Bus bus and dconf database).

### Verified — Phase 1
- Nested GNOME Shell 46 runtime tests passed for both Cairo and Cogl rendering (see PERFORMANCE.md baselines).

### Added — Phase 0 (foundation)
- Personal GitHub repository and repo-local Git identity and credential setup.
- Documentation: PRD, architecture, physics, design system, performance, testing,
  implementation plan, GitHub setup, CLAUDE.md.
- Minimal GNOME 46 extension scaffold (`snowscape@pushkar.github`): lifecycle-only
  `extension.js`, Libadwaita `prefs.js` placeholder, GSettings schema, stylesheet.
- Static validation script, dev install script, nested-shell script.
- Node.js unit tests for metadata, schema and the architecture import rule.
