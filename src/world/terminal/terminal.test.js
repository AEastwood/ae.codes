import { describe, expect, it, vi } from 'vitest';
import { createShell, PROMPT } from './shell';
import { createTerminal, wrapLine } from './terminal';

const links = [{ name: 'GitHub', url: 'https://github.com/example' }];
const make = (options) => createTerminal(createShell({ links }), options);

describe('terminal', () => {
    it('starts with the banner and an empty prompt', () => {
        const terminal = make();
        expect(terminal.state.lines[0].text).toContain('aesh');
        expect(terminal.state.input).toBe('');
    });

    it('types at the cursor and edits with the arrow keys', () => {
        const terminal = make();
        terminal.type('hllo');
        terminal.key('Home');
        terminal.key('ArrowRight');
        terminal.type('e');
        expect(terminal.state.input).toBe('hello');
        expect(terminal.state.cursor).toBe(2);
        terminal.key('Backspace');
        terminal.key('Delete');
        expect(terminal.state.input).toBe('hlo');
        expect(terminal.state.cursor).toBe(1);
        terminal.key('End');
        expect(terminal.state.cursor).toBe(3);
    });

    it('drops newlines and characters it cannot draw', () => {
        const terminal = make();
        terminal.type('a\nb\u0007c');
        expect(terminal.state.input).toBe('a bc');
    });

    it('runs a command on Enter, echoing the prompt line', () => {
        const terminal = make();
        terminal.type('whoami');
        terminal.key('Enter');
        const texts = terminal.state.lines.map((line) => line.text);
        expect(texts).toContain(`${PROMPT}whoami`);
        expect(texts[texts.length - 1]).toBe('adam');
        expect(terminal.state.input).toBe('');
    });

    it('passes actions on, and clears the screen for clear', () => {
        const onAction = vi.fn();
        const terminal = make({ onAction });
        terminal.type('open github');
        terminal.key('Enter');
        expect(onAction).toHaveBeenCalledWith({ type: 'open', url: 'https://github.com/example' });
        terminal.setLine('clear');
        terminal.key('Enter');
        expect(terminal.state.lines).toEqual([]);
    });

    it('recalls history with up and down, restoring the draft', () => {
        const terminal = make();
        for (const command of ['ls', 'whoami']) {
            terminal.setLine(command);
            terminal.key('Enter');
        }
        terminal.setLine('dra');
        terminal.key('ArrowUp');
        expect(terminal.state.input).toBe('whoami');
        terminal.key('ArrowUp');
        terminal.key('ArrowUp');
        expect(terminal.state.input).toBe('ls');
        terminal.key('ArrowDown');
        expect(terminal.state.input).toBe('whoami');
        terminal.key('ArrowDown');
        expect(terminal.state.input).toBe('dra');
    });

    it('completes with Tab and cancels a line with Interrupt', () => {
        const terminal = make();
        terminal.setLine('neo');
        terminal.key('Tab');
        expect(terminal.state.input).toBe('neofetch ');
        terminal.key('Interrupt');
        expect(terminal.state.input).toBe('');
        expect(terminal.state.lines.at(-1).text).toBe(`${PROMPT}neofetch ^C`);
    });

    it('mirrors a text field, clamping the caret, and only bumps the version on change', () => {
        const terminal = make();
        terminal.setLine('abc', 10);
        expect(terminal.state.cursor).toBe(3);
        const version = terminal.state.version;
        terminal.setLine('abc', 3);
        expect(terminal.state.version).toBe(version);
        terminal.setLine('abc', 1);
        expect(terminal.state.version).toBe(version + 1);
    });

    it('queues actions for takeActions when there is no handler', () => {
        const terminal = make();
        terminal.setLine('play');
        terminal.key('Enter');
        expect(terminal.takeActions()).toEqual([{ type: 'music', command: 'play' }]);
        expect(terminal.takeActions()).toEqual([]);
    });

    it('ignores keys it does not know', () => {
        expect(make().key('F5')).toBe(false);
    });
});

describe('wrapLine', () => {
    it('keeps short lines whole', () => {
        expect(wrapLine('hello', 10)).toEqual(['hello']);
    });

    it('breaks on spaces where it can, hard-breaks where it cannot', () => {
        expect(wrapLine('the quick brown fox', 10)).toEqual(['the quick', 'brown fox']);
        expect(wrapLine('abcdefghijkl', 5)).toEqual(['abcde', 'fghij', 'kl']);
    });
});
