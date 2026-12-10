// Draws a floor heightmap as a smooth, organic snowbank in a thin strip just above the
// floor. Banks change slowly, so the strip is repainted only when the heightmap is dirty
// and at most REDRAW_HZ times per second (Cairo cost stays tiny: strip, not full screen).

import Cairo from 'cairo';
import St from 'gi://St';

const REDRAW_HZ = 10;
const HEADROOM = 6; // px above maxDepth for the highlight/anti-aliasing

export class BankLayer {
    /** @param {import('../core/World.js').World} world */
    constructor(world) {
        this.world = world;
        this._since = 1;      // s since last repaint
        this._smooth = null;  // Float32Array of display heights (visual smoothing only)
        this.actor = new St.DrawingArea({reactive: false, can_focus: false, track_hover: false});
        this._repaintId = this.actor.connect('repaint', area => this._paint(area));
    }

    /** Position the strip so its bottom edge is the floor line. */
    setGeometry(monitor) {
        const world = this.world;
        const stripH = Math.ceil(world.floor.maxDepth + HEADROOM);
        this.actor.set_position(monitor.x, monitor.y + world.floorY - stripH);
        this.actor.set_size(monitor.width, stripH);
        if (!this._smooth || this._smooth.length !== world.floor.columns)
            this._smooth = new Float32Array(world.floor.columns);
        world.floor.dirty = true;
    }

    /** Call every frame with elapsed seconds; repaints only when needed. */
    update(dt) {
        this._since += dt;
        const floor = this.world.floor;
        if (!floor.dirty || this._since < 1 / REDRAW_HZ)
            return;
        floor.dirty = false;
        this._since = 0;
        this.actor.visible = this.world.floorEnabled && floor.peak() > 0.05;
        if (this.actor.visible)
            this.actor.queue_repaint();
    }

    _paint(area) {
        const cr = area.get_context();
        try {
            const [w, hgt] = area.get_surface_size();
            const floor = this.world.floor;
            const n = floor.columns;
            const cw = floor.columnWidth;
            const src = floor.h;
            const s = this._smooth;
            if (!s || s.length !== n)
                return;

            // 5-tap visual smoothing (rendering only; simulation heights are untouched).
            for (let i = 0; i < n; i++) {
                const a = src[i > 1 ? i - 2 : 0], b = src[i > 0 ? i - 1 : 0];
                const d = src[i < n - 1 ? i + 1 : n - 1], e = src[i < n - 2 ? i + 2 : n - 1];
                s[i] = (a + 4 * b + 6 * src[i] + 4 * d + e) / 16;
            }

            this._tracePath(cr, s, n, cw, w, hgt, true);
            const grad = new Cairo.LinearGradient(0, hgt - floor.maxDepth, 0, hgt);
            grad.addColorStopRGBA(0, 0.957, 0.973, 0.988, 0.97); // #F4F8FC
            grad.addColorStopRGBA(1, 0.863, 0.902, 0.941, 0.97); // #DCE6F0
            cr.setSource(grad);
            cr.fill();

            this._tracePath(cr, s, n, cw, w, hgt, false);
            cr.setSourceRGBA(1, 1, 1, 0.9);
            cr.setLineWidth(1);
            cr.stroke();
        } finally {
            cr.$dispose();
        }
    }

    // Smooth contour through column centres using midpoint Bézier curves.
    _tracePath(cr, s, n, cw, w, hgt, closed) {
        const yAt = i => hgt - s[i];
        if (closed) {
            cr.moveTo(0, hgt);
            cr.lineTo(0, yAt(0));
        } else {
            cr.moveTo(0, yAt(0));
        }
        for (let i = 0; i < n - 1; i++) {
            const x0 = (i + 0.5) * cw, x1 = (i + 1.5) * cw;
            const mx = (x0 + x1) / 2, my = (yAt(i) + yAt(i + 1)) / 2;
            cr.curveTo(x0, yAt(i), x0, yAt(i), mx, my);
        }
        cr.lineTo(w, yAt(n - 1));
        if (closed) {
            cr.lineTo(w, hgt);
            cr.closePath();
        }
    }

    destroy() {
        if (!this.actor)
            return;
        this.actor.disconnect(this._repaintId);
        this.actor.destroy();
        this.actor = null;
        this.world = null;
        this._smooth = null;
    }
}
