import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {
    buildLaunchArgv,
    formatWorkingDirectory,
    resolveWorkingDirectory,
    spawnTerminal,
} from './launcher.js';

const OpenCodeIndicator = GObject.registerClass(
class OpenCodeIndicator extends PanelMenu.Button {
    _init(extension, settings) {
        super._init(0.5, 'OpenCode Launcher');

        this._extension = extension;
        this._settings = settings;

        const box = new St.BoxLayout({
            style_class: 'panel-status-menu-box',
        });

        box.add_child(new St.Icon({
            icon_name: 'utilities-terminal-symbolic',
            style_class: 'system-status-icon',
        }));

        this._label = new St.Label({
            text: 'OpenCode',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'opencode-launcher-label',
        });
        box.add_child(this._label);
        this.add_child(box);

        this._openItem = new PopupMenu.PopupImageMenuItem(
            'Открыть OpenCode', 'utilities-terminal-symbolic');
        this._openItem.connect('activate', () => this._extension.launch());
        this.menu.addMenuItem(this._openItem);

        this._dirItem = new PopupMenu.PopupMenuItem('', {
            reactive: false,
            can_focus: false,
        });
        this._dirItem.label.add_style_class_name('opencode-launcher-dir');
        this.menu.addMenuItem(this._dirItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._prefsItem = new PopupMenu.PopupImageMenuItem(
            'Настройки', 'preferences-system-symbolic');
        this._prefsItem.connect('activate', () => this._extension.openPreferences());
        this.menu.addMenuItem(this._prefsItem);

        this.menu.connect('open-state-changed', (_menu, isOpen) => {
            if (isOpen)
                this._updateDirectoryLabel();
        });

        this.syncLabel();
    }

    syncLabel() {
        this._label.visible = this._settings.get_boolean('show-label');
    }

    _updateDirectoryLabel() {
        const dir = formatWorkingDirectory(
            this._settings.get_string('working-directory'));
        this._dirItem.label.text = `Папка: ${dir}`;
    }
});

export default class OpenCodeLauncherExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._indicator = new OpenCodeIndicator(this, this._settings);
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        this._labelChangedId = this._settings.connect(
            'changed::show-label',
            () => this._indicator?.syncLabel());

        Main.wm.addKeybinding(
            'launch-shortcut',
            this._settings,
            Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => this.launch());
    }

    disable() {
        Main.wm.removeKeybinding('launch-shortcut');

        if (this._labelChangedId) {
            this._settings.disconnect(this._labelChangedId);
            this._labelChangedId = 0;
        }

        this._indicator?.destroy();
        this._indicator = null;
        this._settings = null;
    }

    launch() {
        if (!this._settings)
            return;

        const terminal = this._settings.get_string('terminal');
        const customTerminal = this._settings.get_string('custom-terminal');
        const command = this._settings.get_string('command');
        const keepOpen = this._settings.get_boolean('keep-open');
        const directory = resolveWorkingDirectory(
            this._settings.get_string('working-directory'));

        try {
            const argv = buildLaunchArgv({
                terminal,
                customTerminal,
                command,
                keepOpen,
                directory,
            });
            spawnTerminal(argv, directory);
        } catch (e) {
            console.error(`OpenCode Launcher: ${e.message}`);
            Main.notify('OpenCode Launcher', e.message);
        }
    }
}
