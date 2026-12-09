# SnowScape — Product Requirements Document

**Tagline:** Bring winter to your desktop.
**Status:** Phase 0 (foundation). **Target:** Ubuntu 24.04, GNOME Shell 46, Wayland.

## 1. Vision

SnowScape is an interactive, physics-based snowfall simulator that runs as a native
GNOME Shell extension. Snow falls over the desktop, settles on the floor and on the
exposed top edges of real application windows, rides along when windows move, slides
off when they are shaken, and falls when they are minimized or closed.

It is **not** an animated wallpaper: the simulation is aware of real window geometry,
stacking and workspaces.

## 2. Users

- Primary: GNOME desktop users who want seasonal ambience without disruption.
- Secondary: the developer (performance-conscious, uses the desktop for real work).

## 3. Non-negotiable constraints

1. Input is never intercepted. All SnowScape actors are non-reactive; clicks,
   keyboard focus, drag-and-drop and gestures behave exactly as without the extension.
2. GNOME Shell stability is more important than any visual feature. Errors in a frame
   must be contained; disabling the extension must release every resource.
3. Bounded resources: particle counts, heightmap sizes and snow depth have hard caps.
4. Wayland on GNOME 46 first. No X11-only APIs.

## 4. Functional requirements

| ID | Requirement | Phase |
|----|-------------|-------|
| F1 | Continuous snowfall across all monitors | 1 |
| F2 | Gravity, terminal velocity, wind, turbulence, per-flake size/drift | 1 |
| F3 | Snow accumulates on the bottom of each monitor (floor heightmap) | 2 |
| F4 | Organic, smooth snowbank rendering (smoothed heightmap, curved paths) | 2 |
| F5 | Snow accumulates on exposed top edges of normal application windows | 3 |
| F6 | Occlusion awareness: snow only lands on visible top-edge segments | 3 |
| F7 | Snowbanks move with their window | 4 |
| F8 | Rapid window movement sheds snow (velocity/acceleration threshold) | 4 |
| F9 | Minimize/close releases accumulated snow as falling particles | 4 |
| F10 | Released snow re-settles on other windows or the floor (mass approx. conserved) | 4 |
| F11 | Resize/maximize redistributes or sheds snow sensibly | 4 |
| F12 | Workspace switches show only the active workspace's window snow | 3–4 |
| F13 | Libadwaita preferences: intensity, speed, wind, accumulation, max depth | 5 |
| F14 | Top-panel indicator: enable/pause toggle, "Clear snow" action | 5 |
| F15 | Battery saver: 30 FPS cap and reduced particle budget on battery | 6 |
| F16 | Pause on fullscreen windows; hide on lock screen / unlock dialog | 6 |
| F17 | Adaptive degradation when frame time budget is exceeded | 6 |

## 5. Non-functional requirements

See `PERFORMANCE.md`. Targets: 60 FPS normal, 30 FPS battery saver, < 3 % added average
CPU, < 50 MB incremental memory, zero leaked signals/timers after disable.

## 6. Out of scope (initially)

- X11 sessions, GNOME versions other than 46 (revisit in Phase 7).
- Snow interacting with the mouse pointer (possible later enhancement).
- Snow inside application content (we only use window frame geometry).
- Sound.

## 7. Success criteria

- A user can enable SnowScape, work normally for an hour, and notice no input or
  performance regressions.
- Disabling the extension removes all visuals immediately and leaves no residue.
