import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import Highway from './Highway';
import { SONGS, SOUNDS, STYLES } from './music';
import { loadGuitar, saveGuitar } from './saved';
import { SONGS_LIST } from './songs';

const STYLE_NAMES = { notes: 'Notes', chords: 'Chords' };
const VIEWS = [['songs', 'Songs'], ['free', 'Free play']];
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
        <section aria-label="Songs" className={`${CARD} max-h-[calc(100vh-24rem)] overflow-y-auto md:max-h-[calc(100vh-8rem)]`}>
            <h2 className="mb-2 text-sm text-[#5fd3c7]">Play along</h2>
            <ul className="space-y-1">
                {songs.map((song) => (
                    <li key={song.id}>
                        <button
                            type="button"
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/10"
                            onClick={() => onPlay(song)}
                        >
                            <span>
                                <span className="block text-gray-100">{song.name}</span>
                                <span className="text-gray-500">{song.level} · {song.bpm} bpm · {STYLE_NAMES[song.style]}</span>
                            </span>
                            <span className="text-[#f2c94c]">{best[song.id] ? best[song.id].toLocaleString() : ''}</span>
                        </button>
                    </li>
                ))}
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
export default function GuitarPanel({ style, lastKey = null, touch = false, listen, onPluck, onStyle, onDrum }) {
    const keysRef = useRef(null);
    const [view, setView] = useState('songs');
    const [song, setSong] = useState(null);
    const [best, setBest] = useState(() => loadGuitar().best);

    const keepBest = (next) => {
        setBest(next);
        saveGuitar({ best: next });
    };

    // A song is played in its own style, whatever the switch says
    useEffect(() => {
        if (song && style !== song.style) onStyle(song.style);
    }, [song, style, onStyle]);

    const play = (chart) => {
        onStyle(chart.style);
        setSong({ ...chart, run: Date.now() });
    };

    return (
        <>
            <div role="tablist" aria-label="Guitar" className="pointer-events-auto absolute left-1/2 top-4 flex -translate-x-1/2 gap-1 rounded-full bg-[#0d0f1a]/85 p-1 font-mono text-xs">
                {VIEWS.map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={view === id}
                        className={`rounded-full px-3 py-1 ${view === id ? 'bg-[#5fd3c7] text-[#0d0f1a]' : 'text-gray-300 hover:text-white'}`}
                        onClick={() => {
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

            <div className="absolute bottom-14 left-1/2 flex w-max max-w-[96vw] -translate-x-1/2 flex-col items-center gap-2">
                {view === 'songs' && song && (
                    <Highway
                        key={song.run}
                        chart={song}
                        keysRef={keysRef}
                        listen={listen}
                        onDrum={onDrum}
                        best={best[song.id] ?? 0}
                        onFinish={({ score }) => {
                            if (score > (best[song.id] ?? 0)) keepBest({ ...best, [song.id]: score });
                        }}
                        onBack={() => setSong(null)}
                    />
                )}
                {!song && (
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
                <div ref={keysRef} className="pointer-events-auto relative flex gap-1.5">
                    {SOUNDS[style].map((sound, i) => (
                        <button
                            // A new key each time it's played remounts it, restarting the flash
                            key={lastKey?.key === i + 1 ? `${i}-${lastKey.count}` : i}
                            type="button"
                            aria-label={`${i + 1}: ${sound.label}`}
                            className={`flex h-14 w-10 flex-col items-center justify-center rounded-xl border border-white/15 bg-[#0d0f1a]/80 font-mono text-gray-100 hover:border-[#5fd3c7] sm:w-12 ${
                                lastKey?.key === i + 1 ? 'animate-[guitar-key-flash_0.3s_ease-out]' : ''
                            }`}
                            onPointerDown={(event) => {
                                event.preventDefault();
                                onPluck(i + 1);
                            }}
                            // Keyboard (Enter or Space on a focused key); pointers already played it on the way down
                            onClick={(event) => event.detail === 0 && onPluck(i + 1)}
                        >
                            <span className="text-[10px] opacity-60">{i + 1}</span>
                            <span className="text-sm">{sound.label}</span>
                        </button>
                    ))}
                </div>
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
};
