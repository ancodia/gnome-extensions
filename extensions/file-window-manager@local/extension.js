// File Window Manager — GNOME Shell extension (GNOME 45+)
//
// - Panel indicator shows how many file manager windows are open.
// - Menu lists each window with a "keep open" switch, a jump button and a close button.
// - "Close all except kept" closes every window not marked keep-open.
// - Optional auto-close: a max-window limit (oldest non-kept close first) and/or
//   closing non-kept windows that haven't been focused for N minutes.
// - Kept windows are never closed by the extension; they stay until you close them.

import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const IDLE_CHECK_SECONDS = 30;
const CLOSE_REQUEST_TTL_US = 5 * 1_000_000;
// Pin badge placement, relative to the window frame's top-right corner.
// The window controls (minimize/maximize/close) take roughly the last 110px.
const BADGE_SIZE = 16;
const BADGE_RIGHT_OFFSET = 130;
const BADGE_TOP_OFFSET = 14;

const Indicator = GObject.registerClass(
class FileWindowIndicator extends PanelMenu.Button {
    _init(ext) {
        super._init(0.0, 'File Window Manager');
        this._ext = ext;

        const box = new St.BoxLayout({style_class: 'panel-status-menu-box'});
        box.add_child(new St.Icon({
            icon_name: 'system-file-manager-symbolic',
            style_class: 'system-status-icon',
        }));
        this._label = new St.Label({
            text: '0',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'fwm-count',
        });
        box.add_child(this._label);
        this.add_child(box);

        this._header = new PopupMenu.PopupMenuItem('', {reactive: false});
        this.menu.addMenuItem(this._header);

        this._listSection = new PopupMenu.PopupMenuSection();
        this.menu.addMenuItem(this._listSection);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._closeItem = this.menu.addAction('Close all except kept',
            () => this._ext.closeUnkept());

        this._autoSwitch = new PopupMenu.PopupSwitchMenuItem('Auto-close',
            this._ext.settings.get_boolean('auto-close'));
        this._autoSwitch.connect('toggled', (_item, state) =>
            this._ext.settings.set_boolean('auto-close', state));
        this.menu.addMenuItem(this._autoSwitch);

        this.menu.addAction('Settings…', () => this._ext.openPreferences());

        this.menu.connect('open-state-changed', (_menu, open) => {
            if (open)
                this.rebuildList();
        });
    }

    setAutoState(state) {
        this._autoSwitch.setToggleState(state);
    }

    // Cheap update: panel label, header, button sensitivity.
    updateSummary() {
        const wins = this._ext.fileWindows();
        const kept = wins.filter(([, info]) => info.kept).length;

        this._label.text = kept > 0 ? `${wins.length} · ${kept} kept` : `${wins.length}`;
        this._header.label.text = wins.length === 0
            ? 'No file manager windows open'
            : `${wins.length} open · ${kept} kept`;
        this._closeItem.setSensitive(wins.some(([, info]) => this._ext.isClosable(info)));
    }

    // Full rebuild of the per-window rows. Only while the menu is open.
    rebuildList() {
        this._listSection.removeAll();

        for (const [win, info] of this._ext.fileWindows()) {
            const item = new PopupMenu.PopupSwitchMenuItem(
                win.get_title() || 'Files', info.kept);
            item.connect('toggled', (_item, state) => this._ext.setKept(win, state));

            item.add_child(this._iconButton('go-jump-symbolic', 'Show window', () => {
                this.menu.close();
                Main.activateWindow(win);
            }));
            item.add_child(this._iconButton('window-close-symbolic', 'Close window',
                () => this._ext.closeWindow(win)));

            this._listSection.addMenuItem(item);
        }

        this.updateSummary();
    }

    refreshIfOpen() {
        if (this.menu.isOpen)
            this.rebuildList();
        else
            this.updateSummary();
    }

    _iconButton(iconName, accessibleName, callback) {
        const button = new St.Button({
            style_class: 'fwm-icon-button',
            can_focus: true,
            accessible_name: accessibleName,
            child: new St.Icon({icon_name: iconName, style_class: 'popup-menu-icon'}),
        });
        button.connect('clicked', () => callback());
        return button;
    }
});

export default class FileWindowManagerExtension extends Extension {
    enable() {
        this.settings = this.getSettings();

        // Every managed MetaWindow -> {signals, info}. info is non-null only for
        // windows classified as file manager windows.
        this._watched = new Map();
        this._lastFocused = null;

        this._indicator = new Indicator(this);
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        this._displaySignals = [
            global.display.connect('window-created', (_display, win) => this._watch(win)),
            global.display.connect('notify::focus-window', () => this._onFocusChanged()),
        ];

        this._settingsSignal = this.settings.connect('changed',
            (_settings, key) => this._onSettingChanged(key));

        for (const actor of global.get_window_actors())
            this._watch(actor.meta_window);

        Main.wm.addKeybinding('toggle-keep-shortcut', this.settings,
            Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL,
            () => this._toggleFocusedKept());

        this._idleTimer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT,
            IDLE_CHECK_SECONDS, () => {
                this._closeIdle();
                return GLib.SOURCE_CONTINUE;
            });

        this._indicator.updateSummary();
    }

    disable() {
        Main.wm.removeKeybinding('toggle-keep-shortcut');

        if (this._idleTimer) {
            GLib.source_remove(this._idleTimer);
            this._idleTimer = null;
        }

        for (const id of this._displaySignals)
            global.display.disconnect(id);
        this._displaySignals = null;

        for (const [win, entry] of this._watched) {
            for (const id of entry.signals)
                win.disconnect(id);
            this._removeBadge(entry);
        }
        this._watched = null;
        this._lastFocused = null;

        this.settings.disconnect(this._settingsSignal);
        this.settings = null;

        this._indicator.destroy();
        this._indicator = null;
    }

    // ---- public API used by the indicator ----

    fileWindows() {
        const result = [];
        for (const [win, entry] of this._watched) {
            if (entry.info)
                result.push([win, entry.info]);
        }
        result.sort((a, b) => a[1].openedAt - b[1].openedAt);
        return result;
    }

    setKept(win, kept) {
        const info = this._watched.get(win)?.info;
        if (!info)
            return;
        info.kept = kept;
        this._updateBadge(win);
        this._indicator.updateSummary();
        if (!kept)
            this._enforceLimit(null);
    }

    closeWindow(win) {
        const info = this._watched.get(win)?.info;
        if (info)
            info.closeRequestedAt = GLib.get_monotonic_time();
        // Same as clicking the window's close button; the app can still show
        // its own confirmation if it has one.
        win.delete(global.get_current_time());
    }

    // Not kept, and no close request still pending. A request the app ignored
    // (e.g. a confirmation dialog) expires so the window can be retried.
    isClosable(info) {
        if (info.kept)
            return false;
        return GLib.get_monotonic_time() - info.closeRequestedAt > CLOSE_REQUEST_TTL_US;
    }

    closeUnkept() {
        for (const [win, info] of this.fileWindows()) {
            if (this.isClosable(info))
                this.closeWindow(win);
        }
    }

    // ---- window tracking ----

    _watch(win) {
        if (!win || this._watched.has(win))
            return;

        const entry = {signals: [], info: null};
        entry.signals.push(
            // On Wayland the app id can arrive after the window is created.
            win.connect('notify::wm-class', () => this._classify(win)),
            win.connect('notify::gtk-application-id', () => this._classify(win)),
            win.connect('size-changed', () => this._positionBadge(win)),
            win.connect('position-changed', () => this._positionBadge(win)),
            win.connect('unmanaged', () => this._unwatch(win)));
        this._watched.set(win, entry);
        this._classify(win);
    }

    _unwatch(win) {
        const entry = this._watched.get(win);
        if (!entry)
            return;
        for (const id of entry.signals)
            win.disconnect(id);
        this._removeBadge(entry);
        this._watched.delete(win);
        if (this._lastFocused === win)
            this._lastFocused = null;
        if (entry.info)
            this._indicator.refreshIfOpen();
    }

    _classify(win) {
        const entry = this._watched.get(win);
        if (!entry)
            return;

        const isFm = this._isFileManager(win);
        if (isFm && !entry.info) {
            const now = GLib.get_monotonic_time();
            entry.info = {kept: false, closeRequestedAt: -CLOSE_REQUEST_TTL_US,
                openedAt: now, lastFocus: now};
            this._indicator.refreshIfOpen();
            this._enforceLimit(win);
        } else if (!isFm && entry.info) {
            entry.info = null;
            this._removeBadge(entry);
            this._indicator.refreshIfOpen();
        }
    }

    _isFileManager(win) {
        if (win.get_window_type() !== Meta.WindowType.NORMAL)
            return false;
        if (win.is_override_redirect() || win.is_skip_taskbar())
            return false;
        // Skip dialogs and file-chooser windows owned by the file manager
        // (Nautilus also provides the GTK file chooser portal on recent GNOME).
        if (win.get_transient_for() || win.is_attached_dialog())
            return false;

        const wanted = new Set(this.settings.get_strv('file-manager-classes')
            .map(s => s.trim().toLowerCase()).filter(Boolean));

        const appId = Shell.WindowTracker.get_default().get_window_app(win)?.get_id();
        const ids = [
            win.get_wm_class(),
            win.get_wm_class_instance(),
            win.get_gtk_application_id(),
            appId?.replace(/\.desktop$/, ''),
        ];
        return ids.some(id => id && wanted.has(id.toLowerCase()));
    }

    // ---- "kept" badge drawn on the window ----

    _updateBadge(win) {
        const entry = this._watched.get(win);
        if (!entry)
            return;
        if (!entry.info?.kept) {
            this._removeBadge(entry);
            return;
        }
        const actor = win.get_compositor_private();
        if (!actor)
            return;
        if (!entry.badge) {
            entry.badge = new St.Icon({
                icon_name: 'view-pin-symbolic',
                icon_size: BADGE_SIZE,
                style_class: 'fwm-badge',
                reactive: false,
            });
            actor.add_child(entry.badge);
        }
        this._positionBadge(win);
    }

    _positionBadge(win) {
        const badge = this._watched.get(win)?.badge;
        const actor = win.get_compositor_private();
        if (!badge || !actor)
            return;
        const frame = win.get_frame_rect();
        const buf = win.get_buffer_rect();
        // Child coordinates are relative to the actor, whose origin is the buffer's.
        badge.set_position(
            frame.x - buf.x + frame.width - BADGE_RIGHT_OFFSET,
            frame.y - buf.y + BADGE_TOP_OFFSET);
        badge.visible = !win.fullscreen;
    }

    _removeBadge(entry) {
        if (entry.badge) {
            entry.badge.destroy();
            entry.badge = null;
        }
    }

    _onFocusChanged() {
        const now = GLib.get_monotonic_time();

        // The previously focused window was in use until now.
        const prevInfo = this._watched.get(this._lastFocused)?.info;
        if (prevInfo)
            prevInfo.lastFocus = now;

        const focused = global.display.focus_window;
        const info = this._watched.get(focused)?.info;
        if (info)
            info.lastFocus = now;

        this._lastFocused = focused;
    }

    _toggleFocusedKept() {
        const win = global.display.focus_window;
        const info = this._watched.get(win)?.info;
        if (info)
            this.setKept(win, !info.kept);
    }

    _onSettingChanged(key) {
        switch (key) {
        case 'file-manager-classes':
            for (const win of this._watched.keys())
                this._classify(win);
            break;
        case 'auto-close':
            this._indicator.setAutoState(this.settings.get_boolean('auto-close'));
            this._enforceLimit(null);
            break;
        case 'max-windows':
            this._enforceLimit(null);
            break;
        }
    }

    // ---- auto-close ----

    _enforceLimit(protectWin) {
        if (!this.settings.get_boolean('auto-close'))
            return;
        const limit = this.settings.get_int('max-windows');
        if (limit <= 0)
            return;

        // Never close the window that just opened or the one you're using.
        const protect = new Set([protectWin, global.display.focus_window]);
        const unkept = this.fileWindows().filter(([, info]) => this.isClosable(info));

        let excess = unkept.length - limit;
        for (const [win] of unkept) {      // oldest first
            if (excess <= 0)
                break;
            if (protect.has(win))
                continue;
            this.closeWindow(win);
            excess--;
        }
    }

    _closeIdle() {
        if (!this.settings.get_boolean('auto-close'))
            return;
        const minutes = this.settings.get_int('idle-minutes');
        if (minutes <= 0)
            return;

        const cutoff = GLib.get_monotonic_time() - minutes * 60 * 1_000_000;
        const focused = global.display.focus_window;
        for (const [win, info] of this.fileWindows()) {
            if (this.isClosable(info) && win !== focused && info.lastFocus < cutoff)
                this.closeWindow(win);
        }
    }
}
