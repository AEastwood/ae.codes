import * as THREE from 'three';

const METAL = '#273b4b';
const SHELL = '#415a69';
const STEEL = '#78959f';
const CYAN = '#74f4ec';
const AMBER = '#ffbd65';
const RED = '#ff625a';
const CHANNELS = ['02 / Static', '11 / Echo', '07 / Coherent', '19 / Interference'];
const SAMPLES = [
    ['A / Alloy', 'A: The lattice reforms after each pulse.'],
    ['B / Culture', 'B: The culture responds to the chamber heartbeat.'],
    ['C / Core fragment', 'C: The fragment emits the same signal as channel 07.'],
];

export function buildLabEquipment(root, kit, walls, colliders) {
    const interactions = [];
    const power = new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false });
    const amber = new THREE.MeshBasicMaterial({ color: AMBER, toneMapped: false });
    const red = new THREE.MeshBasicMaterial({ color: RED, toneMapped: false });
    const flash = new THREE.MeshBasicMaterial({ color: '#102c3a', toneMapped: false });
    let active = true;
    let alarm = false;
    let channel = 0;
    let sample = 2;
    let scan = null;
    let signal = false;
    let analysis = false;
    let logs = false;
    let archiveDecoded = false;
    let deployed = false;
    let message = 'Lab online. Scan the specimen, tune the relay, and analyse a sample to unlock the archive.';

    function machine(name, x, z, width, depth, height) {
        const model = new THREE.Group();
        model.name = name;
        model.position.set(x, 0, z);
        root.add(model);
        colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 });
        kit.box(model, width, height, depth, METAL, { y: height / 2 });
        kit.box(model, width + 0.04, 0.055, depth + 0.035, SHELL, { y: height });
        return model;
    }

    function control(id, title, target, point, yaw, act) {
        const anchor = target.getWorldPosition(new THREE.Vector3());
        anchor.y += 0.27;
        interactions.push({ id, lab: true, targets: [target], standPoint: new THREE.Vector3(point[0], 0, point[1]),
            standYaw: yaw, anchor, label: typeof title === 'function' ? title : () => title, act });
    }

    function button(model, x, y, z, material = amber) {
        return kit.box(model, 0.19, 0.055, 0.17, null, { x, y, z, material });
    }

    function powered(action) {
        return () => {
            if (!active) message = 'Equipment offline. Restore power at the reactor.';
            else action();
        };
    }

    const reactor = machine('Field reactor', -3.8, 0.15, 0.98, 1.16, 0.58);
    const rotor = new THREE.Group();
    rotor.position.y = 1.14;
    reactor.add(rotor);
    for (const height of [0.77, 1.53]) kit.cylinder(reactor, 0.40, 0.41, 0.13, SHELL, { y: height }, 20);
    for (const x of [-0.35, 0.35]) {
        for (const z of [-0.31, 0.31]) kit.cylinder(reactor, 0.034, 0.034, 0.75, STEEL, { x, y: 1.15, z }, 10);
    }
    kit.part(rotor, new THREE.IcosahedronGeometry(0.27, 1), null, { material: power, outline: false });
    for (let index = 0; index < 3; index += 1) {
        kit.part(rotor, new THREE.TorusGeometry(0.37, 0.022, 7, 28), null, {
            rx: index * 1.047, ry: index * 0.45, material: index === 1 ? amber : power, outline: false,
        });
    }
    control('lab-power', () => active ? 'Shut down reactor' : 'Start reactor', button(reactor, 0.39, 0.63, 0),
        [-2.86, 0.15], -Math.PI / 2, () => {
            active = !active;
            if (!active) deployed = false;
            message = active ? 'Reactor online. Equipment power restored.' : 'Reactor offline. Emergency battery running.';
        });

    const relay = machine('Signal relay', 3.66, 0.45, 1.02, 0.85, 0.82);
    const dish = new THREE.Group();
    dish.position.y = 1.39;
    relay.add(dish);
    kit.cylinder(relay, 0.09, 0.17, 0.46, STEEL, { y: 1.05 }, 12);
    kit.part(dish, new THREE.SphereGeometry(0.45, 20, 12, 0, Math.PI * 2, 0, 1.05), SHELL, {
        rx: -Math.PI / 2, sx: 1, sy: 0.53, sz: 1, material: kit.toon(SHELL, { side: THREE.DoubleSide }),
    });
    kit.part(dish, new THREE.TorusGeometry(0.39, 0.027, 8, 32), null, { material: power, outline: false });
    kit.sphere(dish, 0.073, null, { z: 0.18, material: amber });
    const indicators = CHANNELS.map((_, index) => kit.box(relay, 0.085, 0.025, 0.07, null, {
        x: -0.22 + index * 0.13, y: 0.864, z: 0.2, material: flash, outline: false,
    }));
    control('lab-relay', 'Tune signal relay', button(relay, -0.40, 0.87, -0.08), [2.75, 0.45], Math.PI / 2, powered(() => {
        channel = (channel + 1) % CHANNELS.length;
        signal ||= channel === 2;
        message = channel === 2 ? 'Channel 07 locked. Signal source: inside the chamber.' : 'Relay tuned to ' + CHANNELS[channel] + '.';
    }));

    const bench = machine('Sample analyser', -2.63, 2.56, 1.87, 0.82, 0.85);
    const glass = new THREE.MeshPhysicalMaterial({ color: '#67d3ae', transparent: true, opacity: 0.27, depthWrite: false });
    const vials = [];
    for (let i = 0; i < SAMPLES.length; i += 1) {
        const x = -0.62 + i * 0.43;
        kit.cylinder(bench, 0.13, 0.14, 0.055, STEEL, { x, y: 0.9 }, 16);
        kit.cylinder(bench, 0.11, 0.11, 0.31, null, { x, y: 1.08, material: glass, outline: false }, 16);
        const fragment = kit.part(bench, new THREE.DodecahedronGeometry(0.074), ['#d3af76', '#93e99e', '#af83ff'][i], { x, y: 1.06 });
        vials.push(fragment);
        kit.cylinder(bench, 0.125, 0.125, 0.045, STEEL, { x, y: 1.25 }, 16);
        const selector = button(bench, x, 0.91, -0.29, amber);
        control('lab-sample-' + i, 'Analyse ' + SAMPLES[i][0], selector, [-3.25 + i * 0.43, 1.75], 0, powered(() => {
            sample = i;
            analysis = true;
            message = SAMPLES[i][1];
        }));
    }

    const archive = machine('Holographic archive', 2.43, 2.62, 1.22, 0.94, 0.69);
    const projection = new THREE.Group();
    projection.position.y = 1.24;
    archive.add(projection);
    const ghost = new THREE.MeshBasicMaterial({ color: '#86f8f0', transparent: true, opacity: 0.66, wireframe: true });
    kit.part(projection, new THREE.IcosahedronGeometry(0.36, 1), null, { material: ghost, outline: false });
    for (const y of [-0.26, 0.17]) {
        kit.part(projection, new THREE.TorusGeometry(0.45, 0.014, 7, 32), null, { y, rx: Math.PI / 2, material: power, outline: false });
    }
    control('lab-archive', () => logs ? 'Close archive' : 'Access archive', button(archive, 0.32, 0.75, -0.27),
        [2.43, 1.73], 0, powered(() => {
            if (!logs && (!signal || !analysis || scan === null || scan < 4)) {
                message = 'Archive locked. Complete a bio-scan, lock channel 07, and analyse a sample.';
                return;
            }
            logs = !logs;
            archiveDecoded ||= logs;
            message = logs ? 'Recovered log 07: The reply started before we transmitted. Release authorised. Check Engineering, Signal Control, and the Observatory.' : 'Archive projection closed.';
        }));

    const dock = machine('Survey rover dock', 0.10, 2.73, 1.18, 0.82, 0.25);
    const rover = new THREE.Group();
    rover.name = 'Rook survey rover';
    root.add(rover);
    kit.box(rover, 0.55, 0.19, 0.4, SHELL, { y: 0.23 });
    kit.box(rover, 0.28, 0.12, 0.22, METAL, { y: 0.38, z: 0.05 });
    kit.box(rover, 0.20, 0.055, 0.026, null, { y: 0.4, z: 0.17, material: power });
    kit.cylinder(rover, 0.022, 0.022, 0.26, STEEL, { y: 0.49, z: -0.1 }, 8);
    for (const x of [-0.26, 0.26]) for (const z of [-0.16, 0.16]) {
        kit.cylinder(rover, 0.108, 0.108, 0.087, '#161e28', { x, y: 0.115, z, rz: Math.PI / 2 }, 14);
    }
    control('lab-rover', () => deployed ? 'Recall survey rover' : 'Deploy survey rover', button(dock, 0.37, 0.31, -0.28),
        [0.10, 1.84], 0, powered(() => {
            deployed = !deployed;
            message = deployed ? 'Rook deployed. Surveying the lab floor.' : 'Rook returning to dock.';
        }));

    const panel = machine('Containment interlock', 0.15, -3.17, 1.02, 0.38, 0.84);
    kit.box(panel, 0.56, 0.17, 0.055, null, { y: 0.98, z: 0.19, material: red });
    control('lab-alarm', () => alarm ? 'Reset containment alarm' : 'Test containment alarm',
        button(panel, 0.32, 0.89, 0.12, red), [1.28, -2.97], -Math.PI / 2, () => {
            alarm = !alarm;
            message = alarm ? 'Containment drill active. The exit remains open.' : 'Containment drill ended. Chamber secure.';
        });

    for (const wall of walls) {
        const vertical = Boolean(wall.normal.x);
        const count = vertical ? 5 : 7;
        for (let i = 0; i < count; i += 1) {
            const along = (i - (count - 1) / 2) * 1.18;
            const x = wall.point.x + wall.normal.x * 0.036 + (vertical ? 0 : along);
            const z = wall.point.z + wall.normal.z * 0.036 + (vertical ? along : 0);
            const rotation = vertical ? Math.PI / 2 : 0;
            kit.box(wall.mounts, 1.05, 0.19, 0.08, SHELL, { x, z, y: 2.72, ry: rotation, outline: false });
            kit.box(wall.mounts, 0.71, 0.035, 0.084, null, { x, z, y: 2.72, ry: rotation, material: power, outline: false });
        }
    }
    for (const side of [-1, 1]) {
        for (let i = 0; i < 11; i += 1) {
            kit.box(root, 0.21, 0.012, 0.08, null, { x: side * 1.48, y: 0.013, z: -0.52 + i * 0.19, material: amber, outline: false });
        }
    }
    const emergency = new THREE.PointLight(RED, 0, 7);
    emergency.position.set(0.2, 2.65, 0.5);
    root.add(emergency);
    const home = new THREE.Vector3(0.1, 0.28, 2.72);
    const target = new THREE.Vector3();
    let patrol = 0;
    rover.position.copy(home);

    return {
        interactions,
        get active() { return active; },
        get alarm() { return alarm; },
        get archiveDecoded() { return archiveDecoded; },
        notify(text) { message = text; },
        scanSpecimen() {
            if (!active) {
                message = 'Bio-scan unavailable. Restore reactor power first.';
                return false;
            }
            scan = 0;
            message = 'Bio-scan running. Keep the chamber powered.';
            return true;
        },
        status() {
            return { message, power: active, alarm, channel: CHANNELS[channel], scanned: scan !== null && scan >= 4, analysed: analysis, signal };
        },
        update(dt, time) {
            if (active && scan !== null && scan < 4) {
                scan += dt;
                if (scan >= 4) message = 'Bio-scan complete. Specimen is stable. Non-human waveform recorded.';
            }
            rotor.rotation.set(time * 0.7, time * 0.9, 0);
            power.color.set(active ? CYAN : '#214450');
            emergency.intensity = alarm ? 12 * (0.6 + Math.sin(time * 7) * 0.4) : 0;
            dish.rotation.y = channel * 0.47 + (active ? Math.sin(time * 0.9) * 0.17 : 0);
            indicators.forEach((indicator, index) => { indicator.material = active && index === channel ? power : flash; });
            projection.visible = logs && active;
            projection.rotation.y = time * 0.65;
            if (analysis) vials[sample].rotation.y += dt * 1.7;
            vials.forEach((vial, index) => { vial.position.y = 1.06 + (analysis && active && index === sample ? Math.sin(time * 3) * 0.055 : 0); });
            if (deployed && active) {
                patrol += dt * 1.15;
                target.set(Math.sin(patrol) * 1.05, 0, 0.74 + Math.cos(patrol) * 0.66);
            } else target.copy(home);
            const direction = Math.atan2(target.x - rover.position.x, target.z - rover.position.z);
            if (rover.position.distanceToSquared(target) > 0.005) rover.rotation.y = direction;
            rover.position.lerp(target, Math.min(1, dt * 1.85));
        },
    };
}
