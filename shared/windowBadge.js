// Small icon overlay drawn on a window, relative to the window frame's
// top-right corner. Shared by the extensions in this repo; install.sh copies
// it next to each extension.js, so import it as './windowBadge.js'.

import St from 'gi://St';

export class WindowBadge {
    // options: {iconName, styleClass, rightOffset, topOffset = 14, size = 16}
    //   rightOffset: distance from the frame's right edge to the badge's left edge.
    //   The window controls take roughly the last 110px, so 130 clears them.
    constructor(win, {iconName, styleClass, rightOffset, topOffset = 14, size = 16}) {
        this._win = win;
        this._opts = {iconName, styleClass, rightOffset, topOffset, size};
        this._icon = null;
    }

    // Show or hide the badge. Safe to call repeatedly.
    update(visible) {
        if (!visible) {
            this._destroyIcon();
            return;
        }
        const actor = this._win.get_compositor_private();
        if (!actor)
            return;
        if (!this._icon) {
            this._icon = new St.Icon({
                icon_name: this._opts.iconName,
                icon_size: this._opts.size,
                style_class: this._opts.styleClass,
                reactive: false,
            });
            actor.add_child(this._icon);
        }
        this.reposition();
    }

    reposition() {
        const actor = this._win.get_compositor_private();
        if (!this._icon || !actor)
            return;
        const frame = this._win.get_frame_rect();
        const buf = this._win.get_buffer_rect();
        // Child coordinates are relative to the actor, whose origin is the buffer's.
        this._icon.set_position(
            frame.x - buf.x + frame.width - this._opts.rightOffset,
            frame.y - buf.y + this._opts.topOffset);
        this._icon.visible = !this._win.fullscreen;
    }

    destroy() {
        this._destroyIcon();
    }

    _destroyIcon() {
        if (this._icon) {
            this._icon.destroy();
            this._icon = null;
        }
    }
}
