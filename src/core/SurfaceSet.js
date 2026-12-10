// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// The set of window surfaces shared by all monitor Worlds. Pure JS.
// Structural changes (add/remove/geometry) happen on window events, not per frame;
// `list` is the dense array iterated in the frame path.

import {Surface, edgeTaperFor} from './Surface.js';
import {computeExposure} from './occlusion.js';

export const MAX_SURFACES = 64;

export class SurfaceSet {
    constructor({columnWidth = 4, maxDepth = 16} = {}) {
        this.columnWidth = columnWidth;
        this.maxDepth = maxDepth;
        this.enabled = true;
        this.list = [];
        this._byId = new Map();
        this._dormant = new Map(); // eligible windows on other workspaces
    }

    get(id) {
        return this._byId.get(id) ?? null;
    }

    /**
     * Replace the tracked set with `windows` (bottom→top stacking order), each
     * {id, x, y, width, height, eligible, active?}. `active` (default true) means "on the
     * active workspace". Active eligible windows get a live surface; every active window
     * occludes those below it. Eligible windows on other workspaces keep their snow dormant.
     * @returns {Surface[]} live surfaces whose window vanished, was minimized or became
     *          ineligible (e.g. maximized): the caller releases their snow
     */
    sync(windows) {
        const live = new Set();
        const dormant = new Set();
        const rects = [];
        let count = 0;
        for (let i = 0; i < windows.length; i++) {
            const w = windows[i];
            const active = w.active ?? true;
            if (active)
                rects.push({x: w.x, y: w.y, width: w.width, height: w.height, order: i});
            if (!w.eligible || w.width <= 0)
                continue;
            if (!active) {
                if (this._byId.has(w.id) || this._dormant.has(w.id))
                    dormant.add(w.id);
                continue;
            }
            if (count >= MAX_SURFACES)
                continue;
            let s = this._byId.get(w.id) ?? this._dormant.get(w.id);
            if (s) {
                s.setGeometry(w.x, w.y, w.width);
            } else {
                s = new Surface(w.id, w.x, w.y, w.width, this.columnWidth, this.maxDepth);
            }
            this._byId.set(w.id, s);
            this._dormant.delete(w.id);
            s.order = i;
            live.add(w.id);
            count++;
        }
        const removed = [];
        for (const [id, s] of this._byId) {
            if (live.has(id))
                continue;
            this._byId.delete(id);
            if (dormant.has(id))
                this._dormant.set(id, s); // moved to another workspace: keep its snow
            else
                removed.push(s);
        }
        for (const id of this._dormant.keys()) {
            if (!dormant.has(id))
                this._dormant.delete(id); // closed while on another workspace
        }
        this.list = [...this._byId.values()].sort((a, b) => b.order - a.order); // topmost first
        computeExposure(this.list, rects);
        for (const s of this.list)
            s.heightmap.dirty = true; // exposure or position may have changed: redraw banks
        return removed;
    }

    get dormantCount() {
        return this._dormant.size;
    }

    setMaxDepth(depth) {
        this.maxDepth = depth;
        for (const s of [...this.list, ...this._dormant.values()]) {
            s.heightmap.edgeTaper = edgeTaperFor(depth);
            s.heightmap.setMaxDepth(depth);
        }
    }

    /**
     * Land a flake on the first (topmost) surface it crosses this step.
     * @returns {boolean}
     */
    tryLand(gx, prevBottom, bottom, area) {
        if (!this.enabled)
            return false;
        const list = this.list;
        for (let i = 0; i < list.length; i++) {
            const s = list[i];
            if (gx < s.x || gx >= s.x + s.heightmap.width)
                continue;
            if (s.tryLand(gx, prevBottom, bottom, area))
                return true;
        }
        return false;
    }

    relax(slopeMax, rate) {
        for (let i = 0; i < this.list.length; i++)
            this.list[i].heightmap.relax(slopeMax, rate);
    }

    clearSnow() {
        for (const s of [...this.list, ...this._dormant.values()])
            s.heightmap.clear();
    }

    clear() {
        this._byId.clear();
        this._dormant.clear();
        this.list = [];
    }
}
