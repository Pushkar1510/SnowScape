// A collidable horizontal top edge (e.g. an application window's frame top) carrying its
// own snow heightmap. Global (stage) coordinates. Pure JS.
// The heightmap is stored in surface-local columns, so moving the window moves its snow.

import {Heightmap} from './Heightmap.js';

export const edgeTaperFor = maxDepth => Math.max(12, 1.5 * maxDepth);

export class Surface {
    constructor(id, x, y, width, columnWidth = 4, maxDepth = 16) {
        this.id = id;
        this.x = x;
        this.y = y;           // edge line; snow sits above it (smaller y)
        // Rounded shoulders: the cap tapers to 0 over ~1.5× the depth at each end.
        this.heightmap = new Heightmap(width, columnWidth, maxDepth, {edgeTaper: edgeTaperFor(maxDepth)});
        this.exposed = new Uint8Array(this.heightmap.columns).fill(1); // 1 = not covered
        this.order = 0;       // stacking index, higher = closer to the viewer
    }

    get width() {
        return this.heightmap.width;
    }

    setGeometry(x, y, width) {
        this.x = x;
        this.y = y;
        if (width !== this.heightmap.width) {
            this.heightmap.resize(width);
            this.exposed = new Uint8Array(this.heightmap.columns).fill(1);
        }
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
