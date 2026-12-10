// 1-D column heightmap for accumulated snow. Pure JS, no allocation after construction
// (except resize). Mass is "area": Σ h[i] · columnWidth (px²). See docs/PHYSICS.md §3.
//
// Mass is conserved by deposit() and relax(); the only sinks are the depth cap (counted
// in `discarded`) and clear().

export class Heightmap {
    /**
     * @param {number} width       surface width (px)
     * @param {number} columnWidth px per column
     * @param {number} maxDepth    depth cap (px)
     */
    constructor(width, columnWidth = 4, maxDepth = 40) {
        this.columnWidth = columnWidth;
        this.maxDepth = maxDepth;
        this.discarded = 0; // px² removed by the cap
        this.dirty = false; // set on any change; cleared by the renderer
        this._alloc(width);
    }

    _alloc(width) {
        this.width = width;
        this.columns = Math.max(1, Math.ceil(width / this.columnWidth));
        this.h = new Float32Array(this.columns);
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
            this.h[i] = this._capped(sum);
        }
        this.dirty = true;
    }

    _capped(v) {
        if (v > this.maxDepth) {
            this.discarded += (v - this.maxDepth) * this.columnWidth;
            return this.maxDepth;
        }
        return v;
    }

    setMaxDepth(depth) {
        this.maxDepth = depth;
        for (let i = 0; i < this.columns; i++)
            this.h[i] = this._capped(this.h[i]);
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
            this.h[i - 1] = this._capped(this.h[i - 1] + 0.25 * dh);
        else
            centre += 0.25 * dh;
        if (i < n - 1)
            this.h[i + 1] = this._capped(this.h[i + 1] + 0.25 * dh);
        else
            centre += 0.25 * dh;
        this.h[i] = this._capped(this.h[i] + centre);
        this.dirty = true;
        return true;
    }

    /**
     * Angle-of-repose relaxation: where neighbouring columns differ by more than
     * slopeMax · columnWidth, move snow downhill. Conserves mass exactly.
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
                h[i + 1] += t;
            } else {
                h[i] += t;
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
        this.h.fill(0);
        this.dirty = true;
    }
}
