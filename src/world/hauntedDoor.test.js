import { describe, expect, it } from 'vitest';
import { createKnockSequence } from './hauntedDoor';

describe('haunted door', () => {
    it('opens a new contract every third knock', () => {
        const knock = createKnockSequence();
        expect(Array.from({ length: 9 }, knock)).toEqual([
            'knock', 'knock', 'contract',
            'knock', 'knock', 'contract',
            'knock', 'knock', 'contract',
        ]);
    });
});
