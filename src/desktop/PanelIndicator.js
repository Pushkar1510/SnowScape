// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Top-bar snowflake menu: Snowfall on/off, Clear Snow, Preferences.
// Glassmorphism look: Shell.BlurEffect (background mode) on the menu box plus the
// translucent .snowscape-menu styles in stylesheet.css.

import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

export class PanelIndicator {
    /**
     * @param {import('resource:///org/gnome/shell/extensions/extension.js').Extension} extension
     * @param {Gio.Settings} gsettings
     * @param {{clearSnow: () => void}} actions
     */
    constructor(extension, gsettings, actions) {
        this._settings = gsettings;
        this._button = new PanelMenu.Button(0.0, 'SnowScape', false);

        const iconPath = extension.dir.get_child('assets').get_child('snowscape-symbolic.svg');
        this._button.add_child(new St.Icon({
            gicon: new Gio.FileIcon({file: iconPath}),
            style_class: 'system-status-icon',
        }));

        const menu = this._button.menu;
        menu.box.add_style_class_name('snowscape-menu');
        menu.box.add_effect(new Shell.BlurEffect({
            mode: Shell.BlurMode.BACKGROUND,
            brightness: 0.75,
            radius: 40,
        }));

        const title = new PopupMenu.PopupMenuItem('SnowScape', {reactive: false, can_focus: false});
        title.label.add_style_class_name('snowscape-menu-title');
        menu.addMenuItem(title);

        this._toggle = new PopupMenu.PopupSwitchMenuItem('Snowfall',
            gsettings.get_boolean('snowfall-enabled'));
        this._toggle.connect('toggled', (_item, state) =>
            gsettings.set_boolean('snowfall-enabled', state));
        menu.addMenuItem(this._toggle);

        const clear = new PopupMenu.PopupMenuItem('Clear Snow');
        clear.connect('activate', () => actions.clearSnow());
        menu.addMenuItem(clear);

        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        const prefs = new PopupMenu.PopupMenuItem('Preferences…');
        prefs.connect('activate', () => extension.openPreferences());
        menu.addMenuItem(prefs);

        this._enabledId = gsettings.connect('changed::snowfall-enabled', () =>
            this._toggle.setToggleState(gsettings.get_boolean('snowfall-enabled')));
        gsettings.bind('show-indicator', this._button, 'visible', Gio.SettingsBindFlags.GET);

        Main.panel.addToStatusArea(extension.uuid, this._button);
    }

    destroy() {
        if (!this._button)
            return;
        this._settings.disconnect(this._enabledId);
        Gio.Settings.unbind(this._button, 'visible');
        this._button.destroy(); // also destroys the menu, its items and the blur effect
        this._button = null;
        this._toggle = null;
        this._settings = null;
    }
}
