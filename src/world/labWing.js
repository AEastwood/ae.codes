import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeObject } from './toon';

export const LAB_LINK_Z = 1.42;
export const LAB_BOUNDS = { minX: -25, maxX: 4.5, minZ: -7.2, maxZ: 7.2 };
export const TRANSIT_END = new THREE.Vector3(-23.1, 0, 4.7);

const SHELL = '#233746';
const EDGE = '#526973';
const DECK = '#283b43';
const TILES = ['#314952', '#38525a'];

function signMaterial(title, caption) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#102126';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#52a7a2';
    ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = '#a5e7dd';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(title, 24, 53);
    ctx.font = '22px monospace';
    ctx.fillStyle = '#cad8b6';
    ctx.fillText(caption, 24, 94);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

export function buildLabWing(root, kit, colliders, program, equipment, sound, finishes) {
    const wing = new THREE.Group();
    wing.name = 'Xenobiology annex';
    root.add(wing);
    const interactions = [];
    const cyan = new THREE.MeshBasicMaterial({ color: '#67f3e3', toneMapped: false });
    const gold = new THREE.MeshBasicMaterial({ color: '#ffc580', toneMapped: false });
    const violet = new THREE.MeshBasicMaterial({ color: '#b3a0ff', toneMapped: false });
    const red = new THREE.MeshBasicMaterial({ color: '#ff7771', toneMapped: false });
    const locker = finishes.wall('#354b53');
    const panel = finishes.wall('#43525c');
    const ringMat = new THREE.MeshBasicMaterial({ color: '#7487b4', transparent: true, opacity: 0.7, toneMapped: false });
    let disposed = false;
    let miniatureOn = false;
    let recordingTime = 0;
    let echoVisible = false;
    const assets = new Map();
    const loader = new GLTFLoader();

    function collide(x, z, w, d) {
        const box = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
        colliders.push(box);
        return box;
    }

    function model(name, x, y, z, size, yaw = 0, mount = null) {
        const anchor = new THREE.Group();
        anchor.position.set(x, y, z);
        anchor.rotation.y = yaw;
        anchor.name = name;
        if (mount) anchor.position.sub(mount.position);
        (mount ?? wing).add(anchor);
        if (!assets.has(name)) {
            assets.set(name, loader.loadAsync(`${import.meta.env.BASE_URL}models/alien-lab/${name}.glb`).then(({ scene }) => {
                if (disposed) { disposeObject(scene); return null; }
                return scene;
            }).catch((error) => {
                if (!disposed) console.warn('Could not load lab prop', name, error);
                return null;
            }));
        }
        void assets.get(name).then((source) => {
            if (!source || disposed) return;
            // The sconce file contains several variants and unassembled parts.
            const prop = mount ? source.getObjectByName('industrial_caged_sconce_c').clone() : source.clone();
            const bounds = new THREE.Box3().setFromObject(prop);
            const centre = bounds.getCenter(new THREE.Vector3());
            const dimensions = bounds.getSize(new THREE.Vector3());
            const scale = size / Math.max(dimensions.x, dimensions.y, dimensions.z);
            prop.scale.multiplyScalar(scale);
            prop.position.set(-centre.x * scale, -bounds.min.y * scale, -(mount ? bounds.min.z : centre.z) * scale);
            prop.traverse((part) => { if (part.isMesh) part.castShadow = false; });
            anchor.add(prop);
        });
    }

    const surfaces = [];
    function wall(x, z, w, d, height = 2.65) {
        const group = new THREE.Group();
        group.position.set(x, 0, z);
        wing.add(group);
        kit.box(group, w, height, d, SHELL, { y: height / 2, outline: false, cast: false, material: locker });
        kit.box(group, w, 0.085, d, EDGE, { y: height - 0.04, outline: false, cast: false });
        kit.box(group, w, 0.12, d, EDGE, { y: 0.06, outline: false, cast: false });
        const alongX = w > d;
        const length = alongX ? w : d;
        const count = Math.max(1, Math.ceil(length / 1.45));
        const segment = length / count;
        const width = alongX ? segment - 0.09 : w + 0.044;
        const depth = alongX ? d + 0.044 : segment - 0.09;
        for (let i = 0; i < count; i += 1) {
            const along = (i + 0.5) * segment - length / 2;
            const end = { x: alongX ? along : 0, z: alongX ? 0 : along };
            kit.box(group, width, height - 0.43, depth, null, {
                ...end, y: height / 2 + 0.03, material: panel, outline: false, cast: false,
            });
            kit.box(group, width, 0.055, depth, EDGE, { ...end, y: 0.26, outline: false, cast: false });
        }
        const bounds = collide(x, z, w, d);
        surfaces.push({ group, bounds });
        return group;
    }
    function deck(x, z, w, d) {
        kit.box(wing, w, 0.12, d, DECK, { x, y: -0.061, z, outline: false });
        const cols = Math.floor(w / 1.4);
        const rows = Math.floor(d / 1.3);
        const tile = new THREE.BoxGeometry(w / cols - 0.027, 0.014, d / rows - 0.027);
        const pieces = TILES.map((color) => new THREE.InstancedMesh(tile, finishes.tile(color), cols * rows));
        const count = [0, 0];
        const pose = new THREE.Matrix4();
        for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) {
            const index = (row + col) % 2;
            pose.makeTranslation(x + ((col + 0.5) / cols - 0.5) * w, 0, z + ((row + 0.5) / rows - 0.5) * d);
            pieces[index].setMatrixAt(count[index]++, pose);
        }
        pieces.forEach((object, index) => { object.count = count[index]; object.receiveShadow = true; wing.add(object); });
    }
    function plaque(title, caption, x, y, z, yaw = 0, size = 2.15) {
        kit.part(wing, new THREE.PlaneGeometry(size, size / 4), null,
            { x, y, z, ry: yaw, material: signMaterial(title, caption), cast: false, outline: false });
    }
    function doorframe(x, z, width = 2) {
        for (const side of [-1, 1]) {
            kit.box(wing, 0.21, 2.42, 0.10, EDGE, { x, y: 1.20, z: z + side * width / 2, outline: false });
            kit.box(wing, 0.23, 1.87, 0.018, null, { x, y: 1.34, z: z + side * (width / 2 - 0.06), material: cyan, outline: false, cast: false });
        }
        kit.box(wing, 0.22, 0.19, width + 0.15, EDGE, { x, y: 2.42, z, outline: false });
    }
    function station(id, title, x, z, action, light = cyan) {
        const stand = kit.box(wing, 0.73, 0.14, 0.52, EDGE, { x, y: 0.79, z });
        kit.box(stand, 0.40, 0.69, 0.34, SHELL, { y: -0.41, z: -0.04, outline: false });
        kit.box(stand, 0.59, 0.08, 0.46, EDGE, { y: -0.75, outline: false });
        kit.box(stand, 0.60, 0.19, 0.14, SHELL, { y: 0.12, z: -0.16, rx: -0.23 });
        kit.box(stand, 0.48, 0.08, 0.016, null, { y: 0.13, z: -0.086, material: light, outline: false, cast: false });
        const target = kit.box(stand, 0.26, 0.045, 0.14, null, { y: 0.09, z: 0.13, material: light });
        collide(x, z, 0.73, 0.52);
        interactions.push({
            id, lab: true, targets: [target, stand], standPoint: new THREE.Vector3(x, 0, z + 0.70), standYaw: Math.PI,
            anchor: new THREE.Vector3(x, 1.27, z + 0.07), label: () => title, act: action,
        });
    }
    function fixture(x, z, color) {
        const light = new THREE.PointLight(color, 13, 10, 1.65);
        light.position.set(x, 2.64, z);
        wing.add(light);
    }
    function requirePower(action) {
        return () => equipment.notify(equipment.active ? action() : 'Auxiliary system offline. Restart the main lab reactor.');
    }
    function egg(id, message) {
        program.discover(id);
        equipment.notify(message);
    }

    deck(-11.25, 0, 13.5, 14.4);
    deck(-21.5, 4.8, 7, 4.8);
    // The main lab only connects on the left through the link at z = 1.42.
    // The containment wall already spans the central section and has a real opening.
    wall(-4.50, -5.35, 0.13, 3.70);
    wall(-4.50, 5.35, 0.13, 3.70);
    const northWall = wall(-11.25, -7.20, 13.5, 0.14);
    const southWall = wall(-14.75, 7.20, 20.5, 0.14);
    wall(-18, -2.4, 0.14, 9.6);
    wall(-21.5, 2.40, 7, 0.14);
    wall(-25, 4.80, 0.14, 4.8);
    for (const z of [-2.36, 2.40]) wall(-13, z, 10, 0.14, 1.9);
    for (const [start, end] of [[-7.2, -5.7], [-3.5, -1.1], [1.1, 3.5], [5.7, 7.2]]) {
        wall(-8.15, (start + end) / 2, 0.14, end - start, 1.85);
    }
    for (const z of [-4.6, 0, 4.6]) doorframe(-8.15, z, 2.2);
    for (const [z, material] of [[-4.6, gold], [0, cyan], [4.6, violet]]) {
        for (const side of [-1, 1]) {
            kit.box(wing, 2.6, 0.008, 0.028, null, { x: -7.82, y: 0.016, z: z + side * 0.78,
                material, outline: false, cast: false });
        }
    }
    doorframe(-4.69, LAB_LINK_Z, 1.8);
    doorframe(-18, 4.70, 2.2);
    wall(-18, 3.0, 0.14, 1.2, 1.85);
    wall(-18, 6.5, 0.14, 1.4, 1.85);
    const hatch = kit.box(wing, 0.16, 2.35, 2.20, SHELL, { x: -18, y: 1.175, z: 4.70, material: locker });
    const hatchCollision = collide(-18, 4.7, 0.18, 2.20);
    let hatchPosition = 0;
    for (let i = -4; i <= 4; i += 1) kit.box(hatch, 0.172, 0.07, 0.13, null, {
        y: 0.04 + (i % 2) * 0.04, z: i * 0.19, material: gold, outline: false, cast: false,
    });
    plaque('ENGINEERING', 'COOLANT MANIFOLD', -13.5, 2.12, -7.125);
    plaque('SIGNAL CONTROL', 'CARRIER AND PHASE', -13.5, 1.66, -2.285);
    plaque('OBSERVATORY', 'DUAL ORBITAL CONTROL', -12.8, 2.07, 7.125, Math.PI);
    plaque('TRANSIT VAULT', 'LOCKED BY CRYOSTASIS INTERLOCK', -17.87, 2.34, 4.70, Math.PI / 2);
    plaque('ENGINEERING', '01 / THERMAL SYSTEMS', -8.03, 2.45, -4.60, Math.PI / 2, 1.75);
    plaque('SIGNAL', '02 / RECEIVERS', -8.03, 2.45, 0, Math.PI / 2, 1.75);
    plaque('OBSERVATORY', '03 / ORBITAL CONTROL', -8.03, 2.45, 4.60, Math.PI / 2, 1.75);
    fixture(-6, 1.3, '#7ee9ef');
    fixture(-13, -4.6, '#ffc68d');
    fixture(-13, 0, '#75b5fa');
    fixture(-13, 4.9, '#a795ff');
    fixture(-22, 4.8, '#a087ff');

    kit.box(wing, 4.35, 0.20, 0.94, SHELL, { x: -13.30, y: 0.10, z: -6.49 });
    collide(-13.30, -6.49, 4.35, 0.94);
    kit.cylinder(wing, 0.11, 0.11, 4.15, EDGE, { x: -13.30, y: 1.95, z: -6.77, rz: Math.PI / 2 }, 16);
    for (let i = 1; i <= 3; i += 1) {
        const x = -10.6 - i * 1.35;
        station(`lab-coolant-${i}`, `Route coolant relay ${i}`, x, -5.65, requirePower(() => program.routePower(i)), gold);
        kit.cylinder(wing, 0.31, 0.31, 1.62, EDGE, { x, y: 1.0, z: -6.50 }, 18);
        for (const y of [0.34, 1.63]) kit.cylinder(wing, 0.331, 0.331, 0.14, SHELL, { x, y, z: -6.50 }, 18);
        kit.cylinder(wing, 0.18, 0.19, 0.28, null, { x, y: 1.83, z: -6.50, material: gold, outline: false }, 14);
        kit.part(wing, new THREE.PlaneGeometry(0.64, 0.16), null, {
            x, y: 1.42, z: -6.178, material: signMaterial(`RELAY ${i}`, 'COOLANT'), outline: false,
        });
    }
    model('utility_box_01', -16.5, 0, -6.2, 1.63);
    collide(-16.5, -6.2, 0.9, 0.70);
    kit.box(wing, 1.12, 0.77, 0.49, SHELL, { x: -16.4, y: 0.385, z: -4.77 });
    collide(-16.4, -4.77, 1.12, 0.49);
    model('metal_toolbox', -16.4, 0.772, -4.77, 0.72);
    const miniature = new THREE.Group();
    miniature.position.set(-16.4, 1.28, -4.77);
    wing.add(miniature);
    kit.box(miniature, 0.16, 0.043, 0.15, null, { y: 0.1, material: violet, outline: false });
    kit.box(miniature, 0.16, 0.18, 0.023, null, { y: 0.19, z: -0.061, material: violet, outline: false });
    kit.cylinder(miniature, 0.014, 0.014, 0.11, null, { y: 0.055, material: cyan, outline: false }, 10);
    for (let i = 0; i < 5; i += 1) {
        const angle = i * Math.PI * 0.4;
        kit.box(miniature, 0.018, 0.017, 0.10, null, { x: Math.sin(angle) * 0.055, z: Math.cos(angle) * 0.055, ry: angle, material: cyan, outline: false });
        kit.sphere(miniature, 0.012, null, { x: Math.sin(angle) * 0.10, z: Math.cos(angle) * 0.10, material: gold, outline: false });
    }
    station('lab-toolbox', 'Inspect the toolbox', -16.4, -4.15, () => {
        miniatureOn = !miniatureOn;
        egg('toolbox', miniatureOn ? 'Prototype racing chair recovered. “Specimen 07 was disqualified for telekinesis.”' : 'Racing chair projection closed.');
    }, gold);
    station('lab-service-notes', 'Read Engineering service notes', -10.25, -5.76, () =>
        equipment.notify('Coolant: start at the middle relay. Visit the highest, then the lowest. Retrace to the middle. Receiver log: use the band one above the relay count, and the phase of the first relay.'), gold);

    const signalZ = -1.34;
    kit.box(wing, 4.72, 0.82, 0.58, SHELL, { x: -12.48, y: 0.41, z: -1.88 });
    collide(-12.48, -1.88, 4.72, 0.58);
    kit.box(wing, 2.56, 0.67, 0.16, EDGE, { x: -12.48, y: 1.28, z: -2.02, rx: -0.08 });
    kit.box(wing, 2.33, 0.55, 0.016, '#10242d', { x: -12.48, y: 1.28, z: -1.92 });
    station('lab-carrier', 'Adjust receiver band', -13.82, signalZ, requirePower(() => program.tune()));
    station('lab-phase', 'Adjust receiver phase', -12.48, signalZ, requirePower(() => program.shiftPhase()));
    station('lab-gate-telemetry', 'Read gate telemetry', -11.14, signalZ, () =>
        equipment.notify('Gate telemetry: set the outer ring one detent below the locked band. Set the inner ring to twice the locked phase.'));
    const carrier = [];
    for (let i = 0; i < 5; i += 1) carrier.push(kit.box(wing, 0.17, 0.47, 0.05, null, {
        x: -13.25 + i * 0.38, y: 1.28, z: -1.89, material: cyan, outline: false,
    }));
    station('lab-radio-egg', 'Play the unidentified transmission', -16.35, -1.23, () => {
        recordingTime = 2;
        sound.signal();
        egg('radio', 'An old recording plays. It is your own door knock, followed by a reply in perfect time.');
    });
    model('security_camera_01', -17.50, 2.03, -1.42, 0.71, Math.PI / 2);
    model('industrial_caged_sconce', -10.2, 1.68, -7.131, 0.62, 0, northWall);
    model('industrial_caged_sconce', -11.7, 1.74, 7.131, 0.62, Math.PI, southWall);

    const orrery = new THREE.Group();
    orrery.position.set(-13.3, 1.32, 5.37);
    wing.add(orrery);
    kit.cylinder(wing, 0.75, 0.88, 0.24, EDGE, { x: -13.3, y: 0.12, z: 5.37 }, 24);
    collide(-13.3, 5.37, 1.6, 1.6);
    for (const radius of [1.18, 1.37]) kit.part(wing, new THREE.RingGeometry(radius - 0.019, radius, 56), null, {
        x: -13.3, z: 5.37, y: 0.015, rx: -Math.PI / 2, material: violet, outline: false, cast: false,
    });
    kit.part(orrery, new THREE.IcosahedronGeometry(0.23, 2), null, { material: violet });
    const rings = [0.53, 0.78, 1.0].map((radius, index) => kit.part(orrery, new THREE.TorusGeometry(radius, 0.019, 8, 44), null,
        { rx: index * 0.8, material: index === 1 ? violet : cyan, outline: false, cast: false }));
    station('lab-orbit', 'Rotate the outer ring', -11.70, 4.01, requirePower(() => program.align()), violet);
    station('lab-inclination', 'Rotate the inner ring', -14.91, 4.01, requirePower(() => program.tilt()), violet);
    station('lab-star-egg', 'Open the old observation log', -16.70, 3.73,
        () => egg('observation', 'The first image from the telescope is a photograph of your room. The date is tomorrow.'), violet);

    const portal = new THREE.Group();
    portal.position.set(-23.8, 1.45, 4.7);
    portal.rotation.y = Math.PI / 2;
    wing.add(portal);
    for (let i = 0; i < 3; i += 1) kit.part(portal, new THREE.TorusGeometry(0.91 + i * 0.105, 0.044, 10, 64), null,
        { material: i === 1 ? violet : cyan, outline: false, cast: false });
    const warp = new THREE.Group();
    portal.add(warp);
    const stars = new Float32Array(280 * 3);
    for (let i = 0; i < stars.length; i += 3) {
        const radius = Math.sqrt((Math.sin(i * 71.7) + 1) * 0.5) * 0.88;
        stars[i] = Math.cos(i * 2.95) * radius;
        stars[i + 1] = Math.sin(i * 2.95) * radius;
        stars[i + 2] = 0.12 * Math.cos(i * 3.14);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    warp.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: '#ddc6ff', size: 0.037, transparent: true, opacity: 0.9 })));
    const aperture = kit.part(portal, new THREE.CircleGeometry(0.90, 64), null, { material: ringMat, cast: false, outline: false });
    warp.position.z = 0.07;
    const portalLight = new THREE.PointLight('#a986ff', 0, 9);
    portal.add(portalLight);
    const constellation = new THREE.Group();
    constellation.position.set(-22.7, 1.45, 6.25);
    constellation.rotation.y = Math.PI / 2;
    wing.add(constellation);
    const vertices = [
        [-0.42, -0.32], [-0.46, 0.34], [-0.09, 0.43], [0.39, 0.28],
        [0.40, -0.33], [-0.06, -0.23], [-0.42, -0.32],
        [-0.06, -0.23], [-0.09, 0.43],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0));
    constellation.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(vertices), new THREE.LineBasicMaterial({ color: '#dbc8ff' })));
    vertices.forEach((point) => kit.sphere(constellation, 0.026, null, { x: point.x, y: point.y, material: violet, outline: false, cast: false }));
    station('lab-transit-log', 'Read the departing transmission', -21.4, 3.25, () => {
        egg('departure', 'The signal repeats: “You opened my cage. Come through and see what you set free.”');
    }, violet);
    station('lab-echo', 'Activate the star-map echo', -22.7, 6.02, () => {
        echoVisible = !echoVisible;
        egg('echo', echoVisible ? 'The portal answers with a constellation shaped like the loose book that brought you here.' : 'Star-map echo paused.');
    }, red);
    for (const item of interactions.slice(-2)) item.available = () => hatchPosition === 1;
    collide(-24.05, 4.7, 0.30, 2.2);
    interactions.push({
        id: 'lab-arena', lab: true, targets: [aperture],
        standPoint: new THREE.Vector3(-22.86, 0, 4.70), standYaw: -Math.PI / 2,
        anchor: new THREE.Vector3(-23.7, 1.55, 4.70),
        label: () => 'Enter the portal', available: () => program.status().transit,
    });

    const sight = new THREE.Ray();
    const clip = new THREE.Vector3();
    const box = new THREE.Box3();
    function cutWalls(camera, player, dt) {
        sight.origin.copy(camera);
        sight.direction.subVectors(player, camera).normalize();
        const reach = camera.distanceTo(player);
        for (const { group, bounds } of surfaces) {
            box.min.set(bounds.minX, 0.20, bounds.minZ);
            box.max.set(bounds.maxX, 2.65, bounds.maxZ);
            const blocks = sight.intersectBox(box, clip) && sight.origin.distanceTo(clip) < reach - 0.35;
            group.scale.y += ((blocks ? 0.13 : 1) - group.scale.y) * Math.min(1, dt * 10);
        }
    }
    return {
        interactions, cutWalls,
        update(dt, time, state, journey) {
            recordingTime = Math.max(0, recordingTime - dt);
            miniature.visible = miniatureOn;
            miniature.rotation.y = time * 0.7;
            constellation.visible = echoVisible;
            constellation.rotation.y = Math.PI / 2 + Math.sin(time * 0.7) * 0.22;
            carrier.forEach((bar, index) => { bar.scale.y = index === program.frequency ? 1.20
                : 0.30 + Math.sin(time * 4 + index) * 0.07 + (recordingTime > 0 ? Math.abs(Math.sin(time * 22 + index)) * 0.6 : 0); });
            orrery.rotation.y = time * (state.alignment ? 0.58 : 0.22) + program.alignment * 0.55;
            rings[0].rotation.x = program.inclination * Math.PI / 4;
            rings.forEach((ring, index) => { ring.rotation.z = Math.sin(time * (index + 1) * 0.35) * 0.58; });
            if (state.released && hatchPosition < 1) {
                hatchPosition = Math.min(1, hatchPosition + dt * 1.1);
                hatch.position.y = 1.175 + hatchPosition * 2.58;
                if (hatchPosition === 1) colliders.splice(colliders.indexOf(hatchCollision), 1);
            }
            warp.visible = state.released;
            aperture.visible = state.released;
            warp.rotation.z = time * (state.transit ? 0.48 : 1.5);
            const pulse = Math.sin(time * 4.3) * 0.15;
            ringMat.opacity = state.transit ? 0.34 + pulse : 0.58 + pulse;
            portalLight.intensity = state.released ? (journey > 6 ? 13 : 6) + pulse * 9 : 0;
        },
        dispose() { disposed = true; },
    };
}
