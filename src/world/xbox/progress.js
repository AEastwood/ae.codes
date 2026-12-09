import { ACHIEVEMENTS, ARCADE } from './arcade';

/*
  My Xbox save: best Lexi Run score and unlocked achievements, kept in localStorage so they survive a
  reload. Storage can be missing or full (private browsing): then it just lasts the visit.
*/
export const SAVE_KEY = 'ae.codes:xbox';

export function loadProgress(storage = globalThis.localStorage) {
    try {
        const saved = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null');
        const known = new Set(ACHIEVEMENTS.map(([name]) => name));
        return {
            best: Number.isFinite(saved?.best) ? saved.best : 0,
            ...(saved?.scores && { scores: Object.fromEntries(ARCADE.filter(({ id }) => id !== 'lexi' && Number.isFinite(saved.scores[id])).map(({ id }) => [id, saved.scores[id]])) }),
            unlocked: new Set((saved?.unlocked ?? []).filter((name) => known.has(name))),
        };
    } catch {
        return { best: 0, unlocked: new Set() };
    }
}

export function saveProgress(progress, storage = globalThis.localStorage) {
    try {
        storage?.setItem(SAVE_KEY, JSON.stringify({ best: progress.best, scores: progress.scores, unlocked: [...progress.unlocked] }));
    } catch {
        // Not saved this time; nothing else to do
    }
}

// Unlocks whatever a score of `score` has earned; returns the newly unlocked achievements
export function unlockFor(progress, score, game = 'lexi') {
    const fresh = ACHIEVEMENTS.filter(([name, , need, , id]) => game === id && score >= need && !progress.unlocked.has(name));
    for (const [name] of fresh) progress.unlocked.add(name);
    return fresh;
}
