import { describe, expect, it } from 'vitest';
import { createShell } from './shell';

const links = [
    { name: 'GitHub', url: 'https://github.com/example' },
    { name: 'LinkedIn', url: 'https://www.linkedin.com/in/example/' },
    { name: 'Email Me', url: 'mailto:hello@example.com' },
];

const text = (result) => result.output.map((line) => line.text).join('\n');

describe('shell', () => {
    it('lists the documented commands in help', () => {
        const shell = createShell({ links });
        const help = text(shell.run('help'));
        for (const name of ['help', 'about', 'socials', 'open', 'ls', 'cat', 'clear', 'exit']) {
            expect(help).toContain(name);
        }
        expect(help).not.toContain('sudo');
    });

    it('ignores blank input without adding to history', () => {
        const shell = createShell({ links });
        expect(shell.run('   ')).toEqual({ output: [], action: null });
        expect(shell.history).toEqual([]);
    });

    it('reports unknown commands', () => {
        const result = createShell({ links }).run('frobnicate now');
        expect(result.output[0]).toEqual({ text: 'command not found: frobnicate', tone: 'error' });
    });

    it('is case-insensitive about command names', () => {
        expect(text(createShell({ links }).run('WHOAMI'))).toBe('adam');
    });

    it('lists and prints files', () => {
        const shell = createShell({ links });
        expect(text(shell.run('ls'))).toContain('about.txt');
        expect(text(shell.run('cat about.txt'))).toContain('Adam Eastwood');
        expect(text(shell.run('cat nope.txt'))).toContain('No such file');
        expect(text(shell.run('cat socials.txt'))).toContain('github.com/example');
    });

    it('lists socials without the mailto: prefix', () => {
        const out = text(createShell({ links }).run('socials'));
        expect(out).toContain('hello@example.com');
        expect(out).not.toContain('mailto:');
    });

    it('opens links by name or prefix, and says when there is no match', () => {
        const shell = createShell({ links });
        expect(shell.run('open github').action).toEqual({ type: 'open', url: 'https://github.com/example' });
        expect(shell.run('open Linked').action).toEqual({ type: 'open', url: 'https://www.linkedin.com/in/example/' });
        expect(shell.run('open email me').action).toEqual({ type: 'open', url: 'mailto:hello@example.com' });
        const missing = shell.run('open myspace');
        expect(missing.action).toBeNull();
        expect(missing.output[0].tone).toBe('error');
    });

    it('contact opens the email link', () => {
        expect(createShell({ links }).run('contact').action).toEqual({ type: 'open', url: 'mailto:hello@example.com' });
    });

    it('asks the terminal to clear and to exit', () => {
        const shell = createShell({ links });
        expect(shell.run('clear').action).toEqual({ type: 'clear' });
        expect(shell.run('exit').action).toEqual({ type: 'exit' });
    });

    it('echoes and keeps history', () => {
        const shell = createShell({ links });
        expect(text(shell.run('echo hi   there'))).toBe('hi there');
        expect(text(shell.run('history'))).toMatch(/1 {2}echo hi {3}there\n\s+2 {2}history/);
    });

    it('shows uptime and screen size in neofetch', () => {
        let now = 1_000;
        const shell = createShell({ links, now: () => now, screenSize: () => ({ width: 800, height: 600 }) });
        now += 125_000;
        const out = text(shell.run('neofetch'));
        expect(out).toContain('Uptime: 2m 5s');
        expect(out).toContain('Resolution: 800x600');
    });

    it('tab-completes commands, files and link names', () => {
        const shell = createShell({ links });
        expect(shell.complete('neo')).toBe('neofetch ');
        expect(shell.complete('c')).toBe('c');            // cat, cd, clear, contact: ambiguous
        expect(shell.complete('cat ab')).toBe('cat about.txt');
        expect(shell.complete('open git')).toBe('open github');
    });
});
