import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useMusicPlayer } from '../../hooks/useMusicPlayer';
import AboutApp from './AboutApp';
import BrowserApp from './browser/BrowserApp';
import MusicApp from './MusicApp';
import { TRACK } from './music';
import TerminalApp from './TerminalApp';
import Window, { AppTile } from './Window';
import { APP_ORDER, APPS, frameOf, ICON, iconPosition, initialWindows, START_MENU, TASKBAR, TASKBAR_COLOUR, topWindow, windowsReducer } from './windows';

function Clock() {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 15000);
        return () => clearInterval(timer);
    }, []);
    return <span className="font-mono text-xs text-gray-200">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>;
}

/*
  The desk PC's desktop. Lives the whole visit (hidden when I'm away from the desk) so windows and
  music carry on; `snapshotRef` gets a plain description of it each render so the monitor in the room
  can draw the same thing.
*/
export default function Desktop({ active, compact, scale = 1, scaleY = scale, taskbarLeft, taskbarRight, taskbarBackground, links, onLeave, snapshotRef }) {
    const [state, dispatch] = useReducer(windowsReducer, initialWindows);
    const [menuOpen, setMenuOpen] = useState(false);
    const [selected, setSelected] = useState(null);
    const [browserRequest, setBrowserRequest] = useState(null);
    const music = useMusicPlayer();
    const preview = useRef({ terminal: [], browser: null });
    const top = topWindow(state);

    const open = useCallback((app, props) => {
        setMenuOpen(false);
        dispatch({ type: 'open', app, props, maximized: compact });
    }, [compact]);

    // Links from any app open in the PC's own browser; the visitor's real browser only via its buttons
    const openUrl = useCallback((url) => {
        setBrowserRequest({ url, nonce: Date.now() });
        open('browser');
    }, [open]);

    const onTerminalAction = useCallback((action) => {
        if (action.type === 'open') openUrl(action.url);
        if (action.type === 'exit') setTimeout(() => dispatch({ type: 'close', app: 'terminal' }), 250);
        if (action.type === 'music') {
            if ((action.command === 'play') !== music.isPlaying) music.togglePlayPause();
            open('music');
        }
    }, [music, open, openUrl]);

    const onTerminalPreview = useCallback((lines) => { preview.current.terminal = lines; }, []);
    const onBrowserPage = useCallback((page) => { preview.current.browser = page; }, []);

    useEffect(() => {
        snapshotRef.current = {
            windows: [...state.windows]
                .filter((window) => !window.minimized)
                .sort((a, b) => a.z - b.z)
                .map((window) => ({ app: window.app, title: APPS[window.app].title, ...frameOf(window), focused: window === top })),
            open: state.windows.map((window) => window.app),
            terminal: preview.current.terminal.map((line) => ({ text: line.text, tone: line.tone })),
            browser: preview.current.browser,
            music: { playing: music.isPlaying, progress: music.progress, title: TRACK.title },
            getPlaybackTime: music.getPlaybackTime,
        };
    });

    const renderApp = (app) => {
        const focused = active && top?.app === app;
        if (app === 'terminal') return <TerminalApp links={links} focused={focused} onAction={onTerminalAction} onPreview={onTerminalPreview} />;
        if (app === 'browser') return <BrowserApp links={links} request={browserRequest} onPage={onBrowserPage} />;
        if (app === 'music') return <MusicApp />;
        return <AboutApp links={links} openUrl={openUrl} />;
    };

    const taskbarButton = (app) => {
        const window = state.windows.find((entry) => entry.app === app);
        const isTop = top?.app === app;
        return (
            <button
                key={app}
                type="button"
                aria-label={APPS[app].title}
                aria-pressed={isTop}
                className={`flex h-9 items-center gap-2 rounded-md px-2 ${isTop ? 'bg-white/15' : 'hover:bg-white/10'}`}
                onClick={() => dispatch({ type: isTop ? 'minimize' : 'focus', app: window.app })}
            >
                <AppTile app={app} size={24} />
                {!compact && <span className="text-xs text-gray-200">{APPS[app].title}</span>}
            </button>
        );
    };

    const curved = active && !compact && taskbarLeft && taskbarRight;
    const leftControls = curved ? { transform: taskbarLeft, transformOrigin: 'bottom left' } : undefined;
    const rightControls = curved ? { transform: taskbarRight, transformOrigin: 'bottom right' } : undefined;

    return (
        <div
            className={`absolute inset-0 font-sans text-gray-100 select-none ${curved ? '' : 'overflow-hidden'}`}
            onPointerDown={(event) => {
                if (!event.target.closest('[data-start]')) setMenuOpen(false);
                if (event.target === event.currentTarget) setSelected(null);
            }}
        >
            <ul className={compact ? 'grid grid-cols-4 gap-2 p-4' : ''}>
                {APP_ORDER.map((app, index) => {
                    const at = iconPosition(index);
                    return (
                        <li key={app} className={compact ? '' : 'absolute'} style={compact ? undefined : { left: at.x, top: at.y, width: ICON.width, height: ICON.height }}>
                            <button
                                type="button"
                                className={`flex h-full w-full flex-col items-center gap-1.5 rounded-lg p-2 ${selected === app ? 'bg-[#5fd3c7]/25' : 'hover:bg-white/10'}`}
                                onClick={() => (compact ? open(app) : setSelected(app))}
                                onDoubleClick={() => open(app)}
                                onKeyDown={(event) => event.key === 'Enter' && open(app)}
                            >
                                <AppTile app={app} size={48} />
                                <span className="text-xs text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]">{APPS[app].title}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>

            <div className="pointer-events-none absolute inset-0 z-10">
                {state.windows.map((window) => (
                    <Window key={window.app} window={window} focused={top?.app === window.app} scale={compact ? 1 : scale} scaleY={compact ? 1 : scaleY} compact={compact} dispatch={dispatch}>
                        {renderApp(window.app)}
                    </Window>
                ))}
            </div>

            {menuOpen && (
                <div data-start className="absolute z-40 rounded-lg border border-white/10 bg-[#101716]/95 p-2 shadow-2xl" style={{
                    bottom: TASKBAR + 4, left: START_MENU.inset, width: START_MENU.width, ...leftControls,
                }}>
                    <p className="px-2 py-1 text-lg">Adam Eastwood</p>
                    {APP_ORDER.map((app) => (
                        <button key={app} type="button" className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-white/10" onClick={() => open(app)}>
                            <AppTile app={app} size={26} /> {APPS[app].title}
                        </button>
                    ))}
                    <hr className="my-1 border-white/10" />
                    <button type="button" className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-white/10" onClick={onLeave}>⏏ Leave desk</button>
                </div>
            )}

            {curved && <div aria-hidden="true" className="absolute inset-x-0 z-20" style={{ ...taskbarBackground, backgroundColor: TASKBAR_COLOUR }} />}
            <footer className={`absolute inset-x-0 bottom-0 z-30 flex justify-between ${curved ? 'pointer-events-none' : ''}`} style={{ height: TASKBAR, paddingInline: START_MENU.inset, backgroundColor: curved ? undefined : TASKBAR_COLOUR }}>
                <div className="pointer-events-auto flex items-center gap-1" style={leftControls}>
                    <button
                        data-start
                        type="button"
                        aria-label="Start"
                        aria-expanded={menuOpen}
                        className="mr-1 flex h-9 items-center rounded-md bg-[#5fd3c7] px-3 font-mono text-sm font-bold text-[#0d0f1a] hover:brightness-110"
                        onClick={() => setMenuOpen((value) => !value)}
                    >
                        ae
                    </button>
                    {state.windows.map((window) => taskbarButton(window.app))}
                </div>
                <div className="pointer-events-auto flex items-center gap-1" style={rightControls}>
                    {(music.isPlaying || music.progress > 0) && (
                        <button type="button" className="flex h-9 items-center gap-2 rounded-md px-2 text-xs hover:bg-white/10" onClick={music.togglePlayPause} aria-label={music.isPlaying ? 'Pause music' : 'Play music'}>
                            <span className="text-[#ff6fae]">{music.isPlaying ? '❚❚' : '▶'}</span>
                            {!compact && <span>{TRACK.title}</span>}
                        </button>
                    )}
                    {compact && <button type="button" className="h-9 rounded-md px-2 text-xs hover:bg-white/10" onClick={onLeave}>Leave</button>}
                    <Clock />
                </div>
            </footer>
        </div>
    );
}

Desktop.propTypes = {
    active: PropTypes.bool,
    compact: PropTypes.bool,
    links: PropTypes.array.isRequired,
    scale: PropTypes.number,
    scaleY: PropTypes.number,
    taskbarLeft: PropTypes.string,
    taskbarRight: PropTypes.string,
    taskbarBackground: PropTypes.shape({
        top: PropTypes.number.isRequired,
        height: PropTypes.number.isRequired,
        clipPath: PropTypes.string.isRequired,
    }),
    onLeave: PropTypes.func.isRequired,
    snapshotRef: PropTypes.object.isRequired,
};

