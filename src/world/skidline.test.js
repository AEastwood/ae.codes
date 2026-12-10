import { expect, it } from 'vitest';
import * as THREE from 'three';
import { CHAIR_CUPS, CIRCUITS, scaledCircuitPoints } from './chairCircuits';
import { createChairRace } from './chairRace';
import { ITEM_WEIGHTS, createCheckpoints, rollOfficeItem } from './skidlineRules';

it('has two four-race cups with balanced placement tables', () => {
    expect(new Set(CHAIR_CUPS.flatMap(({ circuits }) => circuits)).size).toBe(8);
    for (const row of ITEM_WEIGHTS) expect(row.reduce((sum, n) => sum + n, 0)).toBe(100);
    expect(rollOfficeItem(1, 8, () => 0.62)).toBe('Bubble Wrap');
    expect(rollOfficeItem(8, 8, () => 0.99)).toBe('Static Cloud');
});

it('does not award ordered checkpoints for skipping gates, reversing, or crossing off-road', () => {
    const gates = createCheckpoints(100);
    gates.update(-1, 1, true);
    expect(gates.progress).toBe(20);
    gates.update(19, 22, false);
    gates.update(39, 42, true);
    gates.update(22, 19, true);
    expect(gates.progress).toBe(20);
    gates.update(19, 21, true);
    expect(gates.progress).toBe(40);
});

function driveCourse(index, mode, league) {
    const race = createChairRace(index, undefined, { mode, league, seed: 'race smoke' });
    try {
        let rider;
        race.render({ render(scene) { rider = scene.getObjectByName('You'); } }, 1.6);
        const curve = new THREE.CatmullRomCurve3(scaledCircuitPoints(CIRCUITS[index]).map((p) => new THREE.Vector3(...p)), true);
        curve.arcLengthDivisions = 2048;
        const points = curve.getSpacedPoints(720).slice(0, -1);
        for (let i = 0; i < 110; i += 1) race.step(0.05);
        race.input('accelerate', true);
        let report;
        for (let frame = 0; frame < 4400; frame += 1) {
            const nearest = points.reduce((best, point, n) => point.distanceToSquared(rider.position) < points[best].distanceToSquared(rider.position) ? n : best, 0);
            const target = points[(nearest + 7) % points.length];
            const yaw = Math.atan2(target.x - rider.position.x, target.z - rider.position.z);
            const error = THREE.MathUtils.euclideanModulo(yaw - rider.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
            race.input('left', error > 0.03);
            race.input('right', error < -0.03);
            race.input('brake', Math.abs(error) > 0.32 && (report?.speed ?? 0) > 47);
            race.step(0.05);
            report = race.snapshot();
            if (report.result) break;
        }
        return report;
    } finally { race.dispose(); }
}

it.each(CIRCUITS.map(({ name }, index) => [name, index]))('finishes %s with the Pro Swivel grid', (_, index) => {
    const report = driveCourse(index, 'cup', 'pro');
    expect(report.entrants).toBe(8);
    expect(report.result?.standings).toHaveLength(8);
    localStorage.removeItem(`ae.codes:skidline:cup:pro:${index}`);
});

it('saves and loads the personal-best time trial ghost', () => {
    const key = 'ae.codes:skidline:trial:standard:0:replay';
    localStorage.removeItem(key);
    const result = driveCourse(0, 'trial', 'standard');
    expect(result.entrants).toBe(1);
    expect(JSON.parse(localStorage.getItem(key)).length).toBeGreaterThan(3000);
    const race = createChairRace(0, undefined, { mode: 'trial' });
    try { expect(race.snapshot().best).toBe(result.time); } finally { race.dispose(); }
    localStorage.removeItem(key);
    localStorage.removeItem('ae.codes:skidline:trial:standard:0');
});
