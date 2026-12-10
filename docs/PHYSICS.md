# SnowScape — Physics Model

All units are logical pixels (px) and seconds (s). The physics runs in `src/core/` only.

## 1. Timestep

Fixed step `h = 1/60 s` with an accumulator. At most `maxSubsteps = 4` per frame;
leftover time beyond that is dropped (this avoids a "spiral of death" after a stall). In
battery-saver mode (30 FPS) two substeps run per frame, so the behaviour is identical.

## 2. Particles (falling flakes)

Storage: struct-of-arrays `Float32Array`s of fixed capacity `N_max`:
`x, y, vx, vy, radius, phase, mass` plus `Uint8Array alive`. A free-list or swap-remove
keeps active particles dense. **No objects are allocated per frame.**

Per substep, for each live flake:

```
wind_x   = W(t, y)                                   // global wind field
flutter  = A * sin(ω * t + phase)                     // per-flake lateral sway
ax       = k_drag * ((wind_x + flutter) - vx)
ay       = g_eff - k_drag * max(vy - v_term(r), 0)    // approach terminal velocity
vx += ax*h ; vy += ay*h
x  += vx*h ; y  += vy*h
```

- Terminal velocity `v_term(r) = v0 * sqrt(r / r_ref)` (bigger flakes fall faster,
  clamped to [30, 160] px/s by default).
- Wind field `W(t,y)`: base wind (setting) + low-frequency gusts from summed sines or 1-D
  value noise. It is smooth in time, so there are no jumps.
- Horizontal wrap-around at monitor edges. Flakes are spawned above the top edge at a rate
  of `intensity * width` per second and capped by `N_max`.

## 3. Heightmaps (accumulated snow)

Each surface (monitor floor, window top edge) owns a `Float32Array` of column heights,
with a column width of `cw = 4 px` by default. Heights are in px.

- **Deposit (implemented, Phase 2):** a flake lands when `y + r/2 ≥ floorY − heightAt(x)`
  and adds `depositScale · π r²` px² (default `depositScale = 0.5`). At default intensity on
  1920×1080, the average depth reaches ~10 px after 5 min, ~20 px after 10 min and the cap after
  ~20 min. Relaxation runs every 2 steps. Original spec: a flake that crosses `surfaceY - h[i]` within the surface span is removed
  and adds `Δh = mass / cw` to column `i`. Deposits are spread with a small kernel
  (0.25, 0.5, 0.25) for a soft look.
- **Angle of repose / relaxation:** each step (or every k steps), if
  `|h[i] - h[i+1]| > s_max * cw`, move `(diff - s_max*cw)/2 * relax` from the higher
  column to the lower one. This makes organic mounds and conserves mass exactly.
- **Edge spill:** on window surfaces, columns at the ends lose excess over the slope limit
  as released particles (they fall off the edge).
- **Edge taper (windows, implemented):** the per-column cap follows a quarter ellipse over
  `max(12, 1.5·maxDepth)` px at each end. Snow over it spills (discarded until Phase 4 release).
- **Cap:** `h[i] ≤ maxDepth` (setting; default 40 px for the floor, 16 px for windows).
  Excess is discarded. Discarding is the one intentional mass sink.
- **Melt (optional):** a very slow uniform decay keeps the floor from becoming static. It is
  off by default.

## 4. Window surfaces (Phase 3–4)

- The surface is the window frame's top edge: `y = frame.y`, span `[frame.x, frame.x+frame.width]`.
- **Occlusion:** the visible segments of the edge are found by subtracting the rects of windows
  higher in the stacking order. Only visible segments accept deposits; covered columns keep
  their snow but are not rendered (or are rendered under the occluder via z-ordering).
- **Move with window:** heightmaps are stored in window-local coordinates, so translation
  is free.
- **Shedding on shake:** track the window velocity `v_w` and acceleration `a_w` from the
  position history (EMA). If `|a_w| > a_shed` or `|v_w| > v_shed`, release a fraction
  `f = clamp((|a_w| - a_shed)/a_range, 0, 1)` of each column as particles that inherit
  `v_w` plus jitter.
- **Resize:** the heightmap is resampled to the new column count (mass-preserving
  linear resample). If a window shrinks, the mass outside the span is released.
- **Maximize/fullscreen:** the window top equals the work area top. Snow is released (there is no
  exposed ledge worth keeping) or kept if a panel is absent; decided in Phase 4.
- **Minimize/close/unmanaged:** all mass is released.

## 4b. Implemented parameters (Phase 4)

- Shake: velocity EMA 0.5, |acceleration| EMA 0.3, shed above 9000 px/s², full rate
  (3 × bank per second) at 24 000 px/s². Released snow inherits 60 % of the window velocity plus
  ±25 px/s jitter, with a 0.25 s no-landing timer (0.15 s for edge spill, 0.05 s on removal).
- Resize: `resizeAnchored`. The edge that did not move keeps its snow; columns cut off on the
  moving side spill there.
- Maximize/fullscreen: the window becomes ineligible and its bank is released.
- Workspace switch: surfaces become dormant (kept, not drawn, not landed on).

## 5. Release and mass conservation

`Release.emit(surface, columns, fraction, vInherit)`:

- Mass `M` is converted into `n = ceil(M / m_chunk)` particles, each with mass `M / n`.
- `n` is bounded by the free particle budget. If the budget is exhausted, `m_chunk` grows
  (fewer, heavier "clump" particles), so the mass is still conserved.
- Clump particles deposit their full mass where they land (another window or the floor).
- The total mass `Σ heightmaps*cw + Σ particle mass` is tracked in debug builds and
  unit-tested. It is conserved apart from the documented sinks: the cap, offscreen exit and
  optional melt.

## 6. Default parameters (initial, tuned in later phases)

| Parameter | Default |
|-----------|---------|
| g_eff | 60 px/s² |
| v0 / r_ref | 60 px/s / 2 px |
| k_drag | 1.5 s⁻¹ |
| flake radius | 1–3.5 px |
| N_max | 600 normal / 250 battery saver per monitor |
| column width | 4 px |
| s_max (slope) | 0.8 |
| a_shed | 3000 px/s² |
