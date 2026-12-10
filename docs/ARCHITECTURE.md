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
| `core/Surface.js` | Window top edge (global coords) with its own heightmap and exposure mask; crossing-based landing | 3 |
| `core/SurfaceSet.js` | Surfaces shared by all monitor Worlds; `sync()` from a stacking-ordered snapshot (cap 64), topmost-first landing | 3 |
| `core/occlusion.js` | Pure exposure computation: higher windows overlapping the snow band cover columns | 3 |
| `core/Release.js` | Converts heightmap mass to particles (bounded) | 4 |
| `desktop/MonitorTracker.js` | Monitor geometry, work area, monitors-changed | 1–2 |
| `desktop/WindowTracker.js` | Meta.Window signals (`position-changed`, `size-changed`, `notify::minimized`, `workspace-changed`, `unmanaged`; display `window-created`, `restacked`; `active-workspace-changed`) only mark dirty; `snapshot()` once per frame via `sort_windows_by_stacking` | 3 |
| `desktop/SessionState.js` | Lock screen, fullscreen, power profile / battery | 6 |
| `rendering/SnowLayer.js` | Non-reactive overlay actor per monitor | 1 |
| `rendering/SnowLayer.js` (`SnowActor`) | Draws particles as Cogl sprites | 1 |
| `rendering/flakeSprite.js` | Pure-JS soft flake texture generator | 1 |
| `rendering/BankLayer.js` | Draws the floor heightmap as a smoothed Bézier snowbank with a gradient (Cairo, thin strip, ≤ 10 Hz, only when dirty) | 2 |
| `rendering/FrameClock.js` | Frame driving, FPS cap, frame-time measurement | 1 |
| `SnowController.js` | Composition root: settings, monitors, worlds, layers, clock | 1 |
| `settings/Settings.js` | Typed wrapper over `Gio.Settings`, change subscriptions | 1/5 |
| `desktop/PanelIndicator.js` | Top-bar menu (PanelMenu.Button): Snowfall toggle, Clear Snow, Preferences; glass blur | 5 |
| `settings/prefsStyle.js` | Frosted-ice CSS for prefs, scoped to `.snowscape-prefs` | 5 |
| `utils/Disposer.js` | Tracks signal ids / sources / actors; disposes in reverse order | 0–1 |

## 3. Data flow per frame

1. `FrameClock` tick: an infinite `Clutter.Timeline` bound to the snow container, so it
   follows that actor's frame clock (vsync). The FPS cap skips ticks whose elapsed time is
   below `0.9/fps`. The clock is stopped entirely while paused (overview).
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
- Overlay placement (**implemented, Phase 1**): `Main.layoutManager.addTopChrome()` is
  **not** used, because it affects struts and input regions. A non-reactive `Clutter.Actor`
  (`snowscape-layer`) is inserted with `uiGroup.insert_child_above(actor, global.window_group)`.
  In Shell 46 `uiGroup` stacks window_group → top_window_group (popup menus) → chrome
  (panel, overviewGroup, screenShieldGroup) → modalDialogGroup, so snow draws over windows
  but under menus, the panel, the overview and the lock shield.
- Windows: `global.display` signals `window-created`, `restacked`; `Meta.Window` signals
  `position-changed`, `size-changed`, `unmanaged`, `notify::minimized`;
  `global.get_window_actors()`; `window.get_frame_rect()`; `global.workspace_manager`
  `active-workspace-changed`.
- Monitors: `Main.layoutManager.monitors`, `monitors-changed`.
- Lock: `Main.sessionMode` `updated` (`isLocked`), or hide while `Main.screenShield` is active.

Every API name is re-validated against the installed GIR/JS sources before use
(`/usr/share/gnome-shell/`, `/usr/lib/x86_64-linux-gnu/mutter-14/`).

## 5. Rendering strategy

**Superseded by D10: candidate B is now implemented.** Phase 1 first implemented candidate A (runtime CPU not yet measured). Flakes are drawn in three
size bands, each band one path and one `fill()`, so there are 3 Cairo fills per monitor per frame.

Candidate A: one `St.DrawingArea` per monitor, Cairo redraw each frame.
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
| D8 | Overview pauses the simulation and hides the layer | Saves CPU; overview covers it anyway |
| D9 | One `World` per monitor, re-created on `monitors-changed` | Simple and independent; snow resets on hotplug (acceptable) |
| D10 | Flakes drawn as Cogl textured quads (`SnowActor.vfunc_paint`, one `draw_rectangle` per flake, 1 sprite texture, 3 tinted pipelines) | Cairo full-surface repaint measured at ~1 ms/frame + monitor-sized texture upload; quads cost scales with flake count, not screen area. `PaintNode.add_texture_rectangles` avoided: its GI length annotation would cause an out-of-bounds read |
| D11 | Floor = bottom of the monitor's work area (`getWorkAreaForMonitor`, updated on `workareas-changed`) | Snow rests on top of a bottom dock/panel instead of hiding behind it |
| D12 | Banks use Cairo in a strip (width × maxDepth+6 px), repainted ≤ 10 Hz when dirty | Banks change slowly; smooth curves and gradients are easy in Cairo; upload is ~1/20 of full-screen and infrequent |
| D13 | Window snow: NORMAL/DIALOG/MODAL_DIALOG windows on the active workspace, not minimized, fullscreen or fully maximized. Every visible window occludes those below | Maximized/fullscreen policies belong to Phase 4. Ineligible windows still hide snow beneath them |
| D14 | Snow on a covered column is kept but not drawn and not landed on; closing or minimizing a window drops its snow (released in Phase 4) | Phase 3 scope. Release physics is Phase 4 |
| D15 | Window banks sit in a group above flakes and floor banks; flakes are still drawn in front of all windows | Matches the Phase 1 look and keeps a single flake layer |
| D7 | HTTPS + repo-local credential helper for Git | Personal account isolation (see GITHUB_SETUP.md) |
