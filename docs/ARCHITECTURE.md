# SnowScape — Architecture

## 1. Layering

```
┌──────────────────────────────────────────────────────────┐
│ extension.js  (lifecycle: enable/disable, composition)   │
├──────────────┬───────────────────┬───────────────────────┤
│ src/desktop/ │ src/rendering/    │ src/settings/         │
│ Mutter/Shell │ Clutter/St/Cairo  │ GSettings adapter     │
│ integration  │ drawing           │                       │
├──────────────┴───────────────────┴───────────────────────┤
│ src/core/  — pure JavaScript simulation (no gi:// imports)│
├──────────────────────────────────────────────────────────┤
│ src/utils/ — pure helpers (math, pools, RNG, cleanup)    │
└──────────────────────────────────────────────────────────┘
```

**Dependency rule:** `src/core/` and `src/utils/` must never import `gi://` or
`resource://` modules. They run unchanged under Node.js (`node --test`). Only
`src/desktop/`, `src/rendering/`, `src/settings/`, `extension.js` and `prefs.js` may touch
GNOME APIs. `prefs.js` runs in a separate GTK process and must not import Shell/Clutter/St/Meta.

## 2. Modules (planned)

| Module | Responsibility | Phase |
|--------|----------------|-------|
| `core/World.js` | Owns simulation state; `step(dt)` with fixed timestep accumulator | 1 |
| `core/ParticlePool.js` | Struct-of-arrays (Float32Array) particle storage, fixed capacity | 1 |
| `core/Wind.js` | Smooth wind field (value noise / layered sines) | 1 |
| `core/Heightmap.js` | 1-D column heightmap with deposit/erode/smooth/clamp | 2 |
| `core/Surface.js` | A collidable top edge: `{id, x, y, width, heightmap}` | 3 |
| `core/SurfaceSet.js` | Spatial lookup of surfaces; occlusion masks | 3 |
| `core/Release.js` | Converts heightmap mass to particles (bounded) | 4 |
| `desktop/MonitorTracker.js` | Monitor geometry, work area, monitors-changed | 1–2 |
| `desktop/WindowTracker.js` | Meta.Window lifecycle and geometry signals | 3 |
| `desktop/Occlusion.js` | Stacking-order → visible top-edge segments | 3 |
| `desktop/SessionState.js` | Lock screen, fullscreen, power profile / battery | 6 |
| `rendering/SnowLayer.js` | Non-reactive overlay actor per monitor | 1 |
| `rendering/FlakePainter.js` | Draws particles | 1 |
| `rendering/BankPainter.js` | Draws smoothed heightmaps as filled curves | 2 |
| `rendering/FrameClock.js` | Frame driving, FPS cap, frame-time measurement | 1 |
| `settings/Settings.js` | Typed wrapper over `Gio.Settings`, change subscriptions | 1/5 |
| `utils/Disposer.js` | Tracks signal ids / sources / actors; disposes in reverse order | 0–1 |

## 3. Data flow per frame

1. `FrameClock` tick (driven by the stage's frame clock via a `Clutter.Timeline`, or a
   `GLib` timeout when the FPS cap is reduced; final choice is a Phase 1 spike).
2. `desktop/*` hands over **cached** geometry snapshots. Window signals update the cache
   only when something changes; nothing queries Mutter per particle.
3. `core/World.step(dt)` advances particles, resolves collisions against the floor
   and surfaces, and deposits mass into heightmaps.
4. `rendering/*` reads world state (read-only) and redraws.

## 4. GNOME 46 integration points (verified against installed typelibs/Shell 46)

- Extension entry: `export default class extends Extension` from
  `resource:///org/gnome/shell/extensions/extension.js` with `enable()` / `disable()`.
- Prefs entry: `export default class extends ExtensionPreferences` from
  `resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js`, `fillPreferencesWindow(window)`.
- Overlay placement: `Main.layoutManager.addTopChrome(actor, {trackFullscreen…})` is
  **not** used, because it affects struts and input regions. The plan is a non-reactive actor in
  `Main.layoutManager.uiGroup` positioned above `global.window_group`, with
  `reactive: false`. The final placement is decided by a Phase 1 spike and recorded here.
- Windows: `global.display` signals `window-created`, `restacked`; `Meta.Window` signals
  `position-changed`, `size-changed`, `unmanaged`, `notify::minimized`;
  `global.get_window_actors()`; `window.get_frame_rect()`; `global.workspace_manager`
  `active-workspace-changed`.
- Monitors: `Main.layoutManager.monitors`, `monitors-changed`.
- Lock: `Main.sessionMode` `updated` (`isLocked`), or hide while `Main.screenShield` is active.

Every API name is re-validated against the installed GIR/JS sources before use
(`/usr/share/gnome-shell/`, `/usr/lib/x86_64-linux-gnu/mutter-14/`).

## 5. Rendering strategy

Phase 1 candidate A: one `St.DrawingArea` per monitor, Cairo redraw each frame.
Simple, but full-surface Cairo repaint at 60 FPS may cost CPU on Intel UHD.
Candidate B: small pre-rendered flake textures in `Clutter.Actor`s / a single actor with a
custom `vfunc_paint` that uses Cogl primitives. The Phase 1 spike measures A first and
falls back to B if the CPU target is exceeded. Snowbanks change slowly and are redrawn
only when their heightmap is dirty.

## 6. Error containment and lifecycle

- `enable()` builds everything; `disable()` tears down in reverse order through
  `Disposer`. All state lives on the extension instance; there are no module-level singletons
  holding actors.
- The per-frame callback is wrapped in try/catch. After N consecutive errors the
  simulation stops itself and logs once (no log flooding).
- Lock screen: GNOME disables extensions without `session-modes: ["unlock-dialog"]`,
  so SnowScape is disabled when locked. This is the safest default.

## 7. Decisions log

| # | Decision | Reason |
|---|----------|--------|
| D1 | Pure-JS core with no gi imports | Testable in Node; isolates Shell from bugs |
| D2 | Heightmaps, not settled particles | Bounded memory, O(columns) rendering |
| D3 | Struct-of-arrays typed arrays for particles | No per-frame allocation, cache-friendly |
| D4 | Fixed simulation timestep (e.g. 1/60 s) with accumulator | Deterministic, stable at 30 FPS |
| D5 | Non-reactive overlay, never input regions | Requirement: input unaffected |
| D6 | No `unlock-dialog` session mode | Disabled on lock = zero lock-screen risk |
| D7 | HTTPS + repo-local credential helper for Git | Personal account isolation (see GITHUB_SETUP.md) |
