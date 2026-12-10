import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HALL = 1.23;
const HEIGHT = 2.75;
const DOOR_WIDTH = 1.24;
const ROOMS = [
    ['parlor', 'Parlor', -1, 1, 0, '#897766'],
    ['mudroom', 'Mudroom', 1, 1, 0, '#7e7987'],
    ['study', 'Study', -1, -1, 0, '#606f6f'],
    ['kitchen', 'Kitchen', 1, -1, 0, '#839084'],
    ['bedroom', 'Main bedroom', -1, 1, -12, '#867c91'],
    ['bath', 'Bathroom', 1, 1, -12, '#70968f'],
    ['workshop', 'Workshop', -1, -1, -12, '#6f746b'],
    ['laundry', 'Laundry', 1, -1, -12, '#687781'],
];
const LARKSPUR = [
    ['guest', 'Guest bedroom', -1, 1, -30, '#807689', 'bedroom'],
    ['pantry', 'Pantry', 1, 1, -30, '#897e6b', 'mudroom'],
    ['office', 'Back office', -1, -1, -30, '#607273', 'study'],
    ['utility', 'Utility room', 1, -1, -30, '#687781', 'laundry'],
];
const ANNEX = [
    ['reception', 'Reception', 'study'], ['nurse', 'Nurse’s office', 'bath'],
    ['staff', 'Staff room', 'parlor'], ['server', 'Network closet', 'workshop'],
    ['english', 'English classroom', 'study'], ['maths', 'Mathematics classroom', 'study'],
    ['chemistry', 'Chemistry lab', 'workshop'], ['prep', 'Prep room', 'mudroom'],
    ['art', 'Art studio', 'workshop'], ['ceramics', 'Ceramics room', 'laundry'],
    ['music', 'Music classroom', 'study'], ['instrument', 'Instrument store', 'mudroom'],
    ['reading', 'Reading room', 'parlor'], ['archive', 'Archive', 'study'],
    ['history', 'History classroom', 'study'], ['geography', 'Geography classroom', 'study'],
    ['east', 'East washroom', 'bath'], ['west', 'West washroom', 'bath'],
    ['care', 'Caretaker’s office', 'workshop'], ['maintenance', 'Maintenance', 'laundry'],
    ['lockers', 'Locker room', 'mudroom'], ['lost', 'Lost property', 'mudroom'],
].map(([id, name, style], index) => [id, name, index % 2 ? 1 : -1, index % 4 < 2 ? 1 : -1,
    -12 * Math.floor(index / 4), ['#687479', '#7b7972', '#7b776e'][index % 3], style]);

export function buildInvestigationHouse({ map, random = () => 0.5 } = {}) {
    const duplex = map?.id === 'larkspur';
    const rooms = map?.id === 'annex' ? ANNEX : map?.id === 'larkspur' ? [...ROOMS, ...LARKSPUR] : ROOMS;
    const minZ = Math.min(...rooms.map((room) => room[4] + (room[3] < 0 ? -6.1 : -0.1)));
    const bounds = { minX: -6.1, maxX: 6.1, minZ, maxZ: 11.65 };
    const depth = 6.1 - minZ;
    const middle = (6.1 + minZ) / 2;
    const elevation = (z) => duplex ? THREE.MathUtils.clamp((-18 - z) / 6, 0, 1) * 3.1 : 0;
    const root = new THREE.Group();
    root.name = map?.name ?? 'Marsh Cottage';
    const materials = new Map();
    const cube = new THREE.BoxGeometry();
    const sphere = new THREE.SphereGeometry(1, 14, 10);
    const tube = new THREE.CylinderGeometry(1, 1, 1, 12);
    const plasterPixels = new Uint8Array(64 * 64 * 4);
    for (let i = 0; i < plasterPixels.length; i += 4) {
        const grain = Math.round(238 + 17 * Math.sin(i * 12.9898) * Math.cos(i * 0.731));
        plasterPixels.set([grain, grain, grain, 255], i);
    }
    const plaster = new THREE.DataTexture(plasterPixels, 64, 64);
    plaster.magFilter = THREE.LinearFilter;
    plaster.colorSpace = THREE.SRGBColorSpace;
    plaster.needsUpdate = true;
    const material = (color, emissive = false) => {
        const key = (emissive ? 'lit:' : '') + color;
        if (!materials.has(key)) {
            materials.set(key, emissive ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color }));
        }
        return materials.get(key);
    };
    const mesh = (parent, geometry, color, x, y, z, a, b, c, yaw = 0) => {
        const object = new THREE.Mesh(geometry, typeof color === 'string' ? material(color) : color);
        object.position.set(x, y, z);
        object.scale.set(a, b, c);
        object.rotation.y = yaw;
        parent.add(object);
        return object;
    };
    const box = (...args) => mesh(args[0], cube, ...args.slice(1));
    const cylinder = (...args) => mesh(args[0], tube, ...args.slice(1));
    const bulb = (parent, color, x, y, z, radius) => mesh(parent, sphere, material(color, true), x, y, z, radius, radius, radius);
    let powered = true;
    const house = { root, bounds, rooms: [], colliders: [], interactions: [], doors: [] };

    function updateRoomLights() {
        const litRooms = house.rooms.filter((room) => room.lit);
        for (const room of house.rooms) {
            const on = powered && room.lit;
            for (const light of room.lights) light.intensity = on ? 8.8 : 0;
            room.bulb.visible = on;
            room.switchLamp.visible = on;
        }
        // The breaker supports up to four active circuits.
        if (powered && litRooms.length > (map?.circuits ?? 4)) setPower(false);
    }

    function setPower(on) {
        powered = Boolean(on);
        updateRoomLights();
    }

    function roomAt({ x, z }) {
        return house.rooms.find((room) => x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ) ?? null;
    }

    function decorate(room, style, side, end, offset) {
        const parent = new THREE.Group();
        parent.position.z = offset;
        parent.position.y = elevation(offset);
        root.add(parent);
        const cornerX = side * 4.82;
        const cornerZ = end * 4.65;
        const rose = '#553f47';
        const wood = style === 'workshop' ? '#584c43' : '#574137';
        const brass = '#a98a53';
        const metal = '#637078';
        const dark = '#272b33';
        const cream = '#c5b9aa';
        for (let i = 0; i < 3; i += 1) {
            const x = side * (5.67 + random() * 0.17);
            const z = end * (0.45 + random() * 5.0);
            box(parent, i === 0 ? '#615e57' : '#8a7864', x, 0.032, z, 0.12, 0.055, 0.21, random() * Math.PI);
        }
        const obstacle = (x, z, w, d) => {
            house.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z + offset - d / 2, maxZ: z + offset + d / 2 });
        };
        const table = (x, z, w, d, height) => {
            box(parent, wood, x, height, z, w, 0.105, d);
            for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
                box(parent, wood, x + ix * (w / 2 - 0.07), height * 0.5, z + iz * (d / 2 - 0.07), 0.09, height, 0.09);
            }
            obstacle(x, z, w, d);
        };
        const cabinet = (x, z, w, d, height, color = wood) => {
            box(parent, color, x, height / 2, z, w, height, d);
            for (const ix of [-1, 1]) {
                box(parent, dark, x + ix * 0.22 * w, height / 2 + 0.045, z - end * (d / 2 + 0.008), w * 0.41, height * 0.80, 0.024);
                box(parent, brass, x + ix * w * 0.13, height * 0.6, z - end * (d / 2 + 0.026), 0.04, 0.13, 0.035);
            }
            obstacle(x, z, w, d);
        };
        const shelf = (x, z) => {
            box(parent, wood, x, 1.04, z + end * 0.20, 1.65, 2.08, 0.07);
            for (const ix of [-1, 1]) box(parent, wood, x + ix * 0.78, 1.04, z, 0.09, 2.08, 0.45);
            for (let tier = 0; tier < 5; tier += 1) {
                const y = 0.13 + tier * 0.465;
                box(parent, wood, x, y, z, 1.65, 0.07, 0.48);
                for (let column = 0; column < 7 && tier < 4; column += 1) {
                    const h = 0.18 + (column * 3 + tier) % 5 * 0.031;
                    box(parent, ['#715359', '#5f7477', '#877d51', '#535a70'][(tier + column) % 4], x - 0.65 + column * 0.16,
                        y + h / 2 + 0.05, z, 0.115, h, 0.23);
                }
            }
            obstacle(x, z, 1.65, 0.48);
        };
        const rug = (x, z, w, d, color) => {
            box(parent, color, x, 0.009, z, w, 0.014, d);
            box(parent, '#837169', x, 0.014, z, w * 0.84, 0.009, d * 0.79);
            box(parent, color, x, 0.019, z, w * 0.72, 0.008, d * 0.67);
        };
        if (['bath', 'laundry', 'kitchen'].includes(style)) {
            const tile = style === 'bath' ? ['#88918b', '#929c95'] : ['#6b706b', '#767c74'];
            const batches = tile.map((color, i) => new THREE.InstancedMesh(cube, material(color), i === 0 ? 50 : 49));
            const matrix = new THREE.Matrix4().makeScale(0.505, 0.01, 0.528);
            const indices = [0, 0];
            for (let row = 0; row < 11; row += 1) {
                for (let column = 0; column < 9; column += 1) {
                    const index = (row + column) % 2;
                    matrix.setPosition(side * (1.51 + column * 0.52), 0.009, end * (0.29 + row * 0.545));
                    batches[index].setMatrixAt(indices[index]++, matrix);
                }
            }
            parent.add(...batches);
        }
        if (style === 'parlor') {
            rug(side * 3.45, 3.3, 2.6, 2.7, '#65484b');
            box(parent, rose, cornerX, 0.32, cornerZ, 1.92, 0.51, 0.92);
            box(parent, rose, cornerX, 0.71, cornerZ + end * 0.395, 1.93, 0.74, 0.25);
            for (const ix of [-1, 1]) {
                box(parent, rose, cornerX + ix * 0.87, 0.59, cornerZ, 0.28, 0.40, 0.94);
                box(parent, '#786164', cornerX + ix * 0.42, 0.57, cornerZ - end * 0.06, 0.59, 0.12, 0.6);
            }
            obstacle(cornerX, cornerZ, 1.92, 1.00);
            table(side * 3.1, end * 5.1, 0.83, 0.69, 0.58);
            cylinder(parent, brass, side * 3.1, 0.72, end * 5.1, 0.12, 0.22, 0.12);
            const fireplaceX = -5.79, fireplaceZ = 2.0;
            box(parent, '#332927', fireplaceX, 0.56, fireplaceZ, 0.29, 1.1, 1.10);
            box(parent, '#17191b', fireplaceX + 0.15, 0.40, fireplaceZ, 0.025, 0.59, 0.67);
            box(parent, wood, fireplaceX, 1.13, fireplaceZ, 0.47, 0.12, 1.37);
            box(parent, '#625a54', fireplaceX + 0.23, 0.055, fireplaceZ, 0.57, 0.11, 1.22);
            obstacle(fireplaceX + 0.23, fireplaceZ, 0.57, 1.22);
        } else if (style === 'study' || style === 'workshop') {
            shelf(cornerX, end * 5.51);
            table(side * 4.73, end * 2.15, 1.52, 0.68, 0.76);
            for (let i = 0; i < 4; i += 1) {
                box(parent, cream, side * 4.55 + i * 0.03, 0.84 + i * 0.015, end * 2.12, 0.24, 0.018, 0.18, i * 0.13);
            }
            const neck = cylinder(parent, dark, side * 5.02, 1, end * 2.23, 0.03, 0.43, 0.03);
            neck.rotation.z = 0.28;
            cylinder(parent, brass, side * 4.96, 1.24, end * 2.23, 0.16, 0.09, 0.16);
            if (style === 'workshop') {
                box(parent, metal, side * 5.92, 1.19, end * 1.42, 0.12, 1.16, 0.55);
                for (let y = 0.82; y <= 1.53; y += 0.23) box(parent, dark, side * 5.85, y, end * 1.42, 0.03, 0.045, 0.47);
            }
        } else if (style === 'kitchen' || style === 'laundry' || style === 'bath') {
            cabinet(cornerX, end * 5.32, 1.85, 0.78, 0.84, style === 'bath' ? '#8c928a' : '#68777b');
            box(parent, cream, cornerX, 0.87, end * 5.32, 1.9, 0.07, 0.82);
            box(parent, metal, cornerX + 0.30, 0.913, end * 5.35, 0.59, 0.021, 0.49);
            box(parent, dark, cornerX + 0.30, 0.926, end * 5.35, 0.46, 0.014, 0.38);
            cylinder(parent, metal, cornerX + 0.30, 1.03, end * 5.59, 0.037, 0.20, 0.037);
            box(parent, metal, cornerX + 0.30, 1.14, end * 5.53, 0.072, 0.045, 0.17);
            if (style === 'bath') {
                const x = side * 4.98, z = end * 2.25;
                box(parent, cream, x, 0.21, z, 0.78, 0.42, 1.56);
                box(parent, '#9faea5', x, 0.425, z, 0.64, 0.016, 1.39);
                for (const edge of [-1, 1]) {
                    box(parent, cream, x + edge * 0.353, 0.46, z, 0.084, 0.10, 1.57);
                    box(parent, cream, x, 0.46, z + edge * 0.74, 0.725, 0.10, 0.085);
                }
                cylinder(parent, metal, x, 0.58, z + end * 0.69, 0.037, 0.18, 0.037);
                box(parent, '#8d9c92', cornerX, 1.48, end * 5.89, 0.78, 0.66, 0.042);
                obstacle(x, z, 0.8, 1.58);
            } else {
                cabinet(side * 5.20, end * 1.52, 0.91, 0.86, style === 'kitchen' ? 1.89 : 1, '#c2b7ab');
                if (style === 'laundry') {
                    const drum = cylinder(parent, metal, side * 5.20, 0.58, end * 1.52 - end * 0.455, 0.29, 0.055, 0.29);
                    drum.rotation.x = Math.PI / 2;
                    const glass = cylinder(parent, dark, side * 5.20, 0.58, end * 1.52 - end * 0.486, 0.222, 0.025, 0.222);
                    glass.rotation.x = Math.PI / 2;
                } else {
                    const x = side * 3.25, z = end * 5.29;
                    cabinet(x, z, 0.78, 0.74, 0.83, '#89837d');
                    box(parent, dark, x, 0.86, z, 0.78, 0.05, 0.73);
                    for (const dx of [-0.19, 0.19]) for (const dz of [-0.16, 0.16]) {
                        cylinder(parent, metal, x + dx, 0.897, z + dz, 0.10, 0.024, 0.10);
                    }
                    for (let i = -1; i <= 1; i += 1) cylinder(parent, brass, x + i * 0.13, 0.92, z - end * 0.30, 0.034, 0.033, 0.034);
                }
            }
        } else if (style === 'bedroom') {
            rug(side * 3.4, 2.9, 2.7, 2.5, '#6a537a');
            const x = side * 4.82;
            const z = end * 4.45;
            box(parent, wood, x, 0.22, z, 1.45, 0.25, 2.19);
            box(parent, cream, x, 0.43, z, 1.39, 0.2, 2.06);
            box(parent, rose, x, 0.55, z - end * 0.21, 1.40, 0.07, 1.55);
            box(parent, wood, x, 0.5, z + end * 1.09, 1.49, 0.94, 0.13);
            for (const ix of [-1, 1]) {
                box(parent, cream, x + ix * 0.31, 0.575, z + end * 0.65, 0.55, 0.14, 0.43, ix * 0.07);
            }
            obstacle(x, z, 1.49, 2.26);
            table(side * 3.6, end * 5.09, 0.56, 0.51, 0.57);
        } else {
            for (let index = 0; index < 4; index += 1) {
                const x = side * (4.15 + index % 2 * 0.78);
                const z = end * 5.1;
                const y = 0.28 + Math.floor(index / 2) * 0.53;
                box(parent, '#8a6e50', x, y, z, 0.68, 0.52, 0.60, index * 0.075);
                box(parent, '#564f46', x, y + 0.267, z, 0.09, 0.009, 0.59, index * 0.075);
                if (index < 2) obstacle(x, z, 0.70, 0.64);
            }
            box(parent, wood, side * 5.96, 1.68, 3.47, 0.07, 0.15, 1.39);
            for (let hook = 0; hook < 4; hook += 1) {
                const z = 2.98 + hook * 0.33;
                bulb(parent, brass, side * 5.87, 1.67, z, 0.035);
                if (hook % 2 === 0) box(parent, hook === 0 ? '#465e55' : '#645147', side * 5.84, 1.31, z, 0.14, 0.59, 0.27);
            }
        }
        if (['mudroom', 'bedroom', 'workshop'].includes(style)) {
            const x = side * 5.36;
            const z = end * 0.73;
            box(parent, wood, x + side * 0.50, 0.95, z, 0.08, 1.90, 0.81);
            for (const dz of [-0.42, 0.42]) box(parent, wood, x, 0.97, z + dz, 1, 1.93, 0.08);
            box(parent, wood, x, 1.95, z, 1, 0.1, 0.88);
            for (const offset of [-0.2, 0.2]) box(parent, wood, x - side * 0.49, 0.98, z + offset, 0.05, 1.87, 0.38);
            bulb(parent, brass, x - side * 0.525, 1.04, z + 0.26, 0.036);
            house.interactions.push({ id: room.id + '-hide', kind: 'hide', label: 'Hide in cupboard', x: x - side * 0.77, z: z + offset,
                target: { x: x + side * 0.15, z: z + offset, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 }, room });
            obstacle(x, z, 0.98, 0.88);
        }
    }

    const group = root;
    const trim = '#49424a';
    const wallMaterials = new Map();
    function wall(color, x, z, w, d, h = HEIGHT, y = h / 2, base = elevation(z)) {
        if (!wallMaterials.has(color)) wallMaterials.set(color, new THREE.MeshLambertMaterial({ color, map: plaster }));
        box(root, wallMaterials.get(color), x, base + y, z, w, h, d);
        if (y !== h / 2) return;
        house.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
        box(root, trim, x, base + 0.078, z, w + 0.036, 0.146, d + 0.036);
        box(root, '#a29483', x, base + HEIGHT - 0.07, z, w + 0.055, 0.14, d + 0.055);
    }
    const wings = duplex ? [[-5.95, 24.1], [-30.05, 12.1]] : [[middle, depth]];
    for (const [z, length] of wings) {
        box(root, '#867466', 0, elevation(z) - 0.10, z, 12.2, 0.2, length);
        box(root, '#595455', 0, elevation(z) + HEIGHT, z, 12.2, 0.10, length);
        for (const side of [-1, 1]) wall('#867466', side * 6.11, z, 0.16, length);
    }
    for (let i = 0; i < Math.floor(depth / 0.635); i += 1) {
        const z = 5.78 - i * 0.635;
        if (duplex && z < -17.7 && z > -24.31) continue;
        box(root, i % 3 ? '#867466' : '#796a5e', 0, elevation(z) + 0.002, z, 12.14, 0.011, 0.62);
    }
    for (const side of [-1, 1]) {
        wall('#6c7069', side * 3.37, 6.11, 5.47, 0.16);
        for (let z = 0; z > minZ + 0.2; z -= 6) wall('#867466', side * 3.68, z, 4.86, 0.13);
    }
    if (duplex) for (let step = 0; step < 18; step += 1) {
        const z = -18 - (step + 0.5) / 3;
        const y = elevation(z);
        box(root, '#635346', 0, y - 0.09, z, HALL * 2, 0.18, 0.34);
        box(root, '#4d4139', 0, y + HEIGHT, z, HALL * 2, 0.14, 0.35);
        for (const side of [-1, 1]) wall('#73665f', HALL * side, z, 0.125, 0.35);
    }
    wall('#6c7069', 0, minZ, 12.32, 0.16);
    wall('#6c7069', 0, 6.11, 1.27, 0.16, 0.62, 2.46);

    function lighting(room, x, z, sx, sz, switchSide = Math.sign(sx)) {
        const floorY = elevation(z);
        const lamp = new THREE.PointLight('#ffd6a5', 0, 9, 2);
        lamp.position.set(x, floorY + HEIGHT - 0.39, z);
        group.add(lamp);
        cylinder(group, '#68626b', x, floorY + HEIGHT - 0.074, z, 0.23, 0.12, 0.23);
        room.lights = [lamp];
        room.bulb = bulb(group, '#ffdc9f', x, floorY + HEIGHT - 0.148, z, 0.125);
        box(group, '#aba496', sx, elevation(sz) + 1.16, sz, 0.065, 0.13, 0.094);
        room.switchLamp = bulb(group, '#d6b078', sx + switchSide * 0.04, elevation(sz) + 1.175, sz, 0.017);
        house.interactions.push({ id: room.id + '-switch', kind: 'switch', x: sx + switchSide * 0.31, z: sz, room,
            get label() { return room.lit ? 'Turn light off' : 'Turn light on'; },
            act() { room.lit = !room.lit; updateRoomLights(); } });
    }

    for (const [id, name, side, end, offset, color, style = id] of rooms) {
        const dz = offset + end * 2.48;
        const half = DOOR_WIDTH / 2;
        const min = offset + (end < 0 ? -6.02 : 0);
        const max = offset + (end < 0 ? 0 : 6.02);
        const x = side * HALL;
        wall(color, x, (min + dz - half) / 2, 0.14, dz - half - min);
        wall(color, x, (dz + half + max) / 2, 0.14, max - dz - half);
        wall(color, x, dz, 0.14, DOOR_WIDTH, HEIGHT - 2.08, (HEIGHT + 2.08) / 2);
        const floorY = elevation(dz);
        for (const edge of [-half, half]) box(group, '#73645c', x, floorY + 1.05, dz + edge, 0.19, 2.10, 0.056);
        box(group, '#73645c', x, floorY + 2.08, dz, 0.19, 0.06, DOOR_WIDTH);
        const door = new THREE.Group();
        door.userData.movingDoor = true;
        door.position.set(x, floorY, dz - half + 0.045);
        group.add(door);
        const width = DOOR_WIDTH - 0.095;
        box(door, '#6e5144', 0, 1.04, width / 2, 0.052, 2.07, width);
        for (const panelY of [0.51, 1.51]) box(door, '#795b4b', side * 0.034, panelY, width / 2, 0.018, 0.70, width - 0.20);
        for (const knobSide of [-1, 1]) bulb(door, '#b28e58', knobSide * 0.062, 1.01, width - 0.13, 0.036);
        const surfaces = new Map();
        for (const part of door.children) {
            const pieces = surfaces.get(part.material) ?? [];
            pieces.push(part);
            surfaces.set(part.material, pieces);
        }
        for (const [surface, pieces] of surfaces) {
            if (pieces.length < 2) continue;
            const shapes = pieces.map((part) => {
                part.updateMatrix();
                return part.geometry.clone().applyMatrix4(part.matrix);
            });
            const merged = mergeGeometries(shapes);
            shapes.forEach((shape) => shape.dispose());
            door.remove(...pieces);
            door.add(new THREE.Mesh(merged, surface));
        }
        const collider = {};
        house.colliders.push(collider);
        const room = { id, name, minX: side < 0 ? -6.02 : HALL, maxX: side < 0 ? -HALL : 6.02,
            minZ: min, maxZ: max, center: { x: side * 3.4, z: dz }, evidence: { x: side * 2.38, z: dz + end * 0.73 },
            entrance: { x, z: dz }, lit: false };
        house.rooms.push(room);
        lighting(room, side * 3.64, offset + end * 3.1, x + side * 0.076, dz + end * 0.85);
        decorate(room, style, side, end, offset);
        let opening = 0;
        let target = 0;
        const node = { id: id + '-door', kind: 'door', x, z: dz, room,
            setShadow(enabled) { door.children.forEach((part) => { part.castShadow = enabled; }); },
            get label() { return target >= 0.5 ? 'Close door' : 'Open door'; },
            get open() { return target >= 0.5; },
            act() { target = target >= 0.5 ? 0 : 1; },
            drag(delta) { target = THREE.MathUtils.clamp(target + delta, 0, 1); },
            ensureOpen() { target = 1; },
            update(dt) {
                opening = THREE.MathUtils.lerp(opening, target, 1 - Math.exp(-dt * 9));
                const angle = opening * side * Math.PI / 2;
                door.rotation.y = angle;
                const px = door.position.x + Math.sin(angle) * width;
                const pz = door.position.z + Math.cos(angle) * width;
                Object.assign(collider, {
                    minX: Math.min(px, door.position.x) - 0.033, maxX: Math.max(px, door.position.x) + 0.033,
                    minZ: Math.min(pz, door.position.z) - 0.033, maxZ: Math.max(pz, door.position.z) + 0.033,
                });
            } };
        node.update(0);
        room.door = node;
        house.doors.push(node);
        house.interactions.push(node);
    }
    const hall = { id: 'gallery', name: 'Hallway', minX: -HALL, maxX: HALL,
        minZ, maxZ: 6.02, center: { x: 0, z: middle }, lit: true };
    house.rooms.push(hall);
    lighting(hall, 0, -5, 1.13, 0.95, -1);
    for (let z = 2.3; z > minZ + 0.8; z -= 6) {
        if (duplex && z < -17 && z > -25) continue;
        const base = elevation(z);
        const lamp = new THREE.PointLight('#ffd6a5', 0, 7, 2);
        lamp.position.set(0, base + HEIGHT - 0.31, z);
        root.add(lamp);
        hall.lights.push(lamp);
        cylinder(root, '#665e57', 0, base + HEIGHT - 0.10, z, 0.25, 0.16, 0.25);
        box(root, '#61423f', 0, base + 0.016, z, 1.15, 0.024, 2.75);
        for (const side of [-1, 1]) {
            box(root, '#b09970', side * 0.50, base + 0.029, z, 0.026, 0.006, 2.66);
            const pictureZ = z + 2.3;
            const halfFrame = 0.33;
            const wallX = side * HALL;
            const hasWall = house.colliders.some((wall) => wall.minX <= wallX && wall.maxX >= wallX
                && wall.maxX - wall.minX < 0.2
                && wall.minZ <= pictureZ - halfFrame - 0.10 && wall.maxZ >= pictureZ + halfFrame + 0.10);
            const nearDoor = house.doors.some((door) => door.x === wallX
                && Math.abs(door.z - pictureZ) < DOOR_WIDTH / 2 + halfFrame + 0.10);
            if (!hasWall || nearDoor) continue;
            const pictureY = elevation(pictureZ) + 1.62;
            box(root, '#41312a', side * (HALL - 0.09), pictureY, pictureZ, 0.06, 0.5, 0.66);
            box(root, '#777367', side * (HALL - 0.129), pictureY, pictureZ, 0.026, 0.39, 0.55);
        }
    }
    for (const [id, , side, end, offset] of rooms) {
        if (['workshop', 'laundry', 'mudroom'].includes(id)) continue;
        const x = side * 5.985;
        const z = offset + end * 3.24;
        const base = elevation(z);
        box(root, '#3b3436', x, base + 1.59, z, 0.19, 1.12, 1.69);
        box(root, material('#334864', true), x - side * 0.102, base + 1.59, z, 0.016, 1.00, 1.56);
        box(root, '#49414b', x - side * 0.116, base + 1.59, z, 0.03, 1.04, 0.052);
        box(root, '#49414b', x - side * 0.116, base + 1.59, z, 0.03, 0.052, 1.61);
        box(root, '#877869', x - side * 0.13, base + 1.015, z, 0.24, 0.08, 1.82);
        if (id === 'bedroom' || id === 'parlor') {
            box(root, '#342720', x - side * 0.19, 2.19, z, 0.052, 0.049, 2.08);
            for (const edge of [-1, 1]) for (let fold = 0; fold < 5; fold += 1) {
                box(root, fold % 2 ? '#685662' : '#5d4d57', x - side * (0.15 + (fold % 2) * 0.024),
                    base + 1.49, z + edge * (0.68 + fold * 0.061), 0.082, 1.28, 0.074);
            }
        }
    }
    const breakerRoom = house.rooms.find((room) => room.id === (map?.id === 'annex' ? 'care' : 'workshop'));
    const breakerZ = breakerRoom.center.z + 0.78;
    box(root, '#535962', -5.95, 1.35, breakerZ, 0.13, 0.54, 0.47);
    for (const y of [1.23, 1.36, 1.49]) box(root, '#22262d', -5.871, y, breakerZ, 0.026, 0.055, 0.37);
    bulb(root, '#dd784d', -5.851, 1.55, breakerZ, 0.027);
    house.interactions.push({ id: 'breaker', kind: 'breaker', x: -5.54, z: breakerZ, room: breakerRoom,
        get label() { return powered ? 'Switch breaker off' : 'Restore breaker power'; }, act() { setPower(!powered); } });
    const exit = { id: 'exit', kind: 'exit', label: 'Open van terminal', x: 0, z: 10.86 };
    box(root, '#333935', 0, -0.07, 8.86, 12.2, 0.14, 5.57);
    const van = new THREE.Group();
    van.name = 'Investigation van';
    root.add(van);
    const paint = new THREE.MeshStandardMaterial({ color: '#d0d4ca', metalness: 0.38, roughness: 0.48 });
    const glass = new THREE.MeshStandardMaterial({ color: '#303c48', metalness: 0.38, roughness: 0.23 });
    box(van, paint, 0, 2.25, 10.2, 2.63, 0.12, 3.0);
    box(van, '#252a2d', 0, 0.035, 10.2, 2.63, 0.073, 2.99);
    box(van, '#43484a', 0, 1.1, 11.57, 2.63, 2.23, 0.1);
    box(van, paint, 0, 0.93, 12.46, 2.58, 1.84, 1.85);
    box(van, paint, 0, 0.61, 13.55, 2.54, 1.20, 0.65);
    box(van, glass, 0, 1.52, 13.36, 2.05, 0.64, 0.07).rotation.x = 0.31;
    box(van, '#22292e', 0, 0.45, 13.88, 2.61, 0.19, 0.16);
    box(van, '#324044', 0, 0.72, 13.89, 1.25, 0.28, 0.05);
    for (let slat = 0; slat < 4; slat += 1) box(van, '#737c79', 0, 0.64 + slat * 0.055, 13.925, 1.14, 0.015, 0.016);
    for (const side of [-1, 1]) {
        box(van, paint, side * 1.28, 1.12, 10.17, 0.11, 2.24, 2.90);
        house.colliders.push({ minX: side * 1.28 - 0.055, maxX: side * 1.28 + 0.055, minZ: 8.72, maxZ: 11.62 });
        box(van, '#304743', side * 1.341, 1.0, 10.18, 0.019, 0.30, 2.91);
        box(van, glass, side * 1.296, 1.52, 12.37, 0.038, 0.52, 1.01);
        box(van, '#232a2d', side * 1.328, 1.12, 12.38, 0.041, 0.04, 0.22);
        box(van, '#353a39', side * 1.47, 1.51, 13.01, 0.23, 0.15, 0.12);
        box(van, material('#dcebd5', true), side * 0.97, 0.83, 13.9, 0.35, 0.16, 0.045);
        for (const z of [9.44, 12.96]) {
            cylinder(van, '#191c1f', side * 1.30, 0.38, z, 0.74, 0.27, 0.74).rotation.z = Math.PI / 2;
            cylinder(van, '#697674', side * 1.447, 0.38, z, 0.39, 0.035, 0.39).rotation.z = Math.PI / 2;
        }
        const rearDoor = new THREE.Group();
        rearDoor.position.set(side * 1.27, 0, 8.72);
        rearDoor.rotation.y = -side * 1.69;
        van.add(rearDoor);
        box(rearDoor, paint, -side * 0.63, 1.13, 0, 1.25, 2.24, 0.10);
        box(rearDoor, glass, -side * 0.63, 1.66, 0.058, 0.90, 0.48, 0.025);
        box(rearDoor, material('#993e40', true), -side * 0.12, 0.58, 0.064, 0.12, 0.34, 0.038);
    }
    box(van, '#22292e', 0, 0.085, 8.55, 2.30, 0.16, 0.36);
    box(van, '#293334', 0, 0.78, 11.29, 1.60, 0.12, 0.53);
    box(van, '#1b2226', 0, 1.45, 11.48, 0.87, 0.53, 0.09);
    box(van, material('#467f77', true), 0, 1.45, 11.425, 0.75, 0.42, 0.022);
    box(van, '#232e30', -1.20, 1.23, 10.13, 0.05, 1.36, 2.33);
    for (let rack = 0; rack < 3; rack += 1) {
        box(van, '#3d4948', -1.06, 0.73 + rack * 0.43, 10.13, 0.30, 0.042, 2.32);
        box(van, '#83938b', -0.904, 0.747 + rack * 0.43, 10.13, 0.027, 0.065, 2.32);
    }
    const vanLight = new THREE.PointLight('#b7ecd8', 4, 5);
    vanLight.position.set(0, 1.98, 10.47);
    root.add(vanLight);
    const barrier = { minX: -0.69, maxX: 0.69, minZ: 6.02, maxZ: 6.22 };
    const hinge = new THREE.Group();
    hinge.userData.movingDoor = true;
    hinge.name = 'Front door';
    hinge.position.set(-0.59, 0, 6.11);
    root.add(hinge);
    box(hinge, '#615143', 0.59, 1.075, 0, 1.18, 2.15, 0.068);
    for (const side of [-1, 1]) {
        for (const y of [0.52, 1.49]) box(hinge, '#493b31', 0.59, y, side * 0.039, 0.87, 0.76, 0.019);
        bulb(hinge, '#b28e58', 1.04, 0.99, side * 0.068, 0.043);
        box(root, '#8a7866', side * 0.628, 1.10, 6.11, 0.085, 2.20, 0.23);
    }
    box(root, '#8a7866', 0, 2.16, 6.11, 1.32, 0.085, 0.23);
    let locked = false, opening = 0, target = 0;
    const frontDoor = { id: 'front-door', kind: 'door', x: 0, z: 6.11,
        get locked() { return locked; },
        get label() { return locked ? 'Front door locked' : target >= 0.5 ? 'Close front door' : 'Open front door'; },
        act() { if (!locked) target = target >= 0.5 ? 0 : 1; },
        drag(delta) { if (!locked) target = THREE.MathUtils.clamp(target + delta, 0, 1); },
        update(dt) {
            opening = THREE.MathUtils.lerp(opening, target, 1 - Math.exp(-dt * 10));
            if (Math.abs(opening - target) < 0.002) opening = target;
            const angle = opening * Math.PI / 2;
            hinge.rotation.y = angle;
            Object.assign(barrier, {
                minX: hinge.position.x - 0.045, maxX: hinge.position.x + 1.18 * Math.cos(angle) + 0.045,
                minZ: hinge.position.z - 1.18 * Math.sin(angle) - 0.045, maxZ: hinge.position.z + 0.045,
            });
        },
    };
    house.colliders.push(barrier);
    frontDoor.update(0);
    house.interactions.push(exit, frontDoor);
    updateRoomLights();
    const dynamic = new Set(house.rooms.flatMap((room) => [room.bulb, room.switchLamp]));
    for (const door of root.children.filter((item) => item.userData.movingDoor)) {
        door.traverse((item) => dynamic.add(item));
    }
    root.updateMatrixWorld(true);
    const staticBatches = new Map();
    root.traverse((item) => {
        if (!item.isMesh || item.isInstancedMesh || dynamic.has(item)) return;
        const key = item.material.uuid + item.geometry.uuid;
        const batch = staticBatches.get(key) ?? [];
        batch.push(item);
        staticBatches.set(key, batch);
    });
    for (const meshes of staticBatches.values()) {
        if (meshes.length < 2) continue;
        const { material: surface, geometry } = meshes[0];
        const batch = new THREE.InstancedMesh(geometry, surface, meshes.length);
        batch.receiveShadow = true;
        meshes.forEach((item, index) => {
            batch.setMatrixAt(index, item.matrixWorld);
            item.removeFromParent();
        });
        root.add(batch);
    }

    return {
        ...house, spawn: { x: 0, z: 10.53, yaw: Math.PI }, exit, roomAt, setPower, elevation,
        setShadowRange(x, z) {
            for (const door of house.doors) door.setShadow(Math.hypot(door.x - x, door.z - z) < 4);
        },
        frontDoor,
        lockEntrance(next) {
            if (locked === next) return;
            locked = next;
            if (locked) {
                opening = 0;
                target = 0;
                frontDoor.update(0);
            }
        },
        get powered() { return powered; },
        update(dt) {
            frontDoor.update(dt);
            house.doors.forEach((door) => door.update(dt));
        },
    };
}
