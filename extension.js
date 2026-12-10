// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// SnowScape — GNOME Shell 46 extension entry point.
// Only manages the lifecycle: the snow simulation lives in SnowController, the top-bar
// menu in PanelIndicator. Nothing is created before enable() or kept after disable().

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {SnowController} from './src/SnowController.js';
import {PanelIndicator} from './src/desktop/PanelIndicator.js';

export default class SnowScapeExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._controller = new SnowController(this._settings);
        this._indicator = new PanelIndicator(this, this._settings, {
            clearSnow: () => this._controller?.clearSnow(),
        });
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
        this._controller?.destroy();
        this._controller = null;
        this._settings = null;
    }
}
