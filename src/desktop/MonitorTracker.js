// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Reports monitor geometry and notifies on hotplug / layout changes.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export class MonitorTracker {
    /** @param {() => void} onChange */
    constructor(onChange) {
        this._id = Main.layoutManager.connect('monitors-changed', () => onChange());
    }

    /** @returns {Array<{index:number,x:number,y:number,width:number,height:number}>} */
    get monitors() {
        return Main.layoutManager.monitors;
    }

    destroy() {
        if (this._id)
            Main.layoutManager.disconnect(this._id);
        this._id = 0;
    }
}
