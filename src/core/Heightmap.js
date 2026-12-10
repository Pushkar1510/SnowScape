// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// 1-D column heightmap for accumulated snow. Pure JS, no allocation after construction
// (except resize). Mass is "area": Σ h[i] · columnWidth (px²). See docs/PHYSICS.md §3.
//
// Mass is conserved by deposit() and relax(); the only sinks are the depth cap (counted
// in `discarded`) and clear().
//
// Optional edge taper (window ledges): the cap falls to zero at both ends along a
// quarter-ellipse over `edgeTaper` px, so banks get rounded shoulders. Snow above the
// tapered cap "slides off the edge": it accumulates in `spillLeft` / `spillRight` (px²) for
// the caller to release as falling particles. Only excess over the full depth cap (middle
// columns) is discarded.

export class Heightmap {
    /**
     * @param {number} width       surface width (px)
     * @param {number} columnWidth px per column
     * @param {number} maxDepth    depth cap (px)
     * @param {object} [opts]
     * @param {number} [opts.edgeTaper=0] px over which the cap rounds off to 0 at each end
     */
    constructor(width, columnWidth = 4, maxDepth = 40, {edgeTaper = 0} = {}) {
        this.columnWidth = columnWidth;
        this.maxDepth = maxDepth;
        this.edgeTaper = edgeTaper;
        this.discarded = 0; // px² removed by the cap
        this.spillLeft = 0;  // px² that slid off the left end, awaiting release
        this.spillRight = 0; // px² that slid off the right end, awaiting release
        this.dirty = false; // set on any change; cleared by the renderer
        this._alloc(width);
    }

    _alloc(width) {
        this.width = width;
        this.columns = Math.max(1, Math.ceil(width / this.columnWidth));
        this.h = new Float32Array(this.columns);
        this.caps = new Float32Array(this.columns);
        this._computeCaps();
    }

    _computeCaps() {
        const n = this.columns, cw = this.columnWidth, taper = this.edgeTaper;
        for (let i = 0; i < n; i++) {
            let cap = this.maxDepth;
            if (taper > 0) {
                // Distance from the column centre to the nearer end, in px.
                const d = Math.min(i + 0.5, n - i - 0.5) * cw;
                const t = Math.min(1, d / taper);
                cap *= Math.sqrt(1 - (1 - t) * (1 - t)); // quarter ellipse
            }
            this.caps[i] = cap;
        }
    }

    /** Resize to a new width, resampling so total mass is preserved (up to the cap). */
    resize(width) {
        if (width === this.width)
            return;
        const old = this.h;
        const oldCols = this.columns;
        this._alloc(width);
        const n = this.columns;
        // Mass-preserving box resample: new column i takes the overlap-weighted mass of the
        // old columns covering the proportionally same span (overlap measured in old columns;
        // equal column widths make mass/columnWidth a plain sum).
        const ratio = oldCols / n;
        for (let i = 0; i < n; i++) {
            const a = i * ratio, b = (i + 1) * ratio;
            let sum = 0;
            for (let j = Math.floor(a); j < Math.ceil(b) && j < oldCols; j++) {
                const overlap = Math.min(b, j + 1) - Math.max(a, j);
                if (overlap > 0)
                    sum += old[j] * overlap;
            }
            this.h[i] = this._capped(sum, i);
        }
        this.dirty = true;
    }

    _capped(v, i) {
        const cap = this.caps[i];
        if (v > cap) {
            const excess = (v - cap) * this.columnWidth;
            if (cap < this.maxDepth - 1e-6) { // tapered end: the snow slides off that side
                if (i < this.columns / 2)
                    this.spillLeft += excess;
                else
                    this.spillRight += excess;
            } else {
                this.discarded += excess;
            }
            return cap;
        }
        return v;
    }

    /**
     * Resize keeping snow where it is on the side that did not move (window resize).
     * Columns cut off on the moving side go to that side's spill; nothing is lost.
     * @param {number} width
     * @param {boolean} anchorRight true if the right edge stayed put (left edge moved)
     */
    resizeAnchored(width, anchorRight) {
        if (width === this.width)
            return;
        const old = this.h;
        const oldCols = this.columns;
        this._alloc(width);
        const n = this.columns;
        const shift = anchorRight ? oldCols - n : 0; // old index = new index + shift
        let cut = 0;
        for (let j = 0; j < oldCols; j++) {
            const i = j - shift;
            if (i >= 0 && i < n)
                this.h[i] = old[j];
            else
                cut += old[j] * this.columnWidth;
        }
        if (anchorRight)
            this.spillLeft += cut;
        else
            this.spillRight += cut;
        for (let i = 0; i < n; i++)
            this.h[i] = this._capped(this.h[i], i);
        this.dirty = true;
    }

    /** Take up to `max` px² of spill from one side (0 = left, 1 = right). */
    takeSpill(side, max = Infinity) {
        const have = side === 0 ? this.spillLeft : this.spillRight;
        const taken = have < max ? have : max;
        if (side === 0)
            this.spillLeft -= taken;
        else
            this.spillRight -= taken;
        return taken;
    }

    /**
     * Remove `fraction` (0…1) of every column's snow, e.g. when shaken off.
     * @returns {number} px² removed
     */
    removeFraction(fraction) {
        if (!(fraction > 0))
            return 0;
        const f = fraction > 1 ? 1 : fraction;
        let removed = 0;
        for (let i = 0; i < this.columns; i++) {
            const d = this.h[i] * f;
            this.h[i] -= d;
            removed += d;
        }
        if (removed > 0)
            this.dirty = true;
        return removed * this.columnWidth;
    }

    setMaxDepth(depth) {
        this.maxDepth = depth;
        this._computeCaps();
        for (let i = 0; i < this.columns; i++)
            this.h[i] = this._capped(this.h[i], i);
        this.dirty = true;
    }

    /** Column index for x, or -1 if outside the surface. */
    columnAt(x) {
        if (x < 0 || x >= this.width)
            return -1;
        return (x / this.columnWidth) | 0;
    }

    /** Snow height (px) at x, linearly interpolated between column centres. */
    heightAt(x) {
        const n = this.columns;
        const f = x / this.columnWidth - 0.5;
        if (f <= 0)
            return this.h[0];
        if (f >= n - 1)
            return this.h[n - 1];
        const i = f | 0;
        const t = f - i;
        return this.h[i] * (1 - t) + this.h[i + 1] * t;
    }

    /** Add `area` px² of snow centred on x, spread over 3 columns (¼ ½ ¼). */
    deposit(x, area) {
        const i = this.columnAt(x);
        if (i < 0 || !(area > 0))
            return false;
        const dh = area / this.columnWidth;
        const n = this.columns;
        let centre = 0.5 * dh;
        if (i > 0)
            this.h[i - 1] = this._capped(this.h[i - 1] + 0.25 * dh, i - 1);
        else
            centre += 0.25 * dh;
        if (i < n - 1)
            this.h[i + 1] = this._capped(this.h[i + 1] + 0.25 * dh, i + 1);
        else
            centre += 0.25 * dh;
        this.h[i] = this._capped(this.h[i] + centre, i);
        this.dirty = true;
        return true;
    }

    /**
     * Angle-of-repose relaxation: where neighbouring columns differ by more than
     * slopeMax · columnWidth, move snow downhill. Conserves mass, except snow pushed over
     * a tapered edge cap, which is counted in `discarded`.
     */
    relax(slopeMax = 0.8, rate = 0.5) {
        const h = this.h;
        const limit = slopeMax * this.columnWidth;
        let moved = false;
        for (let i = 0; i < this.columns - 1; i++) {
            const diff = h[i] - h[i + 1];
            const excess = (diff > 0 ? diff : -diff) - limit;
            if (excess <= 0)
                continue;
            const t = excess * 0.5 * rate;
            if (diff > 0) {
                h[i] -= t;
                h[i + 1] = this._capped(h[i + 1] + t, i + 1); // may spill off a tapered edge
            } else {
                h[i] = this._capped(h[i] + t, i);
                h[i + 1] -= t;
            }
            moved = true;
        }
        if (moved)
            this.dirty = true;
        return moved;
    }

    /** Total settled snow (px²). */
    mass() {
        let s = 0;
        for (let i = 0; i < this.columns; i++)
            s += this.h[i];
        return s * this.columnWidth;
    }

    /** Tallest column (px). */
    peak() {
        let m = 0;
        for (let i = 0; i < this.columns; i++)
            if (this.h[i] > m)
                m = this.h[i];
        return m;
    }

    clear() {
        this.spillLeft = 0;
        this.spillRight = 0;
        this.h.fill(0);
        this.dirty = true;
    }
}
