import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rigLabSpecimen } from './labSpecimenRig';
import { disposeObject } from './toon';

export function buildRayGunTrophy(parent, kit) {
    const display = new THREE.Group();
    display.name = 'Ray gun trophy';
    display.position.set(-4.25, 0.46, 0.72);
    display.rotation.y = Math.PI / 2;
    parent.add(display);
    kit.box(display, 0.60, 0.075, 0.29, '#191d2b', { y: 0.0375 });
    kit.box(display, 0.25, 0.13, 0.075, '#49566b', { y: 0.135 });
    const pistol = new THREE.Group();
    pistol.position.y = 0.25;
    display.add(pistol);
    kit.box(pistol, 0.31, 0.10, 0.13, '#8299ab');
    kit.box(pistol, 0.086, 0.15, 0.085, '#30324d', { x: -0.10, y: -0.072, rz: -0.24 });
    const glow = new THREE.MeshBasicMaterial({ color: '#80ffe4', toneMapped: false });
    kit.cylinder(pistol, 0.035, 0.055, 0.30, '#5d7f92', { x: 0.18, rz: Math.PI / 2 });
    for (let i = 0; i < 4; i++) {
        kit.cylinder(pistol, 0.056, 0.056, 0.016, null, { x: 0.10 + i * 0.059, rz: Math.PI / 2, material: glow }, 16);
    }
    kit.sphere(pistol, 0.037, null, { x: 0.34, material: glow });
    const key = 'ae-codes-alien-ray-gun';
    try { display.visible = localStorage.getItem(key) === 'earned'; }
    catch { display.visible = false; }
    return () => {
        display.visible = true;
        try { localStorage.setItem(key, 'earned'); } catch { /* The current session still keeps the trophy. */ }
    };
}

const attacks = {
    sweep: { name: 'Claw sweep', windup: 0.72, active: 0.24, recovery: 0.88, range: 2.65, arc: 1.38 },
    lunge: { name: 'Impaling rush', windup: 0.94, active: 0.31, recovery: 1.05, range: 1.1 },
    pulse: { name: 'Rift eruption', windup: 1.15, active: 0.55, recovery: 1.22, range: 4.2 },
};
const MAX_HEALTH = 12;
const MAX_PLAYER_HEALTH = 5;

export function buildAlienArena(kit, sound, unlockTrophy) {
    const root = new THREE.Group();
    root.name = 'The Rift';
    root.visible = false;
    const bounds = { minX: -7.2, maxX: 7.2, minZ: -5.6, maxZ: 5.6 };
    const spawn = new THREE.Vector3(0, 0, 4.0);
    const colliders = [];
    const interactions = [];
    const relic = new THREE.MeshStandardMaterial({ color: '#4c4b61', roughness: 0.83, metalness: 0.16 });
    const black = new THREE.MeshStandardMaterial({ color: '#201d30', roughness: 0.91 });
    const light = new THREE.MeshBasicMaterial({ color: '#b384ff', toneMapped: false });
    const gold = new THREE.MeshBasicMaterial({ color: '#caab75', toneMapped: false });
    const floor = new THREE.Group();
    const slabFinishes = [0.69, 0.74, 0.80, 0.87, 0.94].map((shade) => {
        const material = relic.clone();
        material.color.multiplyScalar(shade);
        return material;
    });
    root.add(floor);
    kit.box(floor, 14.7, 0.43, 11.5, null, { y: -0.25, material: black, outline: false });
    for (let row = 0; row < 10; row += 1) {
        for (let col = 0; col < 12; col += 1) {
            const x = (col - 5.5) * 1.21;
            const z = (row - 4.5) * 1.13;
            const material = slabFinishes[(col * 13 + row * 7 + Math.floor(col / 3)) % slabFinishes.length];
            kit.box(floor, 1.188, 0.10, 1.106, null, { x, z, y: -0.051, material, outline: false });
        }
    }
    for (const radius of [2.47, 2.61, 4.53]) {
        kit.part(floor, new THREE.RingGeometry(radius - 0.014, radius, 72), null, {
            rx: -Math.PI / 2, y: 0.004, material: gold, outline: false, cast: false,
        });
    }
    for (let i = 0; i < 24; i += 1) {
        const theta = i / 24 * Math.PI * 2;
        kit.box(floor, 0.045, 0.008, 0.17, null, {
            x: Math.sin(theta) * 2.78, y: 0.007, z: Math.cos(theta) * 2.78, ry: theta, material: gold, outline: false,
        });
    }
    for (const side of [-1, 1]) {
        for (const z of [-5.05, -2.55, 0, 2.55, 5.05]) {
            const column = new THREE.Group();
            column.position.set(side * 7.48, 0, z);
            root.add(column);
            kit.box(column, 0.67, 0.25, 0.74, null, { y: 0.08, material: black });
            kit.part(column, new THREE.CylinderGeometry(0.23, 0.39, 3.3, 6), null, { y: 1.72, material: relic });
            kit.part(column, new THREE.OctahedronGeometry(0.22), null, { y: 3.52, material: light });
            for (const y of [0.38, 1.05, 2.63, 3.36]) {
                kit.part(column, new THREE.CylinderGeometry(0.33, 0.33, 0.08, 6), null, { y, material: black, outline: false });
            }
        }
    }
    const arch = new THREE.Group();
    arch.position.set(0, 0, -6.12);
    root.add(arch);
    for (const side of [-1, 1]) {
        kit.box(arch, 0.76, 3.30, 0.8, null, { x: side * 2.09, y: 1.58, material: relic });
        kit.box(arch, 1.06, 0.26, 1.0, null, { x: side * 2.09, y: 0.09, material: black });
    }
    kit.part(arch, new THREE.TorusGeometry(2.08, 0.27, 6, 34, Math.PI), null, { y: 3.2, material: relic });
    kit.part(arch, new THREE.TorusGeometry(1.84, 0.036, 5, 40, Math.PI), null, { y: 3.2, z: 0.25, material: light });
    const stars = new Float32Array(480);
    for (let i = 0; i < stars.length; i += 3) {
        stars[i] = Math.sin(i * 74.1) * 16;
        stars[i + 1] = 0.3 + (Math.sin(i * 5.34) + 1) * 5;
        stars[i + 2] = Math.cos(i * 23.47) * 13;
    }
    const motes = new THREE.BufferGeometry();
    motes.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    root.add(new THREE.Points(motes, new THREE.PointsMaterial({ color: '#ad8ecf', size: 0.035 })));
    for (const [color, x, z] of [['#8a75fc', -5, -2], ['#c14c80', 5, 2]]) {
        const lamp = new THREE.PointLight(color, 35, 13);
        lamp.position.set(x, 3.1, z);
        root.add(lamp);
    }

    const alien = new THREE.Group();
    root.add(alien);
    const aura = new THREE.PointLight('#a879ff', 9, 6);
    aura.position.y = 1.7;
    alien.add(aura);
    let pose;
    let loaded = false;
    let loading = false;
    let disposed = false;
    function loadAlien() {
        if (loaded || loading) return;
        loading = true;
        new GLTFLoader().load(`${import.meta.env.BASE_URL}models/cryo-alien.glb`, ({ scene }) => {
            if (disposed) { disposeObject(scene); return; }
            const mesh = scene.getObjectByName('Mesh');
            if (!mesh?.isMesh) { disposeObject(scene); loading = false; return; }
            const box = new THREE.Box3().setFromObject(scene);
            const scale = 3.25 / (box.max.y - box.min.y);
            pose = rigLabSpecimen(mesh);
            scene.scale.setScalar(scale);
            scene.position.y = -box.min.y * scale;
            alien.add(scene);
            loading = false;
            loaded = true;
        }, undefined, () => { loading = false; });
    }
    const hazard = new THREE.MeshBasicMaterial({ color: '#ff7954', transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
    const sweep = kit.part(root, new THREE.CircleGeometry(attacks.sweep.range, 40, Math.PI / 2 - attacks.sweep.arc, attacks.sweep.arc * 2), null, {
        rx: Math.PI / 2, material: hazard, outline: false, cast: false,
    });
    const rush = kit.part(root, new THREE.PlaneGeometry(1.8, 4.1), null, {
        rx: -Math.PI / 2, material: hazard, outline: false, cast: false,
    });
    const pulse = kit.part(root, new THREE.RingGeometry(0.84, 1, 56), null, {
        rx: -Math.PI / 2, material: hazard, outline: false, cast: false,
    });
    const flash = kit.part(root, new THREE.TorusGeometry(0.91, 0.032, 6, 32, Math.PI * 1.25), null, {
        material: gold, outline: false, cast: false,
    });
    const gate = kit.part(root, new THREE.TorusGeometry(0.94, 0.07, 12, 48), null, {
        z: 5.47, y: 1.05, material: light,
    });
    interactions.push({
        id: 'arena-return', lab: true, arena: true, immediate: true, targets: [gate],
        standPoint: new THREE.Vector3(0, 0, 4.71), anchor: new THREE.Vector3(0, 1.37, 5.36),
        label: () => 'Return through portal',
    });
    const restart = kit.box(root, 0.52, 0.62, 0.45, null, { x: 1.77, y: 0.31, z: 4.65, material: relic });
    interactions.push({
        id: 'arena-retry', lab: true, arena: true, immediate: true, targets: [restart],
        standPoint: new THREE.Vector3(1.77, 0, 3.98), anchor: new THREE.Vector3(1.77, 1.0, 4.65),
        label: () => 'Try again', available: () => phase === 'lost', act: () => begin(),
    });

    const heading = new THREE.Vector3();
    const roll = new THREE.Vector3();
    const offset = new THREE.Vector3();
    let phase, timer, health, playerHealth, stamina, nextAttack, attack, hit, slash, dodge, delay, distance, message;
    function change(next, duration) {
        phase = next;
        timer = duration;
    }
    function begin() {
        loadAlien();
        alien.position.set(0, 0, -2.65);
        alien.rotation.set(0, 0, 0);
        heading.set(0, 0, 1);
        health = MAX_HEALTH;
        playerHealth = MAX_PLAYER_HEALTH;
        stamina = 100;
        nextAttack = hit = slash = dodge = delay = distance = 0;
        message = 'Dodge the attack, then close in and strike during recovery.';
        change('intro', 1.9);
    }
    function strike(player) {
        if (!['hunt', 'windup', 'attack', 'recover'].includes(phase) || dodge > 0 || delay > 0 || stamina < 18) return false;
        stamina -= 18;
        delay = 0.54;
        slash = 0.22;
        flash.position.copy(player).setY(0.85);
        flash.rotation.set(-Math.PI / 2, 0, Math.atan2(alien.position.x - player.x, alien.position.z - player.z));
        if (player.distanceTo(alien.position) > 1.88) return true;
        if (phase !== 'recover') return true;
        health = Math.max(0, health - 2);
        sound.guardianPulse();
        if (health === 0) {
            unlockTrophy();
            change('won', 0);
            message = 'Specimen 07 fell. Your ray gun trophy is on the TV cabinet.';
        } else if (health === MAX_HEALTH / 2) {
            nextAttack = 0;
            change('hunt', 0.7);
            message = 'The Rift is feeding it. Watch for chained attacks.';
        }
        return true;
    }
    function dodgeRoll(direction, yaw) {
        if (!['hunt', 'windup', 'attack', 'recover'].includes(phase) || dodge > 0 || delay > 0 || stamina < 28) return false;
        stamina -= 28;
        dodge = 0.38;
        delay = 0.49;
        if (direction) roll.set(direction.x, 0, direction.z);
        else roll.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        return true;
    }
    function advance(dt, time, player) {
        const enrage = health <= MAX_HEALTH / 2;
        const fighting = !['intro', 'lost', 'won'].includes(phase);
        dodge = Math.max(0, dodge - dt);
        slash = Math.max(0, slash - dt);
        delay = Math.max(0, delay - dt);
        if (delay === 0) stamina = Math.min(100, stamina + dt * 35);
        if (phase === 'intro') {
            if (!loading && !loaded) { change('lost', 0); message = 'Specimen could not load. Try again or return through the portal.'; }
            else if (loaded && (timer -= dt) <= 0) change('hunt', 0.1);
        }
        offset.subVectors(player, alien.position).setY(0);
        const separation = offset.length();
        if (phase === 'hunt') {
            timer -= dt;
            heading.copy(offset).normalize();
            const step = Math.min(Math.max(0, separation - 1.65), dt * (enrage ? 3.0 : 2.45));
            alien.position.addScaledVector(heading, step);
            distance += step;
            if (separation < 3.1 && timer <= 0) {
                attack = (enrage ? [attacks.pulse, attacks.sweep, attacks.lunge, attacks.sweep] : [attacks.sweep, attacks.lunge, attacks.sweep])[nextAttack++ % (enrage ? 4 : 3)];
                hit = false;
                change('windup', attack.windup * (enrage ? 0.84 : 1));
                sound.guardianWarn();
            }
        } else if (phase === 'windup' && (timer -= dt) <= 0) {
            change('attack', attack.active);
            sound.guardianBlast();
        } else if (phase === 'attack') {
            timer -= dt;
            if (attack === attacks.lunge) {
                const step = dt * 10.8;
                alien.position.x = THREE.MathUtils.clamp(alien.position.x + heading.x * step, bounds.minX + 0.7, bounds.maxX - 0.7);
                alien.position.z = THREE.MathUtils.clamp(alien.position.z + heading.z * step, bounds.minZ + 0.7, bounds.maxZ - 0.7);
                offset.subVectors(player, alien.position).setY(0);
                distance += step;
            }
            const range = offset.length();
            const waveRadius = (1 - THREE.MathUtils.clamp(timer / attack.active, 0, 1)) * attack.range;
            const contact = attack === attacks.lunge ? range < attack.range
                : attack === attacks.pulse ? Math.abs(range - waveRadius) < 0.52
                    : range < attack.range && (range < 0.1 || offset.dot(heading) / range > Math.cos(attack.arc));
            if (!hit && contact && dodge <= 0.04) {
                hit = true;
                playerHealth -= 1;
                if (playerHealth === 0) {
                    change('lost', 0);
                    message = 'Specimen 07 overwhelmed you. Use the retry pedestal by the portal.';
                }
            }
            if (phase === 'attack' && timer <= 0) {
                if (enrage && attack === attacks.sweep && nextAttack % 4 === 2) {
                    attack = attacks.lunge;
                    heading.copy(offset).normalize();
                    hit = false;
                    change('windup', 0.58);
                    sound.guardianWarn();
                } else {
                    change('recover', attack.recovery * (enrage ? 0.86 : 1));
                }
            }
        } else if (phase === 'recover' && (timer -= dt) <= 0) {
            change('hunt', enrage ? 0.12 : 0.30);
        }
        const active = phase === 'windup' || phase === 'attack';
        const yaw = Math.atan2(heading.x, heading.z);
        alien.rotation.y = yaw;
        alien.rotation.x = phase === 'won' ? Math.min(alien.rotation.x + dt * 2.1, 1.48)
            : phase === 'windup' ? -0.23 : phase === 'attack' ? 0.27 : phase === 'recover' ? 0.13 : 0;
        alien.visible = loaded;
        aura.color.set(phase === 'recover' ? '#e7c98a' : enrage ? '#fd4b79' : '#a879ff');
        const gesture = phase === 'windup' ? -0.72 : phase === 'attack' ? 1 : phase === 'recover' ? 0.28 : 0;
        pose?.(distance, phase === 'hunt' ? 0.65 : phase === 'attack' ? 0.88 : 0, time, gesture);
        sweep.visible = active && attack === attacks.sweep;
        rush.visible = active && attack === attacks.lunge;
        pulse.visible = active && attack === attacks.pulse;
        if (active) {
            sweep.position.copy(alien.position).setY(0.026);
            sweep.rotation.set(Math.PI / 2, yaw, 0, 'YXZ');
            rush.position.copy(alien.position).addScaledVector(heading, 2.05).setY(0.026);
            rush.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
            pulse.position.copy(alien.position).setY(0.028);
            pulse.scale.setScalar(phase === 'attack' ? Math.max(0.1, (1 - timer / attack.active) * attack.range) : attack.range);
            hazard.opacity = phase === 'attack' ? 0.70 : 0.25 + Math.sin(time * 14) * 0.08;
        }
        flash.visible = slash > 0 && fighting;
        flash.scale.setScalar(1 + (0.22 - slash) * 1.8);
    }
    return {
        root, bounds, colliders, interactions, spawn, begin, strike, dodgeRoll,
        get dodgeDirection() { return dodge > 0 ? roll : null; },
        dispose() { disposed = true; },
        status() {
            return { phase, health, maxHealth: MAX_HEALTH, playerHealth, maxPlayerHealth: MAX_PLAYER_HEALTH,
                stamina: Math.floor(stamina / 5) * 5, stage: health <= MAX_HEALTH / 2 ? 2 : 1,
                cue: phase === 'windup' ? attack.name : phase === 'recover' ? 'Recovery · strike now' : '', message };
        },
        update: advance,
    };
}
