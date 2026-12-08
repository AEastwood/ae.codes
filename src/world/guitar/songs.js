import { SOUNDS } from './music';

export const RECORDING_LEAD = 2;
export const FRET_COLOURS = ['#70d86a', '#ff5f6d', '#f2c94c', '#4aa8ff', '#ff9f43'];
const fretSounds = ['Green', 'Red', 'Yellow', 'Blue', 'Orange'].map((label, index) => ({
    ...SOUNDS.notes[index],
    label,
    colour: FRET_COLOURS[index],
}));

export const SONGS_LIST = [
    { id: 'highway-to-hell', name: 'Highway to Hell · AC/DC', bpm: 116 },
    { id: 'the-final-countdown', name: 'The Final Countdown · Europe', bpm: 118 },
    { id: 'through-the-fire-and-flames', name: 'Through the Fire & Flames · DragonForce', bpm: 200 },
    { id: 'misery-business', name: 'Misery Business · Paramore', bpm: 173 },
].map((song) => ({
    ...song,
    level: 'Hard',
    style: 'notes',
    sounds: fretSounds,
    scoreKey: `${song.id}:imported-hard`,
    packageUrl: `${import.meta.env.BASE_URL}audio/guitar/${song.id}.sng`,
}));
