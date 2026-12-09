// One non-reactive St.DrawingArea per monitor that paints a World's flakes with Cairo.
// Flakes are grouped into three size bands so each band is a single fill() call.

import St from 'gi://St';

const TWO_PI = Math.PI * 2;
// [upper radius bound, alpha]: small flakes are fainter, a cheap depth cue
const BANDS = [[1.6, 0.55], [2.6, 0.78], [Infinity, 0.93]];

export class SnowLayer {
    constructor(world, monitor) {
        this.world = world;
        this.actor = new St.DrawingArea({reactive: false, can_focus: false, track_hover: false});
        this._repaintId = this.actor.connect('repaint', area => this._paint(area));
        this.setGeometry(monitor);
    }

    setGeometry({x, y, width, height}) {
        this.actor.set_position(x, y);
        this.actor.set_size(width, height);
        this.world.resize(width, height);
    }

    queueRedraw() {
        this.actor.queue_repaint();
    }

    _paint(area) {
        const cr = area.get_context();
        try {
            const p = this.world.particles;
            const {x, y, radius, count} = p;
            let lower = 0;
            for (const [upper, alpha] of BANDS) {
                let any = false;
                for (let i = 0; i < count; i++) {
                    const r = radius[i];
                    if (r < lower || r >= upper)
                        continue;
                    cr.newSubPath();
                    cr.arc(x[i], y[i], r, 0, TWO_PI);
                    any = true;
                }
                if (any) {
                    cr.setSourceRGBA(1, 1, 1, alpha);
                    cr.fill();
                }
                lower = upper;
            }
        } finally {
            cr.$dispose();
        }
    }

    destroy() {
        if (!this.actor)
            return;
        this.actor.disconnect(this._repaintId);
        this.actor.destroy();
        this.actor = null;
        this.world = null;
    }
}
