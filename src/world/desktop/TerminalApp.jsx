import { useEffect, useReducer, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { createShell, PROMPT } from '../terminal/shell';
import { createTerminal } from '../terminal/terminal';

const TONES = {
    text: 'text-[#c9efe7]',
    muted: 'text-[#6e9a93]',
    accent: 'text-[#5fd3c7]',
    error: 'text-[#ff8a8a]',
    link: 'text-[#f2c94c]',
    prompt: 'text-[#c9efe7]',
};

// The shell from the desk, as a window: lines above, a real text field for the prompt
export default function TerminalApp({ links, focused, onAction, onPreview }) {
    const [terminal] = useState(() => createTerminal(createShell({
        links,
        screenSize: () => ({ width: window.innerWidth, height: window.innerHeight }),
    })));
    const [, rerender] = useReducer((n) => n + 1, 0);
    const inputRef = useRef(null);
    const scrollRef = useRef(null);
    const { lines, input } = terminal.state;

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        onPreview?.([...lines.slice(-14), { text: PROMPT + input, tone: 'prompt' }]);
    }, [lines, lines.length, input, onPreview, terminal.state.version]);

    useEffect(() => {
        if (focused) inputRef.current?.focus({ preventScroll: true });
    }, [focused]);

    const placeCaret = () => {
        const field = inputRef.current;
        if (!field) return;
        requestAnimationFrame(() => field.setSelectionRange(terminal.state.cursor, terminal.state.cursor));
    };

    const onKeyDown = (event) => {
        const control = event.ctrlKey || event.metaKey;
        let name = null;
        if (control && event.key.toLowerCase() === 'c' && !window.getSelection()?.toString()) name = 'Interrupt';
        else if (control && event.key.toLowerCase() === 'l') name = 'Clear';
        else if (['Enter', 'ArrowUp', 'ArrowDown', 'Tab'].includes(event.key)) name = event.key;
        if (!name) return;
        event.preventDefault();
        terminal.setLine(event.currentTarget.value, event.currentTarget.selectionStart);
        terminal.key(name);
        rerender();
        placeCaret();
        terminal.takeActions().forEach(onAction);
    };

    return (
        <div
            ref={scrollRef}
            className="absolute inset-0 overflow-y-auto bg-[#061210] p-4 font-mono text-[14px] leading-[1.45]"
            onClick={() => inputRef.current?.focus({ preventScroll: true })}
        >
            {lines.map((line, index) => (
                <div key={index} className={`min-h-[1.45em] whitespace-pre-wrap break-words ${TONES[line.tone] ?? TONES.text}`}>
                    {line.tone === 'prompt' && line.text.startsWith(PROMPT) ? (
                        <><span className="text-[#5fd3c7]">{PROMPT}</span>{line.text.slice(PROMPT.length)}</>
                    ) : line.text}
                </div>
            ))}
            <label className="flex">
                <span className="whitespace-pre text-[#5fd3c7]">{PROMPT}</span>
                <input
                    ref={inputRef}
                    aria-label="Terminal input"
                    className="min-w-0 flex-1 bg-transparent text-[#c9efe7] caret-[#5fd3c7] outline-none"
                    value={input}
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(event) => {
                        terminal.setLine(event.target.value, event.target.selectionStart);
                        rerender();
                    }}
                    onKeyDown={onKeyDown}
                />
            </label>
        </div>
    );
}

TerminalApp.propTypes = {
    links: PropTypes.array.isRequired,
    focused: PropTypes.bool,
    onAction: PropTypes.func.isRequired,
    onPreview: PropTypes.func,
};
