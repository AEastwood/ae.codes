import { describe, expect, it } from 'vitest';
import { frequency, SONGS, soundFor, SOUNDS, STYLES } from './music';
import { pluckSamples } from './sound';

describe('guitar music', () => {
    it('tunes notes to concert pitch', () => {
        expect(frequency('A4')).toBeCloseTo(440);
        expect(frequency('C4')).toBeCloseTo(261.63, 1);
        expect(frequency('E2')).toBeCloseTo(82.41, 1);
        expect(() => frequency('H2')).toThrow();
    });

    it('gives every key 1-9 a sound in both styles, and nothing outside them', () => {
        for (const style of STYLES) {
            for (let key = 1; key <= 9; key += 1) {
                const sound = soundFor(style, key);
                expect(sound.frequencies.length).toBeGreaterThan(0);
                expect(sound.fret).toBeGreaterThanOrEqual(0);
                expect(sound.fret).toBeLessThanOrEqual(1);
            }
            expect(soundFor(style, 0)).toBeNull();
            expect(soundFor(style, 10)).toBeNull();
        }
        expect(soundFor('notes', 4).label).toBe('C');
        expect(soundFor('chords', 3).label).toBe('Am');
        expect(soundFor('chords', 1).frequencies).toHaveLength(5);
    });

    it('runs the notes up a scale', () => {
        const pitches = SOUNDS.notes.map((sound) => sound.frequencies[0]);
        expect(pitches).toEqual([...pitches].sort((a, b) => a - b));
    });

    it('writes songs only in keys 1-9', () => {
        for (const style of STYLES) {
            for (const song of SONGS[style]) {
                expect(song.keys).toMatch(/^[1-9]( +[1-9])*$/);
            }
        }
    });
});

describe('plucked string', () => {
    const sampleRate = 8000;
    const steady = () => 0.5 + Math.sin(steady.n = (steady.n ?? 0) + 1) * 0.5;

    it('fills the ring time and stays in range', () => {
        const samples = pluckSamples(220, sampleRate, { seconds: 1, random: steady });
        expect(samples).toHaveLength(8000);
        expect(Math.max(...samples.map(Math.abs))).toBeLessThanOrEqual(0.9 + 1e-6);
        expect(samples[samples.length - 1]).toBe(0);
    });

    it('dies away', () => {
        const samples = pluckSamples(220, sampleRate, { seconds: 2, random: steady });
        const level = (from) => Math.max(...samples.slice(from, from + 400).map(Math.abs));
        expect(level(12000)).toBeLessThan(level(0) * 0.25);
    });

    it('repeats at the note\'s period', () => {
        const samples = pluckSamples(400, sampleRate, { seconds: 0.5, random: steady });
        const period = sampleRate / 400;
        // A few periods in, each cycle looks like the last
        for (let i = 400; i < 420; i += 1) {
            expect(samples[i + period]).toBeCloseTo(samples[i], 1);
        }
    });
});
