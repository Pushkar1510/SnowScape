import {test} from 'node:test';
import assert from 'node:assert/strict';

import {SurfaceSet, MAX_SURFACES} from '../src/core/SurfaceSet.js';
import {World, FIXED_STEP} from '../src/core/World.js';

const win = (id, x, y, width, height, eligible = true) => ({id, x, y, width, height, eligible});
const exposedRuns = s => {
    const runs = [];
    let start = -1;
    for (let c = 0; c <= s.exposed.length; c++) {
        const e = c < s.exposed.length && s.exposed[c] === 1;
        if (e && start < 0) start = c;
        if (!e && start >= 0) { runs.push([start, c]); start = -1; }
    }
    return runs;
};

test('sync creates, keeps and removes surfaces; snow persists across geometry changes', () => {
    const set = new SurfaceSet();
    set.sync([win(1, 0, 100, 400, 300), win(2, 500, 200, 200, 200)]);
    assert.equal(set.list.length, 2);
    set.get(1).heightmap.deposit(50, 40);
    const m = set.get(1).heightmap.mass();
    set.sync([win(1, 30, 120, 400, 300)]); // moved; window 2 closed
    assert.equal(set.list.length, 1);
    assert.equal(set.get(2), null);
    assert.equal(set.get(1).x, 30);
    assert.ok(Math.abs(set.get(1).heightmap.mass() - m) < 1e-3);
});

test('ineligible windows occlude but get no surface; surface count is capped', () => {
    const set = new SurfaceSet();
    set.sync([win(1, 0, 100, 400, 300), win(2, 0, 50, 100, 100, false)]);
    assert.equal(set.list.length, 1);
    assert.deepEqual(exposedRuns(set.get(1)), [[25, 100]]); // columns 0–24 covered by window 2
    const many = [];
    for (let i = 0; i < MAX_SURFACES + 10; i++) many.push(win(i, i * 10, 100, 50, 50));
    set.sync(many);
    assert.equal(set.list.length, MAX_SURFACES);
});

test('occlusion: only windows above, overlapping the snow band, cover columns', () => {
    const set = new SurfaceSet({maxDepth: 16});
    set.sync([
        win(1, 0, 300, 800, 400),   // bottom window, edge at y=300
        win(2, 200, 100, 200, 150), // above in stacking, ends at y=250: clear of band [284,300)
        win(3, 500, 290, 100, 300), // above, overlaps band at x 500–600
    ]);
    assert.deepEqual(exposedRuns(set.get(1)), [[0, 125], [150, 200]]);
    assert.deepEqual(exposedRuns(set.get(3)), [[0, 25]]);
    // Window 1 is below everything, so nothing it does affects window 2 or 3.
    assert.deepEqual(exposedRuns(set.get(2)), [[0, 50]]);
});

test('tryLand lands only on crossing an exposed column, topmost surface first', () => {
    const set = new SurfaceSet();
    set.sync([win(1, 0, 300, 400, 300), win(2, 0, 200, 400, 300)]); // 2 is above and higher
    assert.equal(set.tryLand(100, 190, 205, 5), true);
    assert.ok(set.get(2).heightmap.mass() > 0);
    assert.equal(set.get(1).heightmap.mass(), 0);
    assert.equal(set.tryLand(100, 250, 260, 5), false); // already below edge 2, inside its area
    assert.equal(set.tryLand(500, 290, 310, 5), false); // outside both spans
    set.enabled = false;
    assert.equal(set.tryLand(100, 190, 205, 5), false);
});

test('World: snow accumulates on a window edge and stays within its depth cap', () => {
    const set = new SurfaceSet({maxDepth: 12});
    set.sync([win(1, 100, 300, 600, 400)]);
    const w = new World({width: 800, height: 800, seed: 3});
    w.surfaces = set;
    w.intensity = 1;
    for (let i = 0; i < 60 * 60 * 5; i++) {
        w.advance(FIXED_STEP);
        if (i % 2 === 0) set.relax(0.8, 0.5);
    }
    const hm = set.get(1).heightmap;
    assert.ok(hm.mass() > 0);
    assert.ok(hm.peak() <= 12);
    assert.ok(Math.abs(hm.mass() + hm.discarded + hm.spillLeft + hm.spillRight - w.surfaceSettled) < 1e-2 * w.surfaceSettled);
});

test('World: surfaces use global coordinates via the region origin', () => {
    const set = new SurfaceSet();
    set.sync([win(1, 1920 + 100, 300, 600, 400)]); // on the second monitor
    const left = new World({width: 1920, height: 800, seed: 1});
    const right = new World({width: 1920, height: 800, seed: 2});
    right.setOrigin(1920, 0);
    left.surfaces = right.surfaces = set;
    left.intensity = right.intensity = 1;
    for (let i = 0; i < 60 * 60; i++) { left.advance(FIXED_STEP); right.advance(FIXED_STEP); }
    assert.equal(left.surfaceSettled, 0);
    assert.ok(right.surfaceSettled > 0);
});
