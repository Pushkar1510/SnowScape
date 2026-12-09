# SnowScape — Performance

These are **engineering targets, not guarantees**. No baseline has been measured yet
(Phase 0 has no rendering). Measurements begin in Phase 1.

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
  and logs p50/p95 every 60 s when the debug setting is on. Use Sysprof
  (`sysprof-cli`) for deep dives.
- **Leaks:** an enable/disable loop of 50 iterations in the nested shell. RSS must plateau,
  and Looking Glass (`lg`) must show no SnowScape actors afterwards.

Results are recorded in this file under "Baselines" with the date, commit and settings.

## 5. Baselines

_None yet. The first entry is added in Phase 1._
