// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Tracks Meta.Windows and reports a stacking-ordered geometry snapshot on demand.
// Signal handlers only mark the tracker dirty; snapshot() is called at most once per frame.
// Every per-window connection is disconnected on 'unmanaged' and on destroy().

import Meta from 'gi://Meta';

const WINDOW_SIGNALS = ['position-changed', 'size-changed', 'notify::minimized', 'workspace-changed'];
const SNOW_TYPES = new Set([Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG]);

export class WindowTracker {
    /** @param {() => void} onDirty called whenever window geometry/stacking may have changed */
    constructor(onDirty) {
        this._onDirty = onDirty;
        this.dirty = true;
        this._windows = new Map(); // Meta.Window → signal ids
        this._globalIds = [
            [global.display, global.display.connect('window-created', (_d, w) => this._track(w))],
            [global.display, global.display.connect('restacked', () => this._markDirty())],
            [global.workspace_manager,
                global.workspace_manager.connect('active-workspace-changed', () => this._markDirty())],
        ];
        for (const actor of global.get_window_actors())
            this._track(actor.meta_window);
    }

    _markDirty() {
        this.dirty = true;
        this._onDirty?.();
    }

    _track(win) {
        if (!win || this._windows.has(win))
            return;
        const ids = WINDOW_SIGNALS.map(sig => win.connect(sig, () => this._markDirty()));
        ids.push(win.connect('unmanaged', () => this._untrack(win)));
        this._windows.set(win, ids);
        this._markDirty();
    }

    _untrack(win) {
        const ids = this._windows.get(win);
        if (!ids)
            return;
        for (const id of ids)
            win.disconnect(id);
        this._windows.delete(win);
        this._markDirty();
    }

    get trackedCount() {
        return this._windows.size;
    }

    /**
     * Non-minimized windows, bottom→top, as plain geometry. `active` marks windows on the
     * active workspace (only those are visible and occlude); `eligible` marks windows whose
     * top edge can hold snow.
     * @returns {Array<{id:number,x:number,y:number,width:number,height:number,eligible:boolean,active:boolean}>}
     */
    snapshot() {
        this.dirty = false;
        const ws = global.workspace_manager.get_active_workspace();
        const visible = [];
        for (const win of this._windows.keys()) {
            if (win.minimized)
                continue;
            if (win.get_window_type() === Meta.WindowType.DESKTOP)
                continue;
            visible.push(win);
        }
        const out = [];
        for (const win of global.display.sort_windows_by_stacking(visible)) {
            const r = win.get_frame_rect();
            const eligible = SNOW_TYPES.has(win.get_window_type()) &&
                !win.is_fullscreen() &&
                win.get_maximized() !== Meta.MaximizeFlags.BOTH;
            out.push({
                id: win.get_id(), x: r.x, y: r.y, width: r.width, height: r.height,
                eligible, active: win.located_on_workspace(ws),
            });
        }
        return out;
    }

    destroy() {
        this._onDirty = null;
        for (const win of [...this._windows.keys()])
            this._untrack(win);
        for (const [obj, id] of this._globalIds)
            obj.disconnect(id);
        this._globalIds = [];
    }
}
