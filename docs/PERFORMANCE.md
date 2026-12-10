# SnowScape — Performance

These are **engineering targets, not guarantees**. Only a Node.js simulation microbenchmark exists so far (see Baselines). GNOME Shell runtime
measurements are still outstanding.

## 1. Targets

| Metric | Target |
|--------|--------|
| Frame rate (normal) | 60 FPS, no SnowScape-induced dropped frames |
| Frame rate (battery saver) | 30 FPS cap |
| Added average CPU | < 3 % of total CPU (8+ threads → whole-machine %) |
| Added memory | < 50 MB RSS growth of `gnome-shell` after 30 min |
| Simulation step | < 1.0 ms per frame (p95) at default settings |
| Allocations | Zero JS object allocation in steady-state frame path |
| Leaks | 0 signal handlers / GLib sources / actors left after `disable()` |

## 2. Hard bounds

- Particle capacity per monitor: fixed at `N_max` (typed arrays allocated once).
- Heightmap length: `ceil(width / columnWidth)`; reallocated only on geometry change.
- Snow depth: clamped to `maxDepth`.
- Tracked windows: only `Meta.WindowType.NORMAL` and `DIALOG`, on the active workspace,
  not minimized; cap 64 surfaces (excess windows get no snow).
- Release budget: per-frame cap on emitted particles; overflow becomes heavier clumps.

## 3. Techniques

- Struct-of-arrays `Float32Array` for particles. No per-frame arrays, closures or objects.
- Cache window geometry from signals; no `get_frame_rect()` calls inside the particle loop.
- Redraw snowbanks only when dirty; flake rendering is the only every-frame redraw.
- Stop the frame source entirely when paused (locked, fullscreen, disabled, overview
  optional). It does not idle-tick.
- **Adaptive degradation:** an EMA of frame cost is compared with the budget. If it stays above
  budget for 2 s, reduce the spawn rate and `N_max` in steps. Restore slowly once it is
  below 50 % of the budget.

## 4. Measurement methodology

Run every measurement on the same machine, plugged in, with the performance power profile
noted, and with the same window set (e.g. 3 terminal windows plus 1 browser window).
Measure 5 minutes idle with SnowScape disabled, then 5 minutes enabled. Repeat 3 times.

- **CPU:** `pidstat -u -p $(pgrep -x gnome-shell) 1 300` (from the `sysstat` package,
  optional), or sample `/proc/<pid>/stat` utime+stime with `scripts/` tooling in Phase 6.
  Report the mean delta of the `gnome-shell` %CPU, normalised to whole-machine %.
- **Memory:** `VmRSS` from `/proc/<pid>/status` at 0, 10 and 30 minutes.
- **Frame timing:** the internal `FrameClock` records frame cost (`GLib.get_monotonic_time()`)
  and logs fps, average and max frame cost every 60 s (no per-frame allocation; p95 is deferred to Phase 6) when the debug setting is on. Use Sysprof
  (`sysprof-cli`) for deep dives.
- **Leaks:** an enable/disable loop of 50 iterations in the nested shell. RSS must plateau,
  and Looking Glass (`lg`) must show no SnowScape actors afterwards.

Results are recorded in this file under "Baselines" with the date, commit and settings.

## 5. Baselines

### 2026-12-09 — Phase 1, simulation microbenchmark (Node.js 22, NOT in GNOME Shell)

- 1920×1080 world, intensity 1 (~480 flakes): **≈ 18 µs per step in Node, ≈ 24 µs per step in
  GJS** (`node scripts/bench.mjs`, `gjs -m scripts/bench-gjs.js`), after caching terminal
  velocity and hoisting the global wind term out of the particle loop.
- Steady-state flake counts at 1920×1080 after 2 min: intensity 0.25 → ~120,
  0.5 (default) → ~240, 1.0 → ~480.
- This covers simulation cost only, under V8 rather than GJS/SpiderMonkey. Cairo paint cost
  and GNOME Shell CPU/RSS have **not been measured yet**. That runtime baseline is an
  outstanding Phase 1 acceptance item (methodology in §4).

### 2026-12-09 — Phase 1, nested GNOME Shell (1366×768, default settings, debug stats)

- Extension loads and reaches ACTIVE with no SnowScape errors. Manual checks passed: snow over
  windows and under the panel and menus, overview pauses it, input unaffected, no trails.
- `FrameClock` frame cost: **avg ≈ 0.9–1.2 ms, max ≈ 3 ms**.
- Interpretation: the simulation accounts for only ~0.05 ms of that. `St.DrawingArea.queue_repaint()`
  redraws synchronously (canvas invalidation), so the measured cost is mostly **full-surface
  Cairo painting**. The texture upload of a monitor-sized surface each frame comes on top and
  is not captured.
- Reported fps (0.5–28 fps) is **not meaningful**. The host compositor throttles the nested
  window when it is hidden or unfocused.
- **Not yet measured:** real-session CPU %, RSS growth, true 60 FPS behaviour. These need the
  extension enabled in the real session (owner approval required) or are deferred to Phase 6.
- **Decision pending:** candidate A (Cairo full-surface) is functional but its cost scales with
  monitor area. Candidate B (a pre-rendered flake texture drawn as sprites / Cogl) is
  recommended before the floor accumulation work grows the paint load.

### 2026-12-10 — Rendering option B (Cogl sprites), nested GNOME Shell 1366×768, defaults

| Metric | Cairo (option A) | Cogl sprites (option B) |
|--------|------------------|-------------------------|
| Simulation per frame | ≈ 0.05 ms (hidden inside the 1 ms below) | **0.05–0.09 ms** (max 0.67 ms) |
| Paint per frame (CPU side) | ≈ 0.9–1.2 ms incl. full-surface Cairo | **0.13–0.18 ms** |
| Full-surface texture upload | every frame | **none** (one 32×32 sprite, once) |

- Total CPU-side cost per frame is **≈ 0.2 ms, about 5× lower**, and it now scales with flake count
  rather than screen area.
- Manual checks passed: round soft flakes, drawn in front of windows, no artefacts, no JS errors.
- fps (0.7–50) is again limited by the nested window's host throttling and is not meaningful.
- Real-session CPU %, RSS and 60 FPS behaviour remain unmeasured (owner approval needed, or Phase 6).

### 2026-12-10 — Phase 2 floor accumulation, nested GNOME Shell 1366×768, intensity 1.0

- Manual checks passed: smooth bank forms at the bottom within minutes, flakes merge into it,
  no JS errors.
- `sim avg` 0.19–0.28 ms per frame (includes bank updates), **max ≈ 2.1 ms**. Paint avg
  0.23–0.28 ms per layer (about 2× more flakes than the default intensity).
- The ~2 ms maximum is the synchronous Cairo bank repaint (St.DrawingArea paints inside
  `queue_repaint()`), at most 10 times a second. It is affordable (16.7 ms frame budget), but
  it is now the largest single cost. **Phase 6 follow-up:** lower the redraw rate, coarsen
  the contour (one curve per 2 columns), or move banks to Cogl geometry.

### 2026-12-10 — Phase 3 window accumulation, nested GNOME Shell 1366×768, intensity 1.0

- Manual checks passed (owner): snow on window edges, moves with windows, occlusion,
  maximize, minimize/close, natural bank shape. No JS errors. Tracked-window count falls when
  windows close (no leak).
- `sim avg` 0.17–0.34 ms per frame, max 1.7–2.7 ms (bank repaints, see Phase 2 note). Paint avg
  0.11–0.22 ms per layer.
- GJS microbenchmark: 29.5 µs per step with 0 windows, 32.8 µs with 10, 45.8 µs with 30.

### 2026-12-10 — Phase 4 interactive window physics, nested GNOME Shell, intensity 1.0

- Owner manual checks passed. 0 JS errors.
- `sim avg` 0.26–0.38 ms (includes release and bank work), max ≈ 2.9 ms. Paint avg 0.23–0.26 ms
  per layer (more particles while clumps fall).

### 2026-12-10 — Phase 6, nested GNOME Shell

- Bank repaints: **~27 per minute at ~1.1 ms** (was up to 600 per minute at ~2 ms) thanks to the change
  threshold and path stride. `sim avg` 0.13–0.14 ms; flake paint 0.18–0.25 ms per layer.
- Two virtual monitors and 1.25 fractional scaling: owner confirmed correct; no JS errors.
- Real session, **SnowScape not installed** (reference only, `measure-shell.sh 3`): gnome-shell
  ≈ 10 % of one core = 0.83 % of the machine (12 threads), RSS 334 MB, with the editor active.
- **Outstanding:** the disabled-vs-enabled real-session comparison (< 3 % CPU, < 50 MB targets) and
  the 1-hour soak test. Both need the owner to enable SnowScape in the live session.

### 2026-12-10 — 1.1.0, real session (first measurement)

- SnowScape enabled and snowing, default settings, **power-saver profile**, light desktop use,
  `measure-shell.sh 300`: gnome-shell ≈ **49.7 % of one core = 4.14 % of the machine** (12 threads);
  RSS 307.6 → 309.2 MB (+1.6 MB over 5 min).
- Against the reference above (≈ 0.83 %, a 3 s sample with SnowScape absent), the added CPU is
  ≈ **3.3 % of the machine: slightly over the < 3 % target**. Caveats: the power-saver profile
  lowers clock speed, which inflates CPU %; the reference sample was short and taken under a
  different workload. Memory is well within target.
- **To do:** a like-for-like pair on the balanced profile (snowfall off vs on, 5 min each) and
  the 1-hour soak test.

### 2026-12-10 — Phase 6 battery saver and adaptive quality (nested, on battery, power-saver profile)

- UPower detection confirmed (`on battery: true`, then `false` when plugged in).
- With the CPU throttled (battery plus power-saver profile): sim avg 0.44 ms, paint avg 0.67 ms per layer,
  bank repaints 1.84 ms. The governor stepped quality 100 → 80 → 64 → 51 → 41 %, as designed.
- Note: the flake actor also repaints when *other* things redraw the stage, so paint cost per
  simulation frame can exceed one paint at a reduced FPS cap; the governor counts it, which is correct.
