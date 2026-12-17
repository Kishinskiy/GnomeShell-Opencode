import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const APP_TITLE = 'OpenCode';

const SHELL = '/bin/bash';

const TERMINALS = {
    kgx: {
        label: 'GNOME Console (kgx)',
        build(directory, shellArgv) {
            return [
                'kgx',
                `--working-directory=${directory}`,
                `--title=${APP_TITLE}`,
                '--',
                ...shellArgv,
            ];
        },
    },
    ptyxis: {
        label: 'Ptyxis',
        build(directory, shellArgv) {
            return [
                'ptyxis',
                '--new-window',
                `--working-directory=${directory}`,
                `--title=${APP_TITLE}`,
                '--',
                ...shellArgv,
            ];
        },
    },
    'gnome-terminal': {
        label: 'GNOME Terminal',
        build(directory, shellArgv) {
            return [
                'gnome-terminal',
                '--window',
                `--working-directory=${directory}`,
                `--title=${APP_TITLE}`,
                '--',
                ...shellArgv,
            ];
        },
    },
    konsole: {
        label: 'Konsole',
        build(directory, shellArgv) {
            return [
                'konsole',
                '--workdir',
                directory,
                '--title',
                APP_TITLE,
                '-e',
                ...shellArgv,
            ];
        },
    },
    kitty: {
        label: 'Kitty',
        build(directory, shellArgv) {
            return [
                'kitty',
                '--directory',
                directory,
                '--title',
                APP_TITLE,
                ...shellArgv,
            ];
        },
    },
    alacritty: {
        label: 'Alacritty',
        build(directory, shellArgv) {
            return [
                'alacritty',
                '--working-directory',
                directory,
                '--title',
                APP_TITLE,
                '-e',
                ...shellArgv,
            ];
        },
    },
    xterm: {
        label: 'XTerm',
        build(_directory, shellArgv) {
            return [
                'xterm',
                '-T',
                APP_TITLE,
                '-e',
                ...shellArgv,
            ];
        },
    },
};

export const TERMINAL_ORDER = [
    'kgx',
    'ptyxis',
    'gnome-terminal',
    'konsole',
    'kitty',
    'alacritty',
    'xterm',
];

/**
 * Возвращает первый установленный поддерживаемый терминал.
 *
 * @returns {string|null} идентификатор терминала или null
 */
export function detectTerminal() {
    for (const id of TERMINAL_ORDER) {
        if (GLib.find_program_in_path(id))
            return id;
    }
    return null;
}

/**
 * Разворачивает ~ и проверяет, что путь существует и является каталогом.
 * Если путь пустой или некорректный, возвращает домашний каталог.
 *
 * @param {string} raw путь из настроек
 * @returns {string} абсолютный путь к каталогу
 */
export function resolveWorkingDirectory(raw) {
    const home = GLib.get_home_dir();
    let dir = (raw ?? '').trim();

    if (!dir)
        return home;

    if (dir === '~')
        dir = home;
    else if (dir.startsWith('~/'))
        dir = GLib.build_filenamev([home, dir.slice(2)]);
    else if (!GLib.path_is_absolute(dir))
        dir = GLib.build_filenamev([home, dir]);

    try {
        const file = Gio.File.new_for_path(dir);
        if (file.query_file_type(Gio.FileQueryInfoFlags.NONE, null) ===
            Gio.FileType.DIRECTORY)
            return GLib.canonicalize_filename(dir, null);
    } catch {
        // Некорректный или недоступный путь — используем домашний каталог.
    }

    return home;
}

/**
 * Короткое представление рабочей папки для меню.
 *
 * @param {string} raw путь из настроек
 * @returns {string} путь с ~ вместо домашнего каталога
 */
export function formatWorkingDirectory(raw) {
    const dir = resolveWorkingDirectory(raw);
    const home = GLib.get_home_dir();

    if (dir === home)
        return '~';
    if (dir.startsWith(`${home}/`))
        return `~${dir.slice(home.length)}`;

    return dir;
}

/**
 * Формирует shell-скрипт, который выполняется внутри терминала.
 *
 * @param {string} command команда из настроек
 * @param {boolean} keepOpen оставлять ли терминал открытым после выхода
 * @returns {string} скрипт для bash -lc
 */
export function buildShellScript(command, keepOpen) {
    const cmd = (command ?? '').trim() || 'opencode';
    const lines = [
        // На случай, если ~/.opencode/bin не попал в PATH графической сессии.
        'export PATH="$HOME/.opencode/bin:$PATH"',
        cmd,
        '__opencode_status=$?',
    ];

    if (keepOpen) {
        lines.push(
            'printf \'\\n[OpenCode] Процесс завершён (код %s).\\n\' "$__opencode_status"',
            'exec "${SHELL:-/bin/bash}" -i'
        );
    } else {
        lines.push(
            'if [ "$__opencode_status" -ne 0 ]; then',
            '    printf \'\\n[OpenCode] Процесс завершился с ошибкой (код %s). Нажмите Enter, чтобы закрыть окно.\\n\' "$__opencode_status"',
            '    read -r _',
            'fi'
        );
    }

    return lines.join('\n');
}

/**
 * Собирает argv для запуска терминала с opencode.
 *
 * @param {object} options параметры запуска
 * @param {string} options.terminal auto | kgx | ptyxis | gnome-terminal | konsole | kitty | alacritty | xterm | custom
 * @param {string} options.customTerminal команда своего терминала
 * @param {string} options.command команда для запуска
 * @param {boolean} options.keepOpen оставлять ли окно открытым
 * @param {string} options.directory рабочая папка
 * @returns {string[]} argv для Gio.Subprocess
 */
export function buildLaunchArgv({
    terminal,
    customTerminal = '',
    command = 'opencode',
    keepOpen = false,
    directory,
}) {
    const script = buildShellScript(command, keepOpen);
    const shellArgv = [SHELL, '-lc', script];

    if (terminal === 'custom') {
        const prefix = (customTerminal ?? '').trim();
        if (!prefix)
            throw new Error('Не указана команда своего терминала в настройках расширения.');

        let parsed;
        try {
            parsed = GLib.shell_parse_argv(prefix);
        } catch {
            throw new Error(`Не удалось разобрать команду терминала: ${prefix}`);
        }

        const [ok, argv] = parsed;
        if (!ok || argv.length === 0)
            throw new Error(`Не удалось разобрать команду терминала: ${prefix}`);

        return [...argv, ...shellArgv];
    }

    const id = terminal === 'auto' ? detectTerminal() : terminal;
    if (!id) {
        throw new Error(
            'Не найден поддерживаемый терминал. Установите один из них или выберите «Другой» в настройках.');
    }

    const spec = TERMINALS[id];
    if (!spec)
        throw new Error(`Неизвестный терминал: ${id}`);

    if (!GLib.find_program_in_path(id))
        throw new Error(`Терминал «${spec.label}» не найден в PATH.`);

    return spec.build(directory, shellArgv);
}

/**
 * Запускает процесс терминала в указанном каталоге.
 *
 * @param {string[]} argv команда запуска
 * @param {string} directory рабочий каталог
 * @returns {Gio.Subprocess} запущенный процесс
 */
export function spawnTerminal(argv, directory) {
    const launcher = new Gio.SubprocessLauncher({
        flags: Gio.SubprocessFlags.NONE,
    });
    launcher.set_cwd(directory);

    const proc = launcher.spawnv(argv);

    // Дожидаемся завершения процесса, чтобы не оставлять зомби.
    proc.wait_async(null, (p, res) => {
        try {
            p.wait_finish(res);
        } catch {
            // Процесс завершился с ошибкой или был остановлен — не важно.
        }
    });

    return proc;
}
