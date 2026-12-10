// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Fixed-capacity struct-of-arrays particle storage. Pure JS, no allocation after
// construction. Live particles occupy indices [0, count); removal swaps the last
// live particle into the hole, so iterate backwards when removing during a loop.

export class ParticlePool {
    constructor(capacity) {
        if (!Number.isInteger(capacity) || capacity <= 0)
            throw new RangeError('capacity must be a positive integer');
        this.capacity = capacity;
        this.count = 0;
        this.x = new Float32Array(capacity);
        this.y = new Float32Array(capacity);
        this.vx = new Float32Array(capacity);
        this.vy = new Float32Array(capacity);
        this.radius = new Float32Array(capacity);
        this.phase = new Float32Array(capacity);
        this.vterm = new Float32Array(capacity); // cached base terminal velocity
        this.mass = new Float32Array(capacity);  // snow carried (px²), deposited on landing
        this.noLand = new Float32Array(capacity); // s during which surfaces are ignored
    }

    /** @returns {number} index of the new particle, or -1 if full */
    spawn(x, y, vx, vy, radius, phase, vterm = 0, mass = 0, noLand = 0) {
        if (this.count >= this.capacity)
            return -1;
        const i = this.count++;
        this.x[i] = x;
        this.y[i] = y;
        this.vx[i] = vx;
        this.vy[i] = vy;
        this.radius[i] = radius;
        this.phase[i] = phase;
        this.vterm[i] = vterm;
        this.mass[i] = mass;
        this.noLand[i] = noLand;
        return i;
    }

    remove(i) {
        const last = --this.count;
        if (i !== last) {
            this.x[i] = this.x[last];
            this.y[i] = this.y[last];
            this.vx[i] = this.vx[last];
            this.vy[i] = this.vy[last];
            this.radius[i] = this.radius[last];
            this.phase[i] = this.phase[last];
            this.vterm[i] = this.vterm[last];
            this.mass[i] = this.mass[last];
            this.noLand[i] = this.noLand[last];
        }
    }

    get free() {
        return this.capacity - this.count;
    }

    /** Total mass carried by live particles (px²). */
    totalMass() {
        let m = 0;
        for (let i = 0; i < this.count; i++)
            m += this.mass[i];
        return m;
    }

    clear() {
        this.count = 0;
    }
}
