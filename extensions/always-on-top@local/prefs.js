import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class AlwaysOnTopPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings; // keep alive with the window

        const page = new Adw.PreferencesPage({
            title: 'General',
            icon_name: 'go-top-symbolic',
        });
        window.add(page);

        const keyGroup = new Adw.PreferencesGroup({
            title: 'Keyboard shortcut',
            description: 'Toggles always-on-top on the focused window. ' +
                'Format: &lt;Super&gt;t. Leave empty to disable.',
        });
        page.add(keyGroup);

        const keyRow = new Adw.EntryRow({
            title: 'Toggle always on top',
            show_apply_button: true,
            text: settings.get_strv('toggle-shortcut')[0] ?? '',
        });
        keyRow.connect('apply', () => {
            const accel = keyRow.text.trim();
            if (accel === '') {
                settings.set_strv('toggle-shortcut', []);
                keyRow.remove_css_class('error');
                return;
            }
            const [ok] = Gtk.accelerator_parse(accel);
            if (ok) {
                settings.set_strv('toggle-shortcut', [accel]);
                keyRow.remove_css_class('error');
            } else {
                keyRow.add_css_class('error');
            }
        });
        keyGroup.add(keyRow);
    }
}
