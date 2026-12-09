import { expect, it } from 'vitest';
import { createNeonSiege } from './neonSiege';
import { createRiftRacer } from './riftRacer';

it('fires and scores in Neon Siege and starts a fresh run', () => {
    const siege = createNeonSiege(() => 0.5);
    siege.start();
    for (let i = 0; i < 240; i += 1) siege.step(1 / 60, new Set());
    expect(siege.state.score).toBeGreaterThan(0);
    siege.start();
    siege.tap(800);
    siege.step(1 / 30, new Set());
    expect(siege.state.x).toBeGreaterThan(480);
    expect(siege.state.score).toBe(0);
});

it('changes lanes, spends boost, and can finish the rift', () => {
    const racer = createRiftRacer(() => 0);
    const boost = new Set(['a']);
    racer.start();
    racer.input('right');
    for (let i = 0; i < 60; i += 1) racer.step(1 / 60, boost);
    expect(racer.state.lane).toBe(1);
    expect(racer.state.speed).toBeGreaterThan(90);
    expect(racer.state.charge).toBeLessThan(1);
    for (let i = 0; i < 3600 && racer.state.phase === 'running'; i += 1) racer.step(1 / 60, new Set());
    expect(racer.state.finished).toBe(true);
    expect(racer.state.score).toBeGreaterThan(2600);
});
