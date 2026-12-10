// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Interactive window snow: releases settled snow from window surfaces as falling particles.
// Pure JS. Called by the controller once per frame (update) and after each window sync
// (releaseRemoved). See docs/PHYSICS.md §4–5.

import {emitMass, RELEASE} from './Release.js';

export const WINDOW_SNOW = Object.freeze({
    frameBudget: 200,      // max particles emitted per frame by all releases together
    spillMin: 2 * RELEASE.minChunk, // px² of edge spill gathered before it falls
    spillPerFrame: 40 * RELEASE.minChunk, // px² of edge spill released per side per frame
});

export class WindowSnow {
    /**
     * @param {import('./SurfaceSet.js').SurfaceSet} surfaces
     * @param {(gx: number, gy: number) => (import('./World.js').World|null)} worldAt
     *        world whose region contains a global point (null if none)
     */
    constructor(surfaces, worldAt) {
        this.surfaces = surfaces;
        this.worldAt = worldAt;
        this.lost = 0;       // px² with no world to fall into
        this.released = 0;   // px² released so far (diagnostics)
        this._budget = WINDOW_SNOW.frameBudget;
    }

    // Emit mass over a span; returns nothing, counts mass with no target world as lost.
    _emit(mass, gx0, gx1, gy, vx, vy, noLand) {
        if (!(mass > 0))
            return;
        const world = this.worldAt((gx0 + gx1) / 2, gy);
        if (!world) {
            this.lost += mass;
            return;
        }
        this._budget -= emitMass(world, mass, gx0, gx1, gy, vx, vy, Math.max(0, this._budget), noLand);
        this.released += mass;
    }

    _avgTop(s) {
        const hm = s.heightmap;
        return s.y - hm.mass() / Math.max(1, hm.width) - 2;
    }

    /** Drop all snow of surfaces whose windows were closed, minimized or maximized. */
    releaseRemoved(removed) {
        for (const s of removed) {
            const hm = s.heightmap;
            const mass = hm.mass() + hm.spillLeft + hm.spillRight;
            const y = this._avgTop(s);
            hm.clear();
            this._emit(mass, s.x, s.x + hm.width, y, s.vx, s.vy, 0.05);
        }
    }

    /** Per-frame: shake-shedding and edge spill for live surfaces. */
    update(dt) {
        this._budget = WINDOW_SNOW.frameBudget;
        const list = this.surfaces.list;
        const W = WINDOW_SNOW;
        for (let i = 0; i < list.length; i++) {
            const s = list[i];
            const hm = s.heightmap;
            const shed = s.updateMotion(dt);
            if (shed > 0) {
                const y = this._avgTop(s);
                this._emit(hm.removeFraction(shed), s.x, s.x + hm.width, y, s.vx, s.vy, 0.25);
            }
            if (hm.spillLeft >= W.spillMin) {
                const m = hm.takeSpill(0, W.spillPerFrame);
                this._emit(m, s.x - 6, s.x + 2, s.y - 4, s.vx - 15, s.vy, 0.15);
            }
            if (hm.spillRight >= W.spillMin) {
                const m = hm.takeSpill(1, W.spillPerFrame);
                this._emit(m, s.x + hm.width - 2, s.x + hm.width + 6, s.y - 4, s.vx + 15, s.vy, 0.15);
            }
        }
    }
}
