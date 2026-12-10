import {test} from 'node:test';
import assert from 'node:assert/strict';

import {Heightmap} from '../src/core/Heightmap.js';
import {emitMass} from '../src/core/Release.js';
import {Surface} from '../src/core/Surface.js';
import {SurfaceSet} from '../src/core/SurfaceSet.js';
import {WindowSnow} from '../src/core/WindowSnow.js';
import {World, FIXED_STEP} from '../src/core/World.js';

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);
const win = (id, x, y, width, height, extra = {}) => ({id, x, y, width, height, eligible: true, ...extra});

test('emitMass conserves mass; scarce slots give fewer, heavier clumps', () => {
    const w = new World({width: 800, height: 600, capacity: 50});
    w.intensity = 0;
    assert.equal(emitMass(w, 120, 100, 200, 100, 0, 0, 1000), 20); // 120 / minChunk 6
    close(w.particles.totalMass(), 120);
    const n = emitMass(w, 3000, 100, 200, 100, 0, 0, 1000);  // only 30 slots left
    assert.equal(n, 30);
    close(w.particles.totalMass(), 3120);
    const radii = Array.from(w.particles.radius.subarray(20, 50));
    assert.ok(radii.every(r => r === 5)); // heavy clumps hit the visual radius cap
});

test('emitMass with no free slot puts the mass on the floor', () => {
    const w = new World({width: 800, height: 600, capacity: 1});
    w.particles.spawn(0, 0, 0, 0, 1, 0, 30, 1);
    assert.equal(emitMass(w, 50, 100, 200, 100, 0, 0, 1000), 0);
    close(w.floor.mass(), 50);
    w.setFloorEnabled(false);
    emitMass(w, 50, 100, 200, 100, 0, 0, 1000);
    close(w.lost, 50);
});

test('resizeAnchored keeps snow on the fixed side and spills the cut part', () => {
    const hm = new Heightmap(400, 4, 100);
    for (let i = 0; i < hm.columns; i++) hm.h[i] = i < 50 ? 2 : 6; // left half 2, right half 6
    const m = hm.mass();
    hm.resizeAnchored(200, false);           // right edge moved in: keep the left part
    assert.equal(hm.h[0], 2);
    close(hm.mass() + hm.spillRight, m);
    const hm2 = new Heightmap(400, 4, 100);
    for (let i = 0; i < hm2.columns; i++) hm2.h[i] = i < 50 ? 2 : 6;
    hm2.resizeAnchored(200, true);           // left edge moved in: keep the right part
    assert.equal(hm2.h[0], 6);
    close(hm2.mass() + hm2.spillLeft, m);
    hm2.resizeAnchored(400, true);           // grow: new columns start bare, mass unchanged
    close(hm2.mass() + hm2.spillLeft, m);
});

test('Surface.updateMotion: calm and steady drags shed nothing, shaking sheds', () => {
    const s = new Surface(1, 0, 300, 400);
    const dt = 1 / 60;
    for (let i = 0; i < 120; i++) assert.equal(s.updateMotion(dt), 0); // still
    let shed = 0;
    for (let i = 0; i < 120; i++) { s.x += 800 * dt; shed += s.updateMotion(dt); } // steady 800 px/s
    // allow a little at the start of the drag, but nothing sustained
    let late = 0;
    for (let i = 0; i < 60; i++) { s.x += 800 * dt; late += s.updateMotion(dt); }
    assert.equal(late, 0);
    let shake = 0;
    for (let i = 0; i < 60; i++) { s.x += (i % 6 < 3 ? 1 : -1) * 1500 * dt; shake += s.updateMotion(dt); }
    assert.ok(shake > 0.5, `shake shed ${shake}`);
});

test('SurfaceSet: off-workspace windows keep snow; minimized/closed/maximized are released', () => {
    const set = new SurfaceSet();
    set.sync([win(1, 0, 300, 400, 300), win(2, 500, 300, 400, 300)]);
    set.get(1).heightmap.deposit(100, 50);
    set.get(2).heightmap.deposit(100, 50);
    let removed = set.sync([win(1, 0, 300, 400, 300, {active: false}), win(2, 500, 300, 400, 300)]);
    assert.equal(removed.length, 0);
    assert.equal(set.dormantCount, 1);
    removed = set.sync([win(1, 0, 300, 400, 300), win(2, 500, 300, 400, 300)]); // back
    assert.ok(set.get(1).heightmap.mass() > 0);
    removed = set.sync([win(1, 0, 300, 400, 300)]); // window 2 minimized/closed
    assert.deepEqual(removed.map(s => s.id), [2]);
    removed = set.sync([win(1, 0, 300, 400, 300, {eligible: false})]); // window 1 maximized
    assert.deepEqual(removed.map(s => s.id), [1]);
});

test('Mass is conserved end-to-end: snowfall, windows, shaking, spills, minimize', () => {
    const set = new SurfaceSet({maxDepth: 12});
    const w = new World({width: 800, height: 600, capacity: 400, seed: 21});
    w.surfaces = set;
    w.intensity = 1;
    const ws = new WindowSnow(set, () => w);
    const total = () => w.floor.mass() + w.floor.discarded + w.particles.totalMass() + w.lost + ws.lost +
        set.list.reduce((a, s) => a + s.heightmap.mass() + s.heightmap.discarded +
            s.heightmap.spillLeft + s.heightmap.spillRight, 0);
    let discardedByRemoved = 0;
    let x = 100;
    set.sync([win(1, x, 250, 400, 300)]);
    for (let i = 0; i < 60 * 240; i++) {
        if (i > 60 * 120 && i < 60 * 122) { // shake for 2 s
            x += (i % 6 < 3 ? 1 : -1) * 25;
            set.sync([win(1, x, 250, 400, 300)]);
        }
        if (i === 60 * 200) { // minimize
            const removed = set.sync([]);
            discardedByRemoved += removed.reduce((a, s) => a + s.heightmap.discarded, 0);
            ws.releaseRemoved(removed);
        }
        if (i === 60 * 160) set.sync([win(1, x, 250, 300, 300)]); // shrink
        ws.update(FIXED_STEP);
        w.advance(FIXED_STEP);
        if (i % 2) set.relax(0.8, 0.5);
    }
    assert.ok(ws.released > 0);
    close(total() + discardedByRemoved, w.spawned, 1e-3);
});
