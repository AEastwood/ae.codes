import { expect, it } from 'vitest';
import { createLabRelease } from './labRelease';

it('withholds the release until the archive and all three annex stations are ready', () => {
    const lab = createLabRelease();
    expect(lab.release({ power: false, archive: true })).toMatch(/reactor/);
    expect(lab.release({ power: true, archive: false })).toMatch(/archive/);
    lab.routePower(2);
    expect(lab.routePower(1)).toMatch(/reset/);
    [2, 3, 1].forEach((relay) => lab.routePower(relay));
    expect(lab.release({ power: true, archive: true })).toMatch(/coolant/);
    [3, 2].forEach((relay) => lab.routePower(relay));
    expect(lab.release({ power: true, archive: true })).toMatch(/Receiver lock failed/);
    for (let i = 0; i < 3; i += 1) lab.tune();
    expect(lab.release({ power: true, archive: true })).toMatch(/Receiver lock failed/);
    lab.shiftPhase();
    expect(lab.release({ power: true, archive: true })).toMatch(/Gate lock failed/);
    lab.align();
    lab.align();
    expect(lab.release({ power: true, archive: true })).toMatch(/Gate lock failed/);
    for (let i = 0; i < 3; i += 1) lab.tilt();
    expect(lab.release({ power: true, archive: true })).toMatch(/waking/);
    expect(lab.status()).toMatchObject({ coolant: true, receiver: true, alignment: true, released: true, transit: false });
    lab.arrive();
    expect(lab.status().transit).toBe(true);
});

it('counts each hidden discovery once', () => {
    const lab = createLabRelease();
    lab.discover('toolbox');
    lab.discover('toolbox');
    lab.discover('radio');
    expect(lab.status().discoveries).toBe(2);
});
