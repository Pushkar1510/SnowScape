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
    }

    get(id) {
        return this._byId.get(id) ?? null;
    }

    /**
     * Replace the tracked set with `windows` (bottom→top stacking order), each
     * {id, x, y, width, height, eligible}. Eligible windows get a surface (snow is kept
     * for windows that persist); every window occludes those below it.
     * @returns {Surface[]} surfaces that were removed (their snow is dropped)
     */
    sync(windows) {
        const keep = new Set();
        const rects = [];
        let count = 0;
        for (let i = 0; i < windows.length; i++) {
            const w = windows[i];
            rects.push({x: w.x, y: w.y, width: w.width, height: w.height, order: i});
            if (!w.eligible || count >= MAX_SURFACES || w.width <= 0)
                continue;
            let s = this._byId.get(w.id);
            if (s)
                s.setGeometry(w.x, w.y, w.width);
            else
                this._byId.set(w.id, s = new Surface(w.id, w.x, w.y, w.width, this.columnWidth, this.maxDepth));
            s.order = i;
            keep.add(w.id);
            count++;
        }
        const removed = [];
        for (const [id, s] of this._byId) {
            if (!keep.has(id)) {
                this._byId.delete(id);
                removed.push(s);
            }
        }
        this.list = [...this._byId.values()].sort((a, b) => b.order - a.order); // topmost first
        computeExposure(this.list, rects);
        for (const s of this.list)
            s.heightmap.dirty = true; // exposure or position may have changed: redraw banks
        return removed;
    }

    setMaxDepth(depth) {
        this.maxDepth = depth;
        for (const s of this.list) {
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
        for (const s of this.list)
            s.heightmap.clear();
    }

    clear() {
        this._byId.clear();
        this.list = [];
    }
}
