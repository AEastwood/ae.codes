import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildFrequencyGhost } from './frequencyGhost';
import { createFrequencyPost } from './frequencyPost';
import { buildInvestigationHouse } from './investigationHouse';
import { createInvestigationContract, INVESTIGATION_TOOLS } from './investigationContract';
import { distanceToBox, resolveCollisions } from './movement';
import { findInvestigationPath } from './investigationNav';
import { CONTRACT_MAPS, WEATHER, mulberry32, seedFrom, saveReport } from './hollowFrequency';
import { disposeObject } from './toon';

const clamp = THREE.MathUtils.clamp;
const KEYS = {
    KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
    KeyA: 'left', KeyD: 'right', ArrowLeft: 'lookLeft', ArrowRight: 'lookRight',
    ShiftLeft: 'sprint', ShiftRight: 'sprint', ControlLeft: 'crouch', KeyC: 'crouch',
};

export function createInvestigation({ onChange, onLeave, onRestart, sound, player }) {
    let house;
    const scene = new THREE.Scene();
    let post;
    scene.background = new THREE.Color('#080e18');
    scene.fog = new THREE.FogExp2('#080e18', 0.029);
    scene.add(new THREE.HemisphereLight('#b1c6e3', '#413622', 0.27));
    const camera = new THREE.PerspectiveCamera(67, 1, 0.045, 80);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    const lamp = new THREE.SpotLight('#d8e5ff', 49, 23, 0.42, 0.55, 1.55);
    lamp.position.set(0.08, -0.06, -0.07);
    lamp.target.position.set(0, 0, -4);
    lamp.shadow.mapSize.set(512, 512);
    lamp.shadow.camera.far = 12;
    lamp.shadow.bias = -0.0006;
    camera.add(lamp, lamp.target);
    const beacon = new THREE.PointLight('#afcfff', 1.6, 4, 1.6);
    camera.add(beacon);
    const ghost = buildFrequencyGhost();
    ghost.root.visible = false;
    scene.add(ghost.root);
    const lensTarget = new THREE.WebGLRenderTarget(288, 162);
    const lensCamera = new THREE.PerspectiveCamera(64, 16 / 9, 0.06, 30);
    lensCamera.layers.enable(1);
    const nightGlow = new THREE.PointLight('#c1e5a5', 11, 13, 1.6);
    nightGlow.layers.set(1);
    scene.add(nightGlow);
    const tripodView = new THREE.Object3D();
    const nightMaterial = new THREE.ShaderMaterial({
        uniforms: { feed: { value: lensTarget.texture } },
        vertexShader: 'varying vec2 screenUv; void main() { screenUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D feed;
            varying vec2 screenUv;
            void main() {
                vec3 rgb = texture2D(feed, screenUv).rgb;
                float green = pow(max(0.0, dot(rgb, vec3(0.22, 0.71, 0.07))), 0.56);
                float scanline = 0.9 + 0.1 * sin(screenUv.y * 730.0);
                gl_FragColor = vec4(vec3(0.17, 0.93, 0.35) * green * scanline, 1.0);
            }`,
    });

    const tools = new THREE.Group();
    tools.position.set(0.29, -0.22, -0.53);
    tools.rotation.set(-0.12, -0.19, -0.10);
    camera.add(tools);
    const dark = new THREE.MeshStandardMaterial({ color: '#1a2930', roughness: 0.72 });
    const steel = new THREE.MeshStandardMaterial({ color: '#687980', metalness: 0.4, roughness: 0.55 });
    const display = new THREE.MeshBasicMaterial({ color: '#81f4c8', toneMapped: false });
    const warm = new THREE.MeshStandardMaterial({ color: '#94725d', roughness: 0.9 });
    const rubber = new THREE.MeshStandardMaterial({ color: '#101413', roughness: 0.93 });
    const toolLight = new THREE.PointLight('#dce8ff', 0.12, 1.2, 2);
    toolLight.position.set(-0.22, 0.08, -0.31);
    camera.add(toolLight);
    function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
        const object = new THREE.Mesh(geometry, material);
        object.position.set(x, y, z);
        parent.add(object);
        return object;
    }
    function box(parent, w, h, d, material, x, y, z) {
        return mesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
    }
    const hallway = new THREE.Group();
    scene.add(hallway);
    const plaster = new THREE.MeshStandardMaterial({ color: '#344444', roughness: 0.96 });
    const timber = new THREE.MeshStandardMaterial({ color: '#362820', roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: '#161d1e', roughness: 0.77 });
    const glass = new THREE.MeshBasicMaterial({ color: '#82bea5' });
    for (const side of [-1, 1]) {
        box(hallway, 0.16, 2.55, 9.4, plaster, side * 0.99, 1.25, -4.2);
        box(hallway, 0.07, 0.19, 9.4, timber, side * 0.89, 0.12, -4.2);
    }
    box(hallway, 2.1, 0.15, 9.4, iron, 0, 2.55, -4.2);
    for (let i = 0; i < 34; i += 1) {
        box(hallway, 1.96, 0.08, 0.261, timber, 0, -0.04 + 0.005 * Math.sin(i * 2), 0.39 - i * 0.273);
    }
    for (const z of [-0.15, -3.8, -7.65]) {
        for (const side of [-1, 1]) box(hallway, 0.14, 2.5, 0.16, timber, side * 0.86, 1.25, z);
        box(hallway, 1.8, 0.2, 0.18, timber, 0, 2.33, z);
        box(hallway, 0.26, 0.08, 0.39, iron, 0, 2.19, z);
        box(hallway, 0.18, 0.05, 0.29, glass, 0, 2.13, z);
    }
    box(hallway, 2, 2.5, 0.13, iron, 0, 1.25, -8.85);
    box(hallway, 0.95, 2.1, 0.08, plaster, 0, 1.05, -8.73);
    for (const y of [0.45, 1.42]) {
        box(hallway, 0.74, 0.63, 0.035, iron, 0, y, -8.67);
        box(hallway, 0.66, 0.55, 0.037, timber, 0, y, -8.64);
    }
    mesh(hallway, new THREE.SphereGeometry(0.044, 12, 8), steel, 0.34, 0.99, -8.58);
    for (const [index, z] of [-1.45, -4.9, -6.25].entries()) {
        const side = index % 2 ? -1 : 1;
        const frame = new THREE.Group();
        frame.position.set(side * 0.89, 1.56, z);
        frame.rotation.y = -side * Math.PI / 2;
        frame.rotation.z = (index - 1) * 0.055;
        hallway.add(frame);
        box(frame, 0.38, 0.51, 0.055, timber);
        box(frame, 0.32, 0.45, 0.036, iron, 0, 0, 0.028);
        for (let bar = 0; bar < 6; bar += 1) {
            box(frame, 0.02 + 0.019 * (bar % 3), 0.13 + bar * 0.031, 0.014, plaster,
                -0.11 + bar * 0.043, -0.08, 0.05);
        }
    }
    box(hallway, 0.99, 0.035, 0.06, glass, 0, 0.03, -8.67);
    const corridorLights = [-0.15, -3.8, -7.65].map((z) => {
        const light = new THREE.PointLight('#84d2b4', 5, 4.8, 2);
        light.position.set(0, 2.02, z);
        hallway.add(light);
        return light;
    });
    const chair = new THREE.Group();
    chair.position.set(-3.45, 0, 1.28);
    chair.rotation.y = 0.32;
    const rounded = (parent, w, h, d, material, x = 0, y = 0, z = 0) =>
        mesh(parent, new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.23), material, x, y, z);
    const cylinder = (parent, radius, length, material, x, y, z) => {
        const part = mesh(parent, new THREE.CylinderGeometry(radius, radius, length, 24), material, x, y, z);
        part.rotation.x = Math.PI / 2;
        return part;
    };
    const amber = new THREE.MeshBasicMaterial({ color: '#f3a747' });
    const violet = new THREE.MeshBasicMaterial({ color: '#8a51d9' });
    const paper = new THREE.MeshStandardMaterial({ color: '#c2b397', roughness: 0.96 });
    let meterNeedle;
    rounded(chair, 0.69, 0.16, 0.64, warm, 0, 0.45);
    rounded(chair, 0.70, 0.51, 0.13, warm, 0, 0.74, -0.30).rotation.x = -0.12;
    for (const x of [-0.29, 0.29]) {
        rounded(chair, 0.095, 0.085, 0.62, rubber, x, 0.64);
        for (const z of [-0.25, 0.25]) box(chair, 0.052, 0.49, 0.055, rubber, x, 0.26, z);
    }
    rounded(hallway, 0.18, 0.16, 0.34, iron, 0.85, 1.93, -6.65);
    rounded(hallway, 0.085, 0.10, 0.27, glass, 0.75, 1.93, -6.65);
    for (let i = -3; i <= 3; i += 1) box(hallway, 0.11, 0.13, 0.009, iron, 0.74, 1.93, -6.65 + i * 0.043);
    const handheld = INVESTIGATION_TOOLS.map(({ id }) => {
        const model = new THREE.Group();
        model.name = id;
        tools.add(model);
        const shell = new THREE.Group();
        model.add(shell);
        if (id === 'uv') {
            cylinder(shell, 0.025, 0.19, steel, 0, 0, 0.025);
            for (let i = 0; i < 10; i += 1) cylinder(shell, 0.0265, 0.007, rubber, 0, 0, i * 0.01);
            cylinder(shell, 0.037, 0.052, rubber, 0, 0, -0.08);
            cylinder(shell, 0.028, 0.006, violet, 0, 0, -0.108);
        } else if (id === 'logbook') {
            rounded(shell, 0.25, 0.024, 0.17, warm);
            for (const side of [-1, 1]) {
                rounded(shell, 0.115, 0.016, 0.152, paper, side * 0.059, 0.018);
                for (let i = 0; i < 8; i += 1) box(shell, 0.083, 0.001, 0.001, rubber, side * 0.059, 0.027, -0.053 + i * 0.015);
            }
        } else if (id === 'mic') {
            cylinder(shell, 0.066, 0.062, rubber, 0, 0, 0.02);
            for (let i = 0; i < 8; i += 1) cylinder(shell, 0.057, 0.003, steel,
                Math.sin(i * Math.PI / 4) * 0.007, 0, -0.015 + i * 0.003);
            cylinder(shell, 0.043, 0.006, display, 0, 0, -0.019);
        } else if (id === 'thermometer') {
            rounded(shell, 0.081, 0.13, 0.078, rubber, 0, -0.048, 0.035);
            rounded(shell, 0.091, 0.067, 0.18, steel, 0, 0.019, -0.018);
            rounded(shell, 0.060, 0.042, 0.005, display, 0, 0.023, 0.075);
            cylinder(shell, 0.022, 0.018, rubber, 0, 0.018, -0.108);
        } else if (id === 'tripwire') {
            rounded(shell, 0.072, 0.11, 0.068, rubber, -0.053, 0.015);
            rounded(shell, 0.072, 0.11, 0.068, steel, 0.053, 0.015);
            for (const side of [-1, 1]) cylinder(shell, 0.025, 0.007, amber, side * 0.053, 0.026, -0.039);
        } else if (id === 'salt') {
            cylinder(shell, 0.040, 0.163, paper, 0, 0, 0);
            cylinder(shell, 0.044, 0.027, steel, 0, 0, -0.088);
            for (let dot = -2; dot <= 2; dot += 1) cylinder(shell, 0.003, 0.002, rubber, dot * 0.012, 0, -0.104);
        } else if (id === 'candle') {
            const wax = cylinder(shell, 0.031, 0.135, paper, 0, 0, 0.014);
            wax.rotation.x = 0;
            cylinder(shell, 0.004, 0.020, rubber, 0, 0.074, 0.014).rotation.x = 0;
            cylinder(shell, 0.052, 0.012, steel, 0, -0.066, 0.014).rotation.x = 0;
        } else if (id === 'meter') {
            rounded(shell, 0.143, 0.051, 0.198, rubber);
            rounded(shell, 0.128, 0.014, 0.105, steel, 0, 0.031, -0.035);
            rounded(shell, 0.112, 0.007, 0.091, paper, 0, 0.039, -0.035);
            for (let i = 0; i < 5; i += 1) {
                const angle = (i - 2) * 0.43;
                const tick = box(shell, 0.003, 0.002, 0.010, i === 4 ? amber : rubber,
                    Math.sin(angle) * 0.047, 0.044, -0.008 - Math.cos(angle) * 0.047);
                tick.rotation.y = -angle;
            }
            meterNeedle = new THREE.Group();
            meterNeedle.position.set(0, 0.046, -0.008);
            shell.add(meterNeedle);
            box(meterNeedle, 0.0028, 0.0028, 0.055, amber, 0, 0, -0.027);
            rounded(shell, 0.035, 0.010, 0.021, rubber, 0, 0.031, 0.056);
        } else {
            rounded(shell, 0.14, 0.061, 0.203, rubber);
            rounded(shell, 0.12, 0.043, 0.172, dark, 0, 0.016);
            for (let i = 0; i < 5; i += 1) rounded(shell, 0.013, 0.006, 0.015,
                i < 2 ? display : amber, (i - 2) * 0.019, 0.04, -0.066);
            for (let i = 0; i < 7; i += 1) box(shell, 0.073, 0.003, 0.002, steel, 0, 0.039, 0.018 + i * 0.006);
            if (id === 'camera' || id === 'snapshot') {
                cylinder(shell, 0.042, 0.028, steel, 0, 0.009, -0.108);
                cylinder(shell, 0.033, 0.014, rubber, 0, 0.009, -0.122);
                if (id === 'camera') {
                    const screen = mesh(model, new THREE.PlaneGeometry(0.15, 0.085), nightMaterial, 0, 0.075, 0.085);
                    screen.rotation.x = -0.28;
                }
            }
            if (id === 'radio') cylinder(shell, 0.008, 0.18, steel, 0.053, 0.025, -0.063);
        }
        return model;
    });
    const orbLight = new THREE.MeshBasicMaterial({ color: '#e3f9ff', toneMapped: false });
    const orbs = new THREE.Group();
    for (let i = 0; i < 6; i += 1) mesh(orbs, new THREE.SphereGeometry(0.025, 6, 5), orbLight).layers.set(1);
    orbs.visible = false;
    scene.add(orbs);
    const ash = new THREE.Group();
    const ashMaterial = new THREE.MeshBasicMaterial({ color: '#b47ffd', transparent: true, opacity: 0.73, depthWrite: false });
    mesh(ash, new THREE.SphereGeometry(1, 8, 6), ashMaterial).scale.set(0.006, 0.042, 0.037);
    for (let i = 0; i < 5; i += 1) {
        const finger = mesh(ash, new THREE.SphereGeometry(1, 8, 6), ashMaterial, 0, 0.047 - Math.abs(i - 2) * 0.012, (i - 2) * 0.021);
        finger.scale.set(0.004, i === 0 ? 0.023 : 0.034, 0.008);
    }
    ash.visible = false;
    scene.add(ash);
    const relic = new THREE.Group();
    mesh(relic, new THREE.CylinderGeometry(0.21, 0.24, 0.12, 8), steel, 0, 0.06);
    mesh(relic, new THREE.OctahedronGeometry(0.16), new THREE.MeshStandardMaterial({
        color: '#704f86', emissive: '#442050', emissiveIntensity: 0.7, metalness: 0.53, roughness: 0.3,
    }), 0, 0.26);
    scene.add(relic);
    const bone = new THREE.Group();
    cylinder(bone, 0.017, 0.24, paper, 0, 0.022, 0).rotation.set(0, 0, Math.PI / 2);
    for (const side of [-1, 1]) for (const depth of [-1, 1]) {
        mesh(bone, new THREE.SphereGeometry(0.024, 9, 7), paper, side * 0.12, 0.026, depth * 0.018);
    }
    bone.visible = false;
    scene.add(bone);
    const debris = [];
    const breathMaterial = new THREE.MeshBasicMaterial({ color: '#c5d3d2', transparent: true, opacity: 0.15, depthWrite: false });
    const breath = new THREE.Group();
    camera.add(breath);
    for (let i = 0; i < 7; i += 1) mesh(breath, new THREE.SphereGeometry(0.018, 7, 5), breathMaterial);
    breath.visible = false;
    const gearById = new Map();
    const held = new Set();
    const position = new THREE.Vector2();
    const motion = new THREE.Vector2();
    position.set(0, 0.2);
    const shade = new THREE.Vector2();
    let contract;
    let yaw = Math.PI;
    let pitch = 0;
    let stamina = 100;
    let exhausted = false;
    let hidden = false;
    let flashlight = true;
    let tool = null;
    let clock = 0;
    let lastReport = 0;
    let previousPhase = '';
    let warning = '';
    let hideAt = null;
    let hidingEntry;
    let captured;
    let playerParent;
    let playerTransform;
    let patrolIndex = 0;
    let patrolGoal;
    let trail = [];
    let nextPath = 0;
    let observedRoom = null;
    let hunting = false;
    let ghostYaw = 0;
    let equipPulse = 0;
    let actionSource = null;
    let report;
    let inventory = [null, null, null];
    let map, seed, weather;
    let selecting = false;
    let terminal = false;
    let savedCareer;
    let logicTime = 0;
    let voiceUntil = 0;
    let voiceMenu = false;
    let debug = false;
    let frozen = false;
    let battery = 100;
    let resting = 0;
    let canSeePlayer = false;
    let lastSeen = null;
    const signal = [];
    let lastEvent = null;
    let lastDrawCalls = 0;
    let tripod;
    let weatherParticles;
    let hiddenCompromised = false;
    let cctv = '';
    let nextFeed = 0;
    let monitorCanvas;
    let monitorPixels;
    let photography = false;
    const photoPreviews = new Map();
    const sightSample = new THREE.Vector3();
    const debugPath = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#f0bd79', depthTest: false }));
    debugPath.frustumCulled = false;
    debugPath.visible = false;
    scene.add(debugPath);

    const equipmentNoise = () => actionSource?.until > clock;

    function start({ mapId, difficulty, seed: textSeed } = {}) {
        if (contract) return;
        selecting = false;
        map = CONTRACT_MAPS.find((entry) => entry.id === mapId) ?? CONTRACT_MAPS[0];
        seed = String(textSeed ?? '').trim() || String(Date.now() >>> 0);
        weather = WEATHER[Math.floor(mulberry32(seedFrom(seed + ':weather'))() * WEATHER.length)];
        scene.fog.density = weather === 'Fog' ? 0.07 : weather === 'Snow' ? 0.042 : 0.029;
        house = buildInvestigationHouse({ map, random: mulberry32(seedFrom(seed + ':' + map.id + ':props')) });
        scene.add(house.root);
        INVESTIGATION_TOOLS.forEach((item, index) => {
            const { id } = item;
            const model = handheld.find((entry) => entry.name === id).clone();
            const rack = new THREE.Vector3(-1.04, 0.82 + Math.floor(index / 4) * 0.43, 9.35 + (index % 4) * 0.52);
            const clearance = -new THREE.Box3().setFromObject(model).min.y + 0.004;
            const flame = id === 'candle' ? mesh(model, new THREE.SphereGeometry(0.01, 8, 6), amber, 0, 0.093, 0.014) : null;
            if (flame) { flame.visible = false; flame.scale.y = 1.65; }
            house.root.add(model);
            const gear = { item, model, rack, clearance, flame, node: { kind: 'equipment', itemId: id, label: 'Pick up ' + item.label } };
            gearById.set(id, gear);
            moveGear(gear, 'rack');
        });
        camera.far = map.id === 'annex' ? 95 : 60;
        camera.updateProjectionMatrix();
        if (weather === 'Rain' || weather === 'Snow') {
            const random = mulberry32(seedFrom(seed + ':precipitation'));
            const geometry = new THREE.BufferGeometry();
            const coords = new Float32Array(420 * 3);
            for (let i = 0; i < coords.length; i += 3) {
                coords[i] = (random() - 0.5) * 12;
                coords[i + 1] = random() * 5;
                coords[i + 2] = 6.29 + random() * 2.35;
            }
            geometry.setAttribute('position', new THREE.BufferAttribute(coords, 3));
            weatherParticles = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#c4d3dc', size: weather === 'Snow' ? 0.043 : 0.025, opacity: 0.66, transparent: true }));
            scene.add(weatherParticles);
        }
        house.root.add(chair);
        house.colliders.push({ minX: -3.90, maxX: -3.0, minZ: 0.87, maxZ: 1.69 });
        held.clear();
        hallway.visible = false;
        clock = 0;
        const weatherFactor = weather === 'Clear' ? 0.9 : ['Fog', 'Snow'].includes(weather) ? 1.1 : 1;
        contract = createInvestigationContract({ difficulty, huntDuration: map.hunt, weatherFactor,
            random: mulberry32(seedFrom(seed + ':' + map.id + ':contract')), rooms: house.rooms.filter((room) => Boolean(room.door))
            .map((room) => ({ id: room.id, label: room.name })) });
        const deposit = house.rooms.find((room) => room.id === contract.boneRoomId);
        bone.position.set(deposit.center.x, house.elevation(deposit.center.z), deposit.center.z + 0.48);
        bone.visible = true;
        house.interactions.push({ kind: 'bone', id: 'bone', x: bone.position.x, z: bone.position.z, label: 'Recover bone sample' });
        position.set(house.spawn.x, house.spawn.z);
        yaw = house.spawn.yaw;
        pitch = 0;
        hidden = false;
        stamina = 100;
        exhausted = false;
        flashlight = true;
        house.setPower(true);
        relic.position.set(0.85, 0, 5.3);
        relic.visible = true;
        scene.updateMatrixWorld(true);
        publish();
    }

    const roomAtPlayer = () => house.roomAt({ x: position.x, z: position.y });
    const exitAt = () => Math.hypot(position.x - house.exit.x, position.y - house.exit.z) < 1.40;
    const nearRelic = () => relic.visible && position.distanceTo(new THREE.Vector2(relic.position.x, relic.position.z)) < 1.35;
    function context() {
        const room = roomAtPlayer();
        return { roomId: room?.id, lit: house.powered && Boolean(room?.lit), powered: house.powered,
            safe: position.y > 6.28, hidden };
    }

    function input(action, down) {
        if (down) held.add(action);
        else held.delete(action);
    }
    function look(dx, dy) {
        yaw -= dx * 0.0036;
        pitch = clamp(pitch - dy * 0.0031, -0.85, 0.82);
    }
    function visibleBetween(ax, az, bx, bz, colliders, clearance = 0.08) {
        const distance = Math.hypot(bx - ax, bz - az);
        const steps = Math.max(2, Math.ceil(distance / 0.22));
        return !Array.from({ length: steps - 1 }, (_, index) => (index + 1) / steps).some((t) => colliders.some((box) =>
            distanceToBox({ x: ax + (bx - ax) * t, z: az + (bz - az) * t }, box) < clearance));
    }
    function nearest() {
        if (hidden) return hideAt;
        let best = null;
        let scores = Infinity;
        for (const target of house.interactions) {
            const dx = target.x - position.x;
            const dz = target.z - position.y;
            const distance = Math.hypot(dx, dz);
            if (distance > 1.55) continue;
            const facing = distance > 0.1 ? (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance : 1;
            if (facing < -0.27 && distance > 0.55 && target.kind !== 'exit') continue;
            if (distance > 0.55 && target.kind !== 'door' && !visibleBetween(position.x, position.y, target.x, target.z, house.colliders)) continue;
            const rackItem = target.kind === 'equipment' && target.y !== undefined;
            const vertical = rackItem ? Math.abs(Math.atan2(target.y - camera.position.y, distance) - pitch) : 0;
            if (rackItem && (facing < 0.45 || vertical > 0.42)) continue;
            const score = distance + (1 - facing) * 0.58 + vertical;
            if (score < scores) { best = target; scores = score; }
        }
        return best;
    }
    function extract() {
        if (!contract || contract.phase === 'results') return;
        if (!exitAt() || hunting) {
            warning = hunting ? 'The front door is locked during a hunt.' : 'Return to the van to extract.';
        } else contract.finish();
        publish();
    }
    function interact() {
        if (!contract || contract.phase === 'results') return;
        const target = nearest();
        if (!target) return;
        warning = '';
        if (hidden) {
            position.copy(hidingEntry);
            hidden = false;
            hiddenCompromised = false;
            hideAt = null;
        } else if (target.kind === 'exit') {
            terminal = !terminal;
            held.clear();
            document.exitPointerLock?.();
        } else if (target.kind === 'bone') {
            contract.collectBone();
            bone.visible = false;
            house.interactions.splice(house.interactions.indexOf(target), 1);
        } else if (target.kind === 'equipment') {
            takeGear(target.itemId);
        } else if (target === house.frontDoor && target.locked) {
            warning = 'The front door is locked during the hunt.';
        }
        else if (target.kind === 'hide') {
            hidden = true;
            hiddenCompromised = hunting && canSeePlayer && mulberry32(seedFrom(seed + ':hide:' + clock.toFixed(2)))() < 0.5;
            hideAt = target;
            hidingEntry = position.clone();
            position.set(target.target.x, target.target.z);
            yaw = target.target.yaw;
            pitch = 0;
            flashlight = false;
            actionSource = null;
        } else if (target.kind === 'breaker') {
            house.setPower(!house.powered);
            sound.play('knock');
        } else {
            target.act?.();
            sound.play('knock');
            nextPath = 0;
        }
        publish();
    }
    function activateEquipment() {
        if (!contract || contract.phase === 'results' || hidden || !tool) return;
        warning = '';
        const at = context();
        if (gearById.get(tool).item.placed) { dropEquipment(); return; }
        const event = contract.snapshot().event;
        const eventRoom = event && house.rooms.find(({ id }) => id === event.roomId);
        contract.useTool(tool, { ...at, eventVisible: canSeeEvent(event),
            photoDistance: eventRoom ? Math.hypot(eventRoom.center.x - position.x, eventRoom.center.z - position.y) : Infinity });
        if (tool === 'radio') sound.play('static');
        if (tool === 'snapshot') {
            sound.play('snap');
            const latest = contract.snapshot().photos.at(-1);
            if (latest && !photoPreviews.has(latest.id)) photography = latest.id;
        }
        actionSource = { until: clock + 2 };
        equipPulse = 1;
        publish();
    }

    function moveGear(gear, location) {
        gear.location = location;
        const index = house.interactions.indexOf(gear.node);
        gear.model.visible = location !== 'held';
        if (location === 'held') {
            if (index >= 0) house.interactions.splice(index, 1);
            return;
        }
        if (location === 'rack') {
            gear.model.position.copy(gear.rack);
            gear.model.rotation.set(0, Math.PI / 2, 0);
        } else {
            gear.model.position.set(position.x, house.elevation(position.y) + gear.clearance, position.y);
            gear.model.rotation.set(0, yaw + Math.PI, 0);
        }
        Object.assign(gear.node, { x: gear.model.position.x, z: gear.model.position.z, y: location === 'rack' ? gear.rack.y : undefined });
        if (index < 0) house.interactions.push(gear.node);
    }

    function takeGear(id, slot = inventory.indexOf(null)) {
        const gear = gearById.get(id);
        if (!gear || gear.location === 'held') return;
        if (slot < 0) { warning = 'Drop an item to free a slot.'; return; }
        if (gear.location === 'floor' && (gear.item.placed || id === 'camera')) {
            contract.useTool(id, { ...context(), roomId: gear.roomId, inspect: true });
            contract.recoverTool(id);
        }
        if (id === 'camera' && tripod) tripod.visible = false;
        inventory = inventory.map((item, index) => index === slot ? id : item);
        tool = id;
        moveGear(gear, 'held');
    }

    function dropEquipment() {
        if (!contract || !tool || hidden || captured || terminal || contract.phase === 'results') return;
        const gear = gearById.get(tool);
        const at = context();
        warning = '';
        if (exitAt()) moveGear(gear, 'rack');
        else {
            moveGear(gear, 'floor');
            gear.roomId = at.roomId;
            if (gear.item.placed && at.roomId) contract.useTool(tool, at);
            if (tool === 'camera' && !at.safe) {
                plantCamera();
                gear.model.visible = false;
            }
        }
        inventory = inventory.map((id) => id === tool ? null : id);
        tool = null;
        publish();
    }
    function plantCamera() {
        if (!contract || context().safe || captured || hidden || contract.phase === 'results') return;
        if (!tripod) {
            tripod = new THREE.Group();
            rounded(tripod, 0.18, 0.13, 0.12, rubber, 0, 0.75);
            cylinder(tripod, 0.032, 0.045, steel, 0, 0.75, -0.083);
            for (let side = -1; side <= 1; side += 1) {
                const leg = box(tripod, 0.026, 0.67, 0.026, steel, side * 0.072, 0.33, side === 0 ? -0.12 : 0.08);
                leg.rotation.z = side * 0.21;
                leg.rotation.x = side === 0 ? 0.21 : -0.15;
            }
            tripodView.position.set(0, 0.75, -0.1);
            tripod.add(tripodView);
            house.root.add(tripod);
        }
        tripod.position.set(position.x, house.elevation(position.y), position.y);
        tripod.rotation.y = yaw + Math.PI;
        tripod.visible = true;
    }
    function supply(id) {
        if (!contract || contract.phase === 'results') return;
        warning = '';
        if (id === 'incense') contract.useIncense(context());
        else if (id === 'wards' || id === 'ward') contract.placeWard(context());
        else if (id === 'tonic' || id === 'medicine') contract.restoreSanity();
        else if (id === 'relic' && nearRelic()) {
            contract.useRelic(context());
            relic.visible = false;
        }
        publish();
    }
    function publish() {
        if (!contract) return;
        const room = roomAtPlayer();
        const action = nearest();
        const snapshot = contract.snapshot();
        if (snapshot.result && !savedCareer) {
            try { savedCareer = saveReport(window.localStorage, snapshot.result.reward, snapshot.result.correct); } catch { /* Optional storage. */ }
        }
        report = {
            ...snapshot, tool, roomName: room?.name ?? 'Hallway',
            flashlight, hidden,
            stamina: Math.round(stamina), breaker: house.powered, atExit: exitAt(), canExtract: exitAt() && !hunting,
            prompt: hidden ? 'Leave hiding place' : action?.label, atRelic: nearRelic(), warning,
            mapName: map.name, seed, weather, battery: Math.round(battery), career: savedCareer, terminal, voiceMenu,
            signal: terminal ? signal.map((entry) => entry.value) : undefined, cameraOnline: Boolean(tripod?.visible), cctv, inventory,
            rack: [...gearById.values()].filter((gear) => gear.location === 'rack').map((gear) => gear.item.id),
            photos: snapshot.photos.map((photo) => ({ ...photo, preview: photoPreviews.get(photo.id) })),
            map: terminal ? { rooms: house.rooms, bounds: house.bounds, wire: snapshot.placements.find((entry) => entry.id === 'tripwire')?.roomId } : undefined,
            debug: debug ? { type: contract.ghostId, source: contract.ghostRoomId, path: trail.length, frozen, calls: lastDrawCalls } : undefined,
        };
        onChange(report);
    }

    function canSeeEvent(event) {
        const source = event && house.rooms.find((room) => room.id === event.roomId);
        if (hidden || !source) return false;
        const dx = source.center.x - position.x, dz = source.center.z - position.y;
        const distance = Math.hypot(dx, dz);
        if (distance >= 9 || dx * Math.sin(yaw) + dz * Math.cos(yaw) < distance * 0.64) return false;
        camera.updateMatrixWorld();
        sightSample.set(source.center.x, house.elevation(source.center.z) + 1.35, source.center.z).project(camera);
        return Math.abs(sightSample.x) <= 1 && Math.abs(sightSample.y) <= 1 && sightSample.z > -1 && sightSample.z < 1
            && visibleBetween(position.x, position.y, source.center.x, source.center.z, house.colliders);
    }
    function soundAt(kind, x, z) {
        const dx = x - position.x, dz = z - position.y;
        const distance = Math.hypot(dx, dz);
        sound.play(kind, { distance, pan: clamp((-Math.cos(yaw) * dx + Math.sin(yaw) * dz) / Math.max(1, distance), -1, 1),
            blocked: !visibleBetween(position.x, position.y, x, z, house.colliders) });
    }
    function throwClutter(room, event) {
        const random = mulberry32(seedFrom(seed + ':throw:' + event.id));
        const origin = room.center;
        const count = 2 + Math.floor(random() * 4);
        for (let i = 0; i < count; i += 1) {
            if (debris.length >= 32) {
                const old = debris.shift().object;
                old.removeFromParent();
                old.geometry.dispose();
            }
            const object = rounded(house.root, 0.12 + random() * 0.07, 0.034, 0.11, i % 2 ? paper : warm, origin.x, house.elevation(origin.z) + 0.65, origin.z);
            debris.push({ object, velocity: new THREE.Vector3((random() - 0.5) * 3.1, 1 + random() * 1.9, (random() - 0.5) * 3.1) });
        }
    }

    function moveGhost(dt, hunt, current) {
        const room = house.rooms.find((entry) => entry.id === contract.ghostRoomId);
        if (!room) return false;
        if (hunt && !hunting) {
            hunting = true;
            shade.set(room.center.x, room.center.z);
            nextPath = 0;
            trail = [];
            patrolGoal = null;
            patrolIndex = 0;
            lastSeen = null;
            soundAt('hunt', shade.x, shade.y);
        } else if (!hunt) hunting = false;
        if (!hunt) {
            const eventRoom = current.event?.kind === 'apparition' && house.rooms.find((entry) => entry.id === current.event.roomId);
            const appears = Boolean(eventRoom);
            ghost.pose(appears ? 0.82 : 0, 0.2, 0);
            if (appears) {
                ghost.root.position.set(eventRoom.center.x, house.elevation(eventRoom.center.z), eventRoom.center.z);
                ghost.root.rotation.y = Math.atan2(position.x - eventRoom.center.x, position.y - eventRoom.center.z);
                if (observedRoom !== current.event.id && position.distanceTo(new THREE.Vector2(eventRoom.center.x, eventRoom.center.z)) < 4) {
                    observedRoom = current.event.id;
                    soundAt('sighting', eventRoom.center.x, eventRoom.center.z);
                }
            }
            return false;
        }

        const data = house;
        const distance = position.distanceTo(shade);
        const lineOfSight = !hidden && distance < 30 && visibleBetween(shade.x, shade.y, position.x, position.y, data.colliders);
        canSeePlayer = lineOfSight;
        const detected = lineOfSight || hiddenCompromised || !hidden && (distance < 9 && voiceUntil > clock
            || distance < 6 && held.has('sprint') && motion.lengthSq() > 0
            || distance < 7 && equipmentNoise()
            || contract.ghostId === 'lantern-eater' && distance < 7 && flashlight);
        if (detected) lastSeen = hidden && hideAt ? { x: hideAt.x, z: hideAt.z } : { x: position.x, z: position.y };
        for (const door of data.doors) {
            if (Math.hypot(shade.x - door.x, shade.y - door.z) < 1.65) door.ensureOpen();
        }
        house.roomAt({ x: shade.x, z: shade.y })?.door?.ensureOpen();
        if (clock >= nextPath) {
            nextPath = clock + 0.42;
            const patrol = [{ x: 0, z: -3.9 }, ...data.rooms.filter((space) => space.door)
                .flatMap((space) => [{ x: 0, z: space.entrance.z }, space.center]), { x: 0, z: 3.9 }];
            if (!patrolGoal || clock >= patrolGoal.until || Math.hypot(shade.x - patrolGoal.x, shade.y - patrolGoal.z) < 0.35) {
                patrolGoal = { ...patrol[patrolIndex++ % patrol.length], until: clock + 7 };
            }
            if (lastSeen && Math.hypot(lastSeen.x - shade.x, lastSeen.z - shade.y) < 0.35 && !detected) lastSeen = null;
            const goal = lastSeen ?? patrolGoal;
            house.roomAt(goal)?.door?.ensureOpen();
            trail = findInvestigationPath({ x: shade.x, z: shade.y }, goal, data.colliders, data.bounds);
            if (debug) {
                debugPath.geometry.dispose();
                debugPath.geometry = new THREE.BufferGeometry().setFromPoints([{ x: shade.x, z: shade.y }, ...trail]
                    .map(({ x, z }) => new THREE.Vector3(x, house.elevation(z) + 0.08, z)));
            }
        }
        const go = trail[0];
        if (go && current.phase !== 'warning' && current.repelRemaining <= 0) {
            const dx = go.x - shade.x;
            const dz = go.z - shade.y;
            const reach = Math.hypot(dx, dz);
            if (reach < 0.16) trail.shift();
            else {
                const speed = contract.ghostSpeed({ powered: house.powered, visible: lineOfSight,
                    temperature: house.roomAt({ x: shade.x, z: shade.y })?.id === room.id ? contract.temperature : 19 });
                const step = Math.min(reach, speed * dt);
                ghostYaw = Math.atan2(dx, dz);
                const next = resolveCollisions({ x: shade.x + dx * step / reach, z: shade.y + dz * step / reach },
                    0.19, data.colliders, data.bounds);
                shade.set(next.x, next.z);
            }
        }
        ghost.root.position.set(shade.x, house.elevation(shade.y), shade.y);
        ghost.root.rotation.y = ghostYaw;
        ghost.pose(debug || (clock * 5 % 1) < contract.ghostVisibility ? 0.96 : 0, Math.sin(clock * 5) * 0.15, 0.85);
        return hidden && hiddenCompromised && hideAt
            ? Math.hypot(shade.x - hideAt.x, shade.y - hideAt.z) < 0.53
            : !hidden && position.distanceTo(shade) < 0.6;
    }

    function step(dt) {
        clock += dt;
        if (captured) {
            animateCapture(dt);
            return;
        }
        if (!contract) {
            if (selecting) return;
            yaw += (Number(held.has('lookLeft')) - Number(held.has('lookRight'))) * dt * 1.8;
            const forward = Number(held.has('forward')) - Number(held.has('back'));
            const side = Number(held.has('right')) - Number(held.has('left'));
            motion.set(Math.sin(yaw) * forward - Math.cos(yaw) * side, Math.cos(yaw) * forward + Math.sin(yaw) * side);
            motion.normalize().multiplyScalar(1.65 * dt);
            position.set(clamp(position.x + motion.x, -0.64, 0.64), Math.min(0.31, position.y + motion.y));
            camera.position.set(position.x, 1.58 + (motion.lengthSq() ? Math.sin(clock * 10) * 0.026 : 0), position.y);
            camera.rotation.set(pitch, yaw + Math.PI, 0);
            tools.visible = false;
            relic.visible = false;
            lamp.intensity = 0;
            beacon.intensity = 0.2;
            corridorLights.forEach((light, index) => { light.intensity = 4.6 + 0.8 * Math.sin(clock * 14 + index * 2); });
            if (position.y < -8.18) {
                selecting = true;
                held.clear();
                document.exitPointerLock?.();
                onChange({ phase: 'select' });
            }
            return;
        }
        if (frozen || terminal || voiceMenu) return;
        const current = contract.snapshot();
        const candle = gearById.get('candle');
        if (candle?.flame) candle.flame.visible = candle.location === 'floor' && current.placements.some(({ id }) => id === 'candle');
        const hunt = current.phase === 'hunt' || current.phase === 'warning';
        if (hunt && !house.frontDoor.locked && Math.abs(position.x) < 0.69 && Math.abs(position.y - house.frontDoor.z) < 0.28) {
            position.y = house.frontDoor.z - 0.32;
        }
        house.lockEntrance(hunt);
        if (weatherParticles) {
            const geometry = weatherParticles.geometry.attributes.position;
            for (let i = 1; i < geometry.array.length; i += 3) {
                geometry.array[i] -= dt * (weather === 'Rain' ? 9 : 1.2);
                if (geometry.array[i] < 0) geometry.array[i] += 5;
            }
            geometry.needsUpdate = true;
        }
        const walking = current.phase !== 'results';
        if (walking && !hidden) {
            yaw += (Number(held.has('lookLeft')) - Number(held.has('lookRight'))) * dt * 1.8;
            const distance = Number(held.has('forward')) - Number(held.has('back'));
            const side = Number(held.has('right')) - Number(held.has('left'));
            motion.set(Math.sin(yaw) * distance - Math.cos(yaw) * side, Math.cos(yaw) * distance + Math.sin(yaw) * side);
            const crouched = held.has('crouch');
            const sprint = motion.lengthSq() > 0 && held.has('sprint') && !exhausted && !crouched;
            resting = sprint ? 0 : resting + dt;
            stamina = clamp(stamina + dt * (sprint ? -100 / 3 : resting > 2 ? 30 : 0), 0, 100);
            if (stamina === 0) exhausted = true;
            if (stamina > 38) exhausted = false;
            motion.normalize().multiplyScalar((sprint ? 3 : crouched ? 0.9 : 1.6) * dt);
            const next = resolveCollisions({ x: position.x + motion.x, z: position.y + motion.y },
                0.22, house.colliders, house.bounds);
            position.set(next.x, next.z);

        }
        debugPath.visible = debug && hunt;
        const contact = walking && moveGhost(dt, hunt, current);
        const detection = hunt && !hidden && (flashlight || equipmentNoise());
        const at = context();
        const eventVisible = canSeeEvent(current.event);
        logicTime += dt;
        while (walking && logicTime >= 0.05) {
            contract.tick(0.05, { ...at, detected: Boolean(detection), visible: hunt && canSeePlayer, contact, eventVisible });
            logicTime -= 0.05;
        }
        if (walking && Math.floor(clock) !== Math.floor(clock - dt)) {
            signal.push({ value: current.activity });
            if (signal.length > 300) signal.shift();
        }
        if (walking && !hidden && motion.lengthSq() && Math.floor(clock * 2.7) !== Math.floor((clock - dt) * 2.7)) sound.play('step');
        if (walking && current.sanity < 35 && Math.floor(clock * 1.2) !== Math.floor((clock - dt) * 1.2)) sound.play('heartbeat');
        if (current.event && lastEvent !== current.event.id) {
            lastEvent = current.event.id;
            const source = house.rooms.find((room) => room.id === current.event.roomId);
            const near = source && Math.hypot(source.center.x - position.x, source.center.z - position.y) < 8;
            if (current.event.trait === 'gloam' && lastEvent % 3 === 0) house.setPower(false);
            if (near && ['weeper', 'echo', 'rattler'].includes(current.event.trait)) {
                soundAt(current.event.trait === 'weeper' ? 'whisper' : 'knock', source.center.x, source.center.z);
            }
            if (source && lastEvent % 2 === 0 && current.event.kind === 'disturbance') source.door?.act();
            if (source && current.event.trait === 'rattler') throwClutter(source, current.event);
            if (source && current.event.trait === 'drifter' && current.event.kind === 'disturbance') {
                const destination = house.rooms.find((room) => {
                    const distance = Math.hypot(room.center.x - source.center.x, room.center.z - source.center.z);
                    return distance >= 3 && distance <= 6;
                });
                if (destination) soundAt('knock', destination.center.x, destination.center.z);
            }
        }
        for (const { object, velocity } of debris) {
            if (!velocity.lengthSq()) continue;
            velocity.y -= dt * 9.81;
            const next = resolveCollisions({ x: object.position.x + velocity.x * dt, z: object.position.z + velocity.z * dt }, 0.08, house.colliders, house.bounds);
            object.position.set(next.x, object.position.y + velocity.y * dt, next.z);
            object.rotation.x += dt * 4;
            object.rotation.z += dt * 3;
            const ground = house.elevation(next.z) + 0.025;
            if (object.position.y <= ground) {
                object.position.y = ground;
                velocity.set(0, 0, 0);
                soundAt('step', next.x, next.z);
            }
        }

        if (previousPhase !== contract.phase) {
            previousPhase = contract.phase;
            if (contract.phase === 'results' && contact && player) {
                playerParent = player.object.parent;
                playerTransform = { position: player.object.position.clone(), rotation: player.object.rotation.clone() };
                scene.add(player.object);
                player.object.position.set(position.x, house.elevation(position.y), position.y);
                player.object.rotation.set(0, ghostYaw + Math.PI, 0);
                captured = { age: 0 };
                tools.visible = false;
                document.exitPointerLock?.();
                onChange({ phase: 'capture' });
                return;
            }
        }
        house.update(dt);
        relic.visible && (relic.children[1].rotation.y += dt * 1.1);
        const source = house.rooms.find((entry) => entry.id === contract.ghostRoomId);
        const cameraRoom = tripod?.visible ? gearById.get('camera').roomId : roomAtPlayer()?.id;
        orbs.visible = walking && (tool === 'camera' || tripod?.visible) && contract.lensHasMotes(cameraRoom);
        const room = roomAtPlayer();
        breath.visible = walking && !hidden && room?.id === source?.id && current.temperature < 0;
        if (breath.visible) {
            const pulse = (clock % 2.7) / 2.7;
            breathMaterial.opacity = Math.sin(Math.PI * pulse) * 0.13;
            breath.children.forEach((particle, index) => {
                particle.position.set(Math.sin(index * 2) * pulse * 0.055, -0.13 + pulse * 0.09, -0.26 - pulse * (0.5 + index * 0.05));
                particle.scale.setScalar(0.3 + pulse * (1.1 + index * 0.11));
            });
        }
        if (orbs.visible && source) {
            orbs.position.set(source.center.x, house.elevation(source.center.z), source.center.z);
            orbs.children.forEach((orb, i) => orb.position.set(Math.sin(clock + i * 2) * 1.15, 0.7 + i * 0.17, Math.cos(clock * 0.73 + i) * 0.8));
        }
        ash.visible = false;
        if (walking && !hidden && source && tool === 'uv' && current.evidence.includes('trace')) {
            const dx = source.entrance.x - position.x, dz = source.entrance.z - position.y - 0.67;
            const distance = Math.hypot(dx, dz);
            ash.visible = distance < 4 && dx * Math.sin(yaw) + dz * Math.cos(yaw) > distance * 0.87
                && visibleBetween(position.x, position.y, position.x + dx * 0.9, position.y + dz * 0.9, house.colliders);
            ash.position.set(source.entrance.x - Math.sign(source.entrance.x) * 0.081, house.elevation(source.entrance.z) + 1.26, source.entrance.z - 0.67);
        }
        if (room?.id !== source?.id && orbs.visible && !tripod?.visible) orbs.visible = false;
        const bob = motion.lengthSq() > 0 && walking && !hidden ? Math.sin(clock * 10) * 0.035 : 0;
        camera.position.set(position.x, house.elevation(position.y) + (hidden || held.has('crouch') ? 1.05 : 1.58) + bob, position.y);
        camera.rotation.set(pitch, yaw + Math.PI, 0);
        const flicker = !hunting || Math.sin(clock * 23) + Math.cos(clock * 13) > -0.45;
        if (flashlight && contract.ghostId === 'lantern-eater' && (hunt ? position.distanceTo(shade) < 5 : at.roomId === contract.ghostRoomId)) {
            battery = Math.max(0, battery - dt * 6);
        }
        lamp.intensity = flashlight && !hidden && flicker && battery > 0 ? 49 * Math.min(1, battery / 20) : 0;
        lamp.castShadow = lamp.intensity > 0;
        house.setShadowRange(position.x, position.y);
        beacon.intensity = hidden ? 0.15 : 1.5;
        equipPulse = Math.max(0, equipPulse - 3.5 * dt);
        tools.position.y = -0.22 + bob + equipPulse * 0.025;
        tools.visible = walking && !hidden;
        for (const handheldModel of handheld) handheldModel.visible = handheldModel.name === tool;
        display.color.set(hunting && !flicker ? '#303333' : '#81f4c8');
        const meterLevel = Number(current.reading.match(/Static meter: ([1-5])/)?.[1] ?? 1);
        meterNeedle.rotation.y = THREE.MathUtils.lerp(meterNeedle.rotation.y, (3 - meterLevel) * 0.43, 1 - Math.exp(-12 * dt));
        if (clock >= lastReport) {
            lastReport = clock + 0.11;
            publish();
        }
    }
    const shotTarget = new THREE.Vector3();
    function animateCapture(dt) {
        captured.age += dt;
        const age = captured.age;
        const previous = age - dt;
        const lift = THREE.MathUtils.smoothstep(age, 0.12, 0.86);
        const snap = THREE.MathUtils.smoothstep(age, 1.07, 1.20);
        const fall = THREE.MathUtils.smoothstep(age, 1.32, 2);
        const body = player.object;
        const ground = house.elevation(position.y);
        body.position.y = ground + 0.48 * lift * (1 - fall);
        body.rotation.x = -0.12 * lift + 1.55 * fall;
        player.update(dt, 0);
        player.braceForImpact?.(lift * (1 - fall));
        player.twistNeck?.(snap);
        if (fall > 0) {
            player.settleOnFloor?.(fall);
            body.position.y += ground * fall;
        }
        ghost.pose(1, 0.08, 0.58 + 0.55 * lift * (1 - fall));
        const angle = ghostYaw + 1.38 - age * 0.24;
        const angleOffset = [0, -0.85, 0.85, Math.PI].find((offset) => visibleBetween(position.x, position.y,
            position.x + Math.sin(angle + offset) * 1.75, position.y + Math.cos(angle + offset) * 1.75,
            house.colliders, 0.11)) ?? 0;
        const shotAngle = angle + angleOffset;
        camera.position.set(clamp(position.x + Math.sin(shotAngle) * 1.75, house.bounds.minX + 0.35, house.bounds.maxX - 0.35), ground + 1.48,
            clamp(position.y + Math.cos(shotAngle) * 1.75, house.bounds.minZ + 0.35, house.bounds.maxZ - 0.35));
        shotTarget.set(position.x, ground + 1.32 - 0.65 * fall, position.y);
        camera.lookAt(shotTarget);
        beacon.intensity = 5;
        lamp.intensity = 26;
        if (previous < 1.14 && age >= 1.14) sound.play('snap');
        if (age >= 12 && !captured.reported) {
            captured.reported = true;
            publish();
        }
    }
    function selectTool(id) {
        if (inventory.includes(id)) {
            tool = id;
            publish();
        }
    }
    function toggleFlashlight() {
        if (hidden) return;
        flashlight = !flashlight;
        publish();
    }
    function cycle(direction) {
        const index = inventory.indexOf(tool);
        selectTool(inventory[(index + direction + inventory.length) % inventory.length]);
    }
    function closeMenus() {
        terminal = false;
        voiceMenu = false;
        publish();
    }
    function speak(phrase) {
        if (!voiceMenu) return;
        voiceUntil = clock + 2;
        sound.play('whisper');
        if (tool === 'radio') contract.useTool('radio', { ...context(), phrase });
        closeMenus();
    }
    function key(event, down) {
        if (event.target?.closest?.('input, select, textarea, button') && event.code !== 'Escape') return false;
        if (KEYS[event.code] && !selecting && !terminal && !voiceMenu) { input(KEYS[event.code], down); return true; }
        if (event.code === 'Escape' && down && (terminal || voiceMenu)) { closeMenus(); return true; }
        if (terminal) return false;
        if (down && !contract && event.code === 'Escape') { onLeave(); return true; }
        if (!down || event.repeat || !contract) return false;
        if (event.code === 'KeyE') interact();
        else if (event.code === 'KeyG') dropEquipment();
        else if (event.code === 'KeyQ') activateEquipment();
        else if (event.code === 'KeyF') toggleFlashlight();
        else if (event.code === 'KeyX') extract();
        else if (event.code === 'KeyV') { voiceMenu = !voiceMenu; held.clear(); document.exitPointerLock?.(); publish(); }
        else if (event.code === 'F1' && import.meta.env.DEV) { debug = !debug; document.exitPointerLock?.(); publish(); }
        else if (event.code === 'KeyJ') { document.exitPointerLock?.(); return false; }
        else if (/^Digit[1-3]$/.test(event.code)) selectTool(inventory[Number(event.code.slice(-1)) - 1]);
        else return false;
        return true;
    }
    let dragging = null;
    function pointer(event) {
        if (selecting && !contract || terminal || voiceMenu || captured) return;
        if (event.type === 'pointerdown') {
            const door = contract && document.pointerLockElement && nearest();
            if (door?.kind === 'door') {
                dragging = { id: event.pointerId, door };
                return;
            }
            if (event.pointerType === 'mouse' && event.currentTarget?.requestPointerLock && !document.pointerLockElement) {
                try { event.currentTarget.requestPointerLock()?.catch(() => {}); } catch { /* Drag look remains available. */ }
            }
            dragging = { id: event.pointerId, x: event.clientX, y: event.clientY };
        } else if (event.type === 'pointermove' && dragging?.door) {
            dragging.door.drag(Math.abs(event.movementX) > 0 ? event.movementX * 0.006 : -event.movementY * 0.005);
            nextPath = 0;
        } else if (event.type === 'pointermove' && document.pointerLockElement) look(event.movementX, event.movementY);
        else if (event.type === 'pointermove' && dragging?.id === event.pointerId) {
            look(event.clientX - dragging.x, event.clientY - dragging.y);
            dragging.x = event.clientX;
            dragging.y = event.clientY;
        } else if (event.type === 'pointerup' || event.type === 'pointercancel') dragging = null;
    }
    return {
        start, cycle, speak, closeMenus, drop: dropEquipment, use: activateEquipment, interact, extract, input, look, key, pointer, selectTool, flashlight: toggleFlashlight, supply,
        debugAction(action) {
            if (!debug) return;
            if (action === 'hunt') contract.forceHunt();
            else if (action === 'freeze') frozen = !frozen;
            else if (action === 'nerve') contract.setNerve(25);
            else if (action === 'entity') contract.cycleType();
            publish();
        },
        assignSlot(slot, id) {
            if (!terminal || !Number.isInteger(slot) || slot < 0 || slot > 2) return;
            if (id && gearById.get(id)?.location !== 'rack') return;
            const previous = inventory[slot];
            if (previous) moveGear(gearById.get(previous), 'rack');
            inventory = inventory.map((item, index) => index === slot ? null : item);
            if (tool === previous) tool = null;
            if (id) takeGear(id, slot);
            publish();
        },
        selectGhost(id) { contract?.setGuess(id); publish(); },
        restart() { if (report?.result) onRestart?.(report.result); },
        leave() { onLeave(report?.result); },
        clearInput() { held.clear(); motion.set(0, 0); dragging = null; },
        step,
        render(renderer, aspect) {
            if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
            if (contract && !captured && renderer.setRenderTarget && (tool === 'camera' || terminal && tripod?.visible)) {
                const source = terminal && tripod ? tripodView : camera;
                source.getWorldPosition(lensCamera.position);
                source.getWorldQuaternion(lensCamera.quaternion);
                nightGlow.position.copy(lensCamera.position);
                const shown = tools.visible;
                tools.visible = false;
                const previous = renderer.getRenderTarget();
                renderer.setRenderTarget(lensTarget);
                renderer.render(scene, lensCamera);
                if (terminal && tripod?.visible && performance.now() >= nextFeed && renderer.readRenderTargetPixels) {
                    nextFeed = performance.now() + 330;
                    monitorCanvas ??= Object.assign(document.createElement('canvas'), { width: lensTarget.width, height: lensTarget.height });
                    monitorPixels ??= new Uint8Array(lensTarget.width * lensTarget.height * 4);
                    renderer.readRenderTargetPixels(lensTarget, 0, 0, lensTarget.width, lensTarget.height, monitorPixels);
                    const monitor = monitorCanvas.getContext('2d');
                    if (monitor) {
                        const frame = monitor.createImageData(lensTarget.width, lensTarget.height);
                        const stride = lensTarget.width * 4;
                        for (let y = 0; y < lensTarget.height; y += 1) {
                            for (let x = 0; x < stride; x += 4) {
                                const from = (lensTarget.height - 1 - y) * stride + x;
                                const to = y * stride + x;
                                const green = Math.round(Math.sqrt(monitorPixels[from + 1] / 255) * 230);
                                frame.data.set([green * 0.18, green, green * 0.34, 255], to);
                            }
                        }
                        monitor.putImageData(frame, 0, 0);
                        cctv = monitorCanvas.toDataURL();
                        publish();
                    }
                }
                renderer.setRenderTarget(previous);
                tools.visible = shown;
            }
            if (renderer.isWebGLRenderer) {
                post ??= createFrequencyPost();
                lastDrawCalls = post.render(renderer, scene, camera, clock, report?.sanity ?? 100, hunting);
            } else {
                renderer.render(scene, camera);
                lastDrawCalls = renderer.info?.render.calls ?? 0;
            }
            if (photography && renderer.domElement) {
                const photo = Object.assign(document.createElement('canvas'), { width: 240, height: 135 });
                const context = photo.getContext('2d');
                if (context) {
                    context.drawImage(renderer.domElement, 0, 0, photo.width, photo.height);
                    photoPreviews.set(photography, photo.toDataURL('image/jpeg', 0.72));
                }
                photography = false;
            }
        },
        dispose() {
            document.exitPointerLock?.();
            if (playerParent) {
                playerParent.add(player.object);
                player.object.position.copy(playerTransform.position);
                player.object.rotation.copy(playerTransform.rotation);
                player.update(0, 0);
            }
            lensTarget.dispose();
            post?.dispose();
            disposeObject(scene);
        },
    };
}
