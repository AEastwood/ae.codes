import PropTypes from 'prop-types';
import { SONGS, SOUNDS, STYLES } from './music';

const STYLE_NAMES = { notes: 'Notes', chords: 'Chords' };

/*
  On screen while I'm playing guitar: the nine keys and what each plays (tap them on a phone), the switch
  between single notes and chords, and a songbook of things to play.
*/
export default function GuitarPanel({ style, lastKey = null, touch = false, onPluck, onStyle }) {
    return (
        <>
            <section
                aria-label="Songbook"
                className="pointer-events-auto absolute left-4 top-4 hidden w-64 rounded-2xl border border-white/10 bg-[#0d0f1a]/80 p-4 font-mono text-xs text-gray-300 shadow-lg md:block"
            >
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

            <div className="absolute bottom-14 left-1/2 flex w-max max-w-[96vw] -translate-x-1/2 flex-col items-center gap-2">
                <div role="radiogroup" aria-label="Play" className="flex gap-1 rounded-full bg-[#0d0f1a]/80 p-1 font-mono text-xs">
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
                <div className="flex gap-1.5">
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
    onPluck: PropTypes.func.isRequired,
    onStyle: PropTypes.func.isRequired,
};
