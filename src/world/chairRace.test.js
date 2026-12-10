import { expect, it } from 'vitest';
import * as THREE from 'three';
import { CIRCUITS, RACE_INTRO_SECONDS, RACE_LAPS, scaledCircuitPoints } from './chairCircuits';
import { createChairRace } from './chairRace';
import { createChairHandling, createDriftCharge, RACE_SPEED } from './chairHandling';

it.each(CIRCUITS.slice(0, 3).map(({ name }, index) => [name, index]))('finishes all laps and saves a best time on %s', (_, index) => {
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
        expect(snapshot.result?.position).toBeGreaterThan(1);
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

it('keeps both rivals near player speed on the straight and drifts through bends', () => {
    const race = createChairRace(0);
    try {
        let rivals;
        race.render({ render(scene) { rivals = ['The Ghost', 'Specimen 07'].map((name) => scene.getObjectByName(name)); } }, 1.6);
        for (let frame = 0; frame < 185; frame += 1) race.step(0.05);
        const straightPositions = rivals.map((rival) => rival.position.clone());
        for (let frame = 0; frame < 12; frame += 1) race.step(0.05);
        for (const [index, rival] of rivals.entries()) {
            const pace = rival.position.distanceTo(straightPositions[index]) / 0.6;
            expect(pace).toBeGreaterThan(RACE_SPEED - 2);
            expect(pace).toBeLessThan(RACE_SPEED + 2);
        }
        const drifting = new Set();
        for (let frame = 0; frame < 1400 && drifting.size < rivals.length; frame += 1) {
            race.step(0.05);
            for (const rival of rivals) {
                if (Math.abs(rival.rotation.z) > 0.1) drifting.add(rival);
            }
        }
        expect(drifting.size).toBe(rivals.length);
    } finally {
        race.dispose();
    }
});

it('lets the player win by timing the launch, lining up boosts and using pickups', () => {
    const race = createChairRace(0);
    const curve = new THREE.CatmullRomCurve3(scaledCircuitPoints(CIRCUITS[0]).map((point) => new THREE.Vector3(...point)), true);
    curve.arcLengthDivisions = 2048;
    const samples = curve.getSpacedPoints(900).slice(0, -1);
    const nearest = (position) => samples.reduce((best, point, i) =>
        point.distanceToSquared(position) < samples[best].distanceToSquared(position) ? i : best, 0);
    const pads = [];
    let player;
    try {
        race.render({ render(scene) {
            player = scene.getObjectByName('You');
            scene.traverse((object) => {
                if (object.name !== 'Boost pad') return;
                const index = nearest(object.position);
                const direction = curve.getTangentAt(index / samples.length);
                const delta = object.position.clone().sub(samples[index]);
                pads.push({ index, lane: (delta.x * direction.z - delta.z * direction.x) / Math.hypot(direction.x, direction.z) });
            });
        } }, 1.6);
        for (let frame = 0; frame < 110; frame += 1) race.step(0.05);
        race.input('accelerate', true);
        let snapshot = race.snapshot();
        const target = new THREE.Vector3();
        for (let frame = 0; frame < 4600 && !snapshot.result; frame += 1) {
            const index = nearest(player.position);
            const pad = pads.find(({ index: at }) => THREE.MathUtils.euclideanModulo(at - index + 2, samples.length) < 25);
            const ahead = (index + 8) % samples.length;
            const forward = curve.getTangentAt(ahead / samples.length);
            target.copy(samples[ahead]);
            target.x += forward.z * (pad?.lane ?? 0);
            target.z -= forward.x * (pad?.lane ?? 0);
            const yaw = Math.atan2(target.x - player.position.x, target.z - player.position.z);
            const error = THREE.MathUtils.euclideanModulo(yaw - player.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
            race.input('left', error > 0.03);
            race.input('right', error < -0.03);
            race.input('brake', Math.abs(error) > 0.37 && snapshot.speed > 49);
            race.input('drift', snapshot.airborne);
            if (snapshot.item && Math.abs(error) < 0.2) {
                race.input('item', true);
                race.input('item', false);
            }
            race.step(0.05);
            snapshot = race.snapshot();
        }
        expect(snapshot.result?.position).toBe(1);
    } finally {
        race.dispose();
        localStorage.removeItem('ae.codes:chair-racing:grand-prix:0');
    }
});

it('rewards a sustained corner drift once and rejects alternating steering', () => {
    const drift = createDriftCharge();
    let distance = 0;
    const step = (bend, steer, held = true) =>
        drift.step(0.05, { bend, steer, held, distance: ++distance, advance: 1, grounded: true, onRoad: true });

    for (let frame = 0; frame < 100; frame += 1) {
        expect(step(0, frame % 2 ? 1 : -1)).toBe(0);
        expect(step(0, 0, false)).toBe(0);
    }
    for (let frame = 0; frame < 100; frame += 1) step(0.35, frame % 2 ? 1 : -1);
    expect(step(0.35, 0, false)).toBe(0);

    for (let frame = 0; frame < 17; frame += 1) step(0.35, 1);
    expect(step(0.35, 0, false)).toBe(1);
    for (let frame = 0; frame < 40; frame += 1) step(0.35, 1);
    expect(step(0.35, 0, false)).toBe(0);

    for (let frame = 0; frame < 9; frame += 1) step(0, 0, false);
    for (let frame = 0; frame < 17; frame += 1) step(-0.35, -1);
    expect(step(-0.35, 0, false)).toBe(1);
});
