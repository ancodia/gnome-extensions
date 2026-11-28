import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class FileWindowManagerPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings; // keep alive with the window

        const page = new Adw.PreferencesPage({
            title: 'General',
            icon_name: 'system-file-manager-symbolic',
        });
        window.add(page);

        // --- Auto-close ---
        const autoGroup = new Adw.PreferencesGroup({
            title: 'Auto-close',
            description: 'Windows marked "keep open" are never closed automatically.',
        });
        page.add(autoGroup);

        const autoRow = new Adw.SwitchRow({title: 'Enable auto-close'});
        settings.bind('auto-close', autoRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        autoGroup.add(autoRow);

        const maxRow = new Adw.SpinRow({
            title: 'Maximum open windows',
            subtitle: 'When more non-kept windows are open, the oldest are closed. 0 = no limit.',
            adjustment: new Gtk.Adjustment({lower: 0, upper: 50, step_increment: 1}),
        });
        settings.bind('max-windows', maxRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        settings.bind('auto-close', maxRow, 'sensitive', Gio.SettingsBindFlags.GET);
        autoGroup.add(maxRow);

        const idleRow = new Adw.SpinRow({
            title: 'Close after unused for (minutes)',
            subtitle: 'Non-kept windows not focused for this long are closed. 0 = off.',
            adjustment: new Gtk.Adjustment({lower: 0, upper: 1440, step_increment: 1}),
        });
        settings.bind('idle-minutes', idleRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        settings.bind('auto-close', idleRow, 'sensitive', Gio.SettingsBindFlags.GET);
        autoGroup.add(idleRow);

        // --- Detection ---
        const detectGroup = new Adw.PreferencesGroup({
            title: 'Detection',
            description: 'Window class or app IDs counted as file manager windows, comma-separated. ' +
                'Find an ID with Alt+F2 → lg → Windows tab.',
        });
        page.add(detectGroup);

        const classesRow = new Adw.EntryRow({
            title: 'Window classes',
            show_apply_button: true,
            text: settings.get_strv('file-manager-classes').join(', '),
        });
        classesRow.connect('apply', () => {
            const list = classesRow.text.split(',').map(s => s.trim()).filter(Boolean);
            settings.set_strv('file-manager-classes', list);
        });
        detectGroup.add(classesRow);

        // --- Shortcut ---
        const keyGroup = new Adw.PreferencesGroup({
            title: 'Keyboard shortcut',
            description: 'Toggles "keep open" on the focused file manager window. ' +
                'Format: &lt;Super&gt;&lt;Alt&gt;k. Leave empty to disable.',
        });
        page.add(keyGroup);

        const keyRow = new Adw.EntryRow({
            title: 'Toggle keep open',
            show_apply_button: true,
            text: settings.get_strv('toggle-keep-shortcut')[0] ?? '',
        });
        keyRow.connect('apply', () => {
            const accel = keyRow.text.trim();
            if (accel === '') {
                settings.set_strv('toggle-keep-shortcut', []);
                keyRow.remove_css_class('error');
                return;
            }
            const [ok] = Gtk.accelerator_parse(accel);
            if (ok) {
                settings.set_strv('toggle-keep-shortcut', [accel]);
                keyRow.remove_css_class('error');
            } else {
                keyRow.add_css_class('error');
            }
        });
        keyGroup.add(keyRow);
    }
}
