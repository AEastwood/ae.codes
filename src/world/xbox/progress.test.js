import { describe, expect, it } from 'vitest';
import { loadProgress, SAVE_KEY, saveProgress, unlockFor } from './progress';

const memory = () => {
    const data = new Map();
    return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
};

describe('Xbox progress', () => {
    it('unlocks each achievement once, as the score passes it', () => {
        const progress = { best: 0, unlocked: new Set() };
        expect(unlockFor(progress, 249)).toEqual([]);
        expect(unlockFor(progress, 800).map(([name]) => name)).toEqual(['First Steps', 'Good Girl']);
        expect(unlockFor(progress, 900)).toEqual([]);
    });

    it('saves and loads the best score and achievements', () => {
        const storage = memory();
        saveProgress({ best: 120, unlocked: new Set(['First Steps', 'Moor Runner']) }, storage);
        const loaded = loadProgress(storage);
        expect(loaded.best).toBe(120);
        expect([...loaded.unlocked]).toEqual(['First Steps', 'Moor Runner']);
    });

    it('tracks arcade scores together and awards achievements only for the active game', () => {
        const storage = memory();
        const progress = { best: 120, scores: { siege: 500, rift: 940 }, unlocked: new Set() };
        expect(unlockFor(progress, 500, 'siege').map(([name]) => name)).toEqual(['First Contact', 'Shield Breaker']);
        expect(unlockFor(progress, 940, 'rift').map(([name]) => name)).toEqual(['Clean Launch', 'Overdrive']);
        saveProgress(progress, storage);
        expect(loadProgress(storage)).toEqual(progress);
    });

    it('starts fresh from missing, broken or unknown saves', () => {
        const storage = memory();
        expect(loadProgress(storage)).toEqual({ best: 0, unlocked: new Set() });
        storage.setItem(SAVE_KEY, '{not json');
        expect(loadProgress(storage).best).toBe(0);
        storage.setItem(SAVE_KEY, JSON.stringify({ best: 5, unlocked: ['Made Up'] }));
        expect(loadProgress(storage).unlocked.size).toBe(0);
        expect(loadProgress(null)).toEqual({ best: 0, unlocked: new Set() });
    });
});
