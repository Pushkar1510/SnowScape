// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Reports whether the machine runs on battery, from UPower's OnBattery property on the
// system bus. The proxy is created asynchronously (never blocks enable()) and the pending
// call is cancelled on destroy().

import Gio from 'gi://Gio';

export class PowerMonitor {
    /** @param {(onBattery: boolean) => void} onChange */
    constructor(onChange) {
        this._onChange = onChange;
        this.onBattery = false;
        this._proxy = null;
        this._propsId = 0;
        this._cancellable = new Gio.Cancellable();
        Gio.DBusProxy.new_for_bus(
            Gio.BusType.SYSTEM,
            Gio.DBusProxyFlags.DO_NOT_AUTO_START,
            null,
            'org.freedesktop.UPower',
            '/org/freedesktop/UPower',
            'org.freedesktop.UPower',
            this._cancellable,
            (_src, res) => this._onProxy(res));
    }

    _onProxy(res) {
        let proxy;
        try {
            proxy = Gio.DBusProxy.new_for_bus_finish(res);
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.warn('[SnowScape] UPower unavailable; battery saver "auto" stays off', e.message);
            return;
        }
        if (!this._cancellable) // destroyed meanwhile
            return;
        this._proxy = proxy;
        this._propsId = proxy.connect('g-properties-changed', () => this._read());
        this._read();
    }

    _read() {
        const v = this._proxy?.get_cached_property('OnBattery');
        const onBattery = v ? v.get_boolean() : false;
        if (onBattery !== this.onBattery) {
            this.onBattery = onBattery;
            this._onChange?.(onBattery);
        }
    }

    destroy() {
        this._cancellable?.cancel();
        this._cancellable = null;
        if (this._proxy && this._propsId)
            this._proxy.disconnect(this._propsId);
        this._proxy = null;
        this._propsId = 0;
        this._onChange = null;
    }
}
