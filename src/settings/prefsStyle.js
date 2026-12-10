// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Frosted-ice styling for the SnowScape preferences window (GTK4/Libadwaita CSS).
// Every rule is scoped to `.snowscape-prefs`: the prefs process is shared with other
// extensions' settings windows, so nothing here may leak into them.
// GNOME 46 offers no background blur to client windows, so "frost" is a translucent icy
// gradient with milky rows and bright edges, kept opaque enough to stay readable.

export const PREFS_CSS = `
window.snowscape-prefs {
    background-color: transparent;
    background-image: linear-gradient(160deg,
        rgba(255, 255, 255, 0.86) 0%,
        rgba(232, 242, 252, 0.80) 55%,
        rgba(214, 230, 247, 0.80) 100%);
    border: 1px solid rgba(255, 255, 255, 0.85);
    box-shadow: inset 0 1px rgba(255, 255, 255, 0.9);
}

window.snowscape-prefs.snowscape-dark {
    background-image: linear-gradient(160deg,
        rgba(46, 56, 72, 0.86) 0%,
        rgba(34, 44, 60, 0.82) 55%,
        rgba(26, 34, 48, 0.82) 100%);
    border-color: rgba(255, 255, 255, 0.16);
    box-shadow: inset 0 1px rgba(255, 255, 255, 0.10);
}

/* Let the frost show through the window's inner layers. */
window.snowscape-prefs headerbar,
window.snowscape-prefs toolbarview,
window.snowscape-prefs .top-bar,
window.snowscape-prefs preferencespage,
window.snowscape-prefs scrolledwindow,
window.snowscape-prefs viewport,
window.snowscape-prefs stack {
    background: transparent;
    box-shadow: none;
}

/* Milky frosted cards. */
window.snowscape-prefs list.boxed-list {
    background-color: rgba(255, 255, 255, 0.55);
    border: 1px solid rgba(255, 255, 255, 0.80);
    border-radius: 14px;
    box-shadow: 0 2px 10px rgba(70, 100, 140, 0.12),
                inset 0 1px rgba(255, 255, 255, 0.9);
}

window.snowscape-prefs.snowscape-dark list.boxed-list {
    background-color: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.14);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25),
                inset 0 1px rgba(255, 255, 255, 0.08);
}

window.snowscape-prefs list.boxed-list > row {
    background-color: transparent;
}

window.snowscape-prefs list.boxed-list > row:hover {
    background-color: rgba(255, 255, 255, 0.35);
}

window.snowscape-prefs.snowscape-dark list.boxed-list > row:hover {
    background-color: rgba(255, 255, 255, 0.06);
}

window.snowscape-prefs list.boxed-list > row:not(:last-child) {
    border-bottom: 1px solid rgba(120, 150, 185, 0.18);
}

/* Icy accents. */
window.snowscape-prefs switch:checked {
    background-color: #6aa6dc;
}

window.snowscape-prefs viewswitcher button:checked {
    background-color: rgba(255, 255, 255, 0.55);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.85);
}

window.snowscape-prefs.snowscape-dark viewswitcher button:checked {
    background-color: rgba(255, 255, 255, 0.10);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
}

window.snowscape-prefs preferencesgroup > box > box > label.heading {
    color: #3b6a96;
}

window.snowscape-prefs.snowscape-dark preferencesgroup > box > box > label.heading {
    color: #a9cdf0;
}
`;
