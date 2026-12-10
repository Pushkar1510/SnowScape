// Snowfall simulation for one rectangular region (one monitor). Pure JS.
// Fixed timestep with an accumulator; the steady-state step allocates nothing.
// See docs/PHYSICS.md for the model.

import {Heightmap} from './Heightmap.js';
import {ParticlePool} from './ParticlePool.js';
import {Wind} from './Wind.js';
import {Random} from '../utils/Random.js';

export const FIXED_STEP = 1 / 60;
export const MAX_SUBSTEPS = 4;

export const PARAMS = Object.freeze({
    gravity: 60,          // px/s²
    drag: 1.5,            // 1/s
    vTermRef: 60,         // px/s at rRef
    rRef: 2,              // px
    vTermMin: 30,
    vTermMax: 160,
    radiusMin: 1,
    radiusMax: 3.5,
    flutterAmp: 18,       // px/s
    spawnPerPx: 0.012,    // flakes/s per px of width at intensity 1
    wrapMargin: 20,       // px
    columnWidth: 4,       // px per floor heightmap column
    depositScale: 0.5,    // settled area per flake = depositScale · π r² (px²)
    slopeMax: 0.8,        // angle of repose (height change per px)
    relaxRate: 0.5,
    relaxEvery: 2,        // steps between relaxation passes
});

const TWO_PI = Math.PI * 2;

export class World {
    /**
     * @param {object} opts
     * @param {number} opts.width  region width (px)
     * @param {number} opts.height region height (px)
     * @param {number} [opts.capacity=600] hard particle cap
     * @param {number} [opts.seed]
     */
    constructor({width, height, capacity = 600, seed = 1}) {
        this.random = new Random(seed);
        this.particles = new ParticlePool(capacity);
        this.wind = new Wind(this.random);
        this.width = width;
        this.height = height;
        this.time = 0;
        this.intensity = 0.5;  // 0 … 1
        this.speed = 1;        // fall speed multiplier
        this.limit = capacity; // soft cap ≤ capacity (adaptive / battery saver)
        this.floorEnabled = true;
        this.floorY = height;  // y of the bare floor in region coordinates
        this.floor = new Heightmap(width, PARAMS.columnWidth, 40);
        this.settled = 0;      // px² deposited onto the floor (diagnostics / tests)
        this.surfaceSettled = 0; // px² deposited onto window surfaces
        this.surfaces = null;  // shared SurfaceSet (global coordinates), optional
        this.originX = 0;      // region origin in global coordinates
        this.originY = 0;
        this._accumulator = 0;
        this._spawnDebt = 0;
        this._steps = 0;
    }

    resize(width, height) {
        this.width = width;
        this.height = height;
        this.floor.resize(width);
        if (this.floorY > height)
            this.floorY = height;
    }

    /** Place the bare floor at y (region coordinates), e.g. the work-area bottom. */
    setFloorY(y) {
        this.floorY = Math.max(0, Math.min(this.height, y));
    }

    /** Region origin in global (stage) coordinates, used for window surfaces. */
    setOrigin(x, y) {
        this.originX = x;
        this.originY = y;
    }

    setFloorEnabled(enabled) {
        this.floorEnabled = enabled;
        if (!enabled)
            this.floor.clear();
    }

    clearSnow() {
        this.floor.clear();
    }

    setLimit(n) {
        this.limit = Math.max(0, Math.min(this.particles.capacity, n | 0));
    }

    clear() {
        this.particles.clear();
        this._spawnDebt = 0;
    }

    /** Advance by real elapsed time dt (s). Returns the number of substeps run. */
    advance(dt) {
        if (!(dt > 0))
            return 0;
        this._accumulator += dt;
        let steps = 0;
        while (this._accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS) {
            this.step(FIXED_STEP);
            this._accumulator -= FIXED_STEP;
            steps++;
        }
        if (steps === MAX_SUBSTEPS && this._accumulator > FIXED_STEP)
            this._accumulator = 0; // drop backlog after a stall
        return steps;
    }

    /** One fixed simulation step of h seconds. */
    step(h) {
        this.time += h;
        this._spawn(h);

        const p = this.particles;
        const {x, y, vx, vy, radius, phase, vterm} = p;
        const P = PARAMS;
        const t = this.time;
        const bottom = this.height;
        const span = this.width + 2 * P.wrapMargin;
        const speed = this.speed;
        const windGlobal = this.wind.global(t);
        const ay0 = P.gravity * speed;
        const halfT = 0.5 * t;
        const floor = this.floorEnabled ? this.floor : null;
        const floorY = this.floorY;
        const depositK = PARAMS.depositScale * Math.PI;
        const surfaces = this.surfaces !== null && this.surfaces.list.length > 0 ? this.surfaces : null;
        const ox = this.originX, oy = this.originY;

        for (let i = p.count - 1; i >= 0; i--) {
            const r = radius[i];
            const vTerm = vterm[i] * speed;

            const ph = phase[i];
            const flutter = P.flutterAmp * Math.sin((0.8 + (ph % 1.2)) * t + ph);
            const targetVx = windGlobal + 6 * Math.sin(0.004 * y[i] + halfT) + flutter; // = wind.value()

            vx[i] += P.drag * (targetVx - vx[i]) * h;
            let ay = ay0;
            const excess = vy[i] - vTerm;
            if (excess > 0)
                ay -= P.drag * excess * 4;
            vy[i] += ay * h;
            if (vy[i] > vTerm && ay > 0)
                vy[i] = vTerm;

            const prevY = y[i];
            x[i] += vx[i] * h;
            y[i] += vy[i] * h;

            if (surfaces !== null) {
                const area = depositK * r * r;
                if (surfaces.tryLand(x[i] + ox, prevY + oy + 0.5 * r, y[i] + oy + 0.5 * r, area)) {
                    this.surfaceSettled += area;
                    p.remove(i);
                    continue;
                }
            }

            if (x[i] < -P.wrapMargin)
                x[i] += span;
            else if (x[i] > this.width + P.wrapMargin)
                x[i] -= span;

            if (floor !== null && x[i] >= 0 && x[i] < this.width) {
                // Land when the flake's lower half touches the snow surface (or bare floor).
                if (y[i] + 0.5 * r >= floorY - floor.heightAt(x[i])) {
                    const area = depositK * r * r;
                    floor.deposit(x[i], area);
                    this.settled += area;
                    p.remove(i);
                    continue;
                }
            }
            if (y[i] - r > bottom)
                p.remove(i);
        }

        if (floor !== null && ++this._steps % PARAMS.relaxEvery === 0)
            floor.relax(PARAMS.slopeMax, PARAMS.relaxRate);
    }

    _spawn(h) {
        const P = PARAMS;
        this._spawnDebt += this.intensity * P.spawnPerPx * this.width * h;
        const p = this.particles;
        const rnd = this.random;
        while (this._spawnDebt >= 1) {
            this._spawnDebt -= 1;
            if (p.count >= this.limit)
                continue; // budget full: drop this spawn, keep the debt bounded
            const u = rnd.next();
            const r = P.radiusMin + (P.radiusMax - P.radiusMin) * u * u;
            const vt = P.vTermRef * Math.sqrt(r / P.rRef);
            p.spawn(
                rnd.range(-P.wrapMargin, this.width + P.wrapMargin),
                -r - rnd.range(0, 30),
                0,
                P.vTermMin * 0.5 * this.speed,
                r,
                rnd.range(0, TWO_PI),
                vt < P.vTermMin ? P.vTermMin : vt > P.vTermMax ? P.vTermMax : vt);
        }
    }
}
