// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Occlusion of surface top edges by windows stacked above them. Pure JS.

/**
 * Mark which columns of each surface are exposed (not covered by a higher window).
 * A column is covered when a higher window overlaps the band of snow above the edge,
 * i.e. y ∈ [edgeY − maxDepth, edgeY), at that column's x.
 *
 * @param {Surface[]} surfaces each with .order (stacking; higher = on top)
 * @param {Array<{x:number,y:number,width:number,height:number,order:number}>} rects
 *        frame rects of all visible windows (occluders), with their stacking order
 */
export function computeExposure(surfaces, rects) {
    for (const s of surfaces) {
        const hm = s.heightmap;
        const cw = hm.columnWidth;
        const exposed = s.exposed;
        exposed.fill(1);
        const bandTop = s.y - hm.maxDepth;
        for (const r of rects) {
            if (r.order <= s.order)
                continue;
            if (r.y >= s.y || r.y + r.height <= bandTop)
                continue; // does not overlap the snow band vertically
            const from = Math.max(0, Math.floor((r.x - s.x) / cw));
            const to = Math.min(hm.columns, Math.ceil((r.x + r.width - s.x) / cw));
            for (let c = from; c < to; c++)
                exposed[c] = 0;
        }
    }
}
