import { describe, expect, it } from 'vitest';
import { createRunner, DOG } from './runner';

const run = (runner, seconds, step = 1 / 60) => {
    for (let t = 0; t < seconds; t += step) runner.step(step);
};

describe('Lexi Run', () => {
    it('waits for the first jump, then runs and scores', () => {
        const runner = createRunner(() => 0.5);
        run(runner, 1);
        expect(runner.state.phase).toBe('ready');
        expect(runner.score()).toBe(0);
        runner.jump();
        run(runner, 0.5);
        expect(runner.state.phase).toBe('running');
        expect(runner.score()).toBeGreaterThan(0);
    });

    it('jumps and lands back on the ground, one jump at a time', () => {
        const runner = createRunner(() => 0.5);
        runner.jump();
        run(runner, 0.2);
        const height = runner.state.y;
        expect(height).toBeGreaterThan(50);
        runner.jump();                         // no double jump
        run(runner, 1 / 60);
        expect(runner.state.vy).toBeLessThan(980);
        run(runner, 1);
        expect(runner.state.y).toBe(0);
    });

    it('crashes into a rock she does not jump, keeping the best score', () => {
        const runner = createRunner(() => 0.1);
        runner.jump();
        run(runner, 0.8);                      // land, then just keep running
        runner.state.obstacles.push({ kind: 'rock', x: DOG.x + 40, width: 46, height: 34, lift: 0 });
        run(runner, 0.1);
        expect(runner.state.phase).toBe('over');
        expect(runner.state.best).toBe(runner.score());
    });

    it('starts a fresh run after a crash', () => {
        const runner = createRunner(() => 0.1);
        runner.jump();
        run(runner, 0.8);
        runner.state.obstacles.push({ kind: 'rock', x: DOG.x + 40, width: 46, height: 34, lift: 0 });
        run(runner, 0.1);
        runner.jump();
        expect(runner.state.phase).toBe('running');
        expect(runner.state.obstacles).toEqual([]);
        expect(runner.score()).toBe(0);
    });
});
