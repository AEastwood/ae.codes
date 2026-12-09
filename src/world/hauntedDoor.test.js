import { describe, expect, it } from 'vitest';
import { createKnockSequence } from './hauntedDoor';

describe('haunted door', () => {
    it('requires three knocks for each encounter and resets after the hunt', () => {
        const knock = createKnockSequence();
        expect(Array.from({ length: 9 }, knock)).toEqual([
            'knock', 'knock', 'sighting',
            'knock', 'knock', 'hunt',
            'knock', 'knock', 'sighting',
        ]);
    });
});
