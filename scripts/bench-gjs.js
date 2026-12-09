// Simulation microbenchmark under GJS (the same SpiderMonkey engine as GNOME Shell).
// Usage: gjs -m scripts/bench-gjs.js
import GLib from 'gi://GLib';
import {World, FIXED_STEP} from '../src/core/World.js';

const w = new World({width: 1920, height: 1080, capacity: 600, seed: 1});
w.intensity = 1;
for (let i = 0; i < 60 * 120; i++) w.advance(FIXED_STEP);
const N = 60 * 60 * 5;
const t0 = GLib.get_monotonic_time();
for (let i = 0; i < N; i++) w.advance(FIXED_STEP);
print(`particles ${w.particles.count}, avg step ${((GLib.get_monotonic_time() - t0) / N).toFixed(1)} µs`);
