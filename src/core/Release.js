// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Turns settled snow back into falling particles (shaken off, spilled over an edge, or
// dropped when a window is minimized/closed/maximized). Pure JS.
//
// Mass is conserved: the particle budget bounds the *count*, so when slots are scarce the
// same mass is carried by fewer, heavier clumps. With no free slot at all, the mass is put
// straight onto the floor below (or counted as lost if the floor is disabled).

export const RELEASE = Object.freeze({
    minChunk: 6,       // px² per particle at least (≈ one medium flake)
    jitter: 25,        // px/s random velocity added to each particle
    inherit: 0.6,      // fraction of the window's velocity passed to released snow
});

/**
 * Emit `mass` px² as particles spread over [gx0, gx1) at height gy (global coordinates)
 * into `world` (whose region contains them).
 * @param {import('./World.js').World} world
 * @param {number} maxCount upper bound on particles for this call (frame budget)
 * @returns {number} particles emitted
 */
export function emitMass(world, mass, gx0, gx1, gy, vx, vy, maxCount, noLand = 0.25) {
    if (!(mass > 0))
        return 0;
    const R = RELEASE;
    const rnd = world.random;
    const lx0 = gx0 - world.originX, lx1 = gx1 - world.originX;
    const ly = gy - world.originY;
    const slots = Math.min(world.freeSlots(), maxCount | 0);
    if (slots <= 0) {
        world.depositToFloor((lx0 + lx1) / 2, mass);
        return 0;
    }
    const n = Math.max(1, Math.min(slots, Math.ceil(mass / R.minChunk)));
    const m = mass / n;
    const ivx = vx * R.inherit, ivy = vy * R.inherit;
    for (let k = 0; k < n; k++) {
        const x = lx0 + (lx1 - lx0) * rnd.next();
        world.spawnReleased(x, ly - rnd.range(0, 4),
            ivx + rnd.range(-R.jitter, R.jitter),
            Math.max(10, ivy + rnd.range(0, R.jitter)),
            m, noLand);
    }
    return n;
}
