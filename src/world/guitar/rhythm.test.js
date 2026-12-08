import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { beatTime, chartLength, COUNT_IN, createRun, grade, parseChart } from './rhythm';
import { loadGuitar, SAVE_KEY, saveGuitar } from './saved';
import { SONGS_LIST } from './songs';
import { readSongPackage } from './sng';

const memory = () => {
    const data = new Map();
    return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
};

describe('chart text', () => {
    it('reads settings, splits bars evenly and repeats lines', () => {
        const chart = parseChart(`
            name Test   # a comment
            bpm 120
            style chords
            1 - 2 -
            3 3 - - - - - 4 x2
            5 | 6
        `);
        expect(chart).toMatchObject({ name: 'Test', bpm: 120, style: 'chords' });
        expect(chart.notes).toEqual([
            [0, 1], [2, 2],
            [4, 3], [4.5, 3], [7.5, 4],
            [8, 3], [8.5, 3], [11.5, 4],
            [12, 5], [16, 6],
        ]);
    });

    it('turns down anything it cannot play', () => {
        expect(() => parseChart('1 0 2 -')).toThrow();
        expect(() => parseChart('bpm 0\n1 - - -')).toThrow();
    });

    it('parses every song that comes with the guitar', () => {
        expect(SONGS_LIST.map((song) => song.id)).toEqual([
            'cowboys-from-hell', 'highway-to-hell', 'misery-business', 'symphony-of-destruction',
            'the-final-countdown', 'through-the-fire-and-flames',
        ]);
        const noteCounts = [1031, 699, 953, 958, 1149, 2835];
        const availableLevels = [
            ['Hard', 'Expert'],
            ['Hard', 'Expert'],
            ['Easy', 'Medium', 'Hard', 'Expert'],
            ['Hard'],
            ['Easy', 'Medium', 'Hard', 'Expert'],
            ['Easy', 'Medium', 'Hard', 'Expert'],
        ];
        for (const [index, song] of SONGS_LIST.entries()) {
            expect(song.level).toBe('Hard');
            const bytes = readFileSync(`public/audio/guitar/${song.id}.sng`);
            const { charts, level, audio } = readSongPackage(Uint8Array.from(bytes).buffer, song);
            expect(level).toBe('Hard');
            expect(Object.keys(charts)).toEqual(availableLevels[index]);
            const notes = charts[level];
            expect(notes).toHaveLength(noteCounts[index]);
            expect(audio.type).toBe('audio/mpeg');
            expect(audio.size).toBeGreaterThan(1000);
            expect(song.sounds).toHaveLength(5);
            for (const [, key] of notes) {
                expect(song.sounds[key - 1]?.frequencies.every((pitch) => pitch > 0)).toBe(true);
            }
            expect(song.packageUrl).toMatch(new RegExp(`/audio/guitar/${song.id}\\.sng$`));
        }
    });
});

describe('play-along run', () => {
    const chart = { id: 't', name: 'T', bpm: 60, style: 'notes', notes: [[0, 1], [1, 2], [2, 1], [3, 3]] };

    it('times beats after the count-in', () => {
        expect(beatTime(chart, 0)).toBe(COUNT_IN);
        expect(beatTime(chart, 2)).toBe(COUNT_IN + 2);
        expect(chartLength(chart)).toBe(COUNT_IN + 4);
    });

    it('judges presses by how close they are, in the right lane only', () => {
        const run = createRun(chart);
        const first = beatTime(chart, 0);
        expect(run.press(2, first)).toBeNull();                       // wrong lane
        expect(run.press(1, first + 0.02)).toBe('perfect');
        expect(run.press(1, first + 0.02)).toBeNull();                // already played
        expect(run.press(2, beatTime(chart, 1) - 0.1)).toBe('good');
        expect(run.state.score).toBe(150);
        expect(run.state.streak).toBe(1);
        expect(run.state.wrongPresses).toBe(2);
    });

    it('misses notes that go past, breaks the streak and finishes', () => {
        const run = createRun(chart);
        run.press(1, beatTime(chart, 0));
        run.update(beatTime(chart, 2) + 0.5);
        expect(run.state.counts).toEqual({ perfect: 1, good: 0, miss: 2 });
        expect(run.state.streak).toBe(0);
        expect(run.state.bestStreak).toBe(1);
        expect(run.state.finished).toBe(false);
        run.update(run.end);
        expect(run.state.finished).toBe(true);
        expect(run.accuracy()).toBe(0.25);
    });

    it('raises the multiplier every ten in a row, up to four', () => {
        const long = { ...chart, notes: Array.from({ length: 40 }, (_, i) => [i, 1]) };
        const run = createRun(long);
        for (let i = 0; i < 40; i += 1) run.press(1, beatTime(long, i));
        expect(run.multiplier()).toBe(4);
        // 9 at x1, then ten each at x2 and x3, and the last eleven at x4
        expect(run.state.score).toBe(100 * (9 * 1 + 10 * 2 + 10 * 3 + 11 * 4));
    });

    it('resets a multiplier on a wrong lane or a press between notes', () => {
        const long = { ...chart, notes: Array.from({ length: 24 }, (_, i) => [i, 1]) };
        const run = createRun(long);
        for (let i = 0; i < 10; i += 1) run.press(1, beatTime(long, i));
        expect(run.multiplier()).toBe(2);
        run.press(2, beatTime(long, 10));
        expect(run.multiplier()).toBe(1);
        expect(run.press(1, beatTime(long, 10))).toBe('perfect');
        run.press(1, beatTime(long, 10.5));
        expect(run.state.streak).toBe(0);
        expect(run.state.bestStreak).toBe(10);
        expect(run.state.wrongPresses).toBe(2);
        expect(run.state.counts.miss).toBe(0);
    });

    it('counts a completed chord as one streak hit and an incomplete chord as missed', () => {
        const chords = { ...chart, notes: [[0, 1], [0, 3], [1, 2], [1, 4]] };
        const run = createRun(chords);
        const first = beatTime(chords, 0);
        expect(run.press(1, first)).toBeNull();
        expect(run.state.streak).toBe(0);
        expect(run.press(3, first + 0.03)).toBe('perfect');
        expect(run.state.streak).toBe(1);
        expect(run.state.score).toBe(200);
        run.press(2, beatTime(chords, 1));
        run.update(beatTime(chords, 1.5));
        expect(run.state.streak).toBe(0);
        expect(run.state.counts.miss).toBe(2);
        expect(run.accuracy()).toBe(0.5);
    });

    it('grades by accuracy', () => {
        expect(grade(1)).toBe('S');
        expect(grade(0.92)).toBe('A');
        expect(grade(0.8)).toBe('B');
        expect(grade(0.6)).toBe('C');
        expect(grade(0.1)).toBe('D');
    });
});

describe('guitar save', () => {
    it('keeps best scores, and drops anything broken', () => {
        const storage = memory();
        saveGuitar({ best: { 'warm-up': 1200 } }, storage);
        expect(loadGuitar(storage)).toEqual({ best: { 'warm-up': 1200 } });
        storage.setItem(SAVE_KEY, JSON.stringify({ best: { x: 'lots' } }));
        expect(loadGuitar(storage)).toEqual({ best: {} });
        storage.setItem(SAVE_KEY, '{broken');
        expect(loadGuitar(storage)).toEqual({ best: {} });
    });
});
