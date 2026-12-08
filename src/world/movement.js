// Floor-plane maths for walking around the room. Positions are { x, z }; boxes are { minX, maxX, minZ, maxZ }.

export const PLAYER_RADIUS = 0.26;
export const WALK_SPEED = 1.75;
// Must match WALK_LEN / WALK_STRIDE in scripts/character/build_character.py so feet don't skate
export const WALK_CYCLE_SECONDS = 1.05;
export const WALK_CYCLE_METRES = 1.1;

// Playback rate for the walk clip at a given ground speed
export function walkTimeScale(speed) {
    return speed / (WALK_CYCLE_METRES / WALK_CYCLE_SECONDS);
}

/*
  Held keys -> unit direction on the floor, relative to where the camera looks. The camera sits at
  `cameraYaw` around its target (yaw 0 = behind on +z looking towards -z), so "forward" walks away from it.
*/
export function inputDirection(keys, cameraYaw) {
    const forward = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
    const right = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (!forward && !right) return null;
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const x = -sin * forward + cos * right;
    const z = -cos * forward - sin * right;
    const length = Math.hypot(x, z);
    return { x: x / length, z: z / length };
}

// Unit direction from one point to another, and how far apart they are
export function directionTo(from, to) {
    const x = to.x - from.x;
    const z = to.z - from.z;
    const distance = Math.hypot(x, z);
    if (distance < 1e-6) return { x: 0, z: 0, distance: 0 };
    return { x: x / distance, z: z / distance, distance };
}

// The model faces +z at yaw 0
export function yawOf(direction) {
    return Math.atan2(direction.x, direction.z);
}

// Wraps an angle into [-PI, PI)
export function wrapAngle(angle) {
    let a = (angle + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
}

// Turns `current` towards `target` by at most `maxStep` radians, the short way round
export function turnTowards(current, target, maxStep) {
    const delta = wrapAngle(target - current);
    if (Math.abs(delta) <= maxStep) return target;
    return current + Math.sign(delta) * maxStep;
}

// Closest distance from a point to a box (0 inside)
export function distanceToBox(point, box) {
    const dx = Math.max(box.minX - point.x, 0, point.x - box.maxX);
    const dz = Math.max(box.minZ - point.z, 0, point.z - box.maxZ);
    return Math.hypot(dx, dz);
}

// Pushes a circle out of one box, along the shortest way out
function pushOutOfBox(point, radius, box) {
    const cx = Math.min(Math.max(point.x, box.minX), box.maxX);
    const cz = Math.min(Math.max(point.z, box.minZ), box.maxZ);
    const dx = point.x - cx;
    const dz = point.z - cz;
    const distance = Math.hypot(dx, dz);

    if (distance > 0) {
        if (distance >= radius) return point;
        const push = radius - distance;
        return { x: point.x + (dx / distance) * push, z: point.z + (dz / distance) * push };
    }
    // Centre is inside the box: leave by the nearest side
    const exits = [
        { x: box.minX - radius, z: point.z, cost: point.x - box.minX },
        { x: box.maxX + radius, z: point.z, cost: box.maxX - point.x },
        { x: point.x, z: box.minZ - radius, cost: point.z - box.minZ },
        { x: point.x, z: box.maxZ + radius, cost: box.maxZ - point.z },
    ];
    exits.sort((a, b) => a.cost - b.cost);
    return { x: exits[0].x, z: exits[0].z };
}

/*
  Keeps a circle of `radius` inside the room `bounds` and out of every box, sliding along whatever
  it hits. A few passes settle corners where two boxes meet.
*/
export function resolveCollisions(point, radius, boxes, bounds) {
    let p = { x: point.x, z: point.z };
    for (let pass = 0; pass < 4; pass += 1) {
        for (const box of boxes) p = pushOutOfBox(p, radius, box);
        p.x = Math.min(Math.max(p.x, bounds.minX + radius), bounds.maxX - radius);
        p.z = Math.min(Math.max(p.z, bounds.minZ + radius), bounds.maxZ - radius);
    }
    return p;
}

// Moves `value` towards `target` at `rate` per second, never overshooting
export function approach(value, target, rate, dt) {
    const step = rate * dt;
    if (Math.abs(target - value) <= step) return target;
    return value + Math.sign(target - value) * step;
}

// Smooth 0..1 ease for camera moves
export function easeInOutCubic(t) {
    const x = Math.min(Math.max(t, 0), 1);
    return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

/*
  How far back the camera has to sit, square on, for a `width` x `height` rectangle to fill the view
  with a little margin, whatever the window's shape.
*/
export function fitDistance(width, height, verticalFovDeg, aspect, margin = 1.06) {
    const tan = Math.tan((verticalFovDeg * Math.PI) / 360);
    const forHeight = height / 2 / tan;
    const forWidth = width / 2 / (tan * aspect);
    return Math.max(forHeight, forWidth) * margin;
}
