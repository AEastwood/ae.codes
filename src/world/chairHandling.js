import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const wrap = (angle) => THREE.MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI;
export const RACE_SPEED = 26;
export const BOOST_SPEED = 36;
export const SLOWED_SPEED = 11;
export const driftBoost = (charge) => charge >= 0.88 ? 1.55 : charge >= 0.63 ? 1 : charge >= 0.38 ? 0.56 : 0;

export function createDriftCharge() {
    let charge = 0;
    let turn = 0;
    let straightTime = 0;
    let spent = false;
    let nextBoostAt = -Infinity;
    let wasHeld = false;

    return {
        get charge() { return charge; },
        clear() { charge = 0; wasHeld = false; },
        step(dt, { held, steer, bend, distance, advance, grounded, onRoad }) {
            const released = wasHeld && !held;
            wasHeld = held;
            const direction = Math.abs(bend) >= 0.16 ? Math.sign(bend) : 0;
            if (direction && direction !== turn) {
                charge = 0;
                spent = false;
                turn = direction;
            }
            straightTime = Math.abs(bend) < 0.1 ? straightTime + dt : 0;
            if (straightTime > 0.24) {
                turn = 0;
                spent = false;
            }
            if (!grounded || !onRoad || spent || distance < nextBoostAt) {
                charge = 0;
                return 0;
            }
            if (released) {
                const boost = driftBoost(charge);
                charge = 0;
                if (!boost || !turn) return 0;
                spent = true;
                nextBoostAt = distance + 28;
                return boost;
            }
            if (held && direction && steer === direction && advance >= dt * 8) {
                charge = Math.min(1, charge + dt * 0.88);
            } else {
                charge = Math.max(0, charge - dt * 1.8);
            }
            return 0;
        },
    };
}

export function createChairHandling(curve, length, widthAt, startDistance, startLane, tuning = {}) {
    const count = Math.max(320, Math.ceil(length / 1.7));
    const spacing = length / count;
    const points = curve.getSpacedPoints(count);
    const state = { position: new THREE.Vector3(), heading: 0, speed: 0, distance: startDistance, lane: startLane, lift: 0, gliding: false };
    const velocity = new THREE.Vector2();
    const tangent = new THREE.Vector3();
    const centre = new THREE.Vector3();
    let segment = Math.floor(startDistance / spacing);
    let wrongWay = false;
    let verticalSpeed = 0;

    function place(distance, lane) {
        const u = THREE.MathUtils.euclideanModulo(distance, length) / length;
        curve.getPointAt(u, state.position);
        curve.getTangentAt(u, tangent);
        state.heading = Math.atan2(tangent.x, tangent.z);
        state.position.x += Math.cos(state.heading) * lane;
        state.position.z -= Math.sin(state.heading) * lane;
        state.lane = lane;
        segment = Math.floor(distance / spacing);
    }

    place(startDistance, startLane);

    function step(dt, { steer, throttle, brake, drifting, boost, slow, glide = false, surfaceGrip = 1, wind = 0 }) {
        const magnitude = velocity.length();
        const airborne = state.lift > 0;
        state.gliding = airborne && glide && state.speed > 7;
        const offTrack = !airborne && Math.abs(state.lane) > widthAt(state.distance) - 0.4;
        const topSpeed = (offTrack ? RACE_SPEED * 0.55 : slow ? SLOWED_SPEED : boost ? BOOST_SPEED : RACE_SPEED) * (tuning.pace ?? 1);
        const targetSpeed = airborne ? (throttle ? Math.max(topSpeed, state.speed) : state.speed * 0.96)
            : brake ? (state.speed > 0.2 ? 0 : -5.5) : throttle || boost ? topSpeed : 0;
        const speedChange = brake ? (state.speed > 0.2 ? 32 : 7) : targetSpeed > state.speed ? 14 * (tuning.launch ?? 1) : offTrack ? 18 : 7;
        state.speed += clamp(targetSpeed - state.speed, -speedChange * dt, speedChange * dt);
        const steerSpeed = clamp(state.speed / 3, -0.75, 1) * (airborne ? state.gliding ? 1.36 : 0.84
            : drifting ? 2.05 : THREE.MathUtils.lerp(1.7, 1.12, Math.min(1, Math.abs(state.speed) / 36)));
        state.heading = wrap(state.heading + steer * steerSpeed * dt);
        const grip = airborne ? state.gliding ? 4.9 : 2.1 : brake ? 12 : drifting ? 2.6 : offTrack ? 4.5 : 7.5;
        const response = 1 - Math.exp(-dt * grip * (tuning.grip ?? 1) * surfaceGrip);
        velocity.x += (Math.sin(state.heading) * state.speed - velocity.x) * response;
        velocity.y += (Math.cos(state.heading) * state.speed - velocity.y) * response;
        state.position.x += (velocity.x + wind) * dt;
        state.position.z += velocity.y * dt;

        let closest = Infinity;
        let chosen = segment;
        let fraction = 0;
        for (let candidate = segment - 12; candidate <= segment + 12; candidate += 1) {
            const index = THREE.MathUtils.euclideanModulo(candidate, count);
            const a = points[index];
            const b = points[index + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const t = clamp(((state.position.x - a.x) * dx + (state.position.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
            const distance = (state.position.x - a.x - dx * t) ** 2 + (state.position.z - a.z - dz * t) ** 2;
            if (distance >= closest) continue;
            closest = distance;
            chosen = candidate;
            fraction = t;
        }
        segment = chosen;
        const a = points[THREE.MathUtils.euclideanModulo(segment, count)];
        const b = points[THREE.MathUtils.euclideanModulo(segment, count) + 1];
        centre.lerpVectors(a, b, fraction);
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const nx = Math.cos(yaw);
        const nz = -Math.sin(yaw);
        state.position.y = centre.y;
        if (airborne) {
            verticalSpeed -= (state.gliding ? 5.7 : 13.5) * dt;
            if (state.gliding) verticalSpeed = Math.max(-2.6, verticalSpeed);
            state.lift = Math.max(0, state.lift + verticalSpeed * dt);
            if (state.lift === 0) {
                state.gliding = false;
                verticalSpeed = 0;
            }
        }
        state.lane = (state.position.x - centre.x) * nx + (state.position.z - centre.z) * nz;
        state.distance = (segment + fraction) * spacing;
        const width = widthAt(state.distance);
        const edge = clamp(state.lane, -width - 1.15, width + 1.15);
        if (edge !== state.lane) {
            state.position.x += nx * (edge - state.lane);
            state.position.z += nz * (edge - state.lane);
            const outward = velocity.x * nx + velocity.y * nz;
            if (Math.sign(outward) === Math.sign(state.lane)) {
                velocity.x -= nx * outward * 1.22;
                velocity.y -= nz * outward * 1.22;
                state.speed = Math.sign(state.speed) * Math.min(Math.abs(state.speed), Math.max(2.5, magnitude * 0.63));
            }
            state.lane = edge;
        }
        // Track progress follows adjacent segments, so cutting across the infield cannot skip a lap.
        wrongWay = Math.abs(wrap(state.heading - yaw)) > Math.PI * 0.58 && state.speed > 3;
    }

    return {
        state,
        step,
        get wrongWay() { return wrongWay; },
        launch(height = 0.85) {
            if (state.lift > 0 || state.speed < 7 || wrongWay) return false;
            state.lift = height;
            verticalSpeed = clamp(state.speed * 0.21, 2.8, 5.6);
            return true;
        },
        recover(distance = state.distance) {
            place(distance, 0);
            state.distance = distance;
            velocity.set(0, 0);
            state.speed = 0;
            state.lift = 0;
            state.gliding = false;
            verticalSpeed = 0;
            wrongWay = false;
        },
        hop() {
            if (state.lift > 0 || state.speed < 3) return;
            state.lift = 0.035;
            verticalSpeed = 1.35;
        },
    };
}
