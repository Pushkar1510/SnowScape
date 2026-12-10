// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Collects teardown callbacks and runs them in reverse order. Pure JS.
// One failing callback never prevents the others from running.

export class Disposer {
    constructor() {
        this._fns = [];
    }

    /** Register a teardown function. Returns it for convenience. */
    add(fn) {
        this._fns.push(fn);
        return fn;
    }

    /** Register a GObject-style signal connection for later disconnection. */
    connect(target, signal, handler) {
        const id = target.connect(signal, handler);
        this._fns.push(() => target.disconnect(id));
        return id;
    }

    get size() {
        return this._fns.length;
    }

    /** Run all teardowns (LIFO). Returns the errors encountered (empty if none). */
    dispose() {
        const errors = [];
        while (this._fns.length > 0) {
            const fn = this._fns.pop();
            try {
                fn();
            } catch (e) {
                errors.push(e);
            }
        }
        return errors;
    }
}
