# Changelog

All notable changes to SnowScape are documented here. Format: Keep a Changelog.

## [1.1.0] — 2026-12-10

### Added
- Desktop launcher: a "SnowScape" app icon that turns snowfall on or off with one click
  (enabling the extension the first time), with a Preferences action on right-click.
  Install with `launcher/install-launcher.sh` (or from `snowscape-launcher.tar.gz` in the
  release); remove with `--uninstall`. User-level only, no sudo.

## [1.0.0] — 2026-12-10

First public release for GNOME Shell 46.

### Changed — Phase 7 (packaging and release)
- UUID changed to `snowscape@pushkar1510.github.io` (was the provisional
  `snowscape@pushkar.github`), a namespace the author controls.
- License: GPL-2.0-or-later (`LICENSE`, SPDX headers in all source files).
- `scripts/package.sh` builds and checks the release zip; `docs/RELEASE.md` holds the EGO
  review checklist and release steps; README rewritten for users.


### Added — Phase 6 (performance and desktop compatibility)
- Battery saver (`battery-saver`: auto/on/off) via an async UPower `OnBattery` proxy:
  30 FPS cap and 40 % particle budget.
- Pause on fullscreen (`pause-on-fullscreen`): per-monitor hide and pause, window banks
  included; the frame clock stops if every monitor is fullscreen.
- Adaptive quality (`adaptive-quality`, `core/QualityGovernor`): particle budget steps down
  20 % after 2 s over a 2 ms/frame budget (minimum 25 %), recovering slowly.
- Cheaper banks: repaint only after ≥ 0.15 px average change (or forced by geometry or
  occlusion changes); contour sampled every 2nd column; bank repaint timing reported separately.
- `scripts/measure-shell.sh` (read-only CPU/RSS sampler); nested-shell options
  `SNOWSCAPE_MONITORS` and `SNOWSCAPE_SCALE`; Preferences rows for the new settings.
- 5 new unit tests (43 total).

### Verified — Phase 6
- Nested shell (owner): two monitors and 1.25 fractional scaling work; no JS errors in any log.
- Bank repaints fell to ~27/min at ~1.1 ms (from up to 600/min).
- Fullscreen pause verified (Super+F11 in the nested shell). Battery saver verified: "Always on",
  plus automatic detection (UPower `OnBattery` true→false when plugged in).
- Adaptive quality observed live: on battery with the power-saver profile, costs rose about 3×
  (sim 0.44 ms, paint 0.67 ms) and quality stepped down to 41 %, as designed.
- Nested script: Super+F11 fullscreen binding and D-Bus-activated apps (Preferences, Settings)
  pointed at the nested display. Both changes are confined to the nested session.
- **Outstanding:** real-session CPU/RSS measurement and the 1-hour soak (owner approval needed).

### Added — Phase 5 (preferences and customization)
- Top-bar snowflake menu (`desktop/PanelIndicator`): Snowfall switch, Clear Snow,
  Preferences. Glassmorphism look via `Shell.BlurEffect` (background mode) and scoped
  `.snowscape-menu` styles.
- Libadwaita preferences: Snowfall, Accumulation and General pages; live two-way bindings;
  About with a project link and Reset to defaults. Frosted-ice theme (`settings/prefsStyle.js`),
  scoped to SnowScape's window and removed on close; dark variant.
- Settings keys `snowfall-enabled` (pause and hide, settled snow kept) and `show-indicator`.
- Symbolic snowflake icon (`assets/`).

### Verified — Phase 5
- Nested GNOME Shell 46 runtime test passed (owner): menu, toggle, Clear Snow, preferences,
  indicator hiding, frosted and glass styles; no JS errors.

### Added — Phase 4 (interactive window physics)
- `core/Release`: settled snow becomes falling clumps; bounded particle count with mass
  conserved via heavier clumps, floor fallback when no slot is free.
- `core/WindowSnow`: shake-shedding (smoothed acceleration threshold), edge spill off
  rounded ends, and release of whole banks on minimize, close and maximize. 200-particle frame budget.
- Heightmap spill accounting, anchored resize (snow stays on the fixed side, the cut part
  spills), fractional removal. Particles carry mass and a no-landing timer.
- Off-workspace windows keep their snow (dormant surfaces).
- 6 new unit tests (38 total), including end-to-end mass conservation.

### Verified — Phase 4
- Nested GNOME Shell 46 runtime test passed (owner): drag, shake, resize, minimize, maximize,
  close, snow landing on lower windows; no JS errors.

### Added — Phase 3 (window accumulation)
- `desktop/WindowTracker`: Meta.Window tracking with dirty-flag snapshots in stacking order;
  every per-window signal is disconnected on `unmanaged` and on disable.
- `core/Surface`, `core/SurfaceSet`, `core/occlusion`: window top edges with their own
  heightmaps, exposure masks from stacking order, and crossing-based landing (topmost first).
- Per-window snowbanks (BankLayer generalised to any heightmap plus an exposure mask) that move
  with their windows.
- Settings keys: `window-accumulation`, `window-snow-depth`.
- Natural bank shape: window caps taper to rounded shoulders (quarter ellipse, physics-level);
  drawn banks drape over rounded window corners, roll in broad soft mounds (render-only), and
  round off where another window covers them.
- 8 new unit tests (32 total).

### Verified — Phase 3
- Nested GNOME Shell 46 runtime test passed: snow on window edges, moves with windows,
  occlusion, maximize, minimize/close, no leaked window tracking, no JS errors.

### Added — Phase 2 (floor accumulation)
- `core/Heightmap`: column heightmap with spread deposit, angle-of-repose relaxation, depth
  cap with discarded-mass accounting, and mass-preserving resize.
- Flakes land on the floor (work-area bottom) and build snowbanks; `World.clearSnow()`.
- `rendering/BankLayer`: smoothed Bézier snowbank with gradient and highlight, drawn in a thin
  Cairo strip at most 10 times a second, only when it changes.
- Settings keys: `floor-accumulation`, `max-snow-depth`.
- 8 new unit tests (24 total), including mass conservation.
- `SNOWSCAPE_INTENSITY` option for `scripts/nested-shell.sh`.

### Verified — Phase 2
- Nested GNOME Shell 46 runtime test passed (see PERFORMANCE.md baselines).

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
