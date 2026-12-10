import {test} from 'node:test';
import assert from 'node:assert/strict';

import {QualityGovernor, GOVERNOR} from '../src/core/QualityGovernor.js';

const run = (g, costMs, seconds, dt = 1 / 60) => {
    for (let t = 0; t < seconds; t += dt) g.sample(costMs, dt);
};

test('cheap frames keep full quality', () => {
    const g = new QualityGovernor();
    run(g, 0.5, 60);
    assert.equal(g.scale, 1);
});

test('sustained overload steps quality down, never below the minimum', () => {
    const g = new QualityGovernor();
    run(g, 5, 3);
    assert.ok(g.scale < 1);
    run(g, 5, 120);
    assert.equal(g.scale, GOVERNOR.minScale);
});

test('a short spike does not degrade', () => {
    const g = new QualityGovernor();
    run(g, 0.5, 5);
    run(g, 20, 0.2); // 200 ms spike
    run(g, 0.5, 5);
    assert.equal(g.scale, 1);
});

test('quality recovers slowly once there is headroom', () => {
    const g = new QualityGovernor();
    run(g, 5, 30);
    const low = g.scale;
    run(g, 0.3, 5);
    assert.equal(g.scale, low, 'no recovery within 5 s');
    run(g, 0.3, 300);
    assert.equal(g.scale, 1);
});

test('costs between half and full budget hold the current level', () => {
    const g = new QualityGovernor();
    run(g, 5, 3);
    const level = g.scale;
    run(g, 0.75 * GOVERNOR.budgetMs, 120);
    assert.equal(g.scale, level);
    g.reset();
    assert.equal(g.scale, 1);
});
