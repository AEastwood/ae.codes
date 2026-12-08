import { PROMPT } from './shell';

const MAX_LINES = 400;

/*
  The terminal's state: scrollback, the line being typed with its cursor, and history recall.
  Keys come in by name (Enter, Backspace, ArrowUp, ...) and typed text as strings; `version` ticks on
  every change so the screen knows when to redraw.
*/
export function createTerminal(shell, { onAction } = {}) {
    const queued = [];
    const state = {
        lines: shell.banner(),
        input: '',
        cursor: 0,
        version: 0,
    };
    let recall = null;     // index into shell.history while scrolling through it
    let draft = '';

    const changed = () => {
        state.version += 1;
    };

    const setInput = (value, cursor = value.length) => {
        state.input = value;
        state.cursor = cursor;
    };

    function push(lines) {
        state.lines.push(...lines);
        if (state.lines.length > MAX_LINES) state.lines.splice(0, state.lines.length - MAX_LINES);
    }

    function submit() {
        const input = state.input;
        push([{ text: `${PROMPT}${input}`, tone: 'prompt' }]);
        setInput('');
        recall = null;
        const { output, action } = shell.run(input);
        if (action?.type === 'clear') state.lines = [];
        push(output);
        if (action) {
            if (onAction) onAction(action);
            else queued.push(action);
        }
    }

    function type(text) {
        const clean = text.replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7E]/g, '');
        if (!clean) return;
        setInput(state.input.slice(0, state.cursor) + clean + state.input.slice(state.cursor), state.cursor + clean.length);
        changed();
    }

    // Mirrors a text field: the whole line and where its caret is
    function setLine(value, cursor = value.length) {
        const clean = value.replace(/[^\x20-\x7E]/g, '');
        const at = Math.min(Math.max(0, cursor ?? clean.length), clean.length);
        if (clean === state.input && at === state.cursor) return;
        setInput(clean, at);
        changed();
    }

    function key(name) {
        const { input, cursor } = state;
        switch (name) {
            case 'Enter':
                submit();
                break;
            case 'Backspace':
                if (cursor > 0) setInput(input.slice(0, cursor - 1) + input.slice(cursor), cursor - 1);
                break;
            case 'Delete':
                setInput(input.slice(0, cursor) + input.slice(cursor + 1), cursor);
                break;
            case 'ArrowLeft':
                state.cursor = Math.max(0, cursor - 1);
                break;
            case 'ArrowRight':
                state.cursor = Math.min(input.length, cursor + 1);
                break;
            case 'Home':
                state.cursor = 0;
                break;
            case 'End':
                state.cursor = input.length;
                break;
            case 'ArrowUp': {
                if (!shell.history.length) return false;
                if (recall === null) {
                    draft = input;
                    recall = shell.history.length;
                }
                recall = Math.max(0, recall - 1);
                setInput(shell.history[recall]);
                break;
            }
            case 'ArrowDown': {
                if (recall === null) return false;
                recall += 1;
                if (recall >= shell.history.length) {
                    recall = null;
                    setInput(draft);
                } else {
                    setInput(shell.history[recall]);
                }
                break;
            }
            case 'Tab':
                setInput(shell.complete(input));
                break;
            case 'Interrupt':
                push([{ text: `${PROMPT}${input}^C`, tone: 'prompt' }]);
                setInput('');
                recall = null;
                break;
            case 'Clear':
                state.lines = [];
                break;
            default:
                return false;
        }
        changed();
        return true;
    }

    // Actions from commands run since the last call, when no onAction handler was given
    const takeActions = () => queued.splice(0, queued.length);

    return { state, type, key, setLine, takeActions };
}

// Splits a line into rows of at most `columns` characters, breaking on spaces where it can
export function wrapLine(text, columns) {
    if (columns <= 0) return [text];
    if (text.length <= columns) return [text];
    const rows = [];
    let rest = text;
    while (rest.length > columns) {
        let cut = rest.lastIndexOf(' ', columns);
        if (cut <= 0) cut = columns;
        rows.push(rest.slice(0, cut));
        rest = rest.slice(cut).replace(/^ /, '');
    }
    rows.push(rest);
    return rows;
}
