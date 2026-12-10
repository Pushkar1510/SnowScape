import {test} from 'node:test';
import assert from 'node:assert/strict';

import {Random} from '../src/utils/Random.js';
import {Disposer} from '../src/utils/Disposer.js';
import {ParticlePool} from '../src/core/ParticlePool.js';
import {Wind, MAX_WIND_SPEED} from '../src/core/Wind.js';
import {World, FIXED_STEP, MAX_SUBSTEPS, PARAMS} from '../src/core/World.js';

test('Random is deterministic per seed and within [0,1)', () => {
    const a = new Random(42), b = new Random(42), c = new Random(43);
    let differs = false;
    for (let i = 0; i < 1000; i++) {
        const va = a.next();
        assert.equal(va, b.next());
        assert.ok(va >= 0 && va < 1);
        if (va !== c.next()) differs = true;
    }
    assert.ok(differs);
});

test('Disposer runs LIFO and isolates errors', () => {
    const d = new Disposer();
    const order = [];
    d.add(() => order.push(1));
    d.add(() => { throw new Error('boom'); });
    d.add(() => order.push(3));
    const errors = d.dispose();
    assert.deepEqual(order, [3, 1]);
    assert.equal(errors.length, 1);
    assert.equal(d.size, 0);
});

test('Disposer.connect disconnects the returned id', () => {
    const calls = [];
    const target = {connect: () => 7, disconnect: id => calls.push(id)};
    const d = new Disposer();
    assert.equal(d.connect(target, 'x', () => {}), 7);
    d.dispose();
    assert.deepEqual(calls, [7]);
});

test('ParticlePool respects capacity and swap-removes', () => {
    const p = new ParticlePool(3);
    assert.equal(p.spawn(1, 0, 0, 0, 1, 0), 0);
    assert.equal(p.spawn(2, 0, 0, 0, 1, 0), 1);
    assert.equal(p.spawn(3, 0, 0, 0, 1, 0), 2);
    assert.equal(p.spawn(4, 0, 0, 0, 1, 0), -1);
    p.remove(0);
    assert.equal(p.count, 2);
    assert.equal(p.x[0], 3);
    assert.equal(p.x[1], 2);
    p.clear();
    assert.equal(p.count, 0);
    assert.throws(() => new ParticlePool(0), RangeError);
});

test('Wind is bounded and continuous', () => {
    const w = new Wind(new Random(1));
    w.strength = 1;
    w.gustiness = 1;
    let prev = w.value(0, 300);
    for (let t = 0.01; t < 600; t += 0.01) {
        const v = w.value(t, 300);
        assert.ok(Math.abs(v) < MAX_WIND_SPEED + 40);
        assert.ok(Math.abs(v - prev) < 2, 'wind jumps');
        prev = v;
    }
});

test('World never exceeds its capacity or limit', () => {
    const w = new World({width: 1920, height: 1080, capacity: 200, seed: 3});
    w.intensity = 1;
    for (let i = 0; i < 3000; i++) {
        w.advance(FIXED_STEP);
        assert.ok(w.particles.count <= 200);
    }
    assert.equal(w.particles.count, 200);
    w.setLimit(50);
    for (let i = 0; i < 3000; i++) w.advance(FIXED_STEP);
    assert.ok(w.particles.count <= 200);
    w.setLimit(10_000);
    assert.equal(w.limit, 200);
});

test('World is deterministic for the same seed', () => {
    const run = () => {
        const w = new World({width: 800, height: 600, seed: 9});
        for (let i = 0; i < 600; i++) w.advance(FIXED_STEP);
        return Array.from(w.particles.x.subarray(0, w.particles.count));
    };
    assert.deepEqual(run(), run());
});

test('World clamps substeps after a stall', () => {
    const w = new World({width: 800, height: 600});
    assert.equal(w.advance(5), MAX_SUBSTEPS);
    assert.equal(w.advance(FIXED_STEP * 1.01), 1);
    assert.equal(w.advance(0), 0);
    assert.equal(w.advance(NaN), 0);
});

test('Flakes stay within wrap bounds, fall downward and leave at the bottom', () => {
    const w = new World({width: 400, height: 300, capacity: 500, seed: 5});
    w.intensity = 1;
    w.wind.strength = 1;
    for (let i = 0; i < 60 * 60; i++) {
        w.advance(FIXED_STEP);
        const {x, y, radius, count} = w.particles;
        for (let j = 0; j < count; j++) {
            assert.ok(x[j] >= -PARAMS.wrapMargin - 5 && x[j] <= 400 + PARAMS.wrapMargin + 5);
            assert.ok(y[j] - radius[j] <= 300 + 5);
        }
    }
    assert.ok(w.particles.count > 0 && w.particles.count < 500);
    const vy = w.particles.vy.subarray(0, w.particles.count);
    assert.ok(vy.every(v => v > 0 && v <= PARAMS.vTermMax + 1));
});

test('Zero intensity spawns nothing; clear empties the world', () => {
    const w = new World({width: 400, height: 300});
    w.intensity = 0;
    for (let i = 0; i < 600; i++) w.advance(FIXED_STEP);
    assert.equal(w.particles.count, 0);
    w.intensity = 1;
    for (let i = 0; i < 60; i++) w.advance(FIXED_STEP);
    assert.ok(w.particles.count > 0);
    w.clear();
    assert.equal(w.particles.count, 0);
});

import {buildFlakeSprite, SPRITE_SIZE} from '../src/rendering/flakeSprite.js';

test('Flake sprite is premultiplied white, opaque centre, transparent corners', () => {
    const d = buildFlakeSprite();
    assert.equal(d.length, SPRITE_SIZE * SPRITE_SIZE * 4);
    const at = (x, y) => (y * SPRITE_SIZE + x) * 4;
    const c = at(SPRITE_SIZE / 2, SPRITE_SIZE / 2);
    assert.equal(d[c + 3], 255);
    assert.equal(d[at(0, 0) + 3], 0);
    for (let i = 0; i < d.length; i += 4)
        assert.ok(d[i] === d[i + 3] && d[i + 1] === d[i + 3] && d[i + 2] === d[i + 3]);
});
