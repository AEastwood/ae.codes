import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeObject } from './toon';
import { buildLabEquipment } from './labEquipment';
import { createLabRelease } from './labRelease';
import { buildLabWing, LAB_BOUNDS, LAB_LINK_Z, TRANSIT_END } from './labWing';
import { createLabSound } from './labSound';
import { createLabSurfaces } from './labSurfaces';
import { rigLabSpecimen } from './labSpecimenRig';
import { buildAlienArena } from './alienArena';

export const PASSAGE_Z = -1.7;
export const PASSAGE_WIDTH = 1.37;

const INK = '#18222b';
const STEEL = '#344c56';
const SILVER = '#738b93';
function buildPassage(parent, kit, x, lightMaterial) {
    const target = kit.box(parent, 0.027, 2.13, PASSAGE_WIDTH, '#05080d', {
        x, y: 1.065, z: PASSAGE_Z, outline: false, cast: false,
        material: new THREE.MeshBasicMaterial({ color: '#04070a' }),
    });
    for (const side of [-1, 1]) {
        kit.box(parent, 0.11, 2.23, 0.055, STEEL, { x: x - 0.03, y: 1.115, z: PASSAGE_Z + side * PASSAGE_WIDTH / 2 });
        kit.box(parent, 0.01, 1.34, 0.019, null, {
            x: x - 0.094, y: 1.18, z: PASSAGE_Z + side * PASSAGE_WIDTH / 2, material: lightMaterial, outline: false, cast: false,
        });
    }
    kit.box(parent, 0.11, 0.12, PASSAGE_WIDTH + 0.055, STEEL, { x: x - 0.03, y: 2.19, z: PASSAGE_Z });
    kit.box(parent, 0.23, 0.025, PASSAGE_WIDTH, STEEL, { x: x - 0.1, y: 0.014, z: PASSAGE_Z, outline: false });
    return target;
}

function label(text, subtext) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#091714';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#3b958b';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#87f2d9';
    ctx.font = '700 40px monospace';
    ctx.fillText(text, 25, 57);
    ctx.fillStyle = '#65a9a4';
    ctx.font = '22px monospace';
    ctx.fillText(subtext, 25, 99);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

function buildSpecimen(pod) {
    const specimen = new THREE.Group();
    specimen.name = 'Specimen 07';
    pod.add(specimen);
    let requested = false;
    let disposed = false;
    let pose;

    return {
        object: specimen,
        pose(distance, stride, time) { pose?.(distance, stride, time); },
        update(time, inPod) {
            if (!requested) {
                requested = true;
                // Mint, Gray Alien Creature, CC0 1.0.
                new GLTFLoader().load(`${import.meta.env.BASE_URL}models/cryo-alien.glb`, ({ scene }) => {
                    if (disposed) {
                        disposeObject(scene);
                        return;
                    }
                    const bounds = new THREE.Box3().setFromObject(scene);
                    const centre = bounds.getCenter(new THREE.Vector3());
                    const scale = 1.57 / (bounds.max.y - bounds.min.y);
                    const mesh = scene.getObjectByName('Mesh');
                    if (mesh?.isMesh) pose = rigLabSpecimen(mesh);
                    scene.scale.setScalar(scale);
                    scene.position.set(-centre.x * scale, -bounds.min.y * scale, -centre.z * scale);
                    specimen.add(scene);
                }, undefined, (error) => {
                    if (!disposed) console.warn('Could not load the cryochamber specimen', error);
                });
            }
            if (inPod) {
                specimen.position.y = 0.52 + Math.sin(time * 1.6) * 0.029;
                specimen.rotation.y = 0.17 + Math.sin(time * 0.74) * 0.09;
            }
        },
        dispose() { disposed = true; },
    };
}
export function buildAlienLab(kit, walls, unlockTrophy) {
    const CYAN = new THREE.MeshBasicMaterial({ color: '#60e9e8', toneMapped: false });
    const AMBER = new THREE.MeshBasicMaterial({ color: '#ffac68', toneMapped: false });
    const root = new THREE.Group();
    root.name = 'Hidden xenobiology lab';
    root.visible = false;
    const colliders = [];
    const surfaces = createLabSurfaces();
    const tiles = ['#2c4148', '#364a50'].map(surfaces.tile);
    const machine = (x, z, width, depth, height) => {
        kit.box(root, width, height, depth, INK, { x, y: height / 2, z });
        colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 });
    };
    const floor = kit.box(root, 9.08, 0.1, 7.08, '#26353c', { y: -0.05, outline: false, cast: false });
    floor.name = 'floor';
    for (let x = -3.75; x < 4; x += 1.5) {
        for (let z = -2.8; z < 3; z += 1.4) {
            kit.box(root, 1.48, 0.006, 1.38, null, {
                x, z, outline: false, cast: false, material: tiles[Math.round(x + z) % 3 === 0 ? 0 : 1],
            });
        }
    }
    const structure = walls(root, kit, { wall: '#243943', trim: STEEL, leftOpening: LAB_LINK_Z, surfaceMaterial: surfaces.wall('#354b53') });
    const equipment = buildLabEquipment(root, kit, structure, colliders);
    const program = createLabRelease();
    const sound = createLabSound();
    const wing = buildLabWing(root, kit, colliders, program, equipment, sound, surfaces);
    const arena = buildAlienArena(kit, sound, unlockTrophy);
    for (const z of [-3.5, 3.5]) colliders.push({ minX: -4.51, maxX: 4.52, minZ: z - 0.08, maxZ: z + 0.08 });
    for (const [minZ, maxZ] of [[-3.5, LAB_LINK_Z - 0.9], [LAB_LINK_Z + 0.9, 3.5]]) {
        colliders.push({ minX: -4.67, maxX: -4.50, minZ, maxZ });
    }
    for (const wall of structure) {
        kit.box(wall.mounts, wall.name === 'back' || wall.name === 'front' ? 8.7 : 6.8, 0.019, 0.055, null, {
            x: wall.point.x + wall.normal.x * 0.025, y: 2.56, z: wall.point.z + wall.normal.z * 0.025,
            ry: wall.normal.x ? Math.PI / 2 : 0, material: CYAN, outline: false, cast: false,
        });
    }
    const exit = buildPassage(root, kit, 4.484, CYAN);
    const pod = new THREE.Group();
    pod.position.set(0.1, 0, -1.46);
    root.add(pod);
    const podCollision = { minX: -0.79, maxX: 0.99, minZ: pod.position.z - 0.89, maxZ: pod.position.z + 0.89 };
    colliders.push(podCollision);
    for (const radius of [1.13, 1.20]) {
        kit.part(root, new THREE.RingGeometry(radius - 0.015, radius, 64), null, {
            x: pod.position.x, z: pod.position.z, y: 0.013, rx: -Math.PI / 2, material: radius > 1.15 ? AMBER : CYAN,
            outline: false, cast: false,
        });
    }
    // Align the marked aisle to the west link and keep equipment clear of both door approaches.
    for (const z of [1.14, 1.69]) {
        for (let i = 0; i < 8; i += 1) kit.box(root, 0.24, 0.01, 0.025, null, {
            x: -4.27 + i * 0.36, z, y: 0.014, material: CYAN, outline: false, cast: false,
        });
    }
    kit.cylinder(pod, 0.90, 0.94, 0.16, STEEL, { y: 0.08 }, 32);
    kit.cylinder(pod, 0.66, 0.72, 0.23, INK, { y: 0.245 }, 32);
    kit.cylinder(pod, 0.65, 0.65, 0.036, null, { y: 0.354, material: CYAN, outline: false }, 32);
    kit.cylinder(pod, 0.72, 0.64, 0.22, INK, { y: 2.39 }, 32);
    kit.cylinder(pod, 0.64, 0.64, 0.037, null, { y: 2.27, material: CYAN, outline: false }, 32);
    const glass = new THREE.MeshPhysicalMaterial({
        color: '#57afa9', transparent: true, opacity: 0.16, depthWrite: false,
        roughness: 0.22, metalness: 0.08, side: THREE.DoubleSide,
    });
    const shutters = [-1, 1].map((side) => kit.part(pod,
        new THREE.CylinderGeometry(0.63, 0.63, 1.92, 28, 1, true, side < 0 ? Math.PI : 0, Math.PI), null,
        { y: 1.316, material: glass, outline: false, cast: false }));
    for (const side of [-1, 1]) {
        kit.cylinder(pod, 0.043, 0.043, 1.97, SILVER, { x: side * 0.544, y: 1.31, z: -0.31 }, 12);
        kit.box(pod, 0.025, 1.73, 0.013, null, { x: side * 0.545, y: 1.32, z: -0.263, material: CYAN, outline: false, cast: false });
    }
    const specimen = buildSpecimen(pod);
    const route = [
        [pod.position.x, pod.position.z], [0.10, -0.25], [-0.83, 0.65], [-3.4, LAB_LINK_Z], [-6.2, LAB_LINK_Z],
        [-6.2, 4.73], [-10.5, 4.94], [-10.9, 6.80], [-16.6, 6.80],
        [-16.6, 4.7], [-19.2, 4.7], [TRANSIT_END.x, TRANSIT_END.z],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const journeyLength = route.slice(1).reduce((length, point, index) => length + point.distanceTo(route[index]), 0);
    const direction = new THREE.Vector3();
    const traveller = new THREE.Vector3();
    let journey = 0;
    let released = false;
    let transit = false;
    let sector = 'Containment Lab 07';
    const releasePanel = kit.box(root, 0.79, 0.91, 0.58, STEEL, { x: 1.75, y: 0.455, z: -1.43 });
    const releaseButton = kit.box(releasePanel, 0.38, 0.07, 0.22, null, { z: 0.105, y: 0.455, material: AMBER });
    kit.part(releasePanel, new THREE.PlaneGeometry(0.70, 0.18), null, {
        z: 0.297, y: 0.26, material: label('CRYO RELEASE', 'INTERLOCK CONTROL'), outline: false, cast: false,
    });
    colliders.push({ minX: 1.355, maxX: 2.145, minZ: -1.72, maxZ: -1.14 });
    wing.interactions.push({
        id: 'lab-release', lab: true, targets: [releaseButton, releasePanel],
        standPoint: new THREE.Vector3(1.75, 0, -0.70), standYaw: Math.PI,
        anchor: new THREE.Vector3(1.75, 1.31, -1.25), label: () => released ? 'Review specimen release' : 'Release Specimen 07',
        act() { equipment.notify(program.release({ power: equipment.active, archive: equipment.archiveDecoded })); },
    });
    function guideSpecimen(dt, time) {
        if (!released) return;
        journey += dt;
        const opening = THREE.MathUtils.smoothstep(journey, 0.2, 2.3);
        shutters.forEach((pane, index) => {
            pane.position.x = (index === 0 ? -1 : 1) * opening * 0.77;
            pane.position.y = 1.316 + opening * 0.16;
            pane.rotation.y = opening * (index === 0 ? -0.2 : 0.2);
        });
        if (journey < 2.3) return;
        const speed = 1.38;
        const distance = (journey - 2.3) * speed;
        const walking = Math.min(journeyLength, distance);
        const stride = THREE.MathUtils.smoothstep(walking, 0, 0.35)
            * (1 - THREE.MathUtils.smoothstep(walking, journeyLength - 0.6, journeyLength));
        let travelled = 0;
        for (let index = 1; index < route.length; index += 1) {
            const from = route[index - 1];
            const to = route[index];
            const length = to.distanceTo(from);
            if (walking <= travelled + length || index === route.length - 1) {
                const progress = THREE.MathUtils.clamp((walking - travelled) / length, 0, 1);
                traveller.lerpVectors(from, to, progress);
                direction.subVectors(to, from);
                break;
            }
            travelled += length;
        }
        specimen.object.position.copy(traveller).sub(pod.position);
        specimen.object.position.y = Math.max(0, 0.52 - walking * 0.52)
            + Math.abs(Math.sin(walking / 1.05 * Math.PI * 2)) * stride * 0.024;
        const yaw = Math.atan2(direction.x, direction.z);
        const angle = yaw - specimen.object.rotation.y;
        specimen.object.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 9);
        specimen.pose(walking, stride, time);
        const dissolve = THREE.MathUtils.smoothstep(distance, journeyLength - 0.20, journeyLength + 1.8);
        specimen.object.scale.setScalar(1 - dissolve);
        if (!transit && walking >= journeyLength) {
            transit = true;
            program.arrive();
            sound.transit();
            equipment.notify('Specimen 07 stepped through the gate. The vault is open. Check its last transmission.');
        }
    }
    const glow = new THREE.PointLight('#53f7da', 4.2, 4.6);
    glow.position.set(0, 1.88, 0.40);
    pod.add(glow);
    const dust = [];
    for (let i = 0; i < 17; i += 1) {
        const angle = i * 2.4;
        dust.push(kit.sphere(pod, 0.011 + (i % 3) * 0.005, null, { x: Math.cos(angle) * 0.49, z: Math.sin(angle) * 0.49, material: CYAN, outline: false, cast: false }));
    }
    const scanner = kit.part(pod, new THREE.TorusGeometry(0.635, 0.014, 8, 56), null, {
        y: 0.43, rx: Math.PI / 2, material: AMBER, outline: false, cast: false,
    });
    scanner.visible = false;

    machine(-2.19, -1.68, 1.42, 0.78, 1.03);
    kit.box(root, 1.48, 0.09, 0.83, STEEL, { x: -2.19, y: 1.07, z: -1.68 });
    const monitor = kit.box(root, 1.31, 0.47, 0.12, STEEL, { x: -2.19, y: 1.38, z: -1.92, rx: -0.15 });
    const standby = label('SPECIMEN 07', 'CRYOSTASIS / STANDBY');
    const scanning = label('SPECIMEN 07', 'BIO-SCAN / VITALS ACTIVE');
    const screen = kit.part(monitor, new THREE.PlaneGeometry(1.28, 0.36), null, { z: 0.066, material: standby, outline: false, cast: false });
    // Keep both display materials in the scene for the room's resource cleanup.
    const scanScreen = kit.part(monitor, new THREE.PlaneGeometry(1.28, 0.36), null, { z: 0.067, material: scanning, outline: false, cast: false });
    scanScreen.visible = false;
    const button = kit.box(root, 0.18, 0.06, 0.16, null, { x: -1.78, y: 1.13, z: -1.36, material: AMBER });
    let scanAge = 6;

    for (const x of [2.38, 3.52]) {
        machine(x, -2.72, 0.83, 0.75, 2.08);
        for (let row = 0; row < 8; row += 1) {
            kit.box(root, 0.69, 0.14, 0.045, STEEL, { x, y: 0.38 + row * 0.205, z: -2.322, outline: false });
            kit.box(root, 0.054, 0.019, 0.019, null, { x: x - 0.23, y: 0.38 + row * 0.205, z: -2.292, material: row % 3 ? CYAN : AMBER, outline: false, cast: false });
        }
    }
    for (const x of [-0.91, 1.04]) {
        const pipe = new THREE.CatmullRomCurve3([
            new THREE.Vector3(x, 0.75, -3.42), new THREE.Vector3(x, 1.03, -3.42),
            new THREE.Vector3(x, 2.05, -3.42), new THREE.Vector3(x, 2.40, -3.34),
            new THREE.Vector3(x * 0.43, 2.40, pod.position.z - 0.53),
        ]);
        kit.part(structure[0].mounts, new THREE.TubeGeometry(pipe, 24, 0.036, 10, false), SILVER, { outline: false });
        for (const y of [1.19, 1.66, 2.07]) {
            kit.cylinder(structure[0].mounts, 0.052, 0.052, 0.065, STEEL, { x, y, z: -3.42, outline: false }, 12);
        }
    }
    const placard = kit.part(structure[0].mounts, new THREE.PlaneGeometry(2.0, 0.5), null, {
        x: 0.14, y: 2.36, z: -3.47, material: label('XENOBIOLOGY', 'CONTAINMENT SECTOR / LAB 07'),
        outline: false, cast: false,
    });
    placard.name = 'Xenobiology lab placard';
    const fill = new THREE.PointLight('#7db2ff', 11, 11);
    fill.position.set(-2.1, 2.75, 0.6);
    root.add(fill);

    return {
        root, walls: structure, bounds: LAB_BOUNDS, colliders, exit, arena,
        enableSound: sound.enable,
        dispose() { specimen.dispose(); wing.dispose(); arena.dispose(); sound.dispose(); },
        interactions: [...equipment.interactions, ...wing.interactions],
        status() { return { ...equipment.status(), ...program.status(), archive: equipment.archiveDecoded, sector }; },
        cutaway: wing.cutWalls,
        console: {
            id: 'cryo-console', lab: true, targets: [monitor, button],
            standPoint: new THREE.Vector3(-2.19, 0, -0.88), standYaw: Math.PI,
            anchor: new THREE.Vector3(-2.19, 1.71, -1.68), label: () => 'Scan specimen',
            act() { if (equipment.scanSpecimen()) scanAge = 0; },
        },
        update(dt, time, position) {
            if (position) {
                const { x, z } = position;
                sector = x > -4.5 ? 'Containment Lab 07' : x > -8.15 ? 'West Annex' : x < -18 ? 'Transit Vault'
                    : z < -2.36 ? 'Engineering' : z > 2.40 ? 'Observatory' : 'Signal Control';
            }
            equipment.update(dt, time);
            const state = program.status();
            if (state.released && !released) {
                released = true;
                sound.release();
                equipment.notify('The pod is opening. Follow Specimen 07 into the transit vault.');
            }
            if (equipment.active) scanAge += dt;
            const scanningNow = !released && equipment.active && scanAge < 4;
            scanner.visible = scanningNow;
            scanner.position.y = 0.41 + Math.sin(scanAge * Math.PI / 4) * 1.78;
            screen.visible = !scanningNow;
            scanScreen.visible = scanningNow;
            specimen.update(time, journey < 2.3);
            if (journey < 2.3) specimen.pose(0, 0, time);
            guideSpecimen(dt, time);
            wing.update(dt, time, state, journey);
            if (released && journey >= 2.6 && colliders.includes(podCollision)) {
                const at = colliders.indexOf(podCollision);
                colliders.splice(at, 1, { minX: -0.71, maxX: 0.91, minZ: pod.position.z - 0.82, maxZ: pod.position.z + 0.82 });
            }
            glow.color.set(equipment.alarm ? '#ff594d' : '#53f7da');
            glow.intensity = equipment.active ? 4.2 + Math.sin(time * 2.8) * 0.42 + (scanningNow ? 1.4 : 0) : 0.36;
            if (released) {
                glow.color.set('#b685ff');
                glow.intensity = journey < 3 ? 7 + Math.sin(journey * 7) * 3 : 1.5;
            }
            dust.forEach((particle, i) => { particle.position.y = 0.43 + ((time * (0.16 + i % 3 * 0.044) + i * 0.37) % 1.78); });
        },
    };
}
