import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const TERMINALS = [
    ['auto', 'Автоматически'],
    ['kgx', 'GNOME Console (kgx)'],
    ['ptyxis', 'Ptyxis'],
    ['gnome-terminal', 'GNOME Terminal'],
    ['konsole', 'Konsole'],
    ['kitty', 'Kitty'],
    ['alacritty', 'Alacritty'],
    ['xterm', 'XTerm'],
    ['custom', 'Другой (своя команда)'],
];

const SHORTCUT_HINT = 'Оставьте поле пустым, чтобы отключить сочетание. ' +
    'По умолчанию: Super+Alt+O.';

export default class OpenCodeLauncherPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        window.set_default_size(640, 680);

        const page = new Adw.PreferencesPage();
        window.add(page);

        // --- Запуск ---
        const launchGroup = new Adw.PreferencesGroup({
            title: 'Запуск',
            description: 'Команда, которая выполняется в терминале. ' +
                'Пустая рабочая папка означает домашний каталог; путь можно начинать с ~/.',
        });
        page.add(launchGroup);

        const commandRow = new Adw.EntryRow({
            title: 'Команда',
        });
        settings.bind('command', commandRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        launchGroup.add(commandRow);

        const dirRow = new Adw.EntryRow({
            title: 'Рабочая папка',
        });
        settings.bind('working-directory', dirRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        launchGroup.add(dirRow);

        const keepOpenRow = new Adw.SwitchRow({
            title: 'Оставлять терминал открытым',
            subtitle: 'После выхода из opencode открывать интерактивную оболочку. ' +
                'При ошибке запуска окно остаётся открытым в любом случае.',
        });
        settings.bind('keep-open', keepOpenRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        launchGroup.add(keepOpenRow);

        // --- Терминал ---
        const terminalGroup = new Adw.PreferencesGroup({
            title: 'Терминал',
            description: 'Для варианта «Другой» укажите команду терминала до аргументов ' +
                'оболочки, например: foot -e или wezterm start --',
        });
        page.add(terminalGroup);

        const terminalValues = TERMINALS.map(([value]) => value);
        const terminalRow = new Adw.ComboRow({
            title: 'Терминал',
            subtitle: '«Автоматически» — первый найденный из поддерживаемых',
            model: Gtk.StringList.new(TERMINALS.map(([, label]) => label)),
        });

        const currentTerminal = settings.get_string('terminal');
        const currentIndex = terminalValues.indexOf(currentTerminal);
        terminalRow.selected = currentIndex >= 0 ? currentIndex : 0;

        terminalRow.connect('notify::selected', () => {
            const value = terminalValues[terminalRow.selected];
            if (value && settings.get_string('terminal') !== value)
                settings.set_string('terminal', value);
        });

        settings.connect('changed::terminal', () => {
            const index = terminalValues.indexOf(settings.get_string('terminal'));
            if (index >= 0 && terminalRow.selected !== index)
                terminalRow.selected = index;
        });

        terminalGroup.add(terminalRow);

        const customRow = new Adw.EntryRow({
            title: 'Своя команда терминала',
        });
        settings.bind('custom-terminal', customRow, 'text', Gio.SettingsBindFlags.DEFAULT);

        const syncCustomRow = () => {
            customRow.sensitive = settings.get_string('terminal') === 'custom';
        };
        syncCustomRow();
        settings.connect('changed::terminal', syncCustomRow);
        terminalGroup.add(customRow);

        // --- Интерфейс ---
        const uiGroup = new Adw.PreferencesGroup({
            title: 'Интерфейс',
        });
        page.add(uiGroup);

        const labelRow = new Adw.SwitchRow({
            title: 'Показывать подпись на панели',
            subtitle: 'Показывать рядом со значком текст «OpenCode»',
        });
        settings.bind('show-label', labelRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        uiGroup.add(labelRow);

        // --- Сочетание клавиш ---
        const shortcutGroup = new Adw.PreferencesGroup({
            title: 'Сочетание клавиш',
            description: SHORTCUT_HINT,
        });
        page.add(shortcutGroup);

        const shortcutValue = settings.get_strv('launch-shortcut')[0] ?? '';
        const shortcutRow = new Adw.EntryRow({
            title: 'Запуск OpenCode',
            text: shortcutValue,
            show_apply_button: true,
        });

        const applyShortcut = () => {
            const text = shortcutRow.text.trim();

            if (!text) {
                shortcutRow.remove_css_class('error');
                settings.set_strv('launch-shortcut', []);
                return;
            }

            const [ok, key, mods] = Gtk.accelerator_parse(text);
            if (!ok || key === 0) {
                shortcutRow.add_css_class('error');
                return;
            }

            shortcutRow.remove_css_class('error');
            const normalized = Gtk.accelerator_name(key, mods);
            shortcutRow.text = normalized;
            settings.set_strv('launch-shortcut', [normalized]);
        };

        shortcutRow.connect('apply', applyShortcut);
        shortcutRow.connect('entry-activated', applyShortcut);
        shortcutGroup.add(shortcutRow);
    }
}
