import { useCallback, useEffect, useRef, useState } from 'react';
import socials from '../data/socials.json';
import Desktop from './desktop/Desktop';
import GuitarPanel from './guitar/GuitarPanel';
import { DESIGN, DESKTOP_WALLPAPER } from './desktop/windows';
import { hasWebGL } from './webgl';

const isCoarsePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
// Below this width the desktop takes the whole screen instead of sitting in the monitor
const COMPACT_WIDTH = 820;
const isCompact = () => typeof window !== 'undefined' && window.innerWidth < COMPACT_WIDTH;
const LINKS = socials.links.map(({ name, url }) => ({ name, url }));

// What's shown when there's no WebGL: just me and my links
function Fallback() {
    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#0d0f1a] p-8 text-center text-gray-100">
            <h1 className="text-5xl">Adam Eastwood</h1>
            <p className="max-w-md text-gray-300">Developer & entrepreneur building products, games, and web experiences.</p>
            <ul className="flex flex-wrap justify-center gap-4">
                {socials.links.map((link) => (
                    <li key={link.name}>
                        <a className="underline decoration-[#5fd3c7] underline-offset-4 hover:text-[#5fd3c7]" href={link.url} target="_blank" rel="noreferrer">
                            {link.name}
                        </a>
                    </li>
                ))}
            </ul>
        </main>
    );
}

/*
  The site: a 3D room I can be walked around in. The three.js engine is loaded lazily and owns its
  own canvas; this component draws the HTML bits on top (loading, hints, the desk prompt) and hosts
  the hidden text field the desk computer's keyboard input goes through.
*/
export default function World() {
    const containerRef = useRef(null);
    const promptRef = useRef(null);
    const engineRef = useRef(null);
    const desktopRef = useRef(null);
    const [status, setStatus] = useState(() => (hasWebGL() ? 'loading' : 'unsupported'));
    const [progress, setProgress] = useState(0);
    const [mode, setMode] = useState('explore');
    const [screenRect, setScreenRect] = useState(null);
    const [compact, setCompact] = useState(isCompact);
    const [touch] = useState(isCoarsePointer);
    // The guitar: notes or chords, and the last key played (a fresh object each time, to light it up)
    const [guitar, setGuitar] = useState({ style: 'notes', lastKey: null });
    // Who wants to hear each key as it's played, straight from the engine (the play-along)
    const guitarListeners = useRef(new Set());
    const listenToGuitar = useCallback((listener) => {
        guitarListeners.current.add(listener);
        return () => guitarListeners.current.delete(listener);
    }, []);
    const pluck = useCallback((key) => engineRef.current?.pluck(key), []);
    const blinkTwice = useCallback(() => engineRef.current?.blinkTwice(), []);
    const setGuitarStyle = useCallback((style, chartSounds) => engineRef.current?.setGuitarStyle(style, chartSounds), []);
    const drum = useCallback((kind) => engineRef.current?.drum(kind), []);

    useEffect(() => {
        const onResize = () => setCompact(isCompact());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        if (status === 'unsupported') return undefined;
        let cancelled = false;
        let engine = null;
        const canvas = document.createElement('canvas');
        canvas.className = 'absolute inset-0 h-full w-full touch-none outline-none';
        canvas.setAttribute('aria-label', 'Adam\'s room. Walk around with WASD or the arrow keys, or click the floor.');
        containerRef.current.prepend(canvas);

        import('./engine')
            .then(({ createWorld }) => createWorld({
                canvas,
                isCancelled: () => cancelled,
                onProgress: (value) => !cancelled && setProgress(value),
                onMode: (next) => !cancelled && setMode(next),
                onScreenRect: (rect) => !cancelled && setScreenRect(rect),
                getDesktop: () => desktopRef.current,
                onGuitar: ({ style, key, time }) => {
                    if (cancelled) return;
                    if (key) guitarListeners.current.forEach((listener) => listener(key, time));
                    setGuitar((was) => ({
                        style,
                        lastKey: key ? { key, count: (was.lastKey?.count ?? 0) + 1 } : null,
                    }));
                },
                onPrompt: ({ visible, x, y, label }) => {
                    const element = promptRef.current;
                    if (!element) return;
                    // Place it before fading in, so it never slides over from where it was last shown
                    if (visible) {
                        element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
                        const text = element.querySelector('[data-label]');
                        if (text && text.textContent !== label) text.textContent = label;
                    }
                    element.style.opacity = visible ? '1' : '0';
                    element.style.pointerEvents = visible ? 'auto' : 'none';
                },
            }))
            .then((created) => {
                if (!created) return;
                if (cancelled) {
                    created.dispose();
                    return;
                }
                engine = created;
                engineRef.current = created;
                setStatus('ready');
            })
            .catch(() => {
                if (!cancelled) setStatus('unsupported');
            });

        return () => {
            cancelled = true;
            engine?.dispose();
            engineRef.current = null;
            canvas.remove();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const atDesk = mode === 'desk';
    const leave = useCallback(() => engineRef.current?.leave(), []);

    // Stepping away: photograph the real desktop so the monitor keeps showing exactly that, not a redrawing
    const layerRef = useRef(null);
    useEffect(() => {
        const desktop = layerRef.current?.firstElementChild;
        if (mode !== 'leave' || compact || !desktop) return;
        let stale = false;
        import('html-to-image')
            .then(({ toCanvas }) => toCanvas(desktop, {
                width: DESIGN.width,
                height: DESIGN.height,
                pixelRatio: 1.25,
                style: { transform: 'none', opacity: '1' },
                // Pictures from other sites (the CDN, GitHub) can't be copied into a canvas and would fail the
                // whole picture, so they're left out of it
                filter: (node) => !(node.tagName === 'IMG' && new URL(node.src, window.location.href).origin !== window.location.origin),
            }))
            .then((canvas) => !stale && engineRef.current?.setScreenImage(canvas))
            .catch(() => {});
        return () => { stale = true; };
    }, [mode, compact]);

    // Esc steps away from the desk from anywhere on it
    useEffect(() => {
        if (!atDesk) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                leave();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [atDesk, leave]);

    // The desktop is laid out at DESIGN size and scaled onto the monitor glass
    const glass = compact ? null : screenRect;
    const scale = glass ? glass.width / DESIGN.width : 1;
    const scaleY = glass ? glass.contentHeight / DESIGN.height : 1;
    const glassStyle = glass
        ? { left: glass.x, top: glass.y, width: glass.width, height: glass.height, clipPath: glass.clipPath }
        : { inset: 0 };
    const desktopStyle = glass
        ? { top: glass.contentInset, width: DESIGN.width, height: DESIGN.height, transform: `scale(${scale}, ${scaleY})`, transformOrigin: '0 0' }
        : { top: 0, width: '100%', height: '100%' };
    const taskbarBackground = glass ? {
        top: -glass.contentInset / scaleY, height: glass.height / scaleY, clipPath: glass.taskbarClipPath,
    } : undefined;

    const exploring = mode === 'explore' || mode === 'approach' || mode === 'sit';
    const playing = mode === 'play';
    const strumming = mode === 'guitar';
    const HINTS = {
        sit: touch ? 'Tap the TV to play · tap anywhere else to get up' : 'E to play Xbox · WASD to get up · drag to look',
        play: touch ? 'Tap the TV to choose · tap to jump in the game' : 'Arrows / WASD to move · Enter to select · Esc to go back',
    };
    const hint = HINTS[mode] ?? (touch
        ? 'Tap to walk · drag to look around · tap the computer to use it'
        : 'WASD / arrows to walk · click to go somewhere · drag to look · scroll to zoom');

    if (status === 'unsupported') return <Fallback />;

    return (
        <main
            ref={containerRef}
            className="relative h-screen w-screen overflow-hidden bg-[#0d0f1a] text-gray-100 select-none"
        >

            <h1 className="sr-only">Adam Eastwood</h1>

            <button
                ref={promptRef}
                type="button"
                className="absolute left-0 top-0 flex items-center gap-2 rounded-full border border-[#5fd3c7]/60 bg-[#0d0f1a]/85 px-4 py-2 font-mono text-sm opacity-0 shadow-lg transition-opacity duration-200 hover:bg-[#123a37]"
                style={{ pointerEvents: 'none' }}
                onClick={(event) => {
                    event.stopPropagation();
                    engineRef.current?.interact();
                }}
            >
                {!touch && <kbd className="rounded bg-[#5fd3c7] px-1.5 text-[#0d0f1a]">E</kbd>}
                <span data-label>Use computer</span>
            </button>

            {status === 'ready' && (exploring || playing) && (
                <p className="pointer-events-none absolute bottom-5 left-1/2 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-[#0d0f1a]/70 px-4 py-2 text-center font-mono text-xs text-gray-300">
                    {hint}
                </p>
            )}

            {strumming && (
                <GuitarPanel
                    style={guitar.style}
                    lastKey={guitar.lastKey}
                    touch={touch}
                    listen={listenToGuitar}
                    onPluck={pluck}
                    onAutoplayConfirmed={blinkTwice}
                    onStyle={setGuitarStyle}
                    onDrum={drum}
                />
            )}

            {strumming && (
                <button
                    type="button"
                    className="absolute right-5 top-4 rounded-full border border-[#5fd3c7]/60 bg-[#0d0f1a]/85 px-4 py-2 font-mono text-sm hover:bg-[#123a37]"
                    onClick={leave}
                >
                    Put it down{!touch && ' (Esc)'}
                </button>
            )}

            {playing && (
                <button
                    type="button"
                    className="absolute right-5 top-4 rounded-full border border-[#5fd3c7]/60 bg-[#0d0f1a]/85 px-4 py-2 font-mono text-sm hover:bg-[#123a37]"
                    onClick={leave}
                >
                    Stop playing{!touch && ' (Esc)'}
                </button>
            )}

            <div
                className={`absolute overflow-hidden transition-opacity duration-300 ${atDesk ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
                style={{ ...glassStyle, background: DESKTOP_WALLPAPER }}
                aria-hidden={!atDesk}
                inert={atDesk ? undefined : true}
            >
                <div ref={layerRef} className="absolute left-0" style={desktopStyle}>
                    <Desktop active={atDesk} compact={compact} scale={scale} scaleY={scaleY}
                        taskbarLeft={glass?.taskbarLeft} taskbarRight={glass?.taskbarRight} taskbarBackground={taskbarBackground}
                        links={LINKS} onLeave={leave} snapshotRef={desktopRef} />
                </div>
            </div>

            {atDesk && !compact && (
                <button
                    type="button"
                    className="absolute right-5 top-4 rounded-full border border-[#5fd3c7]/60 bg-[#0d0f1a]/85 px-4 py-2 font-mono text-sm hover:bg-[#123a37]"
                    onClick={leave}
                >
                    Leave desk{!touch && ' (Esc)'}
                </button>
            )}

            <div
                className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#0d0f1a] transition-opacity duration-700 ${status === 'ready' ? 'opacity-0' : 'opacity-100'}`}
                aria-hidden={status === 'ready'}
            >
                <p className="text-3xl">Adam Eastwood</p>
                <div className="h-1 w-48 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full bg-[#5fd3c7] transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
                <p className="font-mono text-xs text-gray-400">Opening the door…</p>
            </div>
        </main>
    );
}
