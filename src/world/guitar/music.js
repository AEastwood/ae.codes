/*
  What keys 1-9 play on the guitar, in two styles:
    notes   one string at a time: G major-ish run from the low G up to A (G A B C D E F G A), so tunes in
            C sit on 4 (C) to 8 (G) with room below and above
    chords  open chords strummed: the handful most songs get by on
  Each sound is { label, frequencies, fret }: fret is how far down the neck the left hand goes (0 at the
  nut, 1 at the body), for the animation.
*/
const A4 = 440;
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// 'C4' -> Hz, equal temperament
export function frequency(note) {
    const match = /^([A-G]#?)(\d)$/.exec(note);
    if (!match) throw new Error(`Not a note: ${note}`);
    const midi = NAMES.indexOf(match[1]) + (Number(match[2]) + 1) * 12;
    return A4 * 2 ** ((midi - 69) / 12);
}

const NOTES = ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4'];

// Standard-tuning open shapes, low string to high
const CHORDS = [
    ['C', ['C3', 'E3', 'G3', 'C4', 'E4'], 0.1],
    ['G', ['G2', 'B2', 'D3', 'G3', 'B3', 'G4'], 0.15],
    ['Am', ['A2', 'E3', 'A3', 'C4', 'E4'], 0.08],
    ['F', ['F2', 'C3', 'F3', 'A3', 'C4', 'F4'], 0.0],
    ['Em', ['E2', 'B2', 'E3', 'G3', 'B3', 'E4'], 0.05],
    ['Dm', ['D3', 'A3', 'D4', 'F4'], 0.12],
    ['D', ['D3', 'A3', 'D4', 'F#4'], 0.12],
    ['E', ['E2', 'B2', 'E3', 'G#3', 'B3', 'E4'], 0.06],
    ['A', ['A2', 'E3', 'A3', 'C#4', 'E4'], 0.1],
];

export const STYLES = ['notes', 'chords'];

export const SOUNDS = {
    notes: NOTES.map((note, i) => ({ label: note.replace(/\d/, ''), frequencies: [frequency(note)], fret: i / (NOTES.length - 1) })),
    chords: CHORDS.map(([label, notes, fret]) => ({ label, frequencies: notes.map(frequency), fret })),
};

// Key (1-9) to sound, or null
export function soundFor(style, key) {
    return SOUNDS[style]?.[key - 1] ?? null;
}

/*
  The songbook, as keys to press: old tunes anyone can play, and chord progressions that carry a lot of
  songs. A space is a breath, a bar line is just to read by.
*/
export const SONGS = {
    notes: [
        { name: 'Twinkle Twinkle', keys: '4 4 8 8 9 9 8  7 7 6 6 5 5 4' },
        { name: 'Ode to Joy', keys: '6 6 7 8 8 7 6 5  4 4 5 6 6 5 5' },
        { name: 'Happy Birthday', keys: '1 1 2 1 4 3  1 1 2 1 5 4  1 1 8 6 4 3 2  7 7 6 4 5 4' },
        { name: 'When the Saints', keys: '4 6 7 8  4 6 7 8  4 6 7 8 6 4 6 5' },
    ],
    chords: [
        { name: 'The pop one (C G Am F)', keys: '1 2 3 4' },
        { name: 'Fifties (C Am F G)', keys: '1 3 4 2' },
        { name: 'Campfire (G D Em C)', keys: '2 7 5 1' },
        { name: 'Twelve-bar (A D E)', keys: '9 9 9 9 7 7 9 9 8 7 9 8' },
    ],
};
