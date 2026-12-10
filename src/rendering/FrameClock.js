// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Drives per-frame callbacks from the stage's frame clock via an infinite
// Clutter.Timeline bound to an actor, with an optional FPS cap and frame-cost stats.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';

const MAX_DT = 0.1;          // s; larger gaps (suspend, stall) are clamped
const MAX_ERRORS = 5;        // consecutive failures before stopping
const STATS_INTERVAL = 60e6; // µs

export class FrameClock {
    /**
     * @param {Clutter.Actor} actor   actor whose frame clock paces the timeline
     * @param {(dt: number) => void} onFrame
     * @param {object} [opts]
     * @param {(msg: string) => void} [opts.log] debug logger (called at most once a minute)
     */
    constructor(actor, onFrame, {log = null} = {}) {
        this._onFrame = onFrame;
        this._log = log;
        this._minInterval = 0;
        this._last = 0;
        this._errors = 0;
        this._resetStats(GLib.get_monotonic_time());
        this._timeline = new Clutter.Timeline({actor, duration: 1000, repeat_count: -1});
        this._frameId = this._timeline.connect('new-frame', () => this._tick());
    }

    setMaxFps(fps) {
        // Allow ~10 % jitter so a 30 FPS cap on a 60 Hz display really yields 30.
        this._minInterval = fps > 0 ? 0.9e6 / fps : 0;
    }

    get running() {
        return this._timeline?.is_playing() ?? false;
    }

    start() {
        if (!this._timeline || this._timeline.is_playing())
            return;
        this._last = 0;
        this._errors = 0;
        this._timeline.start();
    }

    stop() {
        this._timeline?.stop();
    }

    _tick() {
        const now = GLib.get_monotonic_time();
        if (this._last === 0) {
            this._last = now;
            return;
        }
        const elapsed = now - this._last;
        if (elapsed < this._minInterval)
            return;
        this._last = now;

        try {
            this._onFrame(Math.min(elapsed / 1e6, MAX_DT));
            this._errors = 0;
        } catch (e) {
            if (++this._errors >= MAX_ERRORS) {
                this.stop();
                console.error(`[SnowScape] stopping after ${MAX_ERRORS} consecutive frame errors`, e);
            }
            return;
        }

        const cost = GLib.get_monotonic_time() - now;
        this._frames++;
        this._costSum += cost;
        if (cost > this._costMax)
            this._costMax = cost;
        if (now - this._statsStart >= STATS_INTERVAL) {
            if (this._log) {
                const secs = (now - this._statsStart) / 1e6;
                this._log(`frames: ${(this._frames / secs).toFixed(1)} fps, ` +
                    `sim avg ${(this._costSum / this._frames / 1000).toFixed(2)} ms, ` +
                    `max ${(this._costMax / 1000).toFixed(2)} ms`);
            }
            this._resetStats(now);
        }
    }

    _resetStats(now) {
        this._statsStart = now;
        this._frames = 0;
        this._costSum = 0;
        this._costMax = 0;
    }

    destroy() {
        if (!this._timeline)
            return;
        this._timeline.stop();
        this._timeline.disconnect(this._frameId);
        this._timeline = null;
        this._onFrame = null;
        this._log = null;
    }
}
