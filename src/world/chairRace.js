import * as THREE from 'three';
import { disposeObject } from './toon';

import { CIRCUITS, RACE_INTRO_SECONDS, RACE_LAPS, raceWidthAt, scaledCircuitPoints } from './chairCircuits';
import { createChairHandling } from './chairHandling';
import { attachRaceModels } from './chairRaceModels';
import { buildRaceScenery } from './chairRaceScenery';

const RIVALS = [
    ['You', '#54f6d6'], ['The Ghost', '#bda6ff'], ['Specimen 07', '#d4f56e'],
];
const ITEMS = ['Turbo', 'Paper spill', 'Stapler'];
const SIDES = [-1, 1];
const SAMPLE_COUNT = 768;

function ribbon(curve, length, inner, outer, height, material, alternate) {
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
        const colour = alternate && Math.floor(i * length / SAMPLE_COUNT / 2.5) % 2 ? alternate : material;
        for (let vertex = 0; vertex < 6; vertex += 1) colours.push(colour.r, colour.g, colour.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

export function createChairRace(circuitIndex, models) {
    const circuit = CIRCUITS[circuitIndex];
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
    scene.add(ribbon(curve, length, edgeAt(-1), edgeAt(1), 0, asphalt, new THREE.Color('#3b404e')));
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

    const releaseScenery = buildRaceScenery(scene, circuit, circuitIndex, curve, length, trackPose, floor.position.y, models?.room);

    const gliderShape = new THREE.Shape([
        new THREE.Vector2(-1.5, -0.21), new THREE.Vector2(-0.95, 0.57), new THREE.Vector2(0, 0.22),
        new THREE.Vector2(0.95, 0.57), new THREE.Vector2(1.5, -0.21), new THREE.Vector2(0, -0.46),
    ]);
    const gliderGeometry = new THREE.ExtrudeGeometry(gliderShape, { depth: 0.06, bevelEnabled: false });
    const racers = RIVALS.map(([name, colour], index) => {
        const model = new THREE.Group();
        model.name = name;
        const shadow = part(model, contact, new THREE.MeshBasicMaterial({ color: '#0b0c14', transparent: true, opacity: 0.43 }),
            0, 0.027, 0, 0.94, 1.02, 1);
        shadow.rotation.x = -Math.PI / 2;
        part(model, cube, bright(colour), 0, 0.15, -0.29, 0.34, 0.034, 0.048);
        const trail = part(model, cube, bright(colour), 0, 0.14, -0.67, 0.34, 0.06, 0.55);
        trail.visible = false;
        const glider = new THREE.Group();
        glider.position.y = 1.77;
        part(glider, cube, steel, 0, -0.29, -0.12, 0.095, 0.64, 0.095);
        part(glider, gliderGeometry, matte(colour), 0, 0.02, -0.14, 1, 1, 1).rotation.x = -Math.PI / 2;
        part(glider, cube, bright(colour), 0, 0.07, 0.13, 1.72, 0.037, 0.07);
        glider.visible = false;
        model.add(glider);
        scene.add(model);
        return { model, trail, glider, distance: index ? -3.2 : -8,
            lane: index === 1 ? 1.7 : index === 2 ? -1.7 : 0, speed: 0, boost: 0, slow: 0, finish: null, airTime: null };
    });
    const releaseModels = models ? attachRaceModels(racers, models) : null;
    const player = racers[0];
    const handling = createChairHandling(curve, length, widthAt, player.distance, player.lane);
    const tokens = [];
    const strips = [];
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
            trackPose(lip - rampLength * (1 - progress), rampLane, stripe);
            stripe.position.y += rampHeight * progress + 0.06;
        }
        for (const progress of [0.3, 0.55, 0.78]) {
            const arrow = new THREE.Group();
            trackPose(lip - rampLength * (1 - progress), rampLane, arrow);
            arrow.position.y += rampHeight * progress + 0.075;
            scene.add(arrow);
            for (const side of SIDES) {
                part(arrow, cube, rampMarker, side * 0.37, 0, 0, 0.17, 0.045, 0.95).rotation.y = -side * 0.83;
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
            scene.add(mesh);
            tokens.push({ mesh, height: mesh.position.y, distance, lane, reset: 0 });
        }
        const pad = new THREE.Group();
        const lane = row % 2 ? -3.3 : 3.3;
        const distance = (fraction + 0.055) * length;
        trackPose(distance, lane, pad);
        scene.add(pad);
        part(pad, cube, dark, 0, 0.026, 0, 2.5, 0.035, 4.3);
        for (let mark = -1; mark <= 1; mark += 1) {
            for (const side of SIDES) {
                part(pad, cube, glow, side * 0.48, 0.06, mark * 1.12, 0.20, 0.025, 1.22).rotation.y = -side * 0.71;
            }
        }
        strips.push({ distance, lane });
    }

    const keys = new Set();
    const hazards = [];
    const paper = bright('#f9ea9c');
    const cameraPoint = new THREE.Vector3();
    const look = new THREE.Vector3();
    const introView = new THREE.Object3D();
    const introLook = new THREE.Vector3();
    const panSide = Math.random() < 0.5 ? -1 : 1;
    const panAngle = 0.73 + Math.random() * 0.54;
    const panHeight = 2.2 + Math.random() * 2.4;
    const upcomingTangent = new THREE.Vector3();
    let elapsed = -3.25;
    let clock = 0;
    let drift = 0;
    let item = null;
    let boostLock = 0;
    let recovery = 0;
    let launchCharge = 0;
    let launchHeld = false;
    let result = null;
    let best = null;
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
    const storageKey = 'ae.codes:chair-racing:grand-prix:' + circuitIndex;
    try {
        const saved = Number(window.localStorage.getItem(storageKey));
        if (saved > 0 && Number.isFinite(saved)) best = saved;
    } catch {
        // The race can still run without access to storage.
    }

    function activatePickup() {
        if (!item || result || elapsed < 0) return;
        if (item === 'Turbo') player.boost = 1.65;
        if (item === 'Stapler') {
            const target = racers.slice(1).filter((racer) => racer.distance > player.distance && racer.finish === null)
                .sort((a, b) => a.distance - b.distance)[0];
            if (target) target.slow = 1.6;
            else player.boost = 0.85;
        }
        if (item === 'Paper spill') {
            const mesh = new THREE.Group();
            const distance = player.distance - 4.5;
            trackPose(distance, player.lane, mesh);
            part(mesh, cube, paper, 0, 0.023, 0, 1.3, 0.027, 1.1).rotation.y = 0.28;
            scene.add(mesh);
            hazards.push({ mesh, distance, lane: player.lane, expires: clock + 15 });
        }
        item = null;
    }

    function step(dt) {
        clock += dt;
        const previousElapsed = elapsed;
        const introduction = clock < RACE_INTRO_SECONDS;
        if (!introduction) elapsed += Math.min(dt, clock - RACE_INTRO_SECONDS);
        if (!introduction && elapsed < 0 && keys.has('accelerate')) launchCharge += dt;
        if (previousElapsed < 0 && elapsed >= 0 && keys.has('accelerate')) {
            launchHeld = launchCharge >= 0.32 && launchCharge <= 1.12;
            if (launchHeld) player.boost = 0.95;
            else if (launchCharge > 1.12) recovery = 0.66;
        }
        const steer = Number(keys.has('left')) - Number(keys.has('right'));
        const drifting = keys.has('drift') && steer !== 0 && player.speed > 10 && !result && handling.state.lift === 0;
        if (drifting) drift = Math.min(1, drift + dt * 0.88);
        else if (drift > 0) {
            if (drift >= 0.88) player.boost = 1.55;
            else if (drift >= 0.63) player.boost = 1.0;
            else if (drift >= 0.38) player.boost = 0.56;
            drift = 0;
        }
        if (elapsed >= 0) {
            if (!result) {
                const before = player.distance;
                recovery = Math.max(0, recovery - dt);
                handling.step(dt, {
                    steer, throttle: keys.has('accelerate') && recovery === 0, brake: keys.has('brake'),
                    drifting, boost: player.boost, slow: player.slow, glide: keys.has('drift'),
                });
                player.speed = handling.state.speed;
                player.distance = handling.state.distance;
                player.lane = handling.state.lane;
                if (crossedRamp(before, player.distance, player.lane)) handling.launch(rampHeight);
            }
            for (const [index, rival] of racers.slice(1).entries()) {
                const wantedLane = Math.sin(rival.distance * 0.016 + index * 1.65) * (widthAt(rival.distance) - 1.35);
                rival.lane = THREE.MathUtils.lerp(rival.lane, wantedLane, Math.min(1, dt * 1.25));
                const pace = 22.4 + index * 1.2 + Math.sin(clock * 0.77 + index * 2) * 1.4
                    + (rival.boost ? 5 : 0) - Math.abs(cornerAt(rival.distance)) * 10;
                rival.speed = THREE.MathUtils.lerp(rival.speed, rival.slow ? 8 : pace, Math.min(1, dt * 1.7));
                const before = rival.distance;
                if (rival.finish === null) rival.distance += rival.speed * dt;
                if (rival.airTime === null && crossedRamp(before, rival.distance, rival.lane)) rival.airTime = 0;
                else if (rival.airTime !== null) {
                    rival.airTime += dt;
                    if (rampHeight + rival.airTime * (4.25 - 3.2 * rival.airTime) <= 0) rival.airTime = null;
                }
                if (!result && rival.finish === null && Math.abs(gap(rival.distance, player.distance)) < 1.05
                    && Math.abs(rival.lane - player.lane) < 0.76 && rival.airTime === null && handling.state.lift < 0.3) {
                    handling.state.speed *= 1 - dt * 1.7;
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
                if (!result && !item && token.reset <= clock && Math.abs(gap(player.distance, token.distance)) < 1.3
                    && Math.abs(player.lane - token.lane) < 0.95) {
                    item = ITEMS[(index + Math.max(0, Math.floor(player.distance / length))) % ITEMS.length];
                    token.reset = clock + 6;
                }
            }
            for (let i = hazards.length - 1; i >= 0; i -= 1) {
                const hazard = hazards[i];
                const hit = racers.slice(1).find((racer) => Math.abs(gap(racer.distance, hazard.distance)) < 1.3
                    && Math.abs(racer.lane - hazard.lane) < 1.05);
                if (hit) hit.slow = 1.4;
                if (hit || hazard.expires < clock) {
                    scene.remove(hazard.mesh);
                    hazards.splice(i, 1);
                }
            }
            for (const racer of racers) {
                if (racer.finish === null && racer.distance >= length * RACE_LAPS) racer.finish = elapsed;
                racer.boost = Math.max(0, racer.boost - dt);
                racer.slow = Math.max(0, racer.slow - dt);
            }
            if (!result && player.finish !== null) {
                result = { position: order().indexOf(player) + 1, time: player.finish };
                if (best === null || result.time < best) {
                    best = result.time;
                    try { window.localStorage.setItem(storageKey, String(best)); } catch { /* storage is optional */ }
                }
            }
        }

        for (const token of tokens) {
            token.mesh.visible = token.reset <= clock;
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
            racer.glider.visible = wings;
            racer.trail.visible = racer.boost > 0 || racer === player && drifting;
            racer.model.rotation.z = racer === player ? steer * (drifting ? -0.29 : -0.13) : 0;
        }
        const { position, rotation } = player.model;
        const yaw = rotation.y;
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
    }

    return {
        input(action, down) {
            if (down) {
                if (action === 'item' && !keys.has(action)) activatePickup();
                if (action === 'recover' && !keys.has(action) && !result && elapsed >= 0) {
                    handling.recover();
                    drift = 0;
                    player.boost = 0;
                    recovery = 1.15;
                }
                keys.add(action);
            } else keys.delete(action);
        },
        step,
        render(renderer, aspect) {
            if (camera.aspect !== aspect) {
                camera.aspect = aspect;
                camera.updateProjectionMatrix();
            }
            renderer.render(scene, camera);
        },
        snapshot() {
            return {
                lap: THREE.MathUtils.clamp(Math.floor(player.distance / length) + 1, 1, RACE_LAPS),
                position: order().indexOf(player) + 1, entrants: racers.length,
                countdown: clock < RACE_INTRO_SECONDS ? null : elapsed < 0 ? Math.min(3, Math.ceil(-elapsed)) : elapsed < 0.65 ? 'GO' : null,
                intro: clock < RACE_INTRO_SECONDS,
                speed: Math.round(Math.abs(player.speed) * 3.6), item, drift, time: result?.time ?? Math.max(0, elapsed), best, result,
                airborne: handling.state.lift > 0, gliding: handling.state.gliding,
                warning: handling.wrongWay ? 'Wrong way' : recovery > 0 ? (elapsed < 0.66 ? 'Bad launch' : 'Rejoining track')
                    : launchHeld && elapsed < 0.9 ? 'Launch boost' : null,
            };
        },
        clearInput() { keys.clear(); },
        dispose() {
            releaseModels?.();
            releaseScenery();
            disposeObject(scene);
            paper.dispose();
        },
    };
}
