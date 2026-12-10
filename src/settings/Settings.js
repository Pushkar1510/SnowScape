// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Typed, cached view over the extension's Gio.Settings.
// One 'changed' connection; values are read once per change, never per frame.

export const KEYS = Object.freeze({
    snowfallEnabled: ['snowfall-enabled', 'boolean'],
    debugLogging: ['debug-logging', 'boolean'],
    intensity: ['snow-intensity', 'double'],
    fallSpeed: ['fall-speed', 'double'],
    windStrength: ['wind-strength', 'double'],
    maxFps: ['max-fps', 'int'],
    floorAccumulation: ['floor-accumulation', 'boolean'],
    maxSnowDepth: ['max-snow-depth', 'int'],
    windowAccumulation: ['window-accumulation', 'boolean'],
    windowSnowDepth: ['window-snow-depth', 'int'],
    batterySaver: ['battery-saver', 'string'],
    pauseOnFullscreen: ['pause-on-fullscreen', 'boolean'],
    adaptiveQuality: ['adaptive-quality', 'boolean'],
});

export class Settings {
    /**
     * @param {Gio.Settings} gsettings
     * @param {(name: string) => void} onChange called with the KEYS name that changed
     */
    constructor(gsettings, onChange) {
        this._gsettings = gsettings;
        this.values = {};
        for (const name of Object.keys(KEYS))
            this._read(name);
        this._changedId = gsettings.connect('changed', (_s, key) => {
            const name = Object.keys(KEYS).find(n => KEYS[n][0] === key);
            if (!name)
                return;
            this._read(name);
            onChange(name);
        });
    }

    _read(name) {
        const [key, type] = KEYS[name];
        this.values[name] = this._gsettings[`get_${type}`](key);
    }

    destroy() {
        if (this._changedId)
            this._gsettings.disconnect(this._changedId);
        this._changedId = 0;
        this._gsettings = null;
    }
}
