import { expect, it } from 'vitest';
import * as THREE from 'three';
import { CIRCUITS, RACE_INTRO_SECONDS, RACE_LAPS, scaledCircuitPoints } from './chairCircuits';
import { createChairRace } from './chairRace';
import { createChairHandling } from './chairHandling';

it.each(CIRCUITS.map(({ name }, index) => [name, index]))('finishes all laps and saves a best time on %s', (_, index) => {
    const key = `ae.codes:chair-racing:grand-prix:${index}`;
    localStorage.removeItem(key);
    const race = createChairRace(index);
    try {
        const curve = new THREE.CatmullRomCurve3(scaledCircuitPoints(CIRCUITS[index]).map((point) => new THREE.Vector3(...point)), true);
        curve.arcLengthDivisions = 2048;
        const samples = curve.getSpacedPoints(900).slice(0, -1);
        let player;
        race.render({ render(scene) { player = scene.getObjectByName('You'); } }, 1.6);
        race.input('accelerate', true);
        race.step(0.1);
        expect(race.snapshot()).toMatchObject({ intro: true, countdown: null, speed: 0, lap: 1, result: null });
        for (let frame = 0; frame < RACE_INTRO_SECONDS * 20; frame += 1) race.step(0.05);
        expect(race.snapshot()).toMatchObject({ intro: false, countdown: 3, speed: 0 });

        let snapshot = race.snapshot();
        let flew = false;
        for (let frame = 0; frame < 4600 && !snapshot.result; frame += 1) {
            const closest = samples.reduce((best, point, i) =>
                point.distanceToSquared(player.position) < samples[best].distanceToSquared(player.position) ? i : best, 0);
            const target = samples[(closest + 8) % samples.length];
            const yaw = Math.atan2(target.x - player.position.x, target.z - player.position.z);
            const error = THREE.MathUtils.euclideanModulo(yaw - player.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
            race.input('left', error > 0.035);
            race.input('right', error < -0.035);
            race.input('brake', Math.abs(error) > 0.37 && snapshot.speed > 49);
            race.input('drift', snapshot.airborne);
            race.step(0.05);
            snapshot = race.snapshot();
            flew ||= snapshot.gliding;
        }
        expect(snapshot.lap).toBe(RACE_LAPS);
        expect(flew).toBe(true);
        expect(snapshot.result?.position).toBeGreaterThanOrEqual(1);
        expect(snapshot.result.time / RACE_LAPS).toBeGreaterThan(46);
        expect(snapshot.result.time / RACE_LAPS).toBeLessThan(56);
        expect(snapshot.result.position).toBeLessThanOrEqual(snapshot.entrants);
        expect(snapshot.best).toBe(snapshot.result.time);
        expect(Number(localStorage.getItem(key))).toBe(snapshot.result.time);

        race.step(0.05);
        expect(race.snapshot().time).toBe(snapshot.result.time);
    } finally {
        race.dispose();
        localStorage.removeItem(key);
    }
});

it('keeps the chair in the air longer when the glider is held', () => {
    const curve = new THREE.CatmullRomCurve3(CIRCUITS[0].points.map((point) => new THREE.Vector3(...point)), true);
    const drive = { steer: 0, throttle: true, brake: false, drifting: false, boost: 0, slow: 0 };
    function airtime(glide) {
        const handling = createChairHandling(curve, curve.getLength(), () => CIRCUITS[0].width, 0, 0);
        for (let i = 0; i < 32; i += 1) handling.step(0.05, drive);
        expect(handling.launch()).toBe(true);
        let frames = 0;
        while (handling.state.lift > 0 && frames < 200) {
            handling.step(0.05, { ...drive, glide });
            frames += 1;
        }
        expect(handling.state.lift).toBe(0);
        return frames;
    }
    expect(airtime(true)).toBeGreaterThan(airtime(false) + 12);
});

it('does not steer the player around the circuit with acceleration alone', () => {
    const race = createChairRace(0);
    try {
        race.input('accelerate', true);
        for (let frame = 0; frame < 1350; frame += 1) race.step(0.05);
        expect(race.snapshot()).toMatchObject({ lap: 1, result: null });
    } finally {
        race.dispose();
    }
});
