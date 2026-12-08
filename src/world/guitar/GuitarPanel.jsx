import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import Highway from './Highway';
import { SONGS, SOUNDS, STYLES } from './music';
import { loadGuitar, saveGuitar } from './saved';
import { SONGS_LIST, songScoreKey } from './songs';
import { readSongPackage } from './sng';

const STYLE_NAMES = { notes: 'Notes', chords: 'Chords' };
const VIEWS = [['songs', 'Songs'], ['free', 'Free play']];
const AUTOPLAY_SEQUENCE = ['ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowDown'];
const CARD = 'pointer-events-auto absolute left-4 top-4 w-72 rounded-2xl border border-white/10 bg-[#0d0f1a]/85 p-4 font-mono text-xs text-gray-300 shadow-lg';

function Songbook({ style }) {
    return (
        <section aria-label="Songbook" className={`${CARD} hidden md:block`}>
            <h2 className="mb-2 text-sm text-[#5fd3c7]">Songbook · {STYLE_NAMES[style]}</h2>
            <ul className="space-y-2">
                {SONGS[style].map((song) => (
                    <li key={song.name}>
                        <p className="text-gray-100">{song.name}</p>
                        <p className="tracking-wider text-[#f2c94c]">{song.keys}</p>
                    </li>
                ))}
            </ul>
        </section>
    );
}

Songbook.propTypes = { style: PropTypes.oneOf(STYLES).isRequired };

function SongList({ songs, best, onPlay }) {
    return (
        <section aria-label="Songs" className="guitar-grille guitar-rim pointer-events-auto absolute top-[54%] left-1/2 z-10 flex max-h-[min(68dvh,40rem)] w-[min(92vw,54rem)] -translate-x-1/2 -translate-y-1/2 flex-col p-2 text-[#f1dbb7] sm:p-3">
            <h2 className="guitar-paper shrink-0 border-b-4 border-[#ab4d37] px-4 py-2.5 font-serif text-2xl font-black uppercase tracking-widest text-[#391d1d] sm:px-6 sm:py-3 sm:text-4xl">Setlist</h2>
            <ul className="min-h-0 space-y-1 overflow-y-auto pt-1.5">
                {songs.map((song) => {
                    const score = best[songScoreKey(song.id, song.level)];
                    const [title, artist] = song.name.split(' · ');
                    return (
                        <li key={song.id}>
                            <button
                                type="button"
                                className="flex min-h-16 w-full items-center justify-between gap-3 border-l-4 border-[#715245] bg-[#1a151a]/95 px-3 py-2 text-left hover:border-[#f9c97a] hover:bg-[#7f392c] hover:text-[#fff1d7] focus-visible:border-[#f9c97a] focus-visible:bg-[#7f392c] focus-visible:text-[#fff1d7] sm:min-h-18 sm:px-5"
                                onClick={() => onPlay(song)}
                            >
                                <span>
                                    <span className="block font-serif text-xl leading-tight font-black sm:text-2xl">{title}</span>
                                    <span className="block text-sm leading-tight opacity-80 sm:text-base">{artist}</span>
                                </span>
                                <span className="shrink-0 border-l border-[#d6ae803f] pl-3 text-right font-mono text-xs sm:pl-5 sm:text-sm">
                                    <span className="block uppercase tracking-wide">{song.level}</span>
                                    {score > 0 && <span className="tabular-nums">{score.toLocaleString()}</span>}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

SongList.propTypes = {
    songs: PropTypes.arrayOf(PropTypes.object).isRequired,
    best: PropTypes.objectOf(PropTypes.number).isRequired,
    onPlay: PropTypes.func.isRequired,
};

/*
  On screen while I'm playing guitar:
    Songs      play along: notes fall onto the keys, press them in time (best scores are saved)
    Free play  the nine keys and what each plays, notes or chords, and a songbook
  The keys can be tapped on a phone; on a keyboard they're 1-9.
*/
export default function GuitarPanel({ style, lastKey = null, touch = false, listen, onPluck, onStyle, onDrum, onAutoplayConfirmed }) {
    const keysRef = useRef(null);
    const startButtonRef = useRef(null);
    const autoplayRequested = useRef(false);
    const [view, setView] = useState('songs');
    const [song, setSong] = useState(null);
    const [loaded, setLoaded] = useState(null);
    const [best, setBest] = useState(() => loadGuitar().best);

    const keepBest = (next) => {
        setBest(next);
        saveGuitar({ best: next });
    };

    useEffect(() => {
        if (view !== 'songs') return;
        let matched = 0;
        function onKeyDown(event) {
            const start = startButtonRef.current;
            if ((song && (!start || start.disabled)) || event.target?.closest?.('[data-guitar-difficulty]') || event.repeat) return;
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                event.preventDefault();
                event.stopPropagation();
            }
            matched = event.key === AUTOPLAY_SEQUENCE[matched] ? matched + 1 : Number(event.key === 'ArrowUp');
            if (matched !== AUTOPLAY_SEQUENCE.length) return;
            matched = 0;
            autoplayRequested.current = true;
            onAutoplayConfirmed();
        }
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [view, song, onAutoplayConfirmed]);

    // Apply the selected arrangement until the player returns to the menu or leaves the guitar.
    useEffect(() => {
        if (!song) return;
        onStyle(song.style, song.sounds);
        return () => onStyle(song.style);
    }, [song, onStyle]);

    useEffect(() => {
        if (!song) return;
        const controller = new AbortController();
        let recording;
        let cover;
        async function load() {
            try {
                const response = await fetch(song.packageUrl, { signal: controller.signal });
                if (!response.ok) throw new Error('Song package unavailable');
                const { charts, level, audio, artwork } = readSongPackage(await response.arrayBuffer(), song);
                if (controller.signal.aborted) return;
                recording = URL.createObjectURL(audio);
                if (artwork) cover = URL.createObjectURL(artwork);
                setLoaded({ song, charts, level, recording, cover });
            } catch {
                if (!controller.signal.aborted) setLoaded({ song, charts: null });
            }
        }
        load();
        return () => {
            controller.abort();
            if (recording) URL.revokeObjectURL(recording);
            if (cover) URL.revokeObjectURL(cover);
        };
    }, [song]);

    const play = (chart) => {
        setLoaded(null);
        setSong({ ...chart });
    };
    const ready = song && loaded?.song === song && loaded.charts;
    const scoreKey = ready ? songScoreKey(song.id, loaded.level) : null;

    return (
        <>
            <div className="guitar-stage pointer-events-none absolute inset-0" aria-hidden="true" />
            <div role="tablist" aria-label="Guitar" className="pointer-events-auto absolute left-1/2 top-4 flex -translate-x-1/2 gap-1 border border-[#b98a60]/70 bg-[#211917]/95 p-1 font-mono text-xs shadow-lg">
                {VIEWS.map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={view === id}
                        className={`px-3 py-1 ${view === id ? 'bg-[#e4bd87] text-[#241917]' : 'text-[#e6c9a3] hover:text-white'}`}
                        onClick={() => {
                            autoplayRequested.current = false;
                            setView(id);
                            setSong(null);
                        }}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {view === 'free' && <Songbook style={style} />}
            {view === 'songs' && !song && (
                <SongList songs={SONGS_LIST} best={best} onPlay={play} />
            )}

            <div className={`absolute inset-x-0 bottom-10 mx-auto flex max-w-[96vw] flex-col items-center gap-2 ${song ? 'w-[min(92vw,26rem)]' : 'w-max'}`}>
                {song && loaded?.song !== song && <p role="status" className="rounded bg-[#0d0f1a] px-4 py-2">Loading song…</p>}
                {song && loaded?.song === song && !loaded.charts && (
                    <div className="pointer-events-auto rounded bg-[#0d0f1a] p-4 text-center">
                        <p role="alert">Couldn’t load the song package.</p>
                        <button type="button" className="text-[#5fd3c7] underline" onClick={() => setSong(null)}>Back to songs</button>
                    </div>
                )}
                {ready && (
                    <Highway
                        chart={{ ...song, level: loaded.level, recording: loaded.recording, notes: loaded.charts[loaded.level] }}
                        cover={loaded.cover}
                        difficulties={Object.keys(loaded.charts)}
                        onDifficulty={(level) => setLoaded((current) => ({ ...current, level }))}
                        startButtonRef={startButtonRef}
                        requestAutoplay={() => {
                            const requested = autoplayRequested.current;
                            autoplayRequested.current = false;
                            return requested;
                        }}
                        keysRef={keysRef}
                        listen={listen}
                        onPluck={onPluck}
                        onDrum={onDrum}
                        best={best[scoreKey] ?? 0}
                        onFinish={({ score }) => {
                            if (score > (best[scoreKey] ?? 0)) keepBest({ ...best, [scoreKey]: score });
                        }}
                        onBack={() => setSong(null)}
                    />
                )}
                {view === 'free' && (
                    <div role="radiogroup" aria-label="Play" className="pointer-events-auto flex gap-1 rounded-full bg-[#0d0f1a]/80 p-1 font-mono text-xs">
                        {STYLES.map((name) => (
                            <button
                                key={name}
                                type="button"
                                role="radio"
                                aria-checked={style === name}
                                className={`rounded-full px-3 py-1 ${style === name ? 'bg-[#5fd3c7] text-[#0d0f1a]' : 'text-gray-300 hover:text-white'}`}
                                onClick={() => onStyle(name)}
                            >
                                {STYLE_NAMES[name]}
                            </button>
                        ))}
                        {!touch && <span className="self-center px-2 text-gray-500">Tab</span>}
                    </div>
                )}
                {(ready || view === 'free') && <div ref={keysRef} className={`pointer-events-auto relative ${song ? 'grid w-full grid-cols-5 gap-2' : 'flex gap-1.5'}`}>
                    {(song?.sounds ?? SOUNDS[style]).map((sound, i) => (
                        <button
                            // A new key each time it's played remounts it, restarting the flash
                            key={lastKey?.key === i + 1 ? `${i}-${lastKey.count}` : i}
                            type="button"
                            aria-label={`${i + 1}: ${sound.label}`}
                            className={`flex flex-col items-center justify-center border bg-[#111117]/95 font-mono text-gray-100 ${song
                                ? 'h-12 w-full rounded-b-lg border-[var(--fret-colour)]/50 shadow-[inset_0_2px_0_#ffffff20] hover:border-[var(--fret-colour)]'
                                : 'h-14 w-10 rounded-xl border-white/15 hover:border-[#5fd3c7] sm:w-12'} ${
                                lastKey?.key === i + 1 ? 'animate-[guitar-key-flash_0.3s_ease-out]' : ''
                            }`}
                            style={sound.colour ? { '--fret-colour': sound.colour } : undefined}
                            onPointerDown={(event) => {
                                event.preventDefault();
                                onPluck(i + 1);
                            }}
                            // Keyboard (Enter or Space on a focused key); pointers already played it on the way down
                            onClick={(event) => event.detail === 0 && onPluck(i + 1)}
                        >
                            <span className="text-[10px] opacity-60">{i + 1}</span>
                            {sound.colour
                                ? <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: sound.colour }} />
                                : <span className="text-sm">{sound.label}</span>}
                        </button>
                    ))}
                </div>}
            </div>
        </>
    );
}

GuitarPanel.propTypes = {
    style: PropTypes.oneOf(STYLES).isRequired,
    lastKey: PropTypes.shape({ key: PropTypes.number.isRequired, count: PropTypes.number.isRequired }),
    touch: PropTypes.bool,
    listen: PropTypes.func.isRequired,
    onPluck: PropTypes.func.isRequired,
    onStyle: PropTypes.func.isRequired,
    onDrum: PropTypes.func.isRequired,
    onAutoplayConfirmed: PropTypes.func.isRequired,
};
