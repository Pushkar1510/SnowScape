// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Adaptive quality: scales the particle budget down when frame cost stays over budget and
// slowly back up when there is headroom. Pure JS. See docs/PERFORMANCE.md §3.

export const GOVERNOR = Object.freeze({
    budgetMs: 2.0,      // SnowScape CPU time per frame we aim to stay under
    smoothing: 0.1,     // EMA weight of the newest frame cost
    degradeAfter: 2,    // s continuously over budget before stepping down
    recoverAfter: 10,   // s continuously under half the budget before stepping up
    degradeFactor: 0.8,
    recoverFactor: 1.1,
    minScale: 0.25,
});

export class QualityGovernor {
    constructor(params = GOVERNOR) {
        this.p = params;
        this.scale = 1;
        this.cost = 0; // smoothed ms per frame
        this._over = 0;
        this._under = 0;
    }

    /**
     * Feed one frame's cost.
     * @param {number} costMs SnowScape CPU time for the frame (ms)
     * @param {number} dt     frame duration (s)
     * @returns {boolean} true if `scale` changed
     */
    sample(costMs, dt) {
        const p = this.p;
        this.cost += p.smoothing * (costMs - this.cost);
        if (this.cost > p.budgetMs) {
            this._over += dt;
            this._under = 0;
            if (this._over >= p.degradeAfter && this.scale > p.minScale) {
                this.scale = Math.max(p.minScale, this.scale * p.degradeFactor);
                this._over = 0;
                return true;
            }
        } else if (this.cost < 0.5 * p.budgetMs) {
            this._under += dt;
            this._over = 0;
            if (this._under >= p.recoverAfter && this.scale < 1) {
                this.scale = Math.min(1, this.scale * p.recoverFactor);
                this._under = 0;
                return true;
            }
        } else {
            this._over = 0;
            this._under = 0;
        }
        return false;
    }

    reset() {
        this.scale = 1;
        this.cost = 0;
        this._over = 0;
        this._under = 0;
    }
}
