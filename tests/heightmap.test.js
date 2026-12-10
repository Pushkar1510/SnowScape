import {test} from 'node:test';
import assert from 'node:assert/strict';

import {Heightmap} from '../src/core/Heightmap.js';
import {World, FIXED_STEP} from '../src/core/World.js';
import {Random} from '../src/utils/Random.js';

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);

test('deposit conserves mass, including at the edges', () => {
    const hm = new Heightmap(400, 4, 1000);
    hm.deposit(200, 10);
    hm.deposit(0, 10);     // left edge
    hm.deposit(399, 10);   // right edge
    close(hm.mass(), 30);
    assert.equal(hm.deposit(-1, 10), false);
    assert.equal(hm.deposit(400, 10), false);
    close(hm.mass(), 30);
    assert.ok(hm.dirty);
});

test('relax conserves mass and enforces the angle of repose', () => {
    const hm = new Heightmap(400, 4, 1000);
    for (let i = 0; i < 200; i++) hm.deposit(200, 20); // tall spike
    const m = hm.mass();
    for (let k = 0; k < 2000; k++) hm.relax(0.8, 0.5);
    close(hm.mass(), m);
    for (let i = 0; i < hm.columns - 1; i++)
        assert.ok(Math.abs(hm.h[i] - hm.h[i + 1]) <= 0.8 * 4 + 0.05, `slope at ${i}`);
});

test('depth cap clamps and accounts for discarded mass', () => {
    const hm = new Heightmap(40, 4, 5);
    for (let i = 0; i < 100; i++) hm.deposit(20, 10);
    assert.ok(hm.peak() <= 5);
    close(hm.mass() + hm.discarded, 1000);
    const before = hm.mass();
    hm.setMaxDepth(2);
    assert.ok(hm.peak() <= 2);
    close(hm.mass() + hm.discarded, 1000);
    assert.ok(hm.mass() < before);
});

test('resize preserves mass (shrink and grow)', () => {
    const rnd = new Random(7);
    const hm = new Heightmap(1000, 4, 1e9);
    for (let i = 0; i < 500; i++) hm.deposit(rnd.range(0, 1000), rnd.range(1, 30));
    const m = hm.mass();
    hm.resize(613);
    close(hm.mass(), m);
    hm.resize(1920);
    close(hm.mass(), m);
    assert.equal(hm.columns, 480);
});

test('heightAt interpolates and clamps', () => {
    const hm = new Heightmap(8, 4, 100); // 2 columns, centres at x=2 and x=6
    hm.h[0] = 0; hm.h[1] = 10;
    assert.equal(hm.heightAt(0), 0);
    assert.equal(hm.heightAt(4), 5);
    assert.equal(hm.heightAt(8), 10);
    hm.clear();
    assert.equal(hm.mass(), 0);
});

test('World: flakes settle on the floor; settled + discarded mass matches the heightmap', () => {
    const w = new World({width: 800, height: 600, seed: 11});
    w.intensity = 1;
    for (let i = 0; i < 60 * 120; i++) w.advance(FIXED_STEP);
    assert.ok(w.floor.mass() > 0);
    close(w.floor.mass() + w.floor.discarded, w.settled);
    // No live flake below the snow surface.
    const {x, y, count} = w.particles;
    for (let j = 0; j < count; j++)
        if (x[j] >= 0 && x[j] < 800)
            assert.ok(y[j] <= w.floorY - w.floor.heightAt(x[j]) + 4);
});

test('World: banks stay bounded by maxDepth over a long blizzard', () => {
    const w = new World({width: 400, height: 300, seed: 2});
    w.intensity = 1;
    w.floor.setMaxDepth(20);
    for (let i = 0; i < 60 * 60 * 20; i++) w.advance(FIXED_STEP); // 20 simulated minutes
    assert.ok(w.floor.peak() <= 20);
    assert.ok(w.floor.discarded > 0);
});

test('World: floor placement, disabling and clearing', () => {
    const w = new World({width: 400, height: 300, seed: 4});
    w.setFloorY(250);
    w.intensity = 1;
    for (let i = 0; i < 60 * 60; i++) w.advance(FIXED_STEP);
    assert.ok(w.floor.mass() > 0);
    w.clearSnow();
    assert.equal(w.floor.mass(), 0);
    w.setFloorEnabled(false);
    for (let i = 0; i < 60 * 60; i++) w.advance(FIXED_STEP);
    assert.equal(w.floor.mass(), 0);
    w.setFloorY(9999);
    assert.equal(w.floorY, 300);
});

test('edge taper: rounded caps fall to zero at both ends, full depth in the middle', () => {
    const hm = new Heightmap(400, 4, 16, {edgeTaper: 24});
    const n = hm.columns;
    assert.ok(hm.caps[0] < 0.5 * 16 && hm.caps[n - 1] < 0.5 * 16);
    assert.equal(hm.caps[Math.floor(n / 2)], 16);
    for (let i = 1; i < 6; i++) assert.ok(hm.caps[i] >= hm.caps[i - 1]); // monotone shoulder
    for (let k = 0; k < 2000; k++) { hm.deposit(2 + (k * 37) % 396, 20); hm.relax(0.8, 0.5); }
    for (let i = 0; i < n; i++) assert.ok(hm.h[i] <= hm.caps[i] + 1e-4, `col ${i}`);
    close(hm.mass() + hm.discarded + hm.spillLeft + hm.spillRight, 2000 * 20);
    assert.ok(hm.spillLeft > 0 && hm.spillRight > 0);
    assert.ok(hm.h[0] < hm.h[Math.floor(n / 2)]);
});

test('no taper by default (floor keeps full-height ends)', () => {
    const hm = new Heightmap(400, 4, 40);
    assert.equal(hm.caps[0], 40);
    assert.equal(hm.caps[hm.columns - 1], 40);
});
