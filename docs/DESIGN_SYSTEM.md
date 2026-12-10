# SnowScape — Design System

## 1. Principles

1. **Ambient, never in the way.** Snow is decoration. It never covers text with opaque
   mass, never steals input and never animates UI chrome.
2. **Native.** The preferences and panel indicator follow the GNOME HIG and use Libadwaita
   widgets. There is no custom theming of Shell UI.
3. **Calm motion.** Slow, smooth, continuous. No flashing and no sudden changes when
   settings change (values ease in over ~1 s).

## 2. Visual language

| Element | Spec |
|---------|------|
| Flake colour | `rgba(255,255,255, 0.75–0.95)` with per-flake alpha by size |
| Flake shape | Filled circle; radius 1–3.5 px; larger flakes get a soft 1 px halo |
| Depth cue | Smaller flakes fall slower and are more transparent (parallax) |
| Snowbank fill | `#F4F8FC` top to `#DCE6F0` bottom gradient |
| Snowbank edge | 1 px highlight `rgba(255,255,255,0.9)` along the top contour |
| Snowbank shadow | Optional 2 px `rgba(80,100,130,0.15)` under the contour on windows |
| Contour | Midpoint Bézier through 5-tap-smoothed column heights |
| Window banks | Rounded shoulders at the ends, underside drapes over 10 px rounded window corners, broad mounds (±40 % of depth), soft round-off where occluded |
| Floor bank | Same contour with subtler mounds (±15 %) |

Dark and light Shell styles use the same snow colours. Snow is white in both.

## 3. Preferences window (Phase 5)

An `Adw.PreferencesWindow` with these pages:

- **Snowfall:** Intensity (Adw.SpinRow / Gtk.Scale), Fall speed, Flake size.
- **Wind:** Base wind (−100…100), Gustiness, Turbulence.
- **Accumulation:** Floor on/off, Windows on/off, Max depth, Shake sensitivity.
- **Performance:** Battery saver (auto/on/off), FPS cap, Pause on fullscreen.
- **About:** Version, project link, "Reset to defaults".

## 3b. Implemented themes (Phase 5)

- **Panel menu (glassmorphism):** `Shell.BlurEffect` (background, radius 40, brightness 0.75)
  on the menu box. Fill `rgba(255,255,255,0.10)`, 1 px `rgba(255,255,255,0.24)` border,
  14 px radius, items with a 10 px radius and white hover tints.
- **Preferences (frosted ice):** translucent icy gradient window, milky boxed lists with
  bright edges, icy-blue switches and headings, dark variant. GNOME 46 provides no client-side
  background blur, so it is translucency only, ~80 % opaque for legibility.

## 4. Panel indicator (Phase 5)

A `PanelMenu.Button` with a symbolic snowflake icon (`assets/`) and a menu containing:

- Toggle switch: "Snowfall"
- Item: "Clear Snow"
- Item: "Preferences…"

The indicator can be hidden via a setting.

## 5. Naming and copy

- The product name is always written "SnowScape".
- Settings labels use sentence case ("Max snow depth").
- Copy is short and plain; there is no jokey text in system UI.
