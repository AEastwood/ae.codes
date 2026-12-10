import * as THREE from 'three';
import { disposeObject } from './toon';

import { CIRCUITS, RACE_INTRO_SECONDS, RACE_LAPS, inTrackZone, raceWidthAt, scaledCircuitPoints } from './chairCircuits';
import { BOOST_SPEED, createChairHandling, createDriftCharge, driftBoost, RACE_SPEED, SLOWED_SPEED } from './chairHandling';
import { attachRaceModels } from './chairRaceModels';
import { buildRaceScenery } from './chairRaceScenery';
import { mulberry32, seedFrom } from './hollowFrequency';
import { CASTER_SETS, CHAIR_BUILDS, CHAIR_CLASSES, RACE_STEP, SKIDLINE_GRID, createCheckpoints, rollOfficeItem } from './skidlineRules';
import { createChairRaceSound } from './chairRaceSound';
import { batchChairParts } from './chairRaceBatch';

const RIVALS = [
    ['You', '#54f6d6'], ['The Ghost', '#bda6ff'], ['Specimen 07', '#d4f56e'],
];
const ITEMS = ['Turbo', 'Paper spill', 'Stapler'];
const SIDES = [-1, 1];
const SAMPLE_COUNT = 768;
const gapAngle = (angle) => THREE.MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI;

function ribbon(curve, length, inner, outer, height, material, alternate, surfaceAt) {
    const positions = [];
    const colours = [];
    const point = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const edge = (index, offset) => {
        const u = index / SAMPLE_COUNT;
        curve.getPointAt(u, point);
        curve.getTangentAt(u, tangent);
        const yaw = Math.atan2(tangent.x, tangent.z);
        const lane = offset(u);
        return [point.x + Math.cos(yaw) * lane, height + point.y, point.z - Math.sin(yaw) * lane];
    };
    for (let i = 0; i < SAMPLE_COUNT; i += 1) {
        const a = edge(i, inner);
        const b = edge(i + 1, inner);
        const c = edge(i + 1, outer);
        const d = edge(i, outer);
        positions.push(...a, ...b, ...c, ...a, ...c, ...d);
        const colour = surfaceAt?.(i / SAMPLE_COUNT) ?? (alternate && Math.floor(i * length / SAMPLE_COUNT / 2.5) % 2 ? alternate : material);
        for (let vertex = 0; vertex < 6; vertex += 1) colours.push(colour.r, colour.g, colour.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

export function createChairRace(circuitIndex, models, options) {
    const circuit = CIRCUITS[circuitIndex];
    const mode = options?.mode ?? 'race';
    const timed = mode === 'trial';
    const league = CHAIR_CLASSES.find(({ id }) => id === options?.league) ?? CHAIR_CLASSES[1];
    const chairBuild = CHAIR_BUILDS.find(({ id }) => id === options?.chair) ?? CHAIR_BUILDS[0];
    const casters = CASTER_SETS.find(({ id }) => id === options?.casters) ?? CASTER_SETS[0];
    const random = mulberry32(seedFrom(String(options?.seed || 'skidline') + ':' + circuitIndex));
    const sound = options ? createChairRaceSound() : null;
    const curve = new THREE.CatmullRomCurve3(scaledCircuitPoints(circuit).map((point) => new THREE.Vector3(...point)), true);
    curve.arcLengthDivisions = 2048;
    const length = curve.getLength();
    const widthAt = (distance) => raceWidthAt(circuit, distance / length);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(circuit.fog);
    scene.fog = new THREE.FogExp2(circuit.fog, 0.0095);
    const camera = new THREE.PerspectiveCamera(58, 1, 0.12, 520);
    scene.add(new THREE.HemisphereLight('#e1edff', '#76638e', 2.35));
    const key = new THREE.DirectionalLight('#ffe8c9', 2.1);
    key.position.set(-12, 24, 10);
    scene.add(key);

    const matte = (color) => new THREE.MeshLambertMaterial({ color });
    const bright = (color) => new THREE.MeshBasicMaterial({ color });
    const asphalt = new THREE.Color('#373b47');
    const edgeAt = (side, offset = 0) => (u) => side * (raceWidthAt(circuit, u) + offset);
    const iceColor = new THREE.Color('#799baa');
    const rubbleColor = new THREE.Color('#776354');
    scene.add(ribbon(curve, length, edgeAt(-1), edgeAt(1), 0, asphalt, new THREE.Color('#3b404e'), (progress) =>
        inTrackZone(circuit, 'ice', progress) ? iceColor : inTrackZone(circuit, 'rough', progress) ? rubbleColor : null));
    for (const side of SIDES) {
        scene.add(ribbon(curve, length, edgeAt(side, -0.36), edgeAt(side), 0.018,
            new THREE.Color(circuit.trim), new THREE.Color('#edf2ff')));
        scene.add(ribbon(curve, length, edgeAt(side), edgeAt(side, 2.4), -0.04,
            new THREE.Color(circuit.terrain).multiplyScalar(2.6), new THREE.Color(circuit.terrain).multiplyScalar(2)));
        scene.add(ribbon(curve, length, edgeAt(side, 1.24), edgeAt(side, 1.36), 0.045,
            new THREE.Color(circuit.light), new THREE.Color(circuit.terrain).multiplyScalar(4)));
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(690, 690), matte(circuit.terrain));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = Math.min(...curve.getSpacedPoints(128).map((point) => point.y)) - 0.17;
    scene.add(floor);

    const cube = new THREE.BoxGeometry(1, 1, 1);
    const contact = new THREE.CircleGeometry(0.59, 20);
    const anchor = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const trackPose = (distance, lane, object) => {
        const u = THREE.MathUtils.euclideanModulo(distance, length) / length;
        curve.getPointAt(u, anchor);
        curve.getTangentAt(u, tangent);
        const yaw = Math.atan2(tangent.x, tangent.z);
        object.position.set(anchor.x + Math.cos(yaw) * lane, anchor.y, anchor.z - Math.sin(yaw) * lane);
        object.rotation.y = yaw;
        return yaw;
    };
    function part(parent, geometry, material, x, y, z, w, h, d) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.scale.set(w, h, d);
        parent.add(mesh);
        return mesh;
    }

    const dark = matte('#202434');
    const steel = matte('#62718c');
    const glow = bright(circuit.light);
    const checker = [bright('#e9f1ff'), bright('#11172a')];
    const gate = new THREE.Group();
    trackPose(0, 0, gate);
    scene.add(gate);
    for (const side of SIDES) {
        part(gate, cube, steel, side * (circuit.width + 0.4), 2.25, 0, 0.5, 4.5, 0.65);
        part(gate, cube, glow, side * (circuit.width + 0.4), 2.25, 0.35, 0.12, 3.8, 0.08);
    }
    part(gate, cube, dark, 0, 4.5, 0, circuit.width * 2 + 1.5, 1.05, 0.65);
    for (let i = 0; i < 14; i += 1) {
        const x = ((i + 0.5) / 7 - 1) * circuit.width;
        part(gate, cube, checker[i % 2], x, 0.018, 0.16, circuit.width / 7, 0.025, 0.32);
        part(gate, cube, checker[(i + 1) % 2], x, 0.018, -0.16, circuit.width / 7, 0.025, 0.32);
        part(gate, cube, checker[i % 2], x, 4.55, -0.34, circuit.width / 7, 0.58, 0.045);
    }

    const releaseScenery = buildRaceScenery(scene, circuit, circuit.theme ?? circuitIndex % 3, curve, length, trackPose, floor.position.y, models?.room);

    const gliderShape = new THREE.Shape([
        new THREE.Vector2(-1.5, -0.21), new THREE.Vector2(-0.95, 0.57), new THREE.Vector2(0, 0.22),
        new THREE.Vector2(0.95, 0.57), new THREE.Vector2(1.5, -0.21), new THREE.Vector2(0, -0.46),
    ]);
    const gliderGeometry = new THREE.ExtrudeGeometry(gliderShape, { depth: 0.06, bevelEnabled: false });
    const helmet = new THREE.SphereGeometry(1, 12, 8);
    const sparkColors = ['#ffdf79', '#53f2ff', '#fb81ff'].map((color) => bright(color));
    const driver = Number.isInteger(options?.driver) && SKIDLINE_GRID[options.driver] ? options.driver : 0;
    const roster = options ? [driver, ...SKIDLINE_GRID.keys()].filter((entry, index) => index === 0 || entry !== driver) : [0, 1, 2];
    if (timed) roster.length = 1;
    const racers = roster.map((character, index) => {
        const [label, colour] = (options ? SKIDLINE_GRID : RIVALS)[character];
        const name = index === 0 ? 'You' : character === 0 ? 'Room Host' : label;
        const customChair = index === 0 && (chairBuild.id !== 'task' || casters.id !== 'stock');
        const model = new THREE.Group();
        model.name = name;
        const shadow = part(model, contact, new THREE.MeshBasicMaterial({ color: '#0b0c14', transparent: true, opacity: 0.43 }),
            0, 0.027, 0, 0.94, 1.02, 1);
        shadow.rotation.x = -Math.PI / 2;
        part(model, cube, bright(colour), 0, 0.15, -0.29, 0.34, 0.034, 0.048);
        const trail = part(model, cube, bright(colour), 0, 0.14, -0.67, 0.34, 0.06, 0.55);
        trail.visible = false;
        const sparks = index === 0 ? SIDES.map((side) => part(model, helmet, sparkColors[0], side * 0.27, 0.13, -0.26, 0.07, 0.028, 0.18)) : [];
        sparks.forEach((spark) => { spark.visible = false; });
        const glider = new THREE.Group();
        glider.position.y = 1.77;
        part(glider, cube, steel, 0, -0.29, -0.12, 0.095, 0.64, 0.095);
        part(glider, gliderGeometry, matte(colour), 0, 0.02, -0.14, 1, 1, 1).rotation.x = -Math.PI / 2;
        part(glider, cube, bright(colour), 0, 0.07, 0.13, 1.72, 0.037, 0.07);
        glider.visible = false;
        model.add(glider);
        if (!models || character >= 3 || customChair) {
            const firstPart = model.children.length;
            const stool = index === 0 && chairBuild.id === 'stool';
            const executive = index === 0 && chairBuild.id === 'executive';
            const upholstery = matte(executive ? '#554235' : index % 2 ? '#303441' : '#3e414d');
            const jacket = matte(colour);
            const skin = matte(['#b58362', '#d0a889', '#82654f', '#c79b7a'][index % 4]);
            part(model, cube, upholstery, 0, 0.46, 0.01, 0.65, 0.16, 0.62);
            if (!stool) part(model, cube, upholstery, 0, executive ? 0.94 : 0.83, -0.28, executive ? 0.72 : 0.63, executive ? 0.92 : 0.72, 0.12);
            part(model, cube, steel, 0, 0.23, 0, 0.12, 0.43, 0.12);
            for (let caster = 0; caster < 5; caster += 1) {
                const yaw = caster * Math.PI * 2 / 5;
                const outrigger = part(model, cube, dark, Math.sin(yaw) * 0.16, 0.079, Math.cos(yaw) * 0.16, 0.06, 0.06, 0.37);
                outrigger.rotation.y = yaw;
                part(model, helmet, index === 0 && casters.id === 'roller' ? steel : dark, Math.sin(yaw) * 0.34, 0.065, Math.cos(yaw) * 0.34, 0.073, 0.07, 0.047);
            }
            if (!models || character >= 3) {
                part(model, helmet, jacket, 0, 0.88, 0.05, 0.22 + character % 3 * 0.022, 0.32, 0.15);
                part(model, helmet, skin, 0, 1.27 + character % 3 * 0.06, 0.07, 0.14, 0.17, 0.13);
                if (character % 2) part(model, helmet, jacket, 0, 1.40 + character % 3 * 0.06, 0.07, 0.17, 0.08, 0.15);
                for (const side of SIDES) {
                    part(model, cube, dark, side * 0.14, 0.53, 0.24, 0.15, 0.14, 0.37);
                    part(model, cube, jacket, side * 0.24, 0.77, 0.17, 0.10, 0.12, 0.33);
                    part(model, cube, dark, side * 0.15, 0.27, 0.40, 0.13, 0.39, 0.14);
                }
            }
            batchChairParts(model, model.children.slice(firstPart));
        }
        scene.add(model);
        return { name, character, customChair, colour, model, trail, glider, sparks, distance: options ? -3.2 - Math.floor((index ? index - 1 : 7) / 2) * 3.3 : index ? -3.2 : -8,
            lane: index === 0 ? 0 : index % 2 ? 1.7 : -1.7, speed: 0, boost: 0, slow: 0,
            item: null, useAt: 0, drift: 0, lean: 0, laneTarget: 0, reconsiderAt: 0,
            slipstream: 0, draftReadyAt: 0, finish: null, airTime: null, shield: 0, ram: 0, static: 0,
            tether: null, tetherTime: 0, spin: 0, cells: timed ? 3 : 0, scrap: 0 };
    });
    const releaseModels = models ? attachRaceModels(racers, models) : null;
    const player = racers[0];
    const transforms = [...racers.map(({ model }) => model), camera].map((object) => ({
        object, previous: new THREE.Vector3(), orientation: new THREE.Quaternion(),
        current: new THREE.Vector3(), currentOrientation: new THREE.Quaternion(),
    }));
    let interpolating = false;
    const handling = createChairHandling(curve, length, widthAt, player.distance, player.lane,
        { pace: league.pace * chairBuild.pace * casters.pace, grip: chairBuild.grip * casters.grip, launch: chairBuild.launch });
    const checkpoints = createCheckpoints(length);
    const overview = curve.getSpacedPoints(96).map(({ x, z }) => [x, z]);
    const playerDrift = createDriftCharge();
    const tokens = [];
    const strips = [];
    const scrapTokens = [];
    const staticCourse = [];
    const rampLength = 8;
    const rampHeight = 0.88;
    const ramps = circuit.ramps.map((fraction, index) => ({
        lip: fraction * length,
        width: raceWidthAt(circuit, fraction) * (index % 2 ? 0.59 : 0.68),
        lane: index % 2 ? -1.8 : 0.75,
    }));
    const rampMaterial = matte('#324f60');
    const rampMarker = bright('#fadb71');
    const rampPose = new THREE.Object3D();
    for (const { lip, width: rampWidth, lane: rampLane } of ramps) {
        const surface = [];
        for (let row = 0; row < 12; row += 1) {
            const vertices = [];
            for (const [progress, lane] of [[row / 12, -rampWidth], [(row + 1) / 12, -rampWidth],
                [(row + 1) / 12, rampWidth], [row / 12, rampWidth]]) {
                trackPose(lip - rampLength + progress * rampLength, lane + rampLane, rampPose);
                vertices.push([rampPose.position.x, rampPose.position.y + 0.03 + rampHeight * progress, rampPose.position.z]);
            }
            surface.push(...vertices[0], ...vertices[1], ...vertices[2], ...vertices[0], ...vertices[2], ...vertices[3]);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(surface, 3));
        geometry.computeVertexNormals();
        scene.add(new THREE.Mesh(geometry, rampMaterial));
        for (const [progress, width, depth] of [[0.1, rampWidth * 1.9, 0.07], [0.92, rampWidth * 1.88, 0.12]]) {
            const stripe = part(scene, cube, rampMarker, 0, 0, 0, width, 0.04, depth);
            staticCourse.push(stripe);
            trackPose(lip - rampLength * (1 - progress), rampLane, stripe);
            stripe.position.y += rampHeight * progress + 0.06;
        }
        for (const progress of [0.3, 0.55, 0.78]) {
            const arrow = new THREE.Group();
            trackPose(lip - rampLength * (1 - progress), rampLane, arrow);
            arrow.position.y += rampHeight * progress + 0.075;
            scene.add(arrow);
            for (const side of SIDES) {
                const bar = part(arrow, cube, rampMarker, side * 0.37, 0, 0, 0.17, 0.045, 0.95);
                bar.rotation.y = -side * 0.83;
                staticCourse.push(bar);
            }
        }
    }
    const locations = [0.048, 0.147, 0.245, 0.34, 0.44, 0.54, 0.64, 0.735, 0.83, 0.94];
    const tokenMaterial = bright('#fdabff');
    const tokenPaper = matte('#986c59');
    const tokenTape = bright('#ffe1aa');
    for (const [row, fraction] of locations.entries()) {
        for (const lane of [-3.5, 0, 3.5]) {
            const mesh = new THREE.Group();
            part(mesh, cube, tokenPaper, 0, 0, 0, 0.64, 0.53, 0.56);
            part(mesh, cube, tokenTape, 0, 0.272, 0, 0.17, 0.014, 0.56);
            for (const facing of SIDES) {
                part(mesh, cube, tokenMaterial, 0, 0, facing * 0.284, 0.38, 0.055, 0.016);
                part(mesh, cube, tokenMaterial, 0, 0, facing * 0.284, 0.055, 0.27, 0.016);
            }
            const distance = fraction * length;
            trackPose(distance, lane, mesh);
            batchChairParts(mesh, mesh.children.slice());
            scene.add(mesh);
            tokens.push({ mesh, height: mesh.position.y, distance, lane, reset: 0 });
        }
        const pad = new THREE.Group();
        pad.name = 'Boost pad';
        const lane = row % 2 ? -3.3 : 3.3;
        const distance = (fraction + 0.055) * length;
        trackPose(distance, lane, pad);
        scene.add(pad);
        const base = part(pad, cube, dark, 0, 0.026, 0, 2.5, 0.035, 4.3);
        staticCourse.push(base);
        for (let mark = -1; mark <= 1; mark += 1) {
            for (const side of SIDES) {
                const bar = part(pad, cube, glow, side * 0.48, 0.06, mark * 1.12, 0.20, 0.025, 1.22);
                bar.rotation.y = -side * 0.71;
                staticCourse.push(bar);
            }
        }
        strips.push({ distance, lane });
        if (options) {
            const pickup = part(scene, helmet, rampMarker, 0, 0, 0, 0.20, 0.22, 0.12);
            trackPose(distance + 8, -lane, pickup);
            pickup.position.y += 0.47;
            scrapTokens.push({ pickup, distance: distance + 8, lane: -lane, reset: 0 });
        }
    }
    batchChairParts(scene, [...staticCourse, ...gate.children]);

    const keys = new Set();
    const padKeys = new Set();
    const hazards = [];
    const projectiles = [];
    const paper = bright('#f9ea9c');
    const cameraPoint = new THREE.Vector3();
    const look = new THREE.Vector3();
    const introView = new THREE.Object3D();
    const introLook = new THREE.Vector3();
    const panSide = random() < 0.5 ? -1 : 1;
    const panAngle = 0.73 + random() * 0.54;
    const panHeight = 2.2 + random() * 2.4;
    const upcomingTangent = new THREE.Vector3();
    let elapsed = -3.25;
    let clock = 0;
    let boostLock = 0;
    let recovery = 0;
    let launchCharge = 0;
    let launchPressedAt = null;
    let launchHeld = false;
    let result = null;
    let best = null;
    let accumulator = 0;
    let paused = false;
    let lapStart = 0;
    let split = null;
    let lap = 1;
    let trick = false;
    let trickWindow = 0;
    let fall = 0;
    let wrongTime = 0;
    let playback = [];
    const recorded = [];
    let ghost;
    let debug = false;
    let drawCalls = 0;
    let activePad;
    const order = () => [...racers].sort((a, b) =>
        (a.finish ?? Infinity) === (b.finish ?? Infinity) ? b.distance - a.distance : (a.finish ?? Infinity) - (b.finish ?? Infinity));
    const gap = (a, b) => THREE.MathUtils.euclideanModulo(a - b + length / 2, length) - length / 2;
    const crossedRamp = (before, after, lane) => ramps.some(({ lip, width, lane: rampLane }) =>
        Math.abs(lane - rampLane) < width && gap(before, lip) < 0 && gap(before, lip) > -3 && gap(after, lip) >= 0);
    function rampSurface(distance, lane) {
        for (const { lip, width, lane: rampLane } of ramps) {
            if (Math.abs(lane - rampLane) >= width) continue;
            const offset = gap(distance, lip);
            if (offset <= 0 && offset >= -rampLength) return 0.03 + rampHeight * (1 + offset / rampLength);
        }
        return 0;
    }
    function cornerAt(distance) {
        curve.getTangentAt(THREE.MathUtils.euclideanModulo(distance, length) / length, tangent);
        curve.getTangentAt(THREE.MathUtils.euclideanModulo(distance + 9, length) / length, upcomingTangent);
        return THREE.MathUtils.clamp(tangent.z * upcomingTangent.x - tangent.x * upcomingTangent.z, -0.85, 0.85);
    }
    const storageKey = options ? ['ae.codes:skidline', mode, league.id, circuitIndex].join(':') : 'ae.codes:chair-racing:grand-prix:' + circuitIndex;
    try {
        const saved = Number(window.localStorage.getItem(storageKey));
        if (saved > 0 && Number.isFinite(saved)) best = saved;
    } catch {
        // The race can still run without access to storage.
    }
    if (timed) {
        try {
            const saved = JSON.parse(window.localStorage.getItem(storageKey + ':replay') ?? '[]');
            if (Array.isArray(saved) && saved.length && saved.every((frame) => frame.length === 4 && frame.every(Number.isFinite))) playback = saved;
        } catch { /* Missing or invalid replay. */ }
        if (playback.length) {
            ghost = new THREE.Group();
            const replayMaterial = new THREE.MeshBasicMaterial({ color: '#7fe8fb', transparent: true, opacity: 0.44, depthWrite: false });
            part(ghost, cube, replayMaterial, 0, 0.47, 0, 0.61, 0.14, 0.65);
            part(ghost, cube, replayMaterial, 0, 0.82, -0.25, 0.62, 0.69, 0.12);
            part(ghost, cube, replayMaterial, 0, 0.26, 0, 0.12, 0.44, 0.12);
            part(ghost, helmet, replayMaterial, 0, 1.17, 0.11, 0.16, 0.18, 0.15);
            scene.add(ghost);
        }
    }
    function hitRider(rider, slow = 1.2, spin = 1.2) {
        if (rider.shield > 0 || rider.ram > 0) {
            rider.shield = 0;
            return;
        }
        rider.slow = Math.max(rider.slow, slow);
        rider.spin = Math.max(rider.spin, spin);
        if (rider === player) {
            handling.state.speed *= 0.30;
            playerDrift.clear();
            sound?.hit();
            rumble(0.55, 220);
        }
    }
    function rumble(strength, duration) {
        try {
            const feedback = activePad?.vibrationActuator?.playEffect?.('dual-rumble',
                { duration, strongMagnitude: strength, weakMagnitude: strength * 0.6 });
            feedback?.catch(() => {});
        } catch { /* Rumble is optional. */ }
    }

    function activatePickup(owner) {
        if (result || elapsed < 0 || paused) return;
        if (timed) {
            if (owner.cells > 0) { owner.cells -= 1; owner.boost = Math.max(owner.boost, 1.2); sound?.boost(); }
            return;
        }
        if (!owner.item || options && owner.useAt > clock) {
            if (owner.shield) {
                owner.shield = 0;
                for (const rival of racers) {
                    if (rival !== owner && Math.abs(gap(rival.distance, owner.distance)) < 3 && Math.abs(rival.lane - owner.lane) < 2) hitRider(rival);
                }
            }
            return;
        }
        if (owner.item === 'Coffee Pack') owner.cells = 3;
        if (owner.item === 'Coffee Boost' || owner.item === 'Coffee Pack') {
            owner.boost = Math.max(owner.boost, 1.2);
            if (owner.cells > 1) { owner.cells -= 1; owner.item = 'Coffee Boost'; return; }
            owner.cells = 0;
            if (owner === player) sound?.boost();
        }
        if (owner.item === 'Bubble Wrap') owner.shield = 8;
        if (owner.item === 'Badge Lanyard') {
            owner.tether = closestAhead(owner, 38);
            owner.tetherTime = owner.tether ? 3 : 0;
        }
        if (owner.item === 'Swivel Charge') {
            owner.ram = 4;
            owner.boost = Math.max(owner.boost, 4);
        }
        if (owner.item === 'Static Cloud') {
            for (const rider of racers) if (rider.distance > owner.distance) rider.static = 3;
        }
        if (owner.item === 'Ricochet Puck' || owner.item === 'Mail Drone') {
            const drone = owner.item === 'Mail Drone';
            const mesh = part(scene, drone ? cube : helmet, (drone ? glow : paper), 0, 0, 0, 0.38, 0.19, 0.38);
            projectiles.push({ owner, mesh, drone, distance: owner.distance + 2, lane: owner.lane, drift: 3.1, bounces: 0,
                expires: clock + 6, target: drone ? closestAhead(owner, 120) : null });
        }
        if (owner.item === 'Turbo') owner.boost = 1.65;
        if (owner.item === 'Stapler') {
            const target = racers.filter((racer) => racer.distance > owner.distance && racer.finish === null)
                .sort((a, b) => a.distance - b.distance)[0];
            if (target) target.slow = 1.6;
            else owner.boost = 0.85;
        }
        if (['Paper spill', 'Glue Spill', 'Spark Stapler'].includes(owner.item)) {
            const mesh = new THREE.Group();
            const distance = owner.distance - 4.5;
            trackPose(distance, owner.lane, mesh);
            part(mesh, cube, paper, 0, 0.023, 0, 1.3, 0.027, 1.1).rotation.y = 0.28;
            scene.add(mesh);
            hazards.push({ owner, mesh, distance, lane: owner.lane, expires: clock + 15,
                armed: clock + (owner.item === 'Spark Stapler' ? 0.5 : 0), glue: owner.item === 'Glue Spill' });
        }
        owner.item = null;
    }

    const grounded = (racer) => racer === player ? handling.state.lift < 0.3 : racer.airTime === null;

    function closestAhead(racer, range) {
        let nearest = null;
        let distance = range;
        for (const other of racers) {
            if (other === racer || other.finish !== null || !grounded(other)) continue;
            const separation = gap(other.distance, racer.distance);
            if (separation <= 0 || separation >= distance) continue;
            nearest = other;
            distance = separation;
        }
        return nearest;
    }

    function updateSlipstream(racer, dt) {
        if (racer.finish !== null || clock < racer.draftReadyAt) return;
        const leader = closestAhead(racer, options ? 12 : 13);
        const drafting = leader && grounded(racer) && !racer.slow && racer.speed > 17
            && gap(leader.distance, racer.distance) > 2.6 && Math.abs(leader.lane - racer.lane) < 1.05;
        racer.slipstream = Math.max(0, racer.slipstream + (drafting ? dt : -dt * 2));
        if (racer.slipstream >= (options ? 1.5 : 0.8)) {
            racer.boost = Math.max(racer.boost, 0.62);
            racer.slipstream = 0;
            racer.draftReadyAt = clock + 2.6;
        }
    }

    function chooseRivalLane(rival, index, bend, ahead) {
        const width = widthAt(rival.distance + 13);
        const racingLine = (bend * 0.70 + (index === 0 ? 0.13 : -0.13)) * (width - 1);
        const lanes = [racingLine, -width * 0.57, 0, width * 0.57];
        const pad = !rival.boost && strips.find((strip) => {
            const offset = gap(strip.distance, rival.distance);
            return offset > 6 && offset < 32 && Math.abs(strip.lane - rival.lane) < offset * 0.30;
        });
        const pickup = !rival.item && tokens.find((token) => {
            const offset = gap(token.distance, rival.distance);
            return token.reset <= clock && offset > 6 && offset < 24 && Math.abs(token.lane - rival.lane) < offset * 0.29;
        });
        if (pad) lanes.push(pad.lane);
        if (pickup) lanes.push(pickup.lane);
        const score = (lane) => {
            let cost = Math.abs(lane - racingLine) * 0.22 + Math.abs(lane - rival.lane) * 0.21;
            if (ahead && Math.abs(lane - ahead.lane) < 1.45) cost += 7;
            if (pad && Math.abs(lane - pad.lane) < 0.8) cost -= 5;
            if (pickup && Math.abs(lane - pickup.lane) < 0.7) cost -= 1.9;
            for (const hazard of hazards) {
                const offset = gap(hazard.distance, rival.distance);
                if (hazard.owner !== rival && offset > 0 && offset < 24 && Math.abs(hazard.lane - lane) < 1.45) cost += 12;
            }
            return cost;
        };
        return THREE.MathUtils.clamp(lanes.reduce((best, lane) => score(lane) < score(best) ? lane : best), -width + 0.9, width - 0.9);
    }

    function step(dt) {
        if (options) {
            readGamepad();
            if (paused) return;
            accumulator += dt;
            while (accumulator >= RACE_STEP) {
                for (const { object, previous, orientation } of transforms) {
                    previous.copy(object.position);
                    orientation.copy(object.quaternion);
                }
                simulate(RACE_STEP);
                interpolating = true;
                accumulator -= RACE_STEP;
            }
            if (dt === 0) simulate(0);
        } else simulate(dt);
    }

    const down = (action) => keys.has(action) || padKeys.has(action);

    function readGamepad() {
        let pad;
        try { pad = Array.from(globalThis.navigator?.getGamepads?.() ?? []).find(Boolean); } catch { /* Gamepad access can be disabled in an iframe. */ }
        activePad = pad;
        const actions = [];
        if (pad) {
            if (pad.buttons[7]?.value > 0.25 || pad.buttons[0]?.pressed) actions.push('accelerate');
            if (pad.buttons[6]?.value > 0.25 || pad.buttons[1]?.pressed) actions.push('brake');
            if (pad.axes[0] < -0.25 || pad.buttons[14]?.pressed) actions.push('left');
            if (pad.axes[0] > 0.25 || pad.buttons[15]?.pressed) actions.push('right');
            if (pad.buttons[5]?.pressed || pad.buttons[2]?.pressed) actions.push('drift');
            if (pad.buttons[4]?.pressed) actions.push('item');
            if (pad.buttons[3]?.pressed) actions.push('overdrive');
            if (pad.buttons[9]?.pressed) actions.push('pause');
            if (pad.buttons[8]?.pressed) actions.push('rear');
            if (pad.buttons[10]?.pressed) actions.push('recover');
            if (pad.buttons[11]?.pressed) actions.push('trick');
        }
        for (const action of actions) if (!padKeys.has(action)) actionPressed(action);
        padKeys.clear();
        actions.forEach((action) => padKeys.add(action));
    }

    function simulate(dt) {
        clock += dt;
        const previousElapsed = elapsed;
        const introduction = clock < RACE_INTRO_SECONDS;
        if (!introduction) elapsed += Math.min(dt, clock - RACE_INTRO_SECONDS);
        if (!introduction && elapsed < 0 && down('accelerate')) {
            launchPressedAt ??= elapsed;
            launchCharge += dt;
        }
        if (!down('accelerate') && elapsed < 0) { launchCharge = 0; launchPressedAt = null; }
        if (previousElapsed < 0 && elapsed >= 0 && down('accelerate')) {
            launchHeld = options ? launchPressedAt >= -2.18 && launchPressedAt <= -1.48 : launchCharge >= 0.32 && launchCharge <= 1.12;
            if (launchHeld) player.boost = 0.95;
            else if (options ? launchPressedAt < -2.18 : launchCharge > 1.12) { recovery = 0.66; if (options) player.spin = 0.66; }
        }
        const steer = Number(down('left')) - Number(down('right'));
        const driftHeld = down('drift');
        const drifting = driftHeld && steer !== 0 && player.speed > 10 && !result && handling.state.lift === 0;
        if (elapsed >= 0) {
            if (!result) {
                const before = player.distance;
                const inAir = handling.state.lift > 0;
                recovery = Math.max(0, recovery - dt);
                trickWindow = Math.max(0, trickWindow - dt);
                const progress = player.distance / length;
                const grip = player.static ? 0.55 : inTrackZone(circuit, 'ice', progress) ? 0.4 : inTrackZone(circuit, 'rough', progress) ? 0.72 : 1;
                const wind = inTrackZone(circuit, 'wind', progress) ? Math.sin(clock * 1.7) * 2.7 : 0;
                handling.step(dt, {
                    steer: player.spin ? 0 : steer, throttle: down('accelerate') && recovery === 0 && !player.spin && !fall, brake: down('brake'),
                    drifting, boost: player.boost, slow: player.slow, glide: driftHeld, surfaceGrip: grip, wind,
                });
                player.speed = handling.state.speed;
                player.distance = handling.state.distance;
                player.lane = handling.state.lane;
                if (crossedRamp(before, player.distance, player.lane) && handling.launch(rampHeight)) trickWindow = 0.2;
                if (trick && inAir && handling.state.lift === 0) {
                    player.boost = Math.max(player.boost, 0.65);
                    trick = false;
                    sound?.boost();
                }
                if (options && inTrackZone(circuit, 'drop', progress) && Math.abs(player.lane) > widthAt(player.distance) + 0.30 && !inAir && !fall) fall = 0.75;
                if (fall) {
                    fall = Math.max(0, fall - dt);
                    if (!fall) recoverChair();
                }
                checkpoints.update(before, player.distance, Math.abs(player.lane) < widthAt(player.distance) + 0.15 && !fall);
                if (options && player.distance > checkpoints.progress + 3.5) recoverChair();
                wrongTime = handling.wrongWay ? wrongTime + dt : 0;
                const boost = playerDrift.step(dt, {
                    held: driftHeld, steer, bend: cornerAt(player.distance - 3),
                    distance: player.distance, advance: player.distance - before,
                    grounded: handling.state.lift === 0,
                    onRoad: Math.abs(player.lane) < widthAt(player.distance) - 0.4,
                });
                player.boost = Math.max(player.boost, boost);
                if (boost) { sound?.boost(); rumble(0.25, 110); }
            }
            for (const [index, rival] of racers.slice(1).entries()) {
                const bend = cornerAt(rival.distance);
                const cornering = Math.abs(bend);
                const driftingRival = rival.finish === null && rival.airTime === null && !rival.slow
                    && rival.speed > 16 && cornering > (rival.drift ? 0.20 : 0.29);
                if (driftingRival) rival.drift = Math.min(options ? league.driftCap : 1, rival.drift + dt * 0.88);
                else if (rival.drift > 0) {
                    rival.boost = Math.max(rival.boost, driftBoost(rival.drift));
                    rival.drift = 0;
                }
                rival.lean = THREE.MathUtils.lerp(rival.lean, driftingRival ? -Math.sign(bend) * 0.24 : 0, Math.min(1, dt * 6));
                const ahead = closestAhead(rival, 16);
                if (clock >= rival.reconsiderAt) {
                    rival.laneTarget = chooseRivalLane(rival, index, bend, ahead);
                    rival.reconsiderAt = clock + 0.20;
                }
                rival.lane += THREE.MathUtils.clamp(rival.laneTarget - rival.lane, -dt * 5.3, dt * 5.3);
                if (rival.item && rival.finish === null && grounded(rival) && clock >= rival.useAt) {
                    const useful = ['Turbo', 'Coffee Boost', 'Coffee Pack', 'Swivel Charge'].includes(rival.item) ? !rival.boost && cornering < 0.22
                        : ['Stapler', 'Bounce Puck', 'Mail Drone', 'Badge Lanyard', 'Static Cloud', 'Ricochet Puck'].includes(rival.item) ? Boolean(closestAhead(rival, 45))
                            : rival.item === 'Bubble Wrap' ? !rival.shield
                            : racers.some((other) => other !== rival && gap(rival.distance, other.distance) > 5
                                && gap(rival.distance, other.distance) < 23 && Math.abs(other.lane - rival.lane) < 1.5);
                    if (useful) activatePickup(rival);
                    else if (clock - rival.useAt > 8) rival.item = null;
                }
                const catchup = options ? THREE.MathUtils.clamp((player.distance - rival.distance) / 480, -0.08, 0.08) : 0;
                const pace = rival.boost ? BOOST_SPEED : RACE_SPEED - 0.15 + (options ? index % 3 * 0.27 : index * 0.75)
                    + Math.sin(clock * 0.77 + index * 2) * 0.65 - cornering * (driftingRival ? 2.2 : 3.6);
                const blocked = ahead && gap(ahead.distance, rival.distance) < 3.2 && Math.abs(ahead.lane - rival.lane) < 0.75;
                const target = rival.slow ? SLOWED_SPEED : blocked ? Math.min(pace, Math.max(8, ahead.speed - 1)) : pace * (options ? league.pace * (league.rival + catchup) : 1);
                rival.speed += THREE.MathUtils.clamp(target - rival.speed, -16 * dt, 14 * dt);
                const before = rival.distance;
                if (rival.finish === null) rival.distance += rival.speed * dt;
                if (rival.airTime === null && crossedRamp(before, rival.distance, rival.lane)) rival.airTime = 0;
                else if (rival.airTime !== null) {
                    rival.airTime += dt;
                    if (rampHeight + rival.airTime * (4.25 - 3.2 * rival.airTime) <= 0) rival.airTime = null;
                }
                if (!result && rival.finish === null && Math.abs(gap(rival.distance, player.distance)) < 1.05
                    && Math.abs(rival.lane - player.lane) < 0.76 && rival.airTime === null && handling.state.lift < 0.3) {
                    handling.state.speed *= 1 - dt * 1.7 / chairBuild.mass;
                    if (player.ram) hitRider(rival, 1.5, 1.5);
                    else if (rival.ram) hitRider(player, 1.5, 1.5);
                }
            }
            boostLock = Math.max(0, boostLock - dt);
            for (const pad of strips) {
                if (!result && boostLock === 0 && handling.state.lift < 0.3
                    && Math.abs(gap(player.distance, pad.distance)) < 1.55 && Math.abs(player.lane - pad.lane) < 1.2) {
                    player.boost = 1.1;
                    boostLock = 0.85;
                }
                for (const rival of racers.slice(1)) {
                    if (!rival.boost && Math.abs(gap(rival.distance, pad.distance)) < 1.3 && Math.abs(rival.lane - pad.lane) < 1.2) rival.boost = 0.9;
                }
            }
            for (const [index, token] of tokens.entries()) {
                if (result || token.reset > clock || timed) continue;
                const collector = racers.find((racer) => !racer.item && racer.finish === null
                    && (racer === player ? handling.state.lift < 1.35 : racer.airTime === null)
                    && Math.abs(gap(racer.distance, token.distance)) < 1.3 && Math.abs(racer.lane - token.lane) < 0.95);
                if (!collector) continue;
                collector.item = options ? rollOfficeItem(order().indexOf(collector) + 1, racers.length, random)
                    : ITEMS[(index + Math.max(0, Math.floor(collector.distance / length))) % ITEMS.length];
                collector.useAt = clock + (options ? 1.5 : 0.9);
                token.reset = clock + (options ? 2 : 6);
                if (collector === player) sound?.pickup();
            }
            if (options && !result) {
                for (const token of scrapTokens) {
                    token.pickup.rotation.y += dt * 2.6;
                    if (token.reset <= clock && grounded(player) && Math.abs(gap(player.distance, token.distance)) < 1.3 && Math.abs(player.lane - token.lane) < 1.4) {
                        player.scrap = Math.min(10, player.scrap + 2);
                        token.reset = clock + 8;
                        sound?.pickup();
                    }
                    token.pickup.visible = token.reset <= clock;
                }
            }
            for (let i = projectiles.length - 1; i >= 0; i -= 1) {
                const projectile = projectiles[i];
                projectile.distance += (projectile.drone ? 35 : 47) * dt;
                if (projectile.target) {
                    projectile.lane += THREE.MathUtils.clamp(projectile.target.lane - projectile.lane, -dt * 7, dt * 7);
                } else {
                    projectile.lane += projectile.drift * dt;
                    const limit = widthAt(projectile.distance) - 0.3;
                    if (Math.abs(projectile.lane) > limit) {
                        projectile.lane = Math.sign(projectile.lane) * limit;
                        projectile.drift *= -1;
                        projectile.bounces += 1;
                    }
                }
                trackPose(projectile.distance, projectile.lane, projectile.mesh);
                projectile.mesh.position.y += projectile.drone ? 0.9 : 0.32;
                const hit = racers.find((other) => other !== projectile.owner && other.finish === null && grounded(other)
                    && Math.abs(gap(other.distance, projectile.distance)) < 1.35 && Math.abs(other.lane - projectile.lane) < 0.80);
                if (hit) hitRider(hit, projectile.drone ? 1.5 : 1.2, projectile.drone ? 1.5 : 1.2);
                if (hit || projectile.expires < clock || projectile.bounces > 5) {
                    projectile.mesh.removeFromParent();
                    projectiles.splice(i, 1);
                }
            }
            for (let i = hazards.length - 1; i >= 0; i -= 1) {
                const hazard = hazards[i];
                const hit = clock >= hazard.armed && racers.find((racer) => racer !== hazard.owner && racer.finish === null
                    && (racer === player ? handling.state.lift < 0.3 : racer.airTime === null)
                    && Math.abs(gap(racer.distance, hazard.distance)) < 1.3 && Math.abs(racer.lane - hazard.lane) < 1.05);
                if (hit) {
                    hitRider(hit, hazard.glue ? 3 : 1.4, hazard.glue ? 0 : 1.2);
                }
                if (hit || hazard.expires < clock) {
                    scene.remove(hazard.mesh);
                    hazards.splice(i, 1);
                }
            }
            for (const racer of racers) {
                if (racer.finish === null && racer.distance >= length * RACE_LAPS
                    && (!options || racer !== player || checkpoints.checkpoint >= length * RACE_LAPS - 0.01)) racer.finish = elapsed;
                if (!result) updateSlipstream(racer, dt);
                racer.boost = Math.max(0, racer.boost - dt);
                racer.slow = Math.max(0, racer.slow - dt);
                racer.spin = Math.max(0, racer.spin - dt);
                racer.ram = Math.max(0, racer.ram - dt);
                racer.shield = Math.max(0, racer.shield - dt);
                racer.static = Math.max(0, racer.static - dt);
                racer.tetherTime = Math.max(0, racer.tetherTime - dt);
                if (racer.tetherTime > 0 && gap(racer.tether.distance, racer.distance) > 3) racer.boost = Math.max(racer.boost, 0.12);
            }
            const nextLap = THREE.MathUtils.clamp(Math.floor((options ? checkpoints.checkpoint : player.distance) / length + 1e-8) + 1, 1, RACE_LAPS);
            if (nextLap > lap) {
                split = elapsed - lapStart;
                lapStart = elapsed;
                lap = nextLap;
            }
            if (!result && player.finish !== null) {
                const standings = order().map((rider) => ({ name: rider.name, time: rider.finish ?? elapsed
                    + Math.max(0, length * RACE_LAPS - rider.distance) / Math.max(10, rider.speed) }));
                result = { position: order().indexOf(player) + 1, time: player.finish, standings };
                if (best === null || result.time < best) {
                    best = result.time;
                    try {
                        window.localStorage.setItem(storageKey, String(best));
                        if (timed) window.localStorage.setItem(storageKey + ':replay', JSON.stringify(recorded));
                    } catch { /* storage is optional */ }
                }
            }
            sound?.update(Math.abs(player.speed), playerDrift.charge, player.boost, elapsed, lap === RACE_LAPS, !result);
        }

        for (const token of tokens) {
            token.mesh.visible = !timed && token.reset <= clock;
            token.mesh.rotation.y = clock * 2;
            token.mesh.position.y = token.height + 0.88 + Math.sin(clock * 3 + token.lane) * 0.16;
        }
        for (const racer of racers) {
            let lift;
            let wings;
            if (racer === player) {
                racer.model.position.copy(handling.state.position);
                racer.model.rotation.y = handling.state.heading;
                lift = handling.state.lift;
                wings = handling.state.gliding;
            } else {
                trackPose(racer.distance, racer.lane, racer.model);
                lift = racer.airTime === null ? 0 : rampHeight + racer.airTime * (4.25 - 3.2 * racer.airTime);
                wings = lift > 0.48;
            }
            racer.model.position.y += Math.max(lift, rampSurface(racer.distance, racer.lane));
            if (racer === player && fall) racer.model.position.y -= (0.75 - fall) ** 2 * 18;
            racer.glider.visible = wings;
            racer.trail.visible = racer.boost > 0 || (racer === player ? drifting : racer.drift > 0);
            for (const spark of racer.sparks) {
                spark.visible = drifting && playerDrift.charge > 0.17;
                spark.material = sparkColors[playerDrift.charge >= 0.88 ? 2 : playerDrift.charge >= 0.63 ? 1 : 0];
                spark.scale.z = 0.13 + 0.10 * Math.sin(clock * 38) ** 2;
            }
            racer.model.rotation.z = racer === player ? steer * (drifting ? -0.29 : -0.13) : racer.lean;
            racer.model.rotation.x = racer === player && trick ? Math.sin((player.model.position.y - handling.state.position.y) * 2) * Math.PI : 0;
            if (racer.spin) racer.model.rotation.y += racer.spin * 9;
        }
        const { position, rotation } = player.model;
        if (timed && elapsed >= 0 && !result && recorded.length <= Math.floor(elapsed * 30)) {
            recorded.push([position.x, position.y, position.z, rotation.y].map((value) => Number(value.toFixed(4))));
        }
        if (ghost) {
            const i = Math.max(0, Math.floor(elapsed * 30));
            const a = playback[i], b = playback[i + 1] ?? a;
            ghost.visible = Boolean(a) && elapsed >= 0;
            if (a) {
                const mix = elapsed * 30 - i;
                ghost.position.set(...a.slice(0, 3).map((value, axis) => THREE.MathUtils.lerp(value, b[axis], mix)));
                ghost.rotation.y = a[3] + gapAngle(b[3] - a[3]) * mix;
            }
        }
        const yaw = result ? rotation.y + clock * 0.62 : rotation.y + (down('rear') ? Math.PI : 0);
        const chase = 3.85 + Math.abs(player.speed) * 0.046;
        cameraPoint.set(position.x - Math.sin(yaw) * chase, position.y + 2.65, position.z - Math.cos(yaw) * chase);
        look.set(position.x + Math.sin(yaw) * 6, position.y + 0.88 - handling.state.lift * 0.55, position.z + Math.cos(yaw) * 6);
        if (introduction) {
            const progress = clock / RACE_INTRO_SECONDS;
            trackPose(-5, 0, introView);
            const orbit = progress * panAngle;
            const angle = introView.rotation.y + panSide * (1.57 + orbit);
            const blend = THREE.MathUtils.smoothstep(progress, 0.56, 1);
            const centre = introView.position;
            camera.position.set(centre.x + Math.sin(angle) * 11, centre.y + panHeight - progress * 0.8, centre.z + Math.cos(angle) * 11)
                .lerp(cameraPoint, blend);
            introLook.copy(centre);
            introLook.y += 1.05;
            look.lerp(introLook, 1 - blend);
            camera.lookAt(look);
            return;
        }
        if (clock < 0.15) camera.position.copy(cameraPoint);
        else camera.position.lerp(cameraPoint, Math.min(1, dt * 8));
        camera.lookAt(look);
        const fov = player.boost ? 68 : 58;
        if (Math.abs(camera.fov - fov) > 0.1) {
            camera.fov = THREE.MathUtils.lerp(camera.fov, fov, Math.min(1, dt * 5));
            camera.updateProjectionMatrix();
        }
    }

    function recoverChair() {
        handling.recover(options ? (checkpoints.progress ? checkpoints.checkpoint + 0.01 : -2) : player.distance);
        playerDrift.clear();
        player.boost = 0;
        recovery = options ? 1.5 : 1.15;
    }

    function actionPressed(action) {
        if (action === 'pause' && !result) { paused = !paused; sound?.update(0, 0, 0, 0, false, false); return; }
        if (paused || result || elapsed < 0) return;
        if (action === 'item') activatePickup(player);
        if (action === 'recover') recoverChair();
        if (action === 'trick' && trickWindow > 0) trick = true;
        if (action === 'drift' && options && !down('left') && !down('right')) handling.hop();
        if (action === 'overdrive' && player.scrap >= 10) {
            player.scrap = 0;
            player.boost = Math.max(player.boost, 2.4);
            sound?.boost();
        }
        if (action === 'debug' && import.meta.env.DEV) debug = !debug;
    }

    return {
        input(action, down) {
            if (down) {
                if (!keys.has(action)) actionPressed(action);
                keys.add(action);
            } else keys.delete(action);
        },
        enableAudio() { sound?.enable(); },
        volume(level) { sound?.volume(level); },
        step,
        render(renderer, aspect) {
            if (camera.aspect !== aspect) {
                camera.aspect = aspect;
                camera.updateProjectionMatrix();
            }
            const interpolate = options && interpolating && !paused;
            if (interpolate) {
                const alpha = accumulator / RACE_STEP;
                for (const { object, previous, orientation, current, currentOrientation } of transforms) {
                    current.copy(object.position);
                    currentOrientation.copy(object.quaternion);
                    object.position.lerpVectors(previous, current, alpha);
                    object.quaternion.slerpQuaternions(orientation, currentOrientation, alpha);
                }
            }
            try {
                renderer.render(scene, camera);
            } finally {
                if (interpolate) for (const { object, current, currentOrientation } of transforms) {
                    object.position.copy(current);
                    object.quaternion.copy(currentOrientation);
                }
            }
            drawCalls = renderer.info?.render.calls ?? 0;
        },
        snapshot() {
            return {
                lap,
                position: order().indexOf(player) + 1, entrants: racers.length,
                countdown: clock < RACE_INTRO_SECONDS ? null : elapsed < 0 ? Math.min(3, Math.ceil(-elapsed)) : elapsed < 0.65 ? 'GO' : null,
                intro: clock < RACE_INTRO_SECONDS,
                speed: Math.round(Math.abs(player.speed) * 3.6), item: timed ? 'Coffee ×' + player.cells
                    : options && player.item && clock < player.useAt ? 'Rolling…' : player.item, drift: playerDrift.charge,
                time: result?.time ?? Math.max(0, elapsed), best, result,
                airborne: handling.state.lift > 0, gliding: handling.state.gliding,
                name: circuit.name, mode, paused, split, finalLap: lap === RACE_LAPS && elapsed - lapStart < 2.4, scrap: player.scrap,
                static: Boolean(player.static), shield: Boolean(player.shield), boost: Boolean(player.boost),
                overview, markers: racers.map((rider) => [rider.model.position.x, rider.model.position.z, rider.colour]),
                debug: debug ? { t: (player.distance / length).toFixed(3), gate: checkpoints.checkpoint.toFixed(1), drawCalls } : null,
                warning: (options ? wrongTime >= 1 : handling.wrongWay) ? 'Wrong way' : fall ? 'Tow incoming' : recovery > 0 ? (elapsed < 0.66 ? 'Bad launch' : 'Rejoining track')
                    : launchHeld && elapsed < 0.9 ? 'Launch boost' : player.slipstream > 0.25 ? 'Slipstream' : null,
            };
        },
        clearInput() { keys.clear(); },
        dispose() {
            releaseModels?.();
            releaseScenery();
            sound?.dispose();
            disposeObject(scene);
            paper.dispose();
        },
    };
}
