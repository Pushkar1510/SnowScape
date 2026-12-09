// SnowScape preferences (runs in a separate GTK4/Libadwaita process).
// Phase 0: placeholder page. Never import Shell, St, Clutter or Meta here.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class SnowScapePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings; // keep alive for the window's lifetime

        const page = new Adw.PreferencesPage({title: 'General', icon_name: 'weather-snow-symbolic'});
        const group = new Adw.PreferencesGroup({
            title: 'SnowScape',
            description: 'Snowfall settings arrive in a later phase.',
        });

        const debugRow = new Adw.SwitchRow({
            title: 'Debug logging',
            subtitle: 'Write diagnostic messages to the system journal',
        });
        settings.bind('debug-logging', debugRow, 'active', Gio.SettingsBindFlags.DEFAULT);

        group.add(debugRow);
        page.add(group);
        window.add(page);
    }
}
