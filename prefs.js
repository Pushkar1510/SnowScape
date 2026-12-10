// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// SnowScape preferences (runs in the separate GTK4/Libadwaita prefs process).
// Never import Shell, St, Clutter or Meta here.

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {PREFS_CSS} from './src/settings/prefsStyle.js';

export default class SnowScapePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const handlers = []; // [object, id] pairs disconnected when the window closes
        window.set_default_size(560, 640);
        window.search_enabled = true;
        this._applyFrost(window, handlers);

        const switchRow = (key, title, subtitle) => {
            const row = new Adw.SwitchRow({title, subtitle});
            settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
            return row;
        };

        // Numeric row with an explicit two-way mapping (UI value = setting × scale),
        // so int and double keys both work and percentages can be shown.
        const spinRow = (key, title, subtitle, {lower, upper, step, digits = 0, scale = 1}) => {
            const isInt = settings.settings_schema.get_key(key).get_value_type().dup_string() === 'i';
            const read = () => (isInt ? settings.get_int(key) : settings.get_double(key)) * scale;
            const row = new Adw.SpinRow({
                title, subtitle, digits,
                adjustment: new Gtk.Adjustment({lower, upper, step_increment: step, page_increment: step * 10}),
            });
            row.value = read();
            row.connect('notify::value', () => {
                const v = row.value / scale;
                if (isInt) {
                    if (settings.get_int(key) !== Math.round(v))
                        settings.set_int(key, Math.round(v));
                } else if (Math.abs(settings.get_double(key) - v) > 1e-9) {
                    settings.set_double(key, v);
                }
            });
            handlers.push([settings, settings.connect(`changed::${key}`, () => {
                if (Math.abs(row.value - read()) > 1e-9)
                    row.value = read();
            })]);
            return row;
        };

        // Drop-down for a string key with fixed choices.
        const comboRow = (key, title, subtitle, choices) => {
            const row = new Adw.ComboRow({
                title, subtitle,
                model: Gtk.StringList.new(choices.map(([, label]) => label)),
            });
            const sync = () => {
                const i = choices.findIndex(([value]) => value === settings.get_string(key));
                if (i >= 0 && row.selected !== i)
                    row.selected = i;
            };
            sync();
            row.connect('notify::selected', () => {
                const value = choices[row.selected]?.[0];
                if (value && settings.get_string(key) !== value)
                    settings.set_string(key, value);
            });
            handlers.push([settings, settings.connect(`changed::${key}`, sync)]);
            return row;
        };

        const group = (title, description, rows) => {
            const g = new Adw.PreferencesGroup({title, description});
            for (const r of rows)
                g.add(r);
            return g;
        };

        const page = (title, icon, groups) => {
            const p = new Adw.PreferencesPage({title, icon_name: icon});
            for (const g of groups)
                p.add(g);
            window.add(p);
        };

        page('Snowfall', 'weather-snow-symbolic', [
            group('Snowfall', null, [
                switchRow('snowfall-enabled', 'Snowfall', 'Pause and hide snow without losing settled snow'),
                spinRow('snow-intensity', 'Intensity', 'Percentage of a full blizzard',
                    {lower: 0, upper: 100, step: 5, scale: 100}),
                spinRow('fall-speed', 'Fall speed', 'Multiplier for how fast flakes fall',
                    {lower: 0.25, upper: 2, step: 0.05, digits: 2}),
            ]),
            group('Wind', null, [
                spinRow('wind-strength', 'Wind', 'Negative blows left, positive blows right (%)',
                    {lower: -100, upper: 100, step: 5, scale: 100}),
            ]),
        ]);

        page('Accumulation', 'view-continuous-symbolic', [
            group('Desktop floor', null, [
                switchRow('floor-accumulation', 'Snow on the floor', 'Let snow pile up at the bottom of each monitor'),
                spinRow('max-snow-depth', 'Maximum depth', 'Floor snowbank height in pixels',
                    {lower: 8, upper: 80, step: 2}),
            ]),
            group('Windows', null, [
                switchRow('window-accumulation', 'Snow on windows', 'Let snow settle on top of application windows'),
                spinRow('window-snow-depth', 'Maximum depth', 'Window snowbank height in pixels',
                    {lower: 4, upper: 40, step: 1}),
            ]),
        ]);

        page('General', 'preferences-system-symbolic', [
            group('Performance', null, [
                comboRow('battery-saver', 'Battery saver', '30 FPS and fewer flakes', [
                    ['auto', 'Automatic (on battery)'],
                    ['on', 'Always on'],
                    ['off', 'Off'],
                ]),
                switchRow('pause-on-fullscreen', 'Pause on fullscreen',
                    'Hide snow on monitors showing a fullscreen video, game or presentation'),
                switchRow('adaptive-quality', 'Adaptive quality',
                    'Use fewer flakes automatically if animation gets too expensive'),
                spinRow('max-fps', 'Frame rate cap', 'Upper bound on animation frames per second',
                    {lower: 15, upper: 60, step: 5}),
            ]),
            group('Appearance', null, [
                switchRow('show-indicator', 'Top-bar menu', 'Show the snowflake menu in the top bar'),
            ]),
            group('Troubleshooting', null, [
                switchRow('debug-logging', 'Debug logging', 'Write diagnostic messages and frame timing to the journal'),
            ]),
            this._aboutGroup(settings, window),
        ]);

        window.connect('close-request', () => {
            for (const [obj, id] of handlers)
                obj.disconnect(id);
            handlers.length = 0;
            return false;
        });
    }

    // Frosted-ice theme, scoped to this window's CSS class; the provider is removed again
    // when the window closes (the prefs process is shared with other extensions).
    _applyFrost(window, handlers) {
        const provider = new Gtk.CssProvider();
        provider.load_from_string(PREFS_CSS);
        const display = Gdk.Display.get_default();
        Gtk.StyleContext.add_provider_for_display(display, provider,
            Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
        window.add_css_class('snowscape-prefs');

        const styleManager = Adw.StyleManager.get_default();
        const syncDark = () => {
            if (styleManager.dark)
                window.add_css_class('snowscape-dark');
            else
                window.remove_css_class('snowscape-dark');
        };
        syncDark();
        handlers.push([styleManager, styleManager.connect('notify::dark', syncDark)]);
        window.connect('close-request', () => {
            Gtk.StyleContext.remove_provider_for_display(display, provider);
            return false;
        });
    }

    _aboutGroup(settings, window) {
        const g = new Adw.PreferencesGroup({title: 'About'});
        g.add(new Adw.ActionRow({
            title: 'SnowScape',
            subtitle: `Bring winter to your desktop. Version ${this.metadata['version-name'] ?? '?'}`,
        }));

        const link = new Adw.ActionRow({title: 'Project page', subtitle: this.metadata.url ?? '', activatable: true});
        link.add_suffix(new Gtk.Image({icon_name: 'adw-external-link-symbolic'}));
        link.connect('activated', () => Gtk.show_uri(window, this.metadata.url, 0));
        g.add(link);

        const reset = new Adw.ActionRow({title: 'Reset to defaults', subtitle: 'Restore every SnowScape setting'});
        const button = new Gtk.Button({label: 'Reset', valign: Gtk.Align.CENTER, css_classes: ['destructive-action']});
        button.connect('clicked', () => {
            for (const key of settings.settings_schema.list_keys())
                settings.reset(key);
        });
        reset.add_suffix(button);
        g.add(reset);
        return g;
    }
}
