# SnowScape — Implementation Plan

Each phase requires **explicit owner approval** before it starts. A phase is complete
only when all of its acceptance criteria are met, its docs and `CHANGELOG.md` are updated,
and its results are reported (with static, automated and runtime results kept separate).

---

## Phase 0 — GitHub setup, documentation, minimal scaffold

- **Objectives:** verified personal Git identity; complete docs; lifecycle-only scaffold.
- **Tasks:** identity verification; repo-local config; public repo `Pushkar1510/SnowScape`;
  docs; `metadata.json`, `extension.js`, `prefs.js`, schema, scripts, tests.
- **Risks:** pushing with the work identity; invented APIs.
- **Automated tests:** metadata/schema sanity tests; architecture import rule.
- **Manual tests:** optional nested-shell enable/disable.
- **Acceptance:** see the Phase 0 checklist in the final report; static validation passes.
- **Completion:** owner reviews the docs and approves the initial commit and push.

## Phase 1 — Basic snowfall rendering and animation

- **Objectives:** flakes fall over all monitors with gravity, wind and flutter at 60 FPS.
- **Tasks:** `utils/Disposer`, `utils/Random` (seeded), `core/ParticlePool`, `core/Wind`,
  `core/World` (fixed timestep), `rendering/FrameClock`, `rendering/SnowLayer`,
  `rendering/FlakePainter`, `desktop/MonitorTracker`, minimal settings keys.
  A rendering spike compares St.DrawingArea/Cairo with Cogl/actor approaches.
- **Risks:** Cairo CPU cost at 60 FPS; the overlay accidentally becoming reactive; stacking
  above or below the wrong layers (panel, notifications, overview).
- **Automated tests:** pool add/remove invariants; deterministic steps; wrap-around;
  spawn-rate bounds; no allocation in `step()` (check via a counting harness).
- **Manual tests:** input passthrough (click, drag, type, DnD); multi-monitor; overview;
  enable/disable 20× in the nested shell; first CPU/RSS baseline.
- **Acceptance:** smooth snowfall; input unaffected; CPU baseline recorded in
  PERFORMANCE.md; clean disable.

## Phase 2 — Desktop floor accumulation

- **Objectives:** snow piles up at the bottom of each monitor as organic banks.
- **Tasks:** `core/Heightmap` (deposit, relax, cap), `rendering/BankPainter` (smoothed
  contour, gradient), dirty-flag redraw, floor placement relative to the work area or the
  monitor bottom (decide and document; Ubuntu Dock considerations).
- **Risks:** banks covering the dock or the taskbar; redraw cost.
- **Automated tests:** deposit mass accounting; relaxation conserves mass; cap behaviour;
  smoothing stability.
- **Manual tests:** visual quality; dock interaction; long-run (30 min) memory.
- **Acceptance:** banks grow, settle naturally, cap at max depth; no perf regression > target.

## Phase 3 — Application window detection and accumulation

- **Objectives:** snow lands on the visible top edges of normal windows.
- **Tasks:** `desktop/WindowTracker` (window-created, unmanaged, position/size changes,
  minimized, workspace), `desktop/Occlusion`, `core/Surface`, `core/SurfaceSet`,
  per-window bank rendering, stacking-order-correct drawing.
- **Risks:** signal leaks on window destruction; occlusion bugs; CSD vs SSD frame rects
  (use `get_frame_rect()` and verify with GTK4/libadwaita CSD apps); performance with many
  windows.
- **Automated tests:** occlusion segment subtraction; surface lookup; collision with
  multiple surfaces.
- **Manual tests:** overlapping windows; workspaces; CSD (Nautilus) and SSD/Xwayland apps;
  open/close 100 windows (leak check).
- **Acceptance:** snow appears only on exposed edges; no leaked handlers after close or disable.

## Phase 4 — Interactive window physics and falling snowbanks

- **Objectives:** banks move with windows, shed on shake, fall on minimize/close/resize.
- **Tasks:** window velocity/acceleration EMA, `core/Release`, heightmap resampling,
  maximize/fullscreen policy, mass accounting.
- **Risks:** release spikes that exceed the particle budget; unnatural motion during drag;
  maximize edge cases.
- **Automated tests:** release conserves mass within tolerance; budget bounding; resample
  conservation; shed thresholds.
- **Manual tests:** drag slowly and fast; minimize and restore; close; resize; maximize/unmaximize;
  snap/tile.
- **Acceptance:** all behaviours in PRD F7–F11 are visible and bounded; mass test passes.

## Phase 5 — Preferences interface and customization

- **Objectives:** Libadwaita preferences and a panel indicator.
- **Tasks:** full GSettings schema, `settings/Settings` with live updates, `prefs.js`
  pages, `PanelMenu.Button` indicator (toggle, Clear Snow, Preferences), icon asset.
- **Risks:** prefs importing Shell modules (forbidden); setting changes causing jumps.
- **Automated tests:** schema compiles; settings key/default sanity checks.
- **Manual tests:** every control changes the simulation live; reset to defaults; hidden indicator.
- **Acceptance:** all PRD F13–F14 controls work and persist.

## Phase 6 — Performance optimization and desktop compatibility

- **Objectives:** meet the performance targets; battery saver; fullscreen and lock handling.
- **Tasks:** UPower/power-profiles battery detection, adaptive degradation, pause on
  fullscreen, overview behaviour, multi-monitor hotplug, fractional scaling verification,
  profiling with Sysprof.
- **Risks:** D-Bus proxies leaking; fractional scaling coordinate mismatch.
- **Automated tests:** degradation controller behaviour.
- **Manual tests:** the full measurement methodology in PERFORMANCE.md; 1-hour soak test.
- **Acceptance:** targets met or deviations documented with measurements.

## Phase 7 — Packaging, documentation and public release

- **Objectives:** a releasable zip and an extensions.gnome.org submission readiness review.
- **Tasks:** `gnome-extensions pack`, review against EGO guidelines (no objects created
  before enable, everything destroyed in disable, no excessive logging), README screenshots,
  license confirmation, version bump, git tag.
- **Status:** done in 1.0.0. UUID is now `snowscape@pushkar1510.github.io`; see docs/RELEASE.md.
- **Risks:** EGO review rejections; UUID domain policy (the provisional `@pushkar.github`
  UUID may need to change to a domain the owner controls).
- **Acceptance:** the zip installs cleanly on a fresh GNOME 46 user; docs are complete.

## Post-1.0 — Desktop launcher (1.1.0, approved by the owner)

- **Scope:** an app-grid launcher (`launcher/`) that toggles `snowfall-enabled`, enabling the
  extension on first use; right-click action opens Preferences. Installed per user by
  `launcher/install-launcher.sh`; shipped as `snowscape-launcher.tar.gz` in the release.
- **Acceptance:** in the nested shell, clicking the icon turns snow off and on, notifications
  show, the Preferences action opens prefs; `desktop-file-validate` passes.
