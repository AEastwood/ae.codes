/*
  The little shell on the desk computer. Pure: every command returns lines of output (and maybe an
  action for the caller: clear the screen, leave the desk, open a link), so it's easy to test.
  A line is { text, tone } where tone is one of: text, muted, accent, error, link.
*/

export const PROMPT = 'adam@ae.codes:~$ ';

const line = (text = '', tone = 'text') => ({ text, tone });

function formatUptime(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    if (hours) return `${hours}h ${minutes}m`;
    if (minutes) return `${minutes}m ${seconds}s`;
    return `${seconds}s`;
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

export function createShell({ links = [], now = () => Date.now(), startedAt = now(), screenSize = () => null } = {}) {
    const history = [];

    const files = {
        'about.txt': () => [
            line('Adam Eastwood', 'accent'),
            line('Developer & entrepreneur building products, games, and web experiences.'),
            line(),
            line('You\'re standing in my room. Have a wander, more of it will wake up soon.', 'muted'),
        ],
        'socials.txt': () => socials(),
        'readme.md': () => [
            line('# ae.codes', 'accent'),
            line('Walk:   WASD / arrow keys, or click the floor'),
            line('Look:   drag to orbit, scroll to zoom'),
            line('Desk:   walk up and press E (or click the screen)'),
            line('Leave:  Esc, or the Leave desk button'),
        ],
    };

    function socials() {
        if (!links.length) return [line('No links yet.', 'muted')];
        const width = Math.max(...links.map((link) => link.name.length));
        return [
            ...links.map((link) => line(`${link.name.padEnd(width + 2)}${link.url.replace(/^mailto:/, '')}`, 'link')),
            line(),
            line('Open one with `open <name>`, e.g. `open github`.', 'muted'),
        ];
    }

    function findLink(query) {
        const wanted = slug(query);
        if (!wanted) return null;
        return links.find((link) => slug(link.name) === wanted)
            ?? links.find((link) => slug(link.name).startsWith(wanted))
            ?? null;
    }

    const commands = {
        help: {
            about: 'list commands',
            run: () => [
                line('Commands:', 'accent'),
                ...Object.entries(commands)
                    .filter(([, command]) => command.about)
                    .map(([name, command]) => line(`  ${name.padEnd(10)}${command.about}`)),
            ],
        },
        about: { about: 'who I am', run: () => files['about.txt']() },
        whoami: { run: () => [line('adam')] },
        socials: { about: 'where to find me', run: () => socials() },
        open: {
            about: 'open a link, e.g. `open github`',
            run: (args) => {
                if (!args.length) return { output: [line('usage: open <name>', 'error'), ...socials()] };
                const link = findLink(args.join(' '));
                if (!link) return { output: [line(`open: no link called "${args.join(' ')}"`, 'error'), line('Try `socials`.', 'muted')] };
                return { output: [line(`Opening ${link.name}...`, 'muted')], action: { type: 'open', url: link.url } };
            },
        },
        contact: {
            about: 'send me an email',
            run: () => {
                const email = links.find((link) => link.url.startsWith('mailto:'));
                if (!email) return [line('No email on file.', 'error')];
                return { output: [line(`Opening ${email.url.replace(/^mailto:/, '')}...`, 'muted')], action: { type: 'open', url: email.url } };
            },
        },
        ls: { about: 'list files', run: () => [line(Object.keys(files).join('  '))] },
        cat: {
            about: 'print a file',
            run: (args) => {
                if (!args.length) return [line('usage: cat <file>', 'error')];
                return args.flatMap((name) => (files[name] ? files[name]() : [line(`cat: ${name}: No such file`, 'error')]));
            },
        },
        pwd: { run: () => [line('/home/adam')] },
        cd: { run: () => [line('You\'re already where the good stuff is.', 'muted')] },
        echo: { run: (args) => [line(args.join(' '))] },
        date: { run: () => [line(new Date(now()).toString())] },
        history: { run: () => history.map((entry, index) => line(`${String(index + 1).padStart(4)}  ${entry}`)) },
        neofetch: {
            about: 'system info',
            run: () => {
                const size = screenSize();
                const info = [
                    ['', 'adam@ae.codes'],
                    ['', '-------------'],
                    ['OS', 'ae.codes'],
                    ['Host', 'the desk in the corner'],
                    ['Board', 'ASUS ROG Crosshair X870E Hero'],
                    ['CPU', 'AMD Ryzen 9 9950X3D'],
                    ['GPU', 'MSI GeForce RTX 5090 Gaming Trio OC'],
                    ['Memory', '128 GB G.SKILL DDR5'],
                    ['Storage', 'Samsung 990 PRO 2 TB'],
                    ['Display', 'ASUS ROG Strix XG49WCR · 5120 × 1440'],
                    ['Shell', 'aesh'],
                    ['Uptime', formatUptime(now() - startedAt)],
                    ...(size ? [['Resolution', `${size.width}x${size.height}`]] : []),
                    ['Theme', 'midnight teal'],
                ];
                const logo = ['   __ _  ___ ', '  / _` |/ _ \\', ' | (_| |  __/', '  \\__,_|\\___|', '', '', '', ''];
                return info.map(([key, value], index) => ({
                    text: `${(logo[index] ?? '').padEnd(16)}${key ? `${key}: ` : ''}${value}`,
                    tone: index < 2 ? 'accent' : 'text',
                }));
            },
        },
        sudo: { run: () => [line('Nice try.', 'error')] },
        rm: { run: () => [line('Let\'s not.', 'error')] },
        clear: { about: 'clear the screen', run: () => ({ output: [], action: { type: 'clear' } }) },
        play: { about: 'play Feel Good Inc.', run: () => ({ output: [line('Playing Feel Good Inc.', 'muted')], action: { type: 'music', command: 'play' } }) },
        pause: { run: () => ({ output: [line('Paused.', 'muted')], action: { type: 'music', command: 'pause' } }) },
        exit: { about: 'close the terminal', run: () => ({ output: [line('Bye!', 'muted')], action: { type: 'exit' } }) },
    };

    function run(input) {
        const trimmed = input.trim();
        if (!trimmed) return { output: [], action: null };
        history.push(trimmed);
        const [name, ...args] = trimmed.split(/\s+/);
        const command = commands[name.toLowerCase()];
        if (!command) {
            return {
                output: [line(`command not found: ${name}`, 'error'), line('Type `help` to see what I can do.', 'muted')],
                action: null,
            };
        }
        const result = command.run(args);
        return Array.isArray(result) ? { output: result, action: null } : { output: result.output, action: result.action ?? null };
    }

    // Completes a command name, or a file / link name after the command. Returns the new input.
    function complete(input) {
        const parts = input.split(/\s+/);
        if (parts.length === 1) {
            const matches = Object.keys(commands).filter((name) => name.startsWith(parts[0].toLowerCase()));
            return matches.length === 1 ? `${matches[0]} ` : input;
        }
        const last = parts[parts.length - 1].toLowerCase();
        const pool = parts[0] === 'open' ? links.map((link) => slug(link.name)) : Object.keys(files);
        const matches = pool.filter((name) => name.startsWith(last));
        if (matches.length !== 1) return input;
        return [...parts.slice(0, -1), matches[0]].join(' ');
    }

    function banner() {
        return [
            line('aesh 1.0 on ae.codes', 'accent'),
            line('Hi, I\'m Adam. Type `help` to look around, `exit` to close.', 'muted'),
            line(),
        ];
    }

    return { run, complete, banner, history };
}
