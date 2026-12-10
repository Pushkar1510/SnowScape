// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Draws a snow heightmap (desktop floor or a window's top edge) as a smooth, organic
// snowbank in a thin strip whose bottom edge is the surface line. Banks change slowly, so
// the strip is repainted only when the heightmap is dirty and at most REDRAW_HZ times per
// second (Cairo cost stays small: a strip, not the full screen).

import Cairo from 'cairo';
import GLib from 'gi://GLib';
import St from 'gi://St';

const REDRAW_HZ = 10;
const HEADROOM = 6; // px above maxDepth for the highlight and anti-aliasing
const MIN_CHANGE = 0.15;     // px of average height change that justifies a repaint
const PATH_STRIDE = 2;       // contour sampled every 2nd column (smoothing hides the rest)
const OCCLUSION_TAPER = 16; // px over which a bank rounds off where another window covers it

function taper(dist) {
    if (dist >= OCCLUSION_TAPER)
        return 1;
    if (dist <= 0)
        return 0;
    const t = dist / OCCLUSION_TAPER;
    return Math.sqrt(1 - (1 - t) * (1 - t));
}

export class BankLayer {
    /**
     * @param {{heightmap: import('../core/Heightmap.js').Heightmap, exposed?: Uint8Array}} source
     *        object holding the heightmap and, optionally, a per-column exposure mask
     *        (columns with 0 are covered by another window and drawn empty)
     * @param {object} [opts]
     * @param {number} [opts.lumpiness=0] relative amplitude of the drawn surface undulation
     * @param {number} [opts.seed=0]      per-bank variation of the undulation
     * @param {number} [opts.cornerRadius=0] rounded top corners of the surface (px): the
     *        bank's underside follows them, so snow drapes over the corners
     */
    constructor(source, {lumpiness = 0, seed = 0, cornerRadius = 0} = {}) {
        this.source = source;
        this._cornerRadius = cornerRadius;
        this._base = null;   // Float32Array: per-column y of the surface line inside the strip
        this._stripH = 0;
        this._lumpiness = lumpiness;
        this._seed = seed;
        this._lumps = null;  // Float32Array in [-1, 1], fixed per column (render-only)
        this.enabled = true;
        this.suppressed = false; // hidden by the controller (e.g. fullscreen monitor)
        this.paintCost = 0;      // µs spent in repaints since the last stats read
        this.paintCount = 0;
        this._force = true;      // next update repaints regardless of the change size
        this._paintedMass = -1;  // heightmap mass at the last repaint
        this._since = 1;     // s since last repaint
        this._smooth = null; // Float32Array of display heights (visual smoothing only)
        this.actor = new St.DrawingArea({reactive: false, can_focus: false, track_hover: false});
        this._repaintId = this.actor.connect('repaint', area => this._paint(area));
    }

    /** Place the strip so its bottom edge lies on the surface line (global coordinates). */
    setBaseline(x, baselineY, width) {
        const hm = this.source.heightmap;
        const stripH = Math.ceil(hm.maxDepth * (1 + this._lumpiness) + HEADROOM);
        const below = Math.ceil(this._cornerRadius); // room for snow draping over corners
        this.actor.set_position(Math.round(x), Math.round(baselineY - stripH));
        this.actor.set_size(Math.max(1, Math.round(width)), stripH + below);
        if (!this._smooth || this._smooth.length !== hm.columns || this._stripH !== stripH) {
            this._stripH = stripH;
            this._smooth = new Float32Array(hm.columns);
            this._lumps = this._buildLumps(hm.columns, hm.columnWidth);
            this._base = this._buildBase(hm.columns, hm.columnWidth, Math.round(width), stripH);
        }
        this.forceRepaint();
    }

    /** Repaint at the next update even if the snow barely changed (geometry/occlusion). */
    forceRepaint() {
        this._force = true;
        this.source.heightmap.dirty = true;
    }

    // Surface line per column: flat at stripH, curving down over rounded corners.
    _buildBase(n, cw, width, stripH) {
        const base = new Float32Array(n);
        const rad = this._cornerRadius;
        for (let i = 0; i < n; i++) {
            const x = (i + 0.5) * cw;
            const d = Math.min(x, width - x); // px from the nearer end
            let drop = 0;
            if (rad > 0 && d < rad) {
                const u = rad - Math.max(0, d);
                drop = rad - Math.sqrt(rad * rad - u * u);
            }
            base[i] = stripH + drop;
        }
        return base;
    }

    // Gentle fixed undulation along the bank (surface-local, so it moves with the window).
    _buildLumps(n, cw) {
        const lumps = new Float32Array(n);
        if (this._lumpiness <= 0)
            return lumps;
        const k = this._seed * 0.6180339 % 1 * 2 * Math.PI;
        for (let i = 0; i < n; i++) {
            const x = i * cw;
            // Broad soft mounds (~150–400 px) with a little finer texture.
            lumps[i] = 0.5 * Math.sin(x / 61 + k) + 0.35 * Math.sin(x / 27 + 2.1 * k) +
                0.15 * Math.sin(x / 11 + 3.7 * k);
        }
        return lumps;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        this.forceRepaint();
    }

    setSuppressed(suppressed) {
        if (suppressed === this.suppressed)
            return;
        this.suppressed = suppressed;
        this.forceRepaint();
    }

    /** Call every frame with elapsed seconds; repaints only when needed. */
    update(dt) {
        this._since += dt;
        const hm = this.source.heightmap;
        if (!hm.dirty || this._since < 1 / REDRAW_HZ)
            return;
        hm.dirty = false;
        this._since = 0;
        const mass = hm.mass();
        // Skip repaints for imperceptible growth (average change below MIN_CHANGE px).
        if (!this._force && Math.abs(mass - this._paintedMass) < MIN_CHANGE * hm.width)
            return;
        this._force = false;
        this._paintedMass = mass;
        this.actor.visible = this.enabled && !this.suppressed && hm.peak() > 0.05;
        if (this.actor.visible) {
            const start = GLib.get_monotonic_time();
            this.actor.queue_repaint(); // St.DrawingArea paints synchronously here
            this.paintCost += GLib.get_monotonic_time() - start;
            this.paintCount++;
        }
    }

    /** @returns {[number, number]} [µs, repaints] since the previous call */
    takePaintStats() {
        const stats = [this.paintCost, this.paintCount];
        this.paintCost = 0;
        this.paintCount = 0;
        return stats;
    }

    _paint(area) {
        const cr = area.get_context();
        try {
            const [w] = area.get_surface_size();
            const hm = this.source.heightmap;
            const exposed = this.source.exposed ?? null;
            const n = hm.columns;
            const cw = hm.columnWidth;
            const src = hm.h;
            let s = this._smooth;
            if (!s || s.length !== n)
                s = this._smooth = new Float32Array(n);

            // 5-tap visual smoothing (rendering only; simulation heights are untouched).
            for (let i = 0; i < n; i++) {
                const a = src[i > 1 ? i - 2 : 0], b = src[i > 0 ? i - 1 : 0];
                const d = src[i < n - 1 ? i + 1 : n - 1], e = src[i < n - 2 ? i + 2 : n - 1];
                s[i] = (a + 4 * b + 6 * src[i] + 4 * d + e) / 16;
            }
            const lumps = this._lumps;
            if (lumps && lumps.length === n && this._lumpiness > 0) {
                const amp = this._lumpiness;
                for (let i = 0; i < n; i++)
                    s[i] *= 1 + amp * lumps[i]; // proportional: zero stays zero at the ends
            }
            if (exposed && exposed.length === n)
                this._applyOcclusion(s, exposed, n, cw);

            const base = this._base;
            if (!base || base.length !== n)
                return;
            const top = this._stripH - hm.maxDepth;
            this._tracePath(cr, s, base, n, cw, w, true);
            const grad = new Cairo.LinearGradient(0, top, 0, this._stripH);
            grad.addColorStopRGBA(0, 0.957, 0.973, 0.988, 0.97); // #F4F8FC
            grad.addColorStopRGBA(1, 0.863, 0.902, 0.941, 0.97); // #DCE6F0
            cr.setSource(grad);
            cr.fill();

            this._tracePath(cr, s, base, n, cw, w, false);
            cr.setSourceRGBA(1, 1, 1, 0.9);
            cr.setLineWidth(1);
            cr.stroke();
        } finally {
            cr.$dispose();
        }
    }

    // Covered columns draw nothing; columns next to a covered run round off over
    // OCCLUSION_TAPER px (quarter ellipse) instead of ending in a sheer wall.
    _applyOcclusion(s, exposed, n, cw) {
        let dist = Infinity; // px from the nearest covered column, scanning left→right
        for (let i = 0; i < n; i++) {
            dist = exposed[i] === 0 ? 0 : dist + cw;
            s[i] *= taper(dist);
        }
        dist = Infinity;
        for (let i = n - 1; i >= 0; i--) {
            dist = exposed[i] === 0 ? 0 : dist + cw;
            s[i] *= taper(dist);
        }
    }

    // Smooth contour through column centres using midpoint Bézier curves.
    // Smooth top contour (surface line minus snow height) through column centres using
    // midpoint Bézier curves; when closed, the underside follows the surface line back,
    // including any rounded corners.
    _tracePath(cr, s, base, n, cw, w, closed) {
        const yAt = i => base[i] - s[i];
        const edge = this._stripH + this._cornerRadius; // surface line at x = 0 and x = w
        if (closed) {
            cr.moveTo(0, edge);
            cr.lineTo(0, Math.min(edge, yAt(0)));
        } else {
            cr.moveTo(0, Math.min(edge, yAt(0)));
        }
        const stride = n > 32 ? PATH_STRIDE : 1;
        let i = 0;
        for (; i + stride < n; i += stride) {
            const j = i + stride;
            const x0 = (i + 0.5) * cw, x1 = (j + 0.5) * cw;
            cr.curveTo(x0, yAt(i), x0, yAt(i), (x0 + x1) / 2, (yAt(i) + yAt(j)) / 2);
        }
        if (i < n - 1) {
            const x0 = (i + 0.5) * cw;
            cr.curveTo(x0, yAt(i), x0, yAt(i), (n - 0.5) * cw, yAt(n - 1));
        }
        cr.lineTo(w, Math.min(edge, yAt(n - 1)));
        if (closed) {
            cr.lineTo(w, edge);
            for (let i = n - 1; i >= 0; i--)
                cr.lineTo((i + 0.5) * cw, base[i]);
            cr.closePath();
        }
    }

    destroy() {
        if (!this.actor)
            return;
        this.actor.disconnect(this._repaintId);
        this.actor.destroy();
        this.actor = null;
        this.source = null;
        this._smooth = null;
    }
}
