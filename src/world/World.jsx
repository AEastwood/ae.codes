import { useCallback, useEffect, useRef, useState } from 'react';
import socials from '../data/socials.json';
import ChairRacePanel from './ChairRacePanel';
import InvestigationPanel from './InvestigationPanel';
import Desktop from './desktop/Desktop';
import GuitarPanel from './guitar/GuitarPanel';
import { DESIGN, DESKTOP_WALLPAPER } from './desktop/windows';
import { RECORDS } from './records';
import { hasWebGL } from './webgl';

const isCoarsePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
// Below this width the desktop takes the whole screen instead of sitting in the monitor
const COMPACT_WIDTH = 820;
const isCompact = () => typeof window !== 'undefined' && window.innerWidth < COMPACT_WIDTH;
const isLocalDebug = () => typeof window !== 'undefined'
    && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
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
    const [record, setRecord] = useState(null);
    const [turntableControl, setTurntableControl] = useState(null);
    const [audioZones, setAudioZones] = useState(false);
    const [race, setRace] = useState(null);
    const [raceAvailable, setRaceAvailable] = useState(false);
    const [labStatus, setLabStatus] = useState(null);
    const [debugOpen, setDebugOpen] = useState(false);
    const [investigation, setInvestigation] = useState(null);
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
    const setGuitarStyle = useCallback((style, chartSounds) => engineRef.current?.setGuitarStyle(style, chartSounds), []);
    const drum = useCallback((kind) => engineRef.current?.drum(kind), []);
    const investigationControl = useCallback((action, ...args) => engineRef.current?.investigationControl(action, ...args), []);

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
                onRecord: (next) => !cancelled && setRecord(next),
                onTurntableControl: (label) => !cancelled && setTurntableControl(label),
                onAudioZones: (shown) => !cancelled && setAudioZones(shown),
                onRace: (snapshot) => !cancelled && setRace(snapshot),
                onRaceAvailable: (available) => !cancelled && setRaceAvailable(available),
                onLabStatus: (snapshot) => !cancelled && setLabStatus(snapshot),
                onInvestigation: (snapshot) => !cancelled && setInvestigation(snapshot),
                localDebug: isLocalDebug(),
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
    const desktopVisible = atDesk && (compact || Boolean(glass));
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
    const atTurntable = mode === 'turntable';
    const HINTS = {
        sit: touch ? 'Tap the monitor to use the PC · tap the room to stand up' : 'W / S to roll · A / D to steer · click the monitor to use the PC · E to stand up',
        play: touch ? 'Tap the TV to select or play' : 'Arrows / WASD to move · Enter to select · Esc to go back',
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
            {labStatus && (
                <aside className="pointer-events-none absolute left-3 top-3 z-10 max-w-[min(23rem,calc(100%-1.5rem))] rounded-lg border border-[#71efe2]/45 bg-[#101e29]/90 p-3 font-mono text-xs text-[#d2f9f4] sm:left-5 sm:top-5">
                    <h2 className="mb-1 text-sm font-bold tracking-wide text-[#8ff8ec]">{labStatus.sector}</h2>
                    {labStatus.boss ? (
                        <>
                            {labStatus.boss.phase !== 'won' && (
                                <div className="space-y-1 text-[#ffe0bb]">
                                    <p>Health {labStatus.boss.playerHealth}/{labStatus.boss.maxPlayerHealth} · Stamina {labStatus.boss.stamina}%</p>
                                    <progress className="h-2 w-full accent-[#d66b83]" aria-label="Specimen 07 health"
                                        value={labStatus.boss.health} max={labStatus.boss.maxHealth} />
                                    {labStatus.boss.cue && <p className="text-[#ffca83]">{labStatus.boss.cue}</p>}
                                    {!touch && <p className="text-[#91c8c6]">Q · Strike &nbsp; Space · Dodge</p>}
                                </div>
                            )}
                            <p role="status" className="mt-2 leading-relaxed">{labStatus.boss.message}</p>
                        </>
                    ) : <>
                    <p className={labStatus.alarm ? 'text-[#ff9388]' : 'text-[#91c8c6]'}>
                        {labStatus.alarm ? 'DRILL ACTIVE' : labStatus.power ? 'REACTOR ONLINE' : 'EMERGENCY POWER'} · {labStatus.channel}
                    </p>
                    <p role="status" className="mt-2 leading-relaxed">{labStatus.message}</p>
                    {labStatus.released ? <p className="mt-2 text-[#91c8c6]">{labStatus.transit ? 'Transit complete' : 'Containment open'} · Discoveries {labStatus.discoveries}</p> : <>
                        <p className="mt-2 text-[#91c8c6]">
                            Scan {labStatus.scanned ? '✓' : '○'} · Signal {labStatus.signal ? '✓' : '○'} · Analysis {labStatus.analysed ? '✓' : '○'} · Archive {labStatus.archive ? '✓' : '○'}
                        </p>
                        <p className="mt-1 text-[#91c8c6]">
                            Coolant {labStatus.coolant ? '✓' : '○'} · Receiver {labStatus.receiver ? '✓' : '○'} · Orbit {labStatus.alignment ? '✓' : '○'}
                        </p>
                    </>}
                    </>}
                </aside>
            )}
            {touch && labStatus?.boss && !['lost', 'won'].includes(labStatus.boss.phase) && (
                <div className="absolute bottom-5 right-5 z-10 flex gap-2">
                    <button type="button" className="rounded-full bg-[#142531] px-4 py-3 text-white"
                        onClick={() => engineRef.current?.arenaAction('dodge')}>Dodge</button>
                    <button type="button" className="rounded-full bg-[#533448] px-4 py-3 text-white"
                        onClick={() => engineRef.current?.arenaAction('strike')}>Strike</button>
                </div>
            )}
            {status === 'ready' && isLocalDebug() && ['explore', 'approach'].includes(mode) && (
                <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-2 font-mono text-xs text-[#d2f9f4]">
                    <button type="button" className="rounded border border-[#71efe2]/45 bg-[#101e29]/95 px-3 py-2"
                        aria-expanded={debugOpen} aria-controls="local-world-debug" onClick={() => setDebugOpen((open) => !open)}>
                        Debug
                    </button>
                    {debugOpen && (
                        <div id="local-world-debug" className="grid grid-cols-2 gap-2 rounded-lg border border-[#71efe2]/45 bg-[#101e29]/95 p-3">
                            {[
                                ['bedroom', 'Bedroom'], ['containment', 'Containment'],
                                ['engineering', 'Engineering'], ['signal', 'Signal Control'],
                                ['observatory', 'Observatory'], ['arena', labStatus?.boss ? 'Restart boss' : 'Boss arena'],
                            ].map(([id, label]) => (
                                <button type="button" key={id} className="rounded bg-[#253843] px-3 py-2 hover:bg-[#33505a]"
                                    onClick={() => {
                                        engineRef.current?.debugTravel(id);
                                        setDebugOpen(false);
                                    }}>{label}</button>
                            ))}
                        </div>
                    )}
                </div>
            )}
            {mode === 'sit' && raceAvailable && (
                <button type="button"
                    className="absolute bottom-16 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[#73f3df]/70 bg-[#121627]/90 px-4 py-2 font-mono text-xs text-white"
                    onClick={() => engineRef.current?.enterRace()}>
                    {touch ? 'Open trapdoor' : 'Space · Open trapdoor'}
                </button>
            )}
            {mode === 'chairrace' && (
                <ChairRacePanel race={race} touch={touch}
                    startRace={(circuit, options) => engineRef.current?.startRace(circuit, options)}
                    chooseCircuit={() => engineRef.current?.showRaceCircuits()}
                    leave={() => engineRef.current?.leaveRace()}
                    input={(action, down) => engineRef.current?.raceInput(action, down)}
                    setVolume={(level) => engineRef.current?.raceVolume(level)} />
            )}

            <h1 className="sr-only">Adam Eastwood</h1>

            {mode === 'investigation' && (
                <InvestigationPanel snapshot={investigation} touch={touch} dispatch={investigationControl} />
            )}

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

            {exploring && record?.carried && (
                <p role="status" className="pointer-events-none absolute right-4 top-4 max-w-64 rounded-xl bg-[#0d0f1a]/90 px-4 py-3 font-mono text-xs">
                    Carrying {record.carried.album}. Use the turntable or return it to the crate.
                </p>
            )}

            {(exploring || atTurntable) && record?.error && (
                <p role="alert" className="pointer-events-none absolute right-4 top-4 max-w-64 rounded-xl bg-[#0d0f1a]/90 px-4 py-3 font-mono text-xs text-[#ffaaa9]">
                    Track could not play. Tap Play on the turntable to try again.
                </p>
            )}

            {atTurntable && (
                <>
                    <button type="button" onClick={leave} className="absolute right-5 top-4 rounded-full border border-[#5fd3c7]/60 bg-[#0d0f1a]/85 px-4 py-2 font-mono text-sm hover:bg-[#123a37]">
                        Leave turntable{!touch && ' (Esc)'}
                    </button>
                    <p className="pointer-events-none absolute bottom-5 left-1/2 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-[#0d0f1a]/85 px-4 py-2 text-center font-mono text-xs text-gray-200">
                        {turntableControl ?? (record?.track ? `${record.number} / ${record.count} · ${record.track}` : 'Tap the buttons or needle · drag the volume knob')}
                    </p>
                </>
            )}

            {isLocalDebug() && (atTurntable || (exploring && audioZones)) && (
                <div className="absolute left-4 top-4 flex flex-col items-start gap-2 font-mono text-xs">
                    <button type="button" aria-pressed={audioZones} onClick={() => engineRef.current?.toggleAudioZones()} className="rounded-full border border-[#5fd3c7]/60 bg-[#0d0f1a]/85 px-4 py-2 hover:bg-[#123a37]">
                        {audioZones ? 'Hide speaker zones' : 'Show speaker zones'}{!touch && ' (V)'}
                    </button>
                    {audioZones && (
                        <p className="pointer-events-none flex gap-3 rounded-full bg-[#0d0f1a]/85 px-4 py-2">
                            <span className="text-[#65e9d6]">Left speaker</span>
                            <span className="text-[#ab95ff]">Right speaker</span>
                        </p>
                    )}
                </div>
            )}

            {mode === 'records' && (
                <section aria-labelledby="record-crate-heading" className="absolute inset-0 grid place-items-center bg-black/65 p-4">
                    <div className="max-h-full w-full max-w-4xl overflow-auto rounded-xl border border-[#8b6951] bg-[#211916] p-4 sm:p-6">
                        <div className="mb-4 flex items-center justify-between gap-4">
                            <h2 id="record-crate-heading" className="font-serif text-2xl font-bold text-[#f4dfb8]">Record crate</h2>
                            <button type="button" onClick={leave} className="rounded border border-white/30 px-3 py-1.5 text-sm">Close</button>
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                            {RECORDS.map((album, index) => (
                                <button key={album.album} type="button" disabled={record?.loaded === album} onClick={() => engineRef.current?.pickRecord(index)} className="rounded bg-black/30 p-2 text-left enabled:hover:bg-[#503b30] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#5fd3c7]">
                                    <img src={album.cover} alt="" className="aspect-square w-full object-contain" />
                                    <span className="mt-2 block text-sm font-bold leading-tight">{album.album}</span>
                                    <span className="block text-xs text-[#cab9a7]">{album.artist}</span>
                                    {record?.loaded === album && <span className="mt-1 block text-xs text-[#cab9a7]">On turntable</span>}
                                </button>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {strumming && (
                <GuitarPanel
                    style={guitar.style}
                    lastKey={guitar.lastKey}
                    touch={touch}
                    listen={listenToGuitar}
                    onPluck={pluck}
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
                    onClick={() => engineRef.current?.backXbox()}
                >
                    Back{!touch && ' (Esc)'}
                </button>
            )}

            <div
                className={`absolute overflow-hidden ${compact ? 'transition-opacity duration-300' : ''} ${desktopVisible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
                style={{ ...glassStyle, background: DESKTOP_WALLPAPER }}
                aria-hidden={!desktopVisible}
                inert={desktopVisible ? undefined : true}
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
