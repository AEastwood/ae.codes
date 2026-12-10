import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rigLabSpecimen } from './labSpecimenRig';
import { disposeObject } from './toon';

const phases = [
    { defence: 'Regen membrane', weapon: 'Cryo jet', color: '#63dfff', hitHeight: 0.71, hint: 'Freeze the membrane before it regrows.' },
    { defence: 'Psionic shield', weapon: 'Tesla coil', color: '#d1a5ff', hitHeight: 2.15, hint: 'Overload the shield with a Tesla discharge.' },
    { defence: 'Exposed core', weapon: 'Ray cannon', color: '#ffb478', hitHeight: 1.52, hint: 'Fire the ray cannon into the exposed core.' },
];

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

export function buildAlienArena(kit, sound, unlockTrophy) {
    const root = new THREE.Group();
    root.name = 'Specimen 07 arena';
    root.visible = false;
    const bounds = { minX: -7.2, maxX: 7.2, minZ: -5.6, maxZ: 5.6 };
    const spawn = new THREE.Vector3(0, 0, 4.1);
    const colliders = [];
    const interactions = [];
    const deck = '#26313e';
    const structure = '#253347';
    const energy = new THREE.MeshBasicMaterial({ color: '#947cff', toneMapped: false });
    kit.box(root, 14.6, 0.24, 11.4, deck, { y: -0.13, outline: false });
    for (let x = -6; x <= 6; x += 2) {
        for (let z = -4.5; z <= 4.5; z += 1.8) {
            kit.box(root, 1.96, 0.05, 1.76, (x + z > 0) ? '#344157' : '#303b50', { x, z, y: -0.029, outline: false });
        }
        kit.box(root, 1.84, 0.65, 0.30, structure, { x, y: 0.32, z: -5.65, outline: false });
        kit.box(root, 1.72, 0.028, 0.034, null, { x, y: 0.58, z: -5.48, material: energy, outline: false });
    }
    for (const side of [-1, 1]) {
        kit.box(root, 0.22, 0.53, 11.4, structure, { x: side * 7.29, y: 0.26, outline: false });
        kit.box(root, 0.035, 0.035, 11.1, null, { x: side * 7.18, y: 0.49, material: energy, outline: false });
        for (const z of [-3.1, 0.2, 3.3]) {
            const pylon = new THREE.Group();
            root.add(pylon);
            pylon.position.set(side * 7.65, 0, z);
            kit.cylinder(pylon, 0.22, 0.56, 3.8, structure, { y: 1.67 }, 6);
            kit.part(pylon, new THREE.OctahedronGeometry(0.34), null, { y: 4, material: energy });
        }
    }
    kit.cylinder(root, 1.30, 1.44, 0.11, '#39485d', { z: -2.72, y: 0.053 }, 40);
    kit.part(root, new THREE.TorusGeometry(1.24, 0.024, 8, 48), null, {
        z: -2.72, y: 0.12, rx: -Math.PI / 2, material: energy, outline: false,
    });
    colliders.push({ minX: -0.92, maxX: 0.92, minZ: -3.68, maxZ: -1.77 });
    const alien = new THREE.Group();
    alien.position.set(0, 0.11, -2.72);
    root.add(alien);
    const shield = kit.part(alien, new THREE.IcosahedronGeometry(1.36, 2), null, {
        y: 1.22, material: new THREE.MeshBasicMaterial({ color: phases[0].color, transparent: true, opacity: 0.26, wireframe: true }),
        outline: false, cast: false,
    });
    const eyes = new THREE.PointLight('#9b9fff', 12, 9, 1.7);
    eyes.position.set(0, 2.32, 0.52);
    alien.add(eyes);
    let pose;
    let loadState = 'idle';
    let disposed = false;
    function loadAlien() {
        loadState = 'loading';
        new GLTFLoader().load(`${import.meta.env.BASE_URL}models/cryo-alien.glb`, ({ scene }) => {
            if (disposed) { disposeObject(scene); return; }
            const mesh = scene.getObjectByName('Mesh');
            if (!mesh?.isMesh) { disposeObject(scene); loadState = 'failed'; return; }
            const box = new THREE.Box3().setFromObject(scene);
            const size = box.getSize(new THREE.Vector3());
            const scale = 2.65 / size.y;
            pose = rigLabSpecimen(mesh);
            scene.scale.setScalar(scale);
            scene.position.y = -box.min.y * scale;
            alien.add(scene);
            loadState = 'ready';
        }, undefined, () => { loadState = 'failed'; });
    }
    const hazardMaterial = new THREE.MeshBasicMaterial({ color: '#ff5366', transparent: true, opacity: 0.43, depthWrite: false });
    const disk = kit.part(root, new THREE.CircleGeometry(1, 48), null, {
        rx: -Math.PI / 2, material: hazardMaterial, cast: false, outline: false,
    });
    const lanes = [0, 1].map(() => kit.part(root, new THREE.PlaneGeometry(1, 1), null, {
        rx: -Math.PI / 2, material: hazardMaterial, cast: false, outline: false,
    }));
    const shotMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    const beam = kit.part(root, new THREE.CylinderGeometry(0.065, 0.11, 1, 9), null, {
        material: shotMaterial, cast: false, outline: false,
    });
    const corePoint = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const delta = new THREE.Vector3();
    const aim = new THREE.Vector3();
    const locked = new THREE.Vector3();
    let stage = 0;
    let health = 2;
    let shields = 4;
    let phase = 'intro';
    let timer = 0;
    let shot = 0;
    let volley = 0;
    let exposure = 0;
    let message = '';
    function setPhase(next, duration, note) {
        phase = next;
        timer = duration;
        if (note) message = note;
    }
    function fire(index, source) {
        if (phase !== 'exposed') { message = 'Weapon blocked. Dodge the volley until the alien drops its defence.'; return; }
        if (index !== stage) { message = phases[stage].hint; return; }
        health -= 1;
        shot = 0.36;
        shotMaterial.color.set(phases[index].color);
        corePoint.set(0, phases[index].hitHeight, alien.position.z);
        delta.subVectors(corePoint, source);
        beam.position.copy(source).lerp(corePoint, 0.5);
        beam.scale.y = delta.length();
        beam.quaternion.setFromUnitVectors(up, delta.normalize());
        beam.scale.x = beam.scale.z = index === 0 ? 2.3 : index === 1 ? 0.55 : 1.2;
        sound.guardianPulse();
        if (health) setPhase('recoil', 1.05, 'Direct hit. Its defence is reforming.');
        else if (stage < phases.length - 1) {
            stage += 1;
            health = 2;
            setPhase('recoil', 1.6, phases[stage].hint);
        } else {
            unlockTrophy();
            setPhase('won', 0, 'Specimen 07 defeated. The recovered ray gun is on the TV cabinet in your room.');
        }
    }
    function station(id, label, x, z, color, act) {
        const stand = kit.box(root, 0.69, 0.88, 0.52, structure, { x, z, y: 0.44 });
        const source = new THREE.Vector3(x, 1.04, z);
        const panel = kit.box(root, 0.57, 0.12, 0.37, null, {
            x, z, y: 0.92, material: new THREE.MeshBasicMaterial({ color, toneMapped: false }),
        });
        colliders.push({ minX: x - 0.345, maxX: x + 0.345, minZ: z - 0.26, maxZ: z + 0.26 });
        interactions.push({
            id, lab: true, arena: true, immediate: true, targets: [stand, panel],
            standPoint: new THREE.Vector3(x, 0, z + 0.66), anchor: new THREE.Vector3(x, 1.24, z),
            label, act: () => act(source),
        });
        return interactions.at(-1);
    }
    phases.forEach(({ weapon, color }, index) => {
        const x = (index - 1) * 3.6;
        const item = station(`arena-weapon-${index}`, () => `Fire ${weapon}`, x, 0.6, color, (source) => fire(index, source));
        item.available = () => phase === 'exposed';
        const lit = new THREE.MeshBasicMaterial({ color, toneMapped: false });
        if (index === 1) {
            kit.cylinder(root, 0.06, 0.10, 0.37, structure, { x, y: 1.15, z: 0.47 });
            for (const y of [1.06, 1.17, 1.28]) {
                kit.cylinder(root, 0.14, 0.14, 0.025, null, { x, y, z: 0.47, material: lit });
            }
        } else {
            const barrels = index === 0 ? [-0.14, 0.14] : [0];
            for (const offset of barrels) {
                kit.cylinder(root, 0.051, 0.084, 0.36, structure, { x: x + offset, y: 1.08, z: 0.40, rx: Math.PI / 2 });
                kit.cylinder(root, 0.075, 0.075, 0.032, null, { x: x + offset, y: 1.08, z: 0.21, rx: Math.PI / 2, material: lit });
            }
        }
    });
    const exit = new THREE.Vector3(0, 0, 4.62);
    const gate = kit.part(root, new THREE.TorusGeometry(0.94, 0.07, 12, 36), null, { z: 5.37, y: 1.04, material: energy });
    interactions.push({ id: 'arena-return', lab: true, arena: true, immediate: true, targets: [gate],
        standPoint: exit, anchor: new THREE.Vector3(0, 1.35, 5.12), label: () => 'Return through portal' });
    const retry = station('arena-retry', () => 'Retry encounter', 1.88, 3.88, '#98fce6', () => begin());
    retry.available = () => phase === 'lost';
    function begin() {
        if (loadState === 'idle' || loadState === 'failed') loadAlien();
        stage = volley = exposure = shot = 0;
        health = 2;
        shields = 4;
        setPhase('intro', 2.8, 'Specimen 07 followed your signal. Dodge the marked attacks, then use the weapon that counters its defence.');
    }
    function beginWarning(player) {
        locked.copy(player);
        volley += 1;
        setPhase('warning', 1.62 - stage * 0.18, phases[stage].hint);
        sound.guardianWarn();
    }
    return {
        root, bounds, colliders, interactions, spawn, begin,
        dispose() { disposed = true; },
        status() { return { phase, armour: health, shields, stage: stage + 1, defence: phases[stage].defence, message }; },
        update(dt, time, player) {
            shot = Math.max(0, shot - dt);
            if (phase === 'intro' && loadState !== 'ready') {
                if (loadState === 'failed') setPhase('lost', 0, 'Specimen model failed to load. Return through the portal.');
            } else if (timer > 0 && (timer -= dt) <= 0) {
                if (phase === 'warning') {
                    const x = Math.abs(player.x - locked.x);
                    const z = Math.abs(player.z - locked.z);
                    const hit = stage === 0 ? Math.hypot(x, z) < 1.60 : stage === 1 ? z < 0.78 : z < 0.70 || x < 0.70;
                    if (hit) shields -= 1;
                    sound.guardianBlast();
                    setPhase('blast', 0.24);
                } else if (phase === 'blast' && shields === 0) {
                    setPhase('lost', 0, 'Your shields are down. Use the retry console by the portal or return to the lab.');
                } else if (phase === 'blast' && volley >= stage + 1) {
                    setPhase('exposed', 4.4 - stage * 0.38, `Defence down. ${phases[stage].hint}`);
                    exposure += 1;
                } else if (phase === 'blast') beginWarning(player);
                else {
                    volley = 0;
                    beginWarning(player);
                }
            }
            const attacking = phase === 'warning' || phase === 'blast';
            hazardMaterial.opacity = phase === 'blast' ? 0.85 : 0.32 + 0.14 * Math.sin(time * 15);
            disk.visible = attacking && stage === 0;
            disk.position.set(locked.x, 0.016, locked.z);
            disk.scale.setScalar(1.60);
            lanes[0].visible = attacking && stage >= 1;
            lanes[0].position.set(0, 0.016, locked.z);
            lanes[0].scale.set(14.4, stage === 1 ? 1.56 : 1.4, 1);
            lanes[1].visible = attacking && stage === 2;
            lanes[1].position.set(locked.x, 0.018, 0);
            lanes[1].scale.set(1.4, 11.2, 1);
            beam.visible = shot > 0;
            alien.visible = phase !== 'won';
            shield.visible = phase !== 'exposed';
            shield.material.color.set(phases[stage].color);
            shield.rotation.y = time * 0.42;
            aim.subVectors(player, alien.position);
            const yaw = Math.atan2(aim.x, aim.z) - alien.rotation.y;
            alien.rotation.y += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * Math.min(dt * 7, 1);
            alien.rotation.x = phase === 'recoil' ? Math.sin(timer * 6) * -0.12 : attacking ? -0.11 : 0;
            pose?.(time * 0.72 + exposure * 0.2, attacking ? 0.33 : 0.05, time);
        },
    };
}
