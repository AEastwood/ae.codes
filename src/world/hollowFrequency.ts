export function seedFrom(value: string): number {
    let seed = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
        seed = Math.imul(seed ^ value.charCodeAt(i), 16777619);
    }
    return seed >>> 0;
}

export function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let bits = Math.imul(state ^ (state >>> 15), state | 1);
        bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
        return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
    };
}

export const CONTRACT_MAPS = [
    { id: 'marsh', name: 'Marsh Cottage', rooms: 8, hunt: 25, circuits: 4 },
    { id: 'larkspur', name: 'Larkspur Duplex', rooms: 12, hunt: 35, circuits: 5 },
    { id: 'annex', name: 'St. Ida’s Annex', rooms: 22, hunt: 50, circuits: 7 },
] as const;

export const WEATHER = ['Clear', 'Rain', 'Fog', 'Wind', 'Snow'] as const;

export interface Career { credits: number; xp: number; contracts: number }
const saveKey = 'ae.codes:hollow-frequency:career';

export function readCareer(storage: Storage): Career {
    const empty = { credits: 0, xp: 0, contracts: 0 };
    try {
        const saved = JSON.parse(storage.getItem(saveKey) ?? '{}') as Partial<Career>;
        for (const key of Object.keys(empty) as (keyof Career)[]) {
            const value = saved?.[key];
            if (typeof value === 'number' && Number.isFinite(value) && value >= 0) empty[key] = value;
        }
    } catch { /* A missing or invalid save starts a new career. */ }
    return empty;
}

export function saveReport(storage: Storage, reward: number, correct: boolean): Career {
    const career = readCareer(storage);
    career.credits += reward;
    career.xp += 20 + Math.round(reward / 3) + (correct ? 30 : 0);
    career.contracts += 1;
    try { storage.setItem(saveKey, JSON.stringify(career)); } catch { /* The report remains playable. */ }
    return career;
}
