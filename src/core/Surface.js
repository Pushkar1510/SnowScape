// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// A collidable horizontal top edge (e.g. an application window's frame top) carrying its
// own snow heightmap. Global (stage) coordinates. Pure JS.
// The heightmap is stored in surface-local columns, so moving the window moves its snow.

import {Heightmap} from './Heightmap.js';

export const edgeTaperFor = maxDepth => Math.max(12, 1.5 * maxDepth);

// Shake detection (see docs/PHYSICS.md §4). Velocity and |acceleration| are smoothed with
// exponential moving averages because window positions update at irregular input rates.
export const MOTION = Object.freeze({
    velocitySmoothing: 0.5,  // EMA weight of the newest velocity sample
    accelSmoothing: 0.3,     // EMA weight of the newest |acceleration| sample
    shedAccel: 9000,         // px/s²: below this, snow stays put
    shedAccelRange: 15000,   // px/s² above shedAccel for the full shed rate
    shedRate: 3,             // fraction of the bank per second at full shaking
});

export class Surface {
    constructor(id, x, y, width, columnWidth = 4, maxDepth = 16) {
        this.id = id;
        this.x = x;
        this.y = y;           // edge line; snow sits above it (smaller y)
        // Rounded shoulders: the cap tapers to 0 over ~1.5× the depth at each end.
        this.heightmap = new Heightmap(width, columnWidth, maxDepth, {edgeTaper: edgeTaperFor(maxDepth)});
        this.exposed = new Uint8Array(this.heightmap.columns).fill(1); // 1 = not covered
        this.order = 0;       // stacking index, higher = closer to the viewer
        this._px = x;         // position at the previous motion update
        this._py = y;
        this.vx = 0;          // smoothed window velocity (px/s)
        this.vy = 0;
        this._accel = 0;      // smoothed |acceleration| (px/s²)
    }

    /**
     * Update smoothed motion from the current position.
     * @returns {number} fraction of the bank to shed this frame (0 when calm)
     */
    updateMotion(dt) {
        if (!(dt > 0))
            return 0;
        const M = MOTION;
        const ivx = (this.x - this._px) / dt, ivy = (this.y - this._py) / dt;
        this._px = this.x;
        this._py = this.y;
        const nvx = this.vx + M.velocitySmoothing * (ivx - this.vx);
        const nvy = this.vy + M.velocitySmoothing * (ivy - this.vy);
        const a = Math.hypot(nvx - this.vx, nvy - this.vy) / dt;
        this.vx = nvx;
        this.vy = nvy;
        this._accel += M.accelSmoothing * (a - this._accel);
        const over = (this._accel - M.shedAccel) / M.shedAccelRange;
        if (over <= 0)
            return 0;
        return (over > 1 ? 1 : over) * M.shedRate * dt;
    }

    get width() {
        return this.heightmap.width;
    }

    setGeometry(x, y, width) {
        if (width !== this.heightmap.width) {
            // Keep snow on the edge that stayed put; cut-off snow spills off the moving side.
            const rightEdgeKept = Math.abs((x + width) - (this.x + this.heightmap.width)) < 1;
            const anchorRight = x !== this.x && rightEdgeKept;
            this.heightmap.resizeAnchored(width, anchorRight);
            this.exposed = new Uint8Array(this.heightmap.columns).fill(1);
        }
        this.x = x;
        this.y = y;
    }

    /**
     * Try to land a flake at global (gx) whose bottom moved from prevBottom to bottom
     * this step. Returns true (and deposits `area`) if it crossed the snow surface on an
     * exposed column.
     */
    tryLand(gx, prevBottom, bottom, area) {
        const lx = gx - this.x;
        const col = this.heightmap.columnAt(lx);
        if (col < 0 || this.exposed[col] === 0)
            return false;
        const top = this.y - this.heightmap.heightAt(lx);
        if (bottom < top || prevBottom > top + 2)
            return false; // not crossing (still above, or already below the edge)
        this.heightmap.deposit(lx, area);
        return true;
    }
}
