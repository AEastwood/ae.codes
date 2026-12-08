import { describe, expect, it } from 'vitest';
import {
    approach,
    directionTo,
    distanceToBox,
    easeInOutCubic,
    fitDistance,
    inputDirection,
    resolveCollisions,
    turnTowards,
    walkTimeScale,
    WALK_CYCLE_METRES,
    WALK_CYCLE_SECONDS,
    wrapAngle,
    yawOf,
} from './movement';

const BOUNDS = { minX: -5, maxX: 5, minZ: -5, maxZ: 5 };

describe('inputDirection', () => {
    it('returns null with nothing held', () => {
        expect(inputDirection({}, 0)).toBeNull();
        expect(inputDirection({ forward: true, back: true }, 0)).toBeNull();
    });

    it('walks away from a camera behind on +z', () => {
        const forward = inputDirection({ forward: true }, 0);
        expect(forward.x).toBeCloseTo(0);
        expect(forward.z).toBeCloseTo(-1);
        const right = inputDirection({ right: true }, 0);
        expect(right.x).toBeCloseTo(1);
        expect(right.z).toBeCloseTo(0);
    });

    it('turns with the camera and stays unit length on diagonals', () => {
        const forward = inputDirection({ forward: true }, Math.PI / 2);
        expect(forward.x).toBeCloseTo(-1);
        expect(forward.z).toBeCloseTo(0);
        const diagonal = inputDirection({ forward: true, right: true }, 0.7);
        expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(1);
    });
});

describe('angles', () => {
    it('wraps into [-PI, PI)', () => {
        expect(wrapAngle(Math.PI * 3)).toBeCloseTo(-Math.PI);
        expect(wrapAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2);
        expect(wrapAngle(0.5)).toBeCloseTo(0.5);
    });

    it('turns the short way round and lands exactly on the target', () => {
        expect(turnTowards(Math.PI - 0.1, -Math.PI + 0.1, 0.05)).toBeCloseTo(Math.PI - 0.05);
        expect(turnTowards(0, 0.03, 0.05)).toBe(0.03);
    });

    it('faces +z at yaw 0', () => {
        expect(yawOf({ x: 0, z: 1 })).toBeCloseTo(0);
        expect(yawOf({ x: 1, z: 0 })).toBeCloseTo(Math.PI / 2);
    });
});

describe('directionTo / distanceToBox', () => {
    it('gives a unit direction and the distance', () => {
        expect(directionTo({ x: 0, z: 0 }, { x: 3, z: 4 })).toEqual({ x: 0.6, z: 0.8, distance: 5 });
        expect(directionTo({ x: 1, z: 1 }, { x: 1, z: 1 }).distance).toBe(0);
    });

    it('measures to the nearest edge, 0 inside', () => {
        const box = { minX: 0, maxX: 2, minZ: 0, maxZ: 2 };
        expect(distanceToBox({ x: 1, z: 1 }, box)).toBe(0);
        expect(distanceToBox({ x: 5, z: 1 }, box)).toBe(3);
        expect(distanceToBox({ x: 5, z: 6 }, box)).toBe(5);
    });
});

describe('resolveCollisions', () => {
    const desk = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };

    it('leaves a clear position alone', () => {
        expect(resolveCollisions({ x: 3, z: 3 }, 0.3, [desk], BOUNDS)).toEqual({ x: 3, z: 3 });
    });

    it('pushes a circle overlapping an edge back to touching it', () => {
        const p = resolveCollisions({ x: 1.1, z: 0 }, 0.3, [desk], BOUNDS);
        expect(p.x).toBeCloseTo(1.3);
        expect(p.z).toBeCloseTo(0);
    });

    it('pushes a centre that ended up inside out the nearest side', () => {
        const p = resolveCollisions({ x: 0.1, z: 0.9 }, 0.3, [desk], BOUNDS);
        expect(p.z).toBeCloseTo(1.3);
    });

    it('keeps inside the room', () => {
        expect(resolveCollisions({ x: 9, z: -9 }, 0.3, [], BOUNDS)).toEqual({ x: 4.7, z: -4.7 });
    });
});

describe('helpers', () => {
    it('approaches without overshooting', () => {
        expect(approach(0, 1, 2, 0.1)).toBeCloseTo(0.2);
        expect(approach(0.95, 1, 2, 0.1)).toBe(1);
        expect(approach(1, 0, 2, 0.1)).toBeCloseTo(0.8);
    });

    it('eases from 0 to 1, clamped', () => {
        expect(easeInOutCubic(-1)).toBe(0);
        expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
        expect(easeInOutCubic(2)).toBe(1);
    });

    it('plays the walk at normal speed when moving at its stride rate', () => {
        expect(walkTimeScale(WALK_CYCLE_METRES / WALK_CYCLE_SECONDS)).toBeCloseTo(1);
        expect(walkTimeScale(2 * WALK_CYCLE_METRES / WALK_CYCLE_SECONDS)).toBeCloseTo(2);
    });

    it('backs the camera off enough to fit the screen on either axis', () => {
        const wide = fitDistance(0.8, 0.5, 42, 16 / 9, 1);
        expect(wide).toBeCloseTo(0.25 / Math.tan((21 * Math.PI) / 180));
        const tall = fitDistance(0.8, 0.5, 42, 0.5, 1);
        expect(tall).toBeGreaterThan(wide);
        expect(tall).toBeCloseTo(0.4 / (Math.tan((21 * Math.PI) / 180) * 0.5));
    });
});
