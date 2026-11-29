// Always on Top — GNOME Shell extension (GNOME 45+)
//
// - Super+T (configurable) toggles always-on-top on the focused window, for any
//   window type that has a title bar (normal, dialogs, utility, ...).
// - Every window that is on top gets a small badge, whether it was set with the
//   shortcut, the title-bar menu or by the app itself.
// - Disabling the extension removes the badges but leaves windows on top.

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {WindowBadge} from './windowBadge.js';

// One slot left of the file-window-manager pin (which sits at 130), so a window
// that is both kept and on top shows both badges side by side.
const BADGE_OPTIONS = {
    iconName: 'go-top-symbolic',
    styleClass: 'aot-badge',
    size: 16,
    rightOffset: 152,
    topOffset: 14,
};

const ELIGIBLE_TYPES = new Set([
    Meta.WindowType.NORMAL,
    Meta.WindowType.DIALOG,
    Meta.WindowType.MODAL_DIALOG,
    Meta.WindowType.UTILITY,
    Meta.WindowType.TOOLBAR,
    Meta.WindowType.SPLASHSCREEN,
]);

export default class AlwaysOnTopExtension extends Extension {
    enable() {
        this.settings = this.getSettings();

        // MetaWindow -> {signals, badge}
        this._watched = new Map();

        this._displaySignal = global.display.connect('window-created',
            (_display, win) => this._watch(win));
        for (const actor of global.get_window_actors())
            this._watch(actor.meta_window);

        Main.wm.addKeybinding('toggle-shortcut', this.settings,
            Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL,
            () => this._toggleFocused());
    }

    disable() {
        Main.wm.removeKeybinding('toggle-shortcut');

        global.display.disconnect(this._displaySignal);
        this._displaySignal = null;

        for (const [win, entry] of this._watched) {
            for (const id of entry.signals)
                win.disconnect(id);
            entry.badge?.destroy();
        }
        this._watched = null;

        this.settings = null;
    }

    _isEligible(win) {
        return !!win && !win.is_override_redirect() &&
            ELIGIBLE_TYPES.has(win.get_window_type());
    }

    _toggleFocused() {
        const win = global.display.focus_window;
        if (!this._isEligible(win))
            return;
        if (win.is_above())
            win.unmake_above();
        else
            win.make_above();
        // The badge follows notify::above, so nothing else to do here.
    }

    _watch(win) {
        if (!win || this._watched.has(win) || !this._isEligible(win))
            return;

        const entry = {signals: [], badge: null};
        entry.signals.push(
            win.connect('notify::above', () => this._update(win)),
            win.connect('size-changed', () => this._watched.get(win)?.badge?.reposition()),
            win.connect('position-changed', () => this._watched.get(win)?.badge?.reposition()),
            win.connect('unmanaged', () => this._unwatch(win)));
        this._watched.set(win, entry);
        this._update(win);
    }

    _unwatch(win) {
        const entry = this._watched.get(win);
        if (!entry)
            return;
        for (const id of entry.signals)
            win.disconnect(id);
        entry.badge?.destroy();
        this._watched.delete(win);
    }

    _update(win) {
        const entry = this._watched.get(win);
        if (!entry)
            return;
        if (!win.is_above()) {
            entry.badge?.destroy();
            entry.badge = null;
            return;
        }
        entry.badge ??= new WindowBadge(win, BADGE_OPTIONS);
        entry.badge.update(true);
    }
}
