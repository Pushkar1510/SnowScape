// SnowScape — GNOME Shell 46 extension entry point.
// Phase 1: snowfall rendering. All work lives in SnowController; this file only
// manages the lifecycle.

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {SnowController} from './src/SnowController.js';

export default class SnowScapeExtension extends Extension {
    // Nothing is created in the constructor; all state is built in enable().

    enable() {
        this._controller = new SnowController(this.getSettings());
    }

    disable() {
        this._controller?.destroy();
        this._controller = null;
    }
}
