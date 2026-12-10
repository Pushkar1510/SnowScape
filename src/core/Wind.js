// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Smooth global wind field: base wind plus low-frequency gusts and a gentle
// height-dependent shear. Pure JS; value() allocates nothing.

export const MAX_WIND_SPEED = 80; // px/s at strength ±1

export class Wind {
    constructor(random) {
        this.strength = 0;   // -1 … 1 (setting)
        this.gustiness = 0.5; // 0 … 1
        this._p1 = random.range(0, Math.PI * 2);
        this._p2 = random.range(0, Math.PI * 2);
        this._p3 = random.range(0, Math.PI * 2);
    }

    /** Height-independent part (base + gusts), px/s. Compute once per step. */
    global(t) {
        return this.strength * MAX_WIND_SPEED + this.gustiness * 25 * (
            0.6 * Math.sin(0.13 * t + this._p1) +
            0.3 * Math.sin(0.37 * t + this._p2) +
            0.1 * Math.sin(1.10 * t + this._p3));
    }

    /** Height-dependent shear, px/s. */
    shear(t, y) {
        return 6 * Math.sin(0.004 * y + 0.5 * t);
    }

    /** Horizontal wind velocity (px/s) at time t (s) and height y (px). */
    value(t, y) {
        return this.global(t) + this.shear(t, y);
    }
}
