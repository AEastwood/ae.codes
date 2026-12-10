import { expect, it } from 'vitest';
import { createInvestigationContract, GHOST_PROFILES, INVESTIGATION_TOOLS } from './investigationContract';
import { mulberry32, seedFrom } from './hollowFrequency';

const rooms = [
    { id: 'interior', label: 'Utility corridor' },
    { id: 'outside', label: 'Field station', safe: true },
];
const dark = { roomId: 'interior', lit: false };
const safe = { roomId: 'outside', safe: true };
const clock = (contract, seconds, context) => {
    for (let i = 0; i < seconds * 4; i += 1) contract.tick(0.25, context);
};

it('collects all three independent signs through the matching tools and scores the identified ghost', () => {
    const contract = createInvestigationContract({ rooms, random: () => 0 });
    expect(contract.snapshot()).toMatchObject({ phase: 'setup', sanity: 100, evidence: [] });

    expect(contract.useTool('radio', { ...dark, lit: true })).toMatch(/lights off/);
    expect(contract.useTool('meter', safe)).toMatch(/inside/);
    expect(contract.useTool('radio', dark)).toMatch(/recorded/);
    expect(contract.useTool('logbook', dark)).toMatch(/deployed/);
    expect(contract.useTool('logbook', dark)).toMatch(/still blank/);
    clock(contract, 6, dark);
    expect(contract.useTool('logbook', dark)).toMatch(/recorded/);
    expect(contract.useTool('meter', dark)).toMatch(/5 \/ 5/);
    expect(contract.snapshot().evidence).toEqual(['voice', 'script', 'surge']);

    contract.setGuess('weeper');
    expect(contract.finish()).toMatchObject({ correct: true, survived: true, evidenceCount: 3, objectiveCount: 1 });
});

it('leaves the first hunt warning nonlethal, stops a hunt with a ward, and lets incense buy time', () => {
    const contract = createInvestigationContract({ difficulty: 'hard', rooms, random: () => 0 });
    contract.placeWard(dark);
    for (let i = 0; i < 400 && !contract.snapshot().reading.includes('ward cracked'); i += 1) contract.tick(0.25, dark);
    expect(contract.snapshot()).toMatchObject({ phase: 'investigation', supplies: { wards: 1 } });
    expect(contract.snapshot().reading).toMatch(/stopped a hunt/);

    for (let i = 0; i < 400 && contract.phase !== 'warning'; i += 1) contract.tick(0.25, dark);
    expect(contract.phase).toBe('warning');
    expect(contract.finish()).toBeNull();
    contract.tick(0.25, { ...dark, contact: true });
    expect(contract.snapshot().result).toBeNull();

    contract.useIncense(dark);
    clock(contract, 3, { ...dark, contact: true });
    expect(contract.snapshot()).toMatchObject({ phase: 'hunt', huntCount: 1, supplies: { incense: 1 } });
    clock(contract, 4, { ...dark, contact: true });
    expect(contract.snapshot()).toMatchObject({ phase: 'results', result: { survived: false } });
});

it('makes the relic reveal a location at a resolve cost and limits recovery to the field station', () => {
    const contract = createInvestigationContract({ rooms, random: () => 0.4 });
    contract.useRelic(dark);
    expect(contract.snapshot()).toMatchObject({ relicUsed: true, sanity: 74 });
    expect(contract.snapshot().reading).toMatch(/Utility corridor/);
    contract.useRelic(dark);
    contract.restoreSanity(dark);
    expect(contract.snapshot().sanity).toBe(74);
    contract.restoreSanity(safe);
    expect(contract.snapshot()).toMatchObject({ sanity: 100, supplies: { tonic: 0 } });
});

it('keeps each evidence triple unique and hides exactly two signs on Nightmare', () => {
    expect(new Set(GHOST_PROFILES.map((profile) => profile.evidence.slice().sort().join(','))).size).toBe(12);
    for (const [index, profile] of GHOST_PROFILES.entries()) {
        for (const difficulty of ['casual', 'standard', 'hard', 'nightmare']) {
            const contract = createInvestigationContract({ difficulty, rooms, random: () => (index + 0.5) / 12 });
            clock(contract, 40, safe);
            for (const { id, evidence } of INVESTIGATION_TOOLS) {
                if (!evidence) continue;
                contract.useTool(id, dark);
                clock(contract, 6, safe);
                contract.useTool(id, dark);
            }
            const count = difficulty === 'nightmare' ? 1 : difficulty === 'hard' ? 2 : 3;
            expect(contract.snapshot().evidence).toHaveLength(count);
            expect(profile.evidence).toEqual(expect.arrayContaining(contract.snapshot().evidence));
        }
    }
});

it('replays the same activity and entity from a seed', () => {
    function replay() {
        const contract = createInvestigationContract({ rooms, random: mulberry32(seedFrom('marsh night shift')) });
        clock(contract, 27, dark);
        return [contract.snapshot(), contract.finish()];
    }
    expect(replay()).toEqual(replay());
});
