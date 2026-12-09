// SnowScape — GNOME Shell 46 extension entry point.
// Phase 0: lifecycle scaffold only. No rendering, physics or window tracking.

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class SnowScapeExtension extends Extension {
    // Nothing is created in the constructor; all state is built in enable().

    enable() {
        this._settings = this.getSettings();
        this._settingsChangedId = this._settings.connect('changed::debug-logging',
            () => this._logDebug('debug-logging changed'));
        this._logDebug('enabled');
    }

    disable() {
        // Tear down in reverse order of enable(); leave no references behind.
        if (this._settings && this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
        }
        this._settingsChangedId = null;
        this._logDebug('disabled');
        this._settings = null;
    }

    _logDebug(message) {
        if (this._settings?.get_boolean('debug-logging'))
            console.debug(`[SnowScape] ${message}`);
    }
}
