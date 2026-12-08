/*
  The guitar's save: the best score on each play-along song, kept in localStorage like the Xbox's.
  Missing or full storage just means it lasts the visit.
*/
export const SAVE_KEY = 'ae.codes:guitar';

export function loadGuitar(storage = globalThis.localStorage) {
    try {
        const saved = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null');
        const best = {};
        for (const [id, score] of Object.entries(saved?.best ?? {})) if (Number.isFinite(score)) best[id] = score;
        return { best };
    } catch {
        return { best: {} };
    }
}

export function saveGuitar(save, storage = globalThis.localStorage) {
    try {
        storage?.setItem(SAVE_KEY, JSON.stringify({ best: save.best }));
    } catch {
        // Not saved this time
    }
}
