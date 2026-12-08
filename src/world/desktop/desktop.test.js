import { describe, expect, it } from 'vitest';
import { HOME, normalise, resolveAddress } from './browser/routes';
import { formatTime, lineAt } from './music';
import { DESIGN, frameOf, initialWindows, TASKBAR, topWindow, windowsReducer } from './windows';

const links = [
    { name: 'GitHub', url: 'https://github.com/aeastwood' },
    { name: 'LinkedIn', url: 'https://www.linkedin.com/in/adeastwood/' },
    { name: 'X', url: 'https://x.com/adeastwood' },
    { name: 'Email Me', url: 'mailto:hello@ae.codes' },
];

describe('windowsReducer', () => {
    const run = (...actions) => actions.reduce(windowsReducer, initialWindows);

    it('opens one window per app, bringing an open one to the front', () => {
        const state = run({ type: 'open', app: 'terminal' }, { type: 'open', app: 'music' }, { type: 'open', app: 'terminal' });
        expect(state.windows.map((window) => window.app)).toEqual(['terminal', 'music']);
        expect(topWindow(state).app).toBe('terminal');
    });

    it('minimises, refocuses and closes', () => {
        let state = run({ type: 'open', app: 'terminal' }, { type: 'open', app: 'music' }, { type: 'minimize', app: 'music' });
        expect(topWindow(state).app).toBe('terminal');
        state = windowsReducer(state, { type: 'focus', app: 'music' });
        expect(topWindow(state).app).toBe('music');
        state = windowsReducer(state, { type: 'close', app: 'music' });
        expect(state.windows.map((window) => window.app)).toEqual(['terminal']);
    });

    it('keeps a dragged window reachable', () => {
        const state = run({ type: 'open', app: 'about' }, { type: 'move', app: 'about', x: 5000, y: -300 });
        const [window] = state.windows;
        expect(window.x).toBe(DESIGN.width - 120);
        expect(window.y).toBe(0);
    });

    it('maximises to the area above the taskbar', () => {
        const state = run({ type: 'open', app: 'browser' }, { type: 'toggleMaximize', app: 'browser' });
        expect(frameOf(state.windows[0])).toEqual({ x: 0, y: 0, w: DESIGN.width, h: DESIGN.height - TASKBAR });
    });
});

describe('resolveAddress', () => {
    it('goes home for blank, home and ae.codes', () => {
        for (const input of ['', HOME, 'ae.codes', 'home']) expect(resolveAddress(input, links).kind).toBe('home');
    });

    it('finds my GitHub by URL, domain or name, with the handle', () => {
        for (const input of ['https://github.com/aeastwood', 'github.com', 'GitHub', 'git']) {
            const page = resolveAddress(input, links);
            expect(page.kind).toBe('github');
            expect(page.handle).toBe('aeastwood');
        }
    });

    it('shows other socials as cards, and email as a compose page', () => {
        expect(resolveAddress('linkedin.com', links)).toMatchObject({ kind: 'social', handle: 'adeastwood' });
        expect(resolveAddress('x', links)).toMatchObject({ kind: 'social', handle: 'adeastwood' });
        expect(resolveAddress('hello@ae.codes', links)).toMatchObject({ kind: 'mail', email: 'hello@ae.codes' });
    });

    it('is offline anywhere else', () => {
        expect(resolveAddress('example.com/page', links)).toEqual({ kind: 'offline', url: 'https://example.com/page', title: 'example.com/page' });
    });

    it('normalises URLs', () => {
        expect(normalise('HTTPS://www.GitHub.com/aeastwood/')).toBe('github.com/aeastwood');
    });
});

describe('music helpers', () => {
    it('formats times', () => {
        expect(formatTime(0)).toBe('0:00');
        expect(formatTime(255.9)).toBe('4:15');
        expect(formatTime(NaN)).toBe('0:00');
    });

    it('finds the line being sung, and nothing between lines', () => {
        const timeline = [
            { text: 'a', time: 10, end: 12, words: [] },
            { text: 'b', time: 20, end: 22, words: [] },
        ];
        expect(lineAt(timeline, 5)).toBeNull();
        expect(lineAt(timeline, 11).text).toBe('a');
        expect(lineAt(timeline, 16)).toBeNull();
        expect(lineAt(timeline, 21).text).toBe('b');
    });
});
