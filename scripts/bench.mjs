// Simulation microbenchmark (Node.js). Usage: node scripts/bench.mjs
import {World, FIXED_STEP} from '../src/core/World.js';

const w = new World({width: 1920, height: 1080, capacity: 600, seed: 1});
w.intensity = 1;
for (let i = 0; i < 60 * 120; i++) w.advance(FIXED_STEP); // warm up and fill
const N = 60 * 60 * 5;
const t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) w.advance(FIXED_STEP);
const us = Number(process.hrtime.bigint() - t0) / 1e3 / N;
console.log(`particles ${w.particles.count}, avg step ${us.toFixed(1)} µs`);
