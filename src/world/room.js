import * as THREE from 'three';
import demonDaysPoster from '../assets/gorillaz-demon-days.png';
import manchesterWindow from '../assets/manchester-apartment-view.webp';
import { buildAlienLab, PASSAGE_WIDTH, PASSAGE_Z } from './alienLab';
import { buildRayGunTrophy } from './alienArena';
import { buildPurpleGuitar } from './guitar/instrument';
import { buildHaunting } from './hauntedDoor';
import { distanceToBox, PLAYER_RADIUS } from './movement';
import { RECORDS } from './records';
import { createOutlineMaterial, hullGeometry } from './toon';

/*
  My room, built from code: a cel-shaded bedroom studio with a standing desk and computer against the
  back wall. Everything sits on a 9 x 7 m floor centred on the origin; +z is the front of the room.
*/
export const ROOM = { width: 9, depth: 7, height: 3 };
const W = ROOM.width;
const D = ROOM.depth;
const H = ROOM.height;
const T = 0.16;              // wall thickness
const BACK = -D / 2;         // z of the back wall's inside face

// Props hidden from the camera go on this layer: out of view and clicks, still in the shadow map
export const HIDDEN_LAYER = 1;

export const BOUNDS = { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 };

const DESK = { x: 0.6, width: 2.25, depth: 0.76, top: 0.82 };
const TURNTABLE = { x: W / 2 - 0.53, z: 0.03 };
const TURNTABLE_SPEAKER_SPACING = 1.095;
const WALL_EQUALIZER = { x: 0.28, y: 1.72, width: 1.96 };
// XG49WCR active panel: 32:9 with an 1800 mm horizontal curve.
const SCREEN = { width: 1.17, height: 1.17 * 9 / 32, radius: 1.8, y: DESK.top + 0.34, z: BACK + 0.235 };

const screenCurve = (x) => SCREEN.radius - Math.sqrt(SCREEN.radius ** 2 - x ** 2);

function curveMonitor(geometry) {
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i += 1) positions.setZ(i, positions.getZ(i) + screenCurve(positions.getX(i)));
    geometry.computeVertexNormals();
    return geometry;
}

const COLOURS = {
    wall: '#5a4766', wallTrim: '#3b2d45', floor: '#8a5a3c', ink: '#060d0d',
    deskTop: '#7a4b2e', metal: '#262c31', plastic: '#1b1f22', bezel: '#14181a',
    rug: '#2c6f68', rugEdge: '#e2dccb',
    wood: '#9b6a43', woodDark: '#5e3b24', pot: '#b4602c', leaf: '#3f8f3a', leafDark: '#2b6a2c',
    lampShade: '#f2e3c2', amp: '#1d1d1f', ampGrille: '#3a3a3c', guitar: '#c0392b', curtain: '#8e3b46', blindCase: '#e8e4da',
};

// Tiny seeded random so the books and planks come out the same every visit
function seeded(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function canvasTexture(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d'), width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
}

function floorTexture() {
    const random = seeded(7);
    const texture = canvasTexture(1024, 1024, (ctx, w, h) => {
        const rows = 8;
        const plankH = h / rows;
        const tones = ['#8a5a3c', '#93633f', '#7f5236', '#9a6844', '#86583a'];
        for (let r = 0; r < rows; r += 1) {
            let x = -random() * 400;
            while (x < w) {
                const len = 300 + random() * 380;
                ctx.fillStyle = tones[Math.floor(random() * tones.length)];
                ctx.fillRect(x, r * plankH, len, plankH);
                ctx.fillStyle = 'rgba(40, 20, 10, 0.18)';
                for (let g = 0; g < 3; g += 1) {
                    ctx.fillRect(x + 20, r * plankH + 18 + random() * (plankH - 36), len - 40, 2);
                }
                ctx.fillStyle = '#3a2416';
                ctx.fillRect(x + len - 3, r * plankH, 4, plankH);
                x += len;
            }
            ctx.fillStyle = '#3a2416';
            ctx.fillRect(0, r * plankH, w, 5);
        }
    });
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(W / 2.4, D / 2.4);
    return texture;
}

function windowViewMaterial() {
    const uniforms = {
        panorama: { value: new THREE.TextureLoader().load(manchesterWindow, (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            uniforms.ready.value = 1;
        }) },
        ready: { value: 0 },
    };
    return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: /* glsl */ `
            varying vec2 vUv;
            varying vec3 vRay;
            void main() {
                vUv = uv;
                vec3 localCamera = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
                vRay = position - localCamera;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform sampler2D panorama;
            uniform float ready;
            varying vec2 vUv;
            varying vec3 vRay;
            void main() {
                vec3 ray = normalize(vRay);
                vec2 slope = clamp(ray.xy / max(0.15, -ray.z), -1.5, 1.5);
                vec2 uv = vec2(0.57, 0.51) + (vUv - 0.5) * vec2(0.66, 0.80)
                    + vec2(slope.x, slope.y + 0.7) * vec2(0.065, 0.07);
                vec3 colour = mix(vec3(0.012, 0.022, 0.041), texture2D(panorama, uv).rgb * 0.81, ready);
                float grazed = pow(1.0 - max(0.0, -ray.z), 2.1);
                float reflectedRoomLight = exp(-9.0 * length(vUv - vec2(0.81 - slope.x * 0.09, 0.76)));
                colour += vec3(0.17, 0.22, 0.32) * (grazed * 0.16 + reflectedRoomLight * 0.19);
                float edge = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5));
                colour *= 1.0 - smoothstep(0.467, 0.50, edge) * 0.25;
                gl_FragColor = vec4(colour, 1.0);
                #include <colorspace_fragment>
            }
        `,
    });
}
function neonTexture() {
    return canvasTexture(1024, 288, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.font = 'italic 700 170px "Trebuchet MS", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        // Solid tubes, not thin outlines: hairline strokes shimmer once the sign is a few pixels tall
        ctx.shadowColor = '#ff4f9a';
        ctx.shadowBlur = 36;
        ctx.strokeStyle = '#ff6fae';
        ctx.lineWidth = 18;
        ctx.strokeText('ae.codes', w / 2, h / 2);
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#ffe1ee';
        ctx.fillText('ae.codes', w / 2, h / 2);
    });
}

function posterTexture(kind) {
    return canvasTexture(400, 560, (ctx, w, h) => {
        if (kind === 'hello') {
            ctx.fillStyle = '#f2c94c';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#e0603a';
            ctx.beginPath();
            ctx.arc(w / 2, h * 0.42, 130, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#1b1f22';
            for (let i = 0; i < 6; i += 1) ctx.fillRect(0, h * 0.42 + 20 + i * 26, w, 9 + i * 2);
            ctx.fillStyle = '#1b1f22';
            ctx.font = '900 64px "Trebuchet MS", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('HELLO,', w / 2, h * 0.82);
            ctx.fillText('WORLD', w / 2, h * 0.94);
        } else if (kind === 'code') {
            ctx.fillStyle = '#123a37';
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = '#5fd3c7';
            ctx.lineWidth = 10;
            ctx.strokeRect(24, 24, w - 48, h - 48);
            ctx.fillStyle = '#5fd3c7';
            ctx.font = '700 150px Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('</>', w / 2, h * 0.5);
            ctx.font = '700 34px Consolas, monospace';
            ctx.fillStyle = '#e2dccb';
            ctx.fillText('ship it.', w / 2, h * 0.78);
        } else {
            ctx.fillStyle = '#1b1f22';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#ff6fae';
            ctx.font = '900 70px "Trebuchet MS", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('LIVE', w / 2, 110);
            ctx.fillStyle = '#e2dccb';
            ctx.font = '700 34px "Trebuchet MS", sans-serif';
            ctx.fillText('ONE NIGHT ONLY', w / 2, 160);
            ctx.strokeStyle = '#f2c94c';
            ctx.lineWidth = 8;
            for (let i = 0; i < 5; i += 1) {
                ctx.beginPath();
                ctx.arc(w / 2, h * 0.62, 40 + i * 26, Math.PI * 1.1, Math.PI * 1.9);
                ctx.stroke();
            }
            ctx.fillStyle = '#5fd3c7';
            ctx.fillRect(w / 2 - 6, h * 0.55, 12, 120);
            ctx.beginPath();
            ctx.arc(w / 2, h * 0.55, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#e2dccb';
            ctx.font = '700 30px "Trebuchet MS", sans-serif';
            ctx.fillText('ae.codes', w / 2, h - 40);
        }
    });
}

function createKit(gradientMap) {
    const materials = new Map();
    const ink = createOutlineMaterial(0.012);

    const toon = (colour, extra = {}) => {
        const key = typeof colour === 'string' && !Object.keys(extra).length ? colour : null;
        if (key && materials.has(key)) return materials.get(key);
        const material = new THREE.MeshToonMaterial({ color: colour, gradientMap, ...extra });
        if (key) materials.set(key, material);
        return material;
    };

    function part(parent, geometry, colour, options = {}) {
        const {
            x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1,
            outline = true, cast = true, receive = true, material,
        } = options;
        const mesh = new THREE.Mesh(geometry, material ?? toon(colour));
        mesh.position.set(x, y, z);
        mesh.rotation.set(rx, ry, rz);
        mesh.scale.set(sx, sy, sz);
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
        if (outline) {
            const hull = new THREE.Mesh(hullGeometry(geometry), ink);
            hull.userData.isOutline = true;
            hull.raycast = () => {};
            mesh.add(hull);
        }
        parent.add(mesh);
        return mesh;
    }

    const box = (parent, w, h, d, colour, options) => part(parent, new THREE.BoxGeometry(w, h, d), colour, options);
    const cylinder = (parent, rTop, rBottom, h, colour, options, segments = 20) =>
        part(parent, new THREE.CylinderGeometry(rTop, rBottom, h, segments), colour, options);
    const sphere = (parent, r, colour, options) => part(parent, new THREE.SphereGeometry(r, 18, 12), colour, options);

    return { toon, part, box, cylinder, sphere, ink };
}

/*
  Walls: each one is a slab that drops to a low stub whenever the camera is behind it (dollhouse
  style), taking whatever hangs on it along.
*/
function buildWalls(root, kit, { wall = COLOURS.wall, trim = COLOURS.wallTrim, bookshelfOpening = false, leftOpening = bookshelfOpening ? PASSAGE_Z : null, surfaceMaterial = null } = {}) {
    const defs = [
        { name: 'back', length: W + T * 2, pos: [0, 0, BACK - T / 2], ry: 0, normal: [0, 0, 1], point: [0, 0, BACK] },
        { name: 'front', length: W + T * 2, pos: [0, 0, D / 2 + T / 2], ry: 0, normal: [0, 0, -1], point: [0, 0, D / 2] },
        { name: 'left', length: D, pos: [-W / 2 - T / 2, 0, 0], ry: Math.PI / 2, normal: [1, 0, 0], point: [-W / 2, 0, 0] },
        { name: 'right', length: D, pos: [W / 2 + T / 2, 0, 0], ry: Math.PI / 2, normal: [-1, 0, 0], point: [W / 2, 0, 0] },
    ];
    return defs.map((def) => {
        const slab = new THREE.Group();
        slab.position.set(...def.pos);
        slab.rotation.y = def.ry;
        root.add(slab);
        const wallMaterial = surfaceMaterial ?? new THREE.MeshLambertMaterial({ color: wall });
        const skirtingSection = (min, max) => {
            const x = (min + max) / 2;
            kit.box(slab, max - min, 0.14, T + 0.04, trim, { x, y: 0.07, outline: false, cast: false });
        };
        const half = def.length / 2;
        if (leftOpening !== null && def.name === 'left') {
            const centre = -leftOpening;
            const height = bookshelfOpening ? 2.08 : 2.3;
            const halfOpening = bookshelfOpening ? PASSAGE_WIDTH / 2 : 0.90;
            const left = centre - halfOpening;
            const right = centre + halfOpening;
            const shape = new THREE.Shape([
                new THREE.Vector2(-half, 0), new THREE.Vector2(left, 0),
                new THREE.Vector2(left, height), new THREE.Vector2(right, height),
                new THREE.Vector2(right, 0), new THREE.Vector2(half, 0),
                new THREE.Vector2(half, H), new THREE.Vector2(-half, H),
            ]);
            const geometry = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
            geometry.translate(0, 0, -T / 2);
            kit.part(slab, geometry, wall, { outline: false, cast: false, material: wallMaterial });
            skirtingSection(-half, left);
            skirtingSection(right, half);
        } else if (surfaceMaterial) {
            const geometry = new THREE.BoxGeometry(def.length, H, T);
            const uv = geometry.attributes.uv;
            for (let i = 0; i < uv.count; i += 1) {
                uv.setXY(i, uv.getX(i) * (i < 8 ? T : def.length), uv.getY(i) * (i >= 8 && i < 16 ? T : H));
            }
            kit.part(slab, geometry, wall, { y: H / 2, cast: false, material: wallMaterial });
        } else {
            kit.box(slab, def.length, H, T, wall, { y: H / 2, cast: false, material: wallMaterial });
            skirtingSection(-half, half);
        }
        const capGeometry = new THREE.BoxGeometry(def.length, 0.06, T + 0.04);
        capGeometry.translate(0, H - 0.03, 0);
        kit.part(slab, capGeometry, trim, { outline: false, cast: false });
        const mounts = new THREE.Group();
        mounts.name = `${def.name}-mounts`;
        root.add(mounts);
        return {
            name: def.name,
            slab,
            mounts,
            normal: new THREE.Vector3(...def.normal),
            point: new THREE.Vector3(...def.point),
            cut: 0,
        };
    });
}

function buildPcTower(desk, kit, x, y, z, rgb, accent) {
    // Tall single-width case. The large window is on the left when viewed from the front.
    const tower = new THREE.Group();
    tower.name = 'gaming PC';
    tower.position.set(x, y, z);
    desk.add(tower);

    const width = 0.275;
    const height = 0.79;
    const rise = height - 0.677;
    const depth = 0.678;
    const side = width / 2;
    const front = depth / 2;
    const steel = '#202227';
    const dark = '#121316';
    kit.box(tower, width, 0.033, depth, steel, { y: height - 0.0165 });
    kit.box(tower, width, 0.024, depth, steel, { y: 0.062 });
    kit.box(tower, width, 0.578 + rise, 0.02, dark, { y: 0.36 + rise / 2, z: -front + 0.01 });
    kit.box(tower, 0.02, 0.578 + rise, depth, steel, { x: side - 0.01, y: 0.36 + rise / 2 });
    kit.box(tower, 0.016, 0.57 + rise, depth - 0.035, '#191c23', { x: side - 0.028, y: 0.36 + rise / 2, outline: false });

    for (const zWheel of [-0.26, 0.26]) {
        for (const xWheel of [-0.085, 0.085]) {
            kit.box(tower, 0.045, 0.013, 0.049, steel, { x: xWheel, y: 0.047, z: zWheel, outline: false });
            kit.cylinder(tower, 0.022, 0.022, 0.022, dark, { x: xWheel, y: 0.022, z: zWheel, rz: Math.PI / 2, outline: false });
        }
    }
    for (const xRail of [-side + 0.011, side - 0.011]) {
        kit.box(tower, 0.022, 0.589 + rise, 0.032, steel, { x: xRail, y: 0.354 + rise / 2, z: front - 0.017 });
    }

    const meshMap = canvasTexture(224, 512, (ctx) => {
        ctx.fillStyle = '#33353a';
        ctx.fillRect(0, 0, 224, 512);
        ctx.fillStyle = '#141518';
        for (let row = 4; row < 512; row += 8) {
            for (let col = 4; col < 224; col += 8) {
                ctx.beginPath();
                ctx.arc(col + (row % 16 === 4 ? 3 : 0), row, 2.55, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    });
    const grille = kit.toon('#ffffff', { map: meshMap });
    const frontPanel = kit.part(tower, new THREE.PlaneGeometry(width - 0.046, 0.493 + rise), null, {
        y: 0.327 + rise / 2, z: front - 0.001, material: grille, outline: false, cast: false,
    });
    kit.box(tower, width - 0.046, 0.061, 0.024, steel, { y: 0.608 + rise, z: front - 0.012, outline: false });
    const buttons = new THREE.MeshBasicMaterial({ color: '#87b6ec', toneMapped: false });
    for (const buttonX of [-0.079, 0.079]) {
        const button = kit.cylinder(tower, 0.013, 0.013, 0.005, null, {
            x: buttonX, y: 0.612 + rise, z: front + 0.001, rx: Math.PI / 2, material: buttons, outline: false,
        });
        button.name = 'PC power button';
        kit.cylinder(button, 0.0095, 0.0095, 0.001, '#323540', { y: 0.003, outline: false, cast: false });
    }
    for (let i = 0; i < 4; i += 1) {
        kit.box(tower, 0.012, 0.005, 0.003, '#6785a4', { x: -0.032 + i * 0.021, y: 0.61 + rise, z: front + 0.001, outline: false, cast: false });
    }
    kit.part(tower, new THREE.PlaneGeometry(width - 0.049, 0.51), null, {
        y: height + 0.0005, z: -0.018, rx: -Math.PI / 2, material: grille, outline: false, cast: false,
    });
    const power = new THREE.MeshBasicMaterial({ color: '#70b7ff', toneMapped: false });
    kit.box(tower, 0.005, 0.068, 0.002, null, {
        x: -0.009, y: 0.124, z: front + 0.001, material: power, outline: false, cast: false,
    });

    const primary = new THREE.Group();
    primary.position.set(0.055, rise * 0.65, 0);
    tower.add(primary);
    // Primary chamber. The motherboard, GPU and memory are visible through the left panel.
    kit.box(primary, 0.015, 0.305, 0.244, '#16191f', { x: 0.005, y: 0.399, z: -0.141, outline: false });
    kit.box(primary, 0.048, 0.087, 0.057, '#353940', { x: -0.023, y: 0.49, z: -0.228, outline: false });
    kit.box(primary, 0.04, 0.036, 0.145, '#42454f', { x: -0.017, y: 0.523, z: -0.165, outline: false });
    kit.box(primary, 0.035, 0.065, 0.126, '#464750', { x: -0.013, y: 0.31, z: -0.15, outline: false });
    for (let i = 0; i < 4; i += 1) {
        kit.box(primary, 0.002, 0.006, 0.075, '#9195a4', { x: -0.032, y: 0.307 + i * 0.008, z: -0.142, rx: 0.16, outline: false });
    }
    kit.cylinder(primary, 0.036, 0.036, 0.031, '#2b3038', { x: -0.049, y: 0.453, z: -0.153, rz: Math.PI / 2, outline: false });
    kit.part(primary, new THREE.TorusGeometry(0.026, 0.0024, 6, 28), null, {
        x: -0.066, y: 0.453, z: -0.153, ry: -Math.PI / 2, material: accent, outline: false, cast: false,
    });
    for (let i = 0; i < 4; i += 1) {
        const ramZ = -0.09 + i * 0.01;
        kit.box(primary, 0.037, 0.103, 0.007, '#41434d', { x: -0.03, y: 0.452, z: ramZ, outline: false });
        const lightBar = new THREE.PlaneGeometry(0.007, 0.098);
        const uv = lightBar.getAttribute('uv');
        for (let j = 0; j < uv.count; j += 1) uv.setXY(j, uv.getY(j) * 0.68 + i * 0.055, 0.5);
        kit.part(primary, lightBar, null, { x: -0.05, y: 0.452, z: ramZ, ry: -Math.PI / 2, material: rgb, outline: false, cast: false });
    }
    kit.box(primary, 0.147, 0.067, 0.359, '#2b2d35', { x: -0.069, y: 0.254, z: -0.078 });
    kit.box(primary, 0.002, 0.013, 0.32, '#787d88', { x: -0.144, y: 0.275, z: -0.078, outline: false });
    kit.box(primary, 0.002, 0.003, 0.115, null, { x: -0.146, y: 0.224, z: -0.041, material: accent, outline: false, cast: false });
    const gpuLabel = new THREE.MeshBasicMaterial({
        map: canvasTexture(565, 80, (ctx) => {
            ctx.fillStyle = '#1a1c22';
            ctx.fillRect(0, 0, 565, 80);
            ctx.fillStyle = '#e4eaf2';
            ctx.font = 'bold 35px Segoe UI, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('MSI  |  GEFORCE RTX 5090', 283, 42);
        }),
        toneMapped: false,
    });
    kit.part(primary, new THREE.PlaneGeometry(0.3, 0.039), null, {
        x: -0.145, y: 0.251, z: -0.078, ry: -Math.PI / 2, material: gpuLabel, outline: false, cast: false,
    });
    for (const zFan of [0.032, -0.079, -0.19]) {
        kit.cylinder(primary, 0.048, 0.048, 0.004, dark, { x: -0.07, y: 0.218, z: zFan, outline: false, cast: false });
        kit.cylinder(primary, 0.013, 0.013, 0.006, '#545967', { x: -0.07, y: 0.216, z: zFan, outline: false, cast: false });
    }
    kit.box(primary, 0.185, 0.056, 0.238, '#292b31', { x: -0.104, y: 0.111, z: -0.195, outline: false });

    // Steel framing and hinges surround a single broad left-side window.
    for (const yFrame of [0.079, 0.643 + rise]) {
        kit.box(tower, 0.016, 0.028, depth - 0.024, steel, { x: -side + 0.006, y: yFrame, outline: false });
    }
    for (const zFrame of [-front + 0.023, front - 0.023]) {
        kit.box(tower, 0.017, 0.548 + rise, 0.025, steel, { x: -side + 0.005, y: 0.363 + rise / 2, z: zFrame, outline: false });
    }
    for (const hingeY of [0.17, 0.555 + rise]) {
        kit.box(tower, 0.013, 0.04, 0.022, '#494b51', { x: -side - 0.004, y: hingeY, z: -front + 0.029, outline: false });
    }
    const window = kit.part(tower, new THREE.PlaneGeometry(depth - 0.072, 0.536 + rise), null, {
        x: -side - 0.002, y: 0.361 + rise / 2, ry: -Math.PI / 2,
        material: new THREE.MeshBasicMaterial({ color: '#a7b9d2', transparent: true, opacity: 0.12, depthWrite: false }),
        outline: false, cast: false,
    });
    return [frontPanel, window];
}

function buildDeskAudio(desk, base, kit, x, top, underside, frontEdge) {
    const grille = kit.toon('#ffffff', { map: canvasTexture(96, 96, (ctx) => {
        const cone = ctx.createRadialGradient(43, 42, 4, 48, 48, 48);
        cone.addColorStop(0, '#5f636b');
        cone.addColorStop(0.35, '#30343a');
        cone.addColorStop(0.75, '#454950');
        cone.addColorStop(1, '#121418');
        ctx.fillStyle = cone;
        ctx.fillRect(0, 0, 96, 96);
        ctx.fillStyle = '#141618';
        for (let row = 1; row < 96; row += 3) {
            for (let column = 1; column < 96; column += 3) ctx.fillRect(column, row, 1.6, 1.6);
        }
    }) });
    const drivers = [];
    function speaker(parent, name, w, h, d, radius, position) {
        const shape = new THREE.Shape();
        const r = Math.min(w, h) * 0.17;
        const left = -w / 2 + 0.004;
        const right = -left;
        const bottom = -h / 2 + 0.004;
        const upper = -bottom;
        shape.moveTo(left + r, bottom);
        shape.lineTo(right - r, bottom);
        shape.quadraticCurveTo(right, bottom, right, bottom + r);
        shape.lineTo(right, upper - r);
        shape.quadraticCurveTo(right, upper, right - r, upper);
        shape.lineTo(left + r, upper);
        shape.quadraticCurveTo(left, upper, left, upper - r);
        shape.lineTo(left, bottom + r);
        shape.quadraticCurveTo(left, bottom, left + r, bottom);
        shape.closePath();
        const housing = kit.part(parent, new THREE.ExtrudeGeometry(shape, {
            depth: d - 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 5,
        }), '#25262a', position);
        housing.name = name;
        const z = d - 0.004;
        kit.cylinder(housing, radius + 0.005, radius + 0.005, 0.007, '#666973', { z, rx: Math.PI / 2, outline: false });
        const driver = kit.part(housing, new THREE.CircleGeometry(radius, 32), null, { z: z + 0.005, material: grille, outline: false, cast: false });
        drivers.push(driver);
    }
    for (const side of [-1, 1]) {
        speaker(desk, 'Z906 front satellite', 0.099, 0.164, 0.093, 0.035, {
            x: x + side * 0.45, y: top + 0.082, z: BACK + 0.32, ry: -side * 0.14, rx: -0.065,
        });
    }
    speaker(desk, 'Z906 centre channel', 0.166, 0.099, 0.093, 0.035, { x, y: top + 0.05, z: BACK + 0.375 });
    speaker(base, 'Z906 subwoofer', 0.28, 0.292, 0.318, 0.109, { x: x + 0.88, y: 0.146, z: BACK + 0.31 });

    const consoleHeight = 0.054;
    const consoleDepth = 0.079;
    const mountThickness = 0.003;
    const console = kit.box(desk, 0.234, consoleHeight, consoleDepth, '#292b2f', {
        x: x - 0.63,
        y: underside - mountThickness - consoleHeight / 2,
        z: frontEdge - 0.0254 - consoleDepth / 2,
    });
    console.name = 'Z906 control console';
    for (const padX of [-0.075, 0.075]) {
        kit.box(console, 0.035, mountThickness, 0.055, '#161719', {
            x: padX, y: (consoleHeight + mountThickness) / 2, outline: false,
        });
    }
    kit.cylinder(console, 0.019, 0.019, 0.01, '#141619', { x: 0.022, z: 0.043, rx: Math.PI / 2, outline: false });
    const amber = new THREE.MeshBasicMaterial({ color: '#ffad61', toneMapped: false });
    for (let i = 0; i < 4; i += 1) {
        kit.box(console, 0.01, 0.0026, 0.003, null, { x: -0.058, y: -0.013 + i * 0.008, z: 0.041, material: amber, outline: false, cast: false });
        kit.box(console, 0.008, 0.0035, 0.003, null, { x: 0.055 + i * 0.012, y: 0.004, z: 0.041, material: amber, outline: false, cast: false });
    }
    const remote = kit.box(desk, 0.044, 0.01, 0.091, '#24252a', { x: x - 0.51, y: top + 0.006, z: BACK + 0.665, ry: 0.21 });
    remote.name = 'Z906 remote';
    kit.cylinder(remote, 0.011, 0.011, 0.003, '#5a5c62', { y: 0.006, z: -0.012, outline: false });
    for (const remoteZ of [0.008, 0.021]) {
        kit.cylinder(remote, 0.0033, 0.0033, 0.002, '#85878e', { y: 0.006, z: remoteZ, outline: false });
    }

    return drivers;
}

function buildDesk(root, kit, terminalTexture) {
    const base = new THREE.Group();
    const desk = new THREE.Group();
    desk.name = 'desk';
    base.add(desk);
    root.add(base);
    const { x, width, depth, top } = DESK;
    const zc = BACK + 0.02 + depth / 2;
    const topThickness = 0.045;
    const front = zc + depth / 2;
    const standingHeight = 1.13;
    let currentHeight = standingHeight;
    const legs = [];

    kit.box(desk, width, topThickness, depth, COLOURS.deskTop, { x, y: top - topThickness / 2, z: zc });
    for (const side of [-1, 1]) {
        const lx = x + side * (width / 2 - 0.14);
        kit.box(base, 0.085, 0.52, 0.085, COLOURS.metal, { x: lx, y: 0.27, z: zc });
        kit.box(base, 0.09, 0.04, depth - 0.08, COLOURS.metal, { x: lx, y: 0.02, z: zc });
        legs.push(kit.box(base, 0.057, 1, 0.057, '#545966', { x: lx, y: 0, z: zc }));
        kit.box(desk, 0.06, 0.05, depth - 0.12, COLOURS.metal, { x: lx, y: top - 0.07, z: zc });
    }
    kit.box(desk, width - 0.3, 0.05, 0.04, COLOURS.metal, { x, y: top - 0.08, z: BACK + 0.12 });

    // Curved ultrawide with the live desktop on its panel and a split stand.
    const computer = new THREE.Group();
    computer.name = 'computer';
    desk.add(computer);
    const sz = SCREEN.z;
    for (const side of [-1, 1]) {
        kit.box(computer, 0.31, 0.015, 0.027, COLOURS.bezel, { x: x + side * 0.125, y: top + 0.008, z: sz + 0.006, ry: -side * 0.56 });
    }
    kit.box(computer, 0.069, 0.294, 0.062, COLOURS.bezel, { x, y: top + 0.151, z: sz - 0.088 });
    kit.box(computer, 0.11, 0.11, 0.08, COLOURS.bezel, { x, y: SCREEN.y - 0.055, z: sz - 0.061 });
    const housingWidth = SCREEN.width + 0.023;
    const housingHeight = SCREEN.height + 0.023;
    const housing = kit.part(computer, curveMonitor(new THREE.BoxGeometry(housingWidth, housingHeight, 0.042, 32, 1, 1)), COLOURS.bezel, {
        x, y: SCREEN.y - 0.005, z: sz - 0.022,
    });
    const screenMaterial = new THREE.MeshBasicMaterial({ map: terminalTexture, toneMapped: false });
    const screen = new THREE.Mesh(curveMonitor(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height, 32, 1)), screenMaterial);
    screen.name = 'ROG Strix XG49WCR';
    screen.position.set(x, SCREEN.y, sz + 0.0005);
    computer.add(screen);

    const rainbow = canvasTexture(256, 2, (ctx, width, height) => {
        const colours = ctx.createLinearGradient(0, 0, width, 0);
        for (let i = 0; i <= 6; i += 1) colours.addColorStop(i / 6, `hsl(${i * 60}, 94%, 66%)`);
        ctx.fillStyle = colours;
        ctx.fillRect(0, 0, width, height);
    });
    rainbow.wrapS = THREE.RepeatWrapping;
    const rgb = new THREE.MeshBasicMaterial({ map: rainbow, toneMapped: false });
    const accent = new THREE.MeshBasicMaterial({ color: '#f35b84', toneMapped: false });

    // Animate the lighting under a fixed layer of keycaps.
    const keyboard = kit.box(computer, 0.46, 0.022, 0.15, COLOURS.plastic, { x, y: top + 0.011, z: BACK + 0.6 });
    kit.part(computer, new THREE.PlaneGeometry(0.43, 0.12), null, {
        x, y: top + 0.0225, z: BACK + 0.6, rx: -Math.PI / 2, material: rgb, outline: false, cast: false,
    });
    const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.12), new THREE.MeshBasicMaterial({
        map: canvasTexture(430, 120, (ctx) => {
            for (let r = 0; r < 5; r += 1) {
                for (let c = 0; c < 17; c += 1) {
                    if (r === 4 && c > 5 && c < 12) continue;
                    const w = r === 4 && c === 5 ? 171 : 21;
                    const keyX = 4 + c * 25;
                    const keyY = 4 + r * 23;
                    ctx.fillStyle = '#252833';
                    ctx.fillRect(keyX, keyY, w, 18);
                    ctx.clearRect(keyX + w / 2 - 2, keyY + 6, 4, 4);
                }
            }
        }),
        toneMapped: false,
        alphaTest: 0.5,
    }));
    keys.rotation.x = -Math.PI / 2;
    keys.position.set(x, top + 0.0235, BACK + 0.6);
    computer.add(keys);
    const mouse = kit.sphere(computer, 0.035, COLOURS.plastic, { x: x + 0.36, y: top + 0.012, z: BACK + 0.6, sx: 0.8, sy: 0.45, sz: 1.2 });
    kit.cylinder(desk, 0.11, 0.11, 0.004, '#30383c', { x: x + 0.36, y: top + 0.002, z: BACK + 0.6, outline: false }, 24);

    const tower = buildPcTower(desk, kit, x + 0.91, top, BACK + 0.38, rgb, accent);

    const speakers = buildDeskAudio(desk, base, kit, x, top, top - topThickness, front);

    // Keep the lamp at the far end, clear of the monitor when the camera moves in.
    const lampX = x - 0.93;
    const lampZ = BACK + 0.2;
    const lampBase = kit.cylinder(desk, 0.07, 0.08, 0.025, COLOURS.metal, { x: lampX, y: top + 0.012, z: lampZ });
    kit.cylinder(desk, 0.012, 0.012, 0.42, COLOURS.metal, { x: lampX - 0.03, y: top + 0.21, z: lampZ, rz: 0.15 });
    kit.cylinder(desk, 0.012, 0.012, 0.24, COLOURS.metal, { x: lampX + 0.05, y: top + 0.465, z: lampZ + 0.04, rz: -1.2, ry: -0.5 });
    const lampShade = kit.cylinder(desk, 0.03, 0.08, 0.11, COLOURS.guitar, {
        x: lampX + 0.16, y: top + 0.47, z: lampZ + 0.12, rz: 0.55, rx: 0.35,
        material: kit.toon(COLOURS.guitar, { emissive: '#ffb867', emissiveIntensity: 0.6 }),
    });
    const lampLight = new THREE.PointLight(0xffb867, 2.2, 3.2, 1.6);
    lampLight.position.set(lampX + 0.2, top + 0.38, lampZ + 0.2);
    desk.add(lampLight);
    const deskLamp = lightSwitch('desk-lamp', 'desk lamp', [lampShade, lampBase], lampLight, lampShade.material, {
        standPoint: new THREE.Vector3(lampX + 0.1, 0, BACK + depth + 0.44),
        standYaw: Math.PI,
        anchor: new THREE.Vector3(lampX + 0.1, top + 0.75, lampZ + 0.1),
    });

    const glow = new THREE.PointLight(0x5fd3c7, 1.6, 2.6, 1.6);
    glow.position.set(x, SCREEN.y, sz + 0.35);
    desk.add(glow);

    const controlX = x + 0.64;
    kit.box(desk, 0.19, 0.027, 0.094, '#21252b', { x: controlX, y: top + 0.012, z: front - 0.05 });
    const heightControls = [standingHeight, top].map((height, index) => {
        const raises = index === 0;
        const buttonX = controlX + (index - 0.5) * 0.079;
        const button = kit.box(desk, 0.067, 0.017, 0.069, '#4c5963', { x: buttonX, y: top + 0.03, z: front - 0.05 });
        kit.part(button, new THREE.CircleGeometry(0.018, 3), null, {
            y: 0.009, rx: -Math.PI / 2, rz: raises ? Math.PI / 2 : -Math.PI / 2,
            material: new THREE.MeshBasicMaterial({ color: '#5fd3c7', toneMapped: false }), outline: false, cast: false,
        });
        return {
            id: raises ? 'desk-up' : 'desk-down', kind: 'desk-height', height, button, targets: [button],
            standPoint: new THREE.Vector3(buttonX - 0.15, 0, front + 0.3),
            standYaw: Math.PI,
            anchor: new THREE.Vector3(buttonX, top + 0.15, front - 0.05),
            label: () => raises ? 'Raise desk' : 'Lower desk',
        };
    });

    const screenCentre = new THREE.Vector3(x, SCREEN.y, sz);
    const promptAnchor = new THREE.Vector3(x, SCREEN.y + SCREEN.height / 2 + 0.16, sz);
    const dockPoint = new THREE.Vector3(x + 0.04, 0, front + 0.28);
    const hands = {
        left: new THREE.Vector3(x - 0.12, top + 0.054, BACK + 0.69),
        right: new THREE.Vector3(x + 0.36, top + 0.056, BACK + 0.69),
    };
    function setHeight(height) {
        currentHeight = height;
        desk.position.y = height - top;
        screenCentre.y = SCREEN.y + desk.position.y;
        promptAnchor.y = screenCentre.y + SCREEN.height / 2 + 0.16;
        deskLamp.anchor.y = height + 0.75;
        hands.left.y = height + 0.054;
        hands.right.y = height + 0.056;
        for (const control of heightControls) control.anchor.y = height + 0.15;
        for (const leg of legs) {
            leg.scale.y = height - 0.42;
            leg.position.y = 0.375 + leg.scale.y / 2;
        }
    }
    setHeight(standingHeight);
    return {
        targets: [housing, screen, keyboard, mouse, ...tower],
        screen,
        collider: { minX: x - width / 2, maxX: x + width / 2, minZ: BACK, maxZ: BACK + depth + 0.02 },
        standPoint: new THREE.Vector3(x + 0.04, 0, front + 0.25),
        standYaw: Math.PI,
        screenCentre,
        screenNormal: new THREE.Vector3(0, 0, 1),
        screenSize: { width: housingWidth, height: housingHeight, frontOffset: screenCurve(housingWidth / 2) },
        speakers,
        dockPoint, hands, heightControls, setHeight,
        seatedHeight: top, standingHeight,
        get height() { return currentHeight; },
        moveMouse(dx, dz) {
            mouse.position.x = x + 0.36 + dx;
            mouse.position.z = BACK + 0.6 + dz;
            hands.right.x = mouse.position.x;
            hands.right.z = mouse.position.z + 0.09;
        },
        updateRgb(seconds) {
            rainbow.offset.x = (seconds * 0.14) % 1;
            accent.color.setHSL((0.96 + seconds * 0.13) % 1, 0.87, 0.61);
        },
        promptAnchor,
        lamp: deskLamp,
    };
}

function buildWindow(mounts, kit) {
    const cx = -2.1;
    const cy = 1.7;
    const w = 1.5;
    const h = 1.2;
    const z = BACK + 0.01;
    const view = new THREE.Mesh(new THREE.PlaneGeometry(w, h), windowViewMaterial());
    view.position.set(cx, cy, z);
    mounts.add(view);
    const frame = '#dddcd6';
    const gasket = '#34373c';
    for (const side of [-1, 1]) {
        const x = cx + side * (w / 2 + 0.025);
        const y = cy + side * (h / 2 + 0.026);
        kit.box(mounts, 0.067, h + 0.11, 0.102, frame, { x, y: cy, z: z + 0.041, outline: false });
        kit.box(mounts, w + 0.117, 0.064, 0.102, frame, { x: cx, y, z: z + 0.041, outline: false });
        kit.box(mounts, 0.019, h + 0.016, 0.023, gasket, { x: cx + side * (w / 2 - 0.014), y: cy, z: z + 0.016, outline: false });
        kit.box(mounts, w - 0.011, 0.019, 0.023, gasket, { x: cx, y: cy + side * (h / 2 - 0.013), z: z + 0.016, outline: false });
    }
    kit.box(mounts, w + 0.17, 0.031, 0.174, '#d6d3c9', { x: cx, y: cy - h / 2 - 0.058, z: z + 0.066, outline: false });
    kit.box(mounts, w + 0.177, 0.010, 0.014, '#eee8db', { x: cx, y: cy - h / 2 - 0.049, z: z + 0.151, outline: false });
    kit.box(mounts, 0.033, h, 0.056, frame, { x: cx, y: cy, z: z + 0.034, outline: false });
    kit.box(mounts, w, 0.030, 0.056, frame, { x: cx, y: cy + 0.1, z: z + 0.034, outline: false });
    kit.box(mounts, 0.021, 0.092, 0.016, '#aeb6bd', { x: cx + 0.052, y: cy - 0.165, z: z + 0.069, outline: false });
    kit.box(mounts, 0.015, 0.069, 0.022, '#e5e2d9', { x: cx + 0.052, y: cy - 0.18, z: z + 0.083, outline: false });
    const moon = new THREE.DirectionalLight(0x8fa6ff, 0.6);
    moon.position.set(cx, cy + 1, BACK - 2);
    moon.target.position.set(cx + 0.5, 0, BACK + 2);
    mounts.parent.add(moon, moon.target);

    // Electric roller blind: a cassette over the frame, a fabric panel that unrolls from it, a weighted bar
    const topY = cy + h / 2 + 0.07;
    const drop = h + 0.07;               // stops just above the sill
    const bw = w + 0.24;
    kit.box(mounts, bw + 0.032, 0.062, 0.103, COLOURS.blindCase, { x: cx, y: topY + 0.030, z: z + 0.096, outline: false });
    kit.box(mounts, bw + 0.008, 0.007, 0.009, '#857e72', { x: cx, y: topY + 0.007, z: z + 0.150, outline: false });
    const fabric = blindTexture();
    const panelGeometry = new THREE.BoxGeometry(bw, drop, 0.012);
    panelGeometry.translate(0, -drop / 2, 0);
    const panel = kit.part(mounts, panelGeometry, null, {
        x: cx, y: topY, z: z + 0.12, cast: false, material: kit.toon('#ffffff', { map: fabric }),
    });
    const bar = kit.box(mounts, bw + 0.02, 0.035, 0.03, COLOURS.blindCase, { x: cx, y: topY - drop, z: z + 0.12 });

    // The remote, on the wall to the right of the window
    const rx = cx + w / 2 + 0.55;
    const ry = 1.25;
    const remote = kit.box(mounts, 0.1, 0.18, 0.025, COLOURS.rugEdge, { x: rx, y: ry, z: BACK + 0.0125 });
    const up = kit.box(mounts, 0.05, 0.035, 0.012, '#5fd3c7', { x: rx, y: ry + 0.035, z: BACK + 0.03, outline: false });
    const down = kit.box(mounts, 0.05, 0.035, 0.012, '#1b1f22', { x: rx, y: ry - 0.035, z: BACK + 0.03, outline: false });

    const blind = {
        id: 'blind',
        targets: [remote, up, down],
        standPoint: new THREE.Vector3(rx - 0.14, 0, BACK + 0.47),
        standYaw: Math.PI,
        anchor: new THREE.Vector3(rx, ry + 0.3, BACK + 0.05),
        lowered: 0,                         // 0 rolled up .. 1 all the way down
        closing: false,
        label: () => (blind.closing ? 'Open blind' : 'Close blind'),
        button: () => (blind.closing ? up : down),
        act() {
            blind.closing = !blind.closing;
        },
        update(dt) {
            const goal = blind.closing ? 1 : 0;
            if (blind.lowered === goal) return;
            // Motor speed: about 3 s end to end
            blind.lowered = goal > blind.lowered ? Math.min(goal, blind.lowered + dt / 3) : Math.max(goal, blind.lowered - dt / 3);
            const shown = Math.max(0.001, blind.lowered);
            panel.scale.y = shown;
            panel.visible = blind.lowered > 0.001;
            fabric.repeat.y = shown;           // keep the slats the same size as it unrolls
            fabric.offset.y = 1 - shown;
            bar.position.y = topY - 0.02 - drop * blind.lowered;
            moon.intensity = 0.6 * (1 - blind.lowered * 0.85);
        },
    };
    blind.update(0);
    // Starts rolled up
    panel.visible = false;
    panel.scale.y = 0.001;
    bar.position.y = topY - 0.02;
    return blind;
}

function blindTexture() {
    const texture = canvasTexture(64, 512, (ctx, w, h) => {
        ctx.fillStyle = '#d4cbb8';
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 4) {
            ctx.fillStyle = y % 8 ? '#8e816713' : '#e9e2d152';
            ctx.fillRect(0, y, w, 1);
        }
        ctx.fillStyle = '#7468541a';
        for (let x = 1; x < w; x += 3) ctx.fillRect(x, 0, 1, h);
    });
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
}

// A lamp you can click: the light, and the shade glowing when it's on
function lightSwitch(id, name, targets, light, glowMaterial, place) {
    const full = light.intensity;
    const glow = glowMaterial.emissiveIntensity;
    const lamp = {
        id,
        targets,
        ...place,
        on: true,
        label: () => `Turn ${name} ${lamp.on ? 'off' : 'on'}`,
        act() {
            lamp.on = !lamp.on;
            light.intensity = lamp.on ? full : 0;
            glowMaterial.emissiveIntensity = lamp.on ? glow : 0;
        },
    };
    return lamp;
}

function buildWallClock(mounts, kit) {
    const clock = new THREE.Group();
    clock.name = 'London wall clock';
    clock.position.set(-0.65, 2.23, BACK + 0.024);
    mounts.add(clock);
    kit.cylinder(clock, 0.255, 0.255, 0.044, '#25242d', { rx: Math.PI / 2 }, 48);

    const face = canvasTexture(256, 256, (ctx) => {
        ctx.fillStyle = '#f4e9d5';
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#27252c';
        ctx.font = 'bold 23px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let minute = 0; minute < 60; minute += 1) {
            const angle = minute * Math.PI / 30;
            const hourMark = minute % 5 === 0;
            ctx.save();
            ctx.translate(128, 128);
            ctx.rotate(angle);
            ctx.fillRect(hourMark ? -1.5 : -0.75, -123, hourMark ? 3 : 1.5, hourMark ? 10 : 5);
            ctx.restore();
            if (hourMark) ctx.fillText(String(minute / 5 || 12), 128 + Math.sin(angle) * 93, 128 - Math.cos(angle) * 93);
        }
    });
    kit.part(clock, new THREE.CircleGeometry(0.237, 48), null, {
        z: 0.023, material: new THREE.MeshBasicMaterial({ map: face, toneMapped: false }), outline: false, cast: false,
    });

    const hands = [
        [0.105, 0.017, '#25242d'],
        [0.154, 0.011, '#25242d'],
        [0.183, 0.004, '#b73746'],
    ].map(([length, width, colour], index) => {
        const pivot = new THREE.Group();
        clock.add(pivot);
        kit.box(pivot, width, length, 0.003, colour, { y: length / 2, z: 0.028 + index * 0.004, outline: false, cast: false });
        return pivot;
    });
    kit.cylinder(clock, 0.013, 0.013, 0.005, '#25242d', { z: 0.04, rx: Math.PI / 2, outline: false, cast: false });

    const londonTime = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    let previousSecond;
    function update() {
        const now = Date.now();
        const currentSecond = Math.floor(now / 1000);
        if (currentSecond === previousSecond) return;
        previousSecond = currentSecond;
        const [hours, minutes, seconds] = londonTime.format(now).split(':').map(Number);
        hands[0].rotation.z = -(hours + minutes / 60) * Math.PI / 6;
        hands[1].rotation.z = -(minutes + seconds / 60) * Math.PI / 30;
        hands[2].rotation.z = -seconds * Math.PI / 30;
    }
    update();
    return update;
}

function buildBackWallDecor(mounts) {
    const neon = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.42),
        new THREE.MeshBasicMaterial({ map: neonTexture(), transparent: true, toneMapped: false, depthWrite: false }),
    );
    neon.position.set(DESK.x, 2.42, BACK + 0.02);
    mounts.add(neon);
    const neonLight = new THREE.PointLight(0xff5fa2, 1.4, 2.6, 1.6);
    neonLight.position.set(DESK.x, 2.4, BACK + 0.4);
    mounts.parent.add(neonLight);

}

function poster(mounts, kind, x, y, z, ry, width = 0.6) {
    const isDemonDays = kind === 'gorillaz';
    const texture = isDemonDays ? new THREE.TextureLoader().load(demonDaysPoster) : posterTexture(kind);
    texture.colorSpace = THREE.SRGBColorSpace;
    const height = width * (isDemonDays ? 1000 / 674 : 1.4);
    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mounts.add(mesh);
}

function buildBookshelf(root, mounts, kit) {
    const shelf = new THREE.Group();
    const x0 = -W / 2;
    const depth = 0.36;
    const len = 1.4;
    const zc = PASSAGE_Z;
    const h = 2.1;
    const cx = x0 + depth / 2;
    const opening = kit.box(mounts, 0.021, 2.08, PASSAGE_WIDTH, '#080c13', {
        x: x0 - T - 0.02, y: 1.04, z: zc, cast: false, outline: false,
        material: new THREE.MeshBasicMaterial({ color: '#080c13' }),
    });
    const hinge = new THREE.Group();
    hinge.position.set(x0 + 0.019, 0, zc + len / 2);
    root.add(hinge);
    shelf.position.copy(hinge.position).negate();
    hinge.add(shelf);
    const backing = kit.box(shelf, 0.03, h, len, COLOURS.woodDark, { x: x0 + 0.06, y: h / 2, z: zc });
    for (const side of [-1, 1]) kit.box(shelf, depth, h, 0.04, COLOURS.wood, { x: cx, y: h / 2, z: zc + side * (len / 2 - 0.02) });
    const random = seeded(21);
    const bookColours = ['#c0392b', '#368d82', '#f2c94c', '#e2dccb', '#5a4766', '#b4602c', '#2c6f68', '#1b1f22'];
    for (let s = 0; s < 5; s += 1) {
        const y = 0.06 + s * 0.5;
        kit.box(shelf, depth, 0.035, len - 0.08, COLOURS.wood, { x: cx, y, z: zc, outline: s === 0 || s === 4 });
        if (s === 4) break;
        let z = zc - len / 2 + 0.06;
        const end = zc + len / 2 - 0.06 - (s === 1 ? 0.4 : 0);
        while (z < end - 0.07) {
            const bw = 0.03 + random() * 0.04;
            const bh = 0.24 + random() * 0.14;
            const lean = random() < 0.08 ? 0.25 : 0;
            kit.box(shelf, 0.22 + random() * 0.06, bh, bw, bookColours[Math.floor(random() * bookColours.length)], {
                x: cx + 0.02, y: y + 0.0175 + bh / 2, z: z + bw / 2, rx: lean, outline: random() < 0.6,
            });
            z += bw + 0.004 + (lean ? 0.06 : 0);
        }
        if (s === 1) {
            kit.sphere(shelf, 0.09, COLOURS.pot, { x: cx, y: y + 0.11, z: end + 0.2 });
        }
    }
    const collider = { minX: x0, maxX: x0 + depth + 0.02, minZ: zc - len / 2, maxZ: zc + len / 2 };
    let openingAmount = 0;
    let target = 0;
    const closedPoint = new THREE.Vector3(-3.24, 0, zc);
    const openPoint = new THREE.Vector3(-2.72, 0, zc + 0.55);
    const closedAnchor = new THREE.Vector3(-4.11, 1.33, zc);
    const openAnchor = new THREE.Vector3(-3.42, 1.36, zc + 0.63);
    return {
        id: 'bookshelf', targets: [backing], opening, collider,
        get standPoint() { return target ? openPoint : closedPoint; },
        get standYaw() { return target ? -0.6 : -Math.PI / 2; },
        get anchor() { return target ? openAnchor : closedAnchor; },
        label: () => target ? 'Close bookshelf' : 'Pull loose book',
        get open() { return openingAmount === 1; },
        get moving() { return openingAmount !== target; },
        act() {
            target = 1 - target;
        },
        update(dt) {
            if (openingAmount === target) return;
            openingAmount = THREE.MathUtils.clamp(openingAmount + (target ? 1 : -1) * dt * 0.91, 0, 1);
            hinge.rotation.y = -1.51 * THREE.MathUtils.smoothstep(openingAmount, 0, 1);
            collider.minZ = THREE.MathUtils.lerp(zc - len / 2, zc + 0.49, openingAmount);
            collider.maxX = THREE.MathUtils.lerp(x0 + depth + 0.02, x0 + len + 0.04, openingAmount);
        },
    };
}

function buildMusicCorner(root, kit) {
    const corner = new THREE.Group();
    // Never hidden: the guitar is thin enough that it doesn't get in the way
    root.add(corner);
    // Amp against the right wall, guitar in the front corner beyond it
    const ax = W / 2 - 0.2;
    const az = 2.35;
    kit.box(corner, 0.34, 0.5, 0.58, COLOURS.amp, { x: ax, y: 0.25, z: az });
    kit.box(corner, 0.02, 0.32, 0.5, COLOURS.ampGrille, { x: ax - 0.17, y: 0.21, z: az, outline: false });
    kit.box(corner, 0.03, 0.07, 0.5, '#2b2b2e', { x: ax - 0.17, y: 0.43, z: az, outline: false });
    for (let i = 0; i < 4; i += 1) {
        kit.cylinder(corner, 0.012, 0.012, 0.02, '#e2dccb', { x: ax - 0.19, y: 0.43, z: az - 0.15 + i * 0.1, rz: Math.PI / 2, outline: false }, 10);
    }

    // Guitar on a little stand, leaning back, facing into the room
    const gz = 3.0;
    const guitar = new THREE.Group();
    guitar.position.set(W / 2 - 0.45, 0, gz);
    guitar.rotation.y = -Math.PI / 2;
    corner.add(guitar);
    const lean = new THREE.Group();
    lean.rotation.x = -0.22;
    lean.position.y = 0.12;
    guitar.add(lean);
    // The guitar itself, in its own frame: neck up +y, strings facing +z. It comes off the stand to be played
    const instrument = new THREE.Group();
    lean.add(instrument);
    const targets = buildPurpleGuitar(instrument, kit);
    for (const side of [-1, 1]) {
        kit.cylinder(guitar, 0.012, 0.012, 0.42, COLOURS.metal, { x: side * 0.12, y: 0.2, z: 0.05, rz: side * 0.25, rx: 0.2 }, 8);
    }

    // Picked up from in front of the stand, played facing back into the room
    const thing = {
        id: 'guitar',
        kind: 'guitar',
        targets,
        standPoint: new THREE.Vector3(W / 2 - 1.0, 0, gz - 0.25),
        standYaw: Math.PI / 2,
        playYaw: -Math.PI / 2,
        anchor: new THREE.Vector3(W / 2 - 0.45, 1.65, gz),
        label: () => 'Play guitar',
        instrument,
        // Where it rests on the stand, to lift it from and put it back to
        stand: lean,
    };
    return { collider: { minX: W / 2 - 0.72, maxX: W / 2, minZ: az - 0.3, maxZ: 3.3 }, guitar: thing };
}

/*
  The left wall has a big TV on the wall, a low console under it, and the
  Xbox (a Series X: a plain black tower with the green-lit vent on top) plugged in, its cable running
  up the wall into the TV.
*/
function buildMediaWall(root, kit, tvTexture) {
    const wall = -W / 2;
    const zc = 0.7;
    const tvY = 1.6;
    const screen = { width: 2.3, height: 1.29 };

    // TV: slim black panel, screen facing into the room (+x). On the room, not the wall's mounts, so it
    // stays up when the wall drops away
    kit.box(root, 0.05, screen.height + 0.05, screen.width + 0.05, '#0b0c0e', { x: wall + 0.06, y: tvY, z: zc });
    const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(screen.width, screen.height),
        new THREE.MeshBasicMaterial({ map: tvTexture, toneMapped: false }),
    );
    glass.position.set(wall + 0.087, tvY, zc);
    glass.rotation.y = Math.PI / 2;
    root.add(glass);
    const tvGlow = new THREE.PointLight(0x7fd6a0, 0.9, 3.2, 1.6);
    tvGlow.position.set(wall + 0.6, tvY, zc);
    root.add(tvGlow);

    // Console
    const media = new THREE.Group();
    root.add(media);
    const depth = 0.42;
    const length = 1.8;
    const top = 0.46;
    kit.box(media, depth, top - 0.06, length, COLOURS.woodDark, { x: wall + depth / 2 + 0.02, y: 0.06 + (top - 0.06) / 2, z: zc });
    for (const side of [-1, 1]) {
        kit.box(media, depth - 0.04, 0.06, 0.05, COLOURS.metal, { x: wall + depth / 2 + 0.02, y: 0.03, z: zc + side * (length / 2 - 0.08), outline: false });
        // two drawer fronts
        kit.box(media, 0.012, 0.26, length / 2 - 0.08, COLOURS.wood, { x: wall + depth + 0.025, y: 0.25, z: zc + side * (length / 4), outline: false });
    }

    // The Xbox: 15 x 15 x 30 cm, standing upright at the near end
    const bx = wall + 0.22;
    const bz = zc + 0.62;
    const xbox = kit.box(media, 0.151, 0.301, 0.151, '#121315', { x: bx, y: top + 0.1505, z: bz });
    kit.cylinder(media, 0.062, 0.062, 0.006, '#0a0a0b', { x: bx, y: top + 0.303, z: bz, outline: false }, 28);
    kit.cylinder(media, 0.05, 0.05, 0.004, '#2f9e5a', {
        x: bx, y: top + 0.305, z: bz, outline: false, material: kit.toon('#2f9e5a', { emissive: '#2f9e5a', emissiveIntensity: 0.8 }),
    }, 28);
    kit.sphere(media, 0.006, '#ffffff', {
        x: bx + 0.076, y: top + 0.27, z: bz - 0.05, outline: false, material: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    });
    // A controller left on the console
    const pad = kit.box(media, 0.1, 0.035, 0.155, '#1b1f22', { x: wall + 0.25, y: top + 0.018, z: zc - 0.35, ry: 0.4 });
    kit.sphere(media, 0.012, '#5fd3c7', { x: wall + 0.25, y: top + 0.04, z: zc - 0.35, outline: false });

    // HDMI: out of the back of the Xbox, up the wall, into the bottom of the TV
    const cable = new THREE.CatmullRomCurve3([
        new THREE.Vector3(wall + 0.14, top + 0.12, bz),
        new THREE.Vector3(wall + 0.03, top + 0.12, bz - 0.04),
        new THREE.Vector3(wall + 0.025, top + 0.35, bz - 0.12),
        new THREE.Vector3(wall + 0.03, tvY - screen.height / 2 - 0.12, zc + 0.5),
        new THREE.Vector3(wall + 0.05, tvY - screen.height / 2 + 0.02, zc + 0.45),
    ]);
    kit.part(media, new THREE.TubeGeometry(cable, 40, 0.007, 6), '#111214', { outline: false });

    const tv = {
        id: 'tv',
        kind: 'tv',
        targets: [glass, xbox, pad],
        standPoint: new THREE.Vector3(wall + depth + 0.5, 0, zc),
        standYaw: -Math.PI / 2,
        anchor: new THREE.Vector3(wall + 0.1, tvY + screen.height / 2 + 0.2, zc),
        label: () => 'Play Xbox',
        centre: glass.position.clone(),
        normal: new THREE.Vector3(1, 0, 0),
        size: { width: screen.width + 0.08, height: screen.height + 0.08 },
    };
    return { tv, collider: { minX: wall, maxX: wall + depth + 0.04, minZ: zc - length / 2, maxZ: zc + length / 2 } };
}

function buildOfficeChair(root, kit, desk) {
    const x = DESK.x;
    const z = BACK + 1.75;
    const chair = new THREE.Group();
    chair.name = 'office chair';
    chair.position.set(x, 0, z);
    root.add(chair);
    const swivel = new THREE.Group();
    swivel.name = 'chair swivel';
    swivel.rotation.y = Math.PI;
    chair.add(swivel);
    kit.cylinder(chair, 0.048, 0.065, 0.33, '#292a30', { y: 0.25 });
    for (let index = 0; index < 5; index += 1) {
        const leg = new THREE.Group();
        leg.rotation.y = index * Math.PI * 2 / 5;
        chair.add(leg);
        kit.box(leg, 0.058, 0.045, 0.32, '#292a30', { y: 0.092, z: 0.16, rx: 0.14 });
        kit.cylinder(leg, 0.036, 0.036, 0.044, '#14151a', { y: 0.039, z: 0.32, rz: Math.PI / 2 }, 16);
    }
    const seat = kit.sphere(swivel, 1, '#282931', { y: 0.46, z: 0.018, sx: 0.3, sy: 0.085, sz: 0.31 });
    const back = kit.sphere(swivel, 1, '#26272d', { y: 0.88, z: -0.264, sx: 0.29, sy: 0.49, sz: 0.077, rx: -0.1 });
    const grips = [];
    kit.sphere(swivel, 1, '#3b3c44', { y: 1.165, z: -0.233, sx: 0.21, sy: 0.157, sz: 0.077 });
    kit.sphere(swivel, 1, '#34363f', { y: 0.82, z: -0.198, sx: 0.207, sy: 0.29, sz: 0.068 });
    for (const side of [-1, 1]) {
        kit.sphere(swivel, 1, '#2e3038', { x: side * 0.221, y: 0.89, z: -0.202, sx: 0.062, sy: 0.37, sz: 0.086 });
        kit.box(swivel, 0.045, 0.21, 0.045, '#24252e', { x: side * 0.295, y: 0.55, z: 0.08, rx: -0.22 });
        const armrest = kit.sphere(swivel, 1, '#3a3c45', { x: side * 0.295, y: 0.66, z: 0.052, sx: 0.06, sy: 0.032, sz: 0.207 });
        grips.push(armrest);
    }
    return {
        id: 'office-chair', kind: 'seat', object: chair, targets: [seat, back], grips,
        seatPoint: new THREE.Vector3(x, 0, z), standPoint: new THREE.Vector3(x, 0, z - 0.66), standYaw: Math.PI,
        setYaw(yaw) {
            swivel.rotation.y = yaw;
            this.standYaw = yaw;
            this.standPoint.set(chair.position.x + Math.sin(yaw) * 0.66, 0, chair.position.z + Math.cos(yaw) * 0.66);
            const accessible = ({ x, z }) => x >= BOUNDS.minX + PLAYER_RADIUS && x <= BOUNDS.maxX - PLAYER_RADIUS
                && z >= BOUNDS.minZ + PLAYER_RADIUS && z <= BOUNDS.maxZ - PLAYER_RADIUS
                && distanceToBox({ x, z }, desk.collider) >= PLAYER_RADIUS;
            // When the chair faces an obstacle, get in from its open side.
            if (!accessible(this.standPoint)) {
                for (const angle of [yaw + Math.PI / 2, yaw - Math.PI / 2, yaw + Math.PI]) {
                    const side = { x: chair.position.x + Math.sin(angle) * 0.66, z: chair.position.z + Math.cos(angle) * 0.66 };
                    if (!accessible(side)) continue;
                    this.standPoint.set(side.x, 0, side.z);
                    break;
                }
            }
        },
        setPosition(nextX, nextZ) {
            chair.position.set(nextX, 0, nextZ);
            this.seatPoint.copy(chair.position);
            this.anchor.set(nextX, 1.48, nextZ);
            this.collider.minX = nextX - 0.27;
            this.collider.maxX = nextX + 0.27;
            this.collider.minZ = nextZ - 0.27;
            this.collider.maxZ = nextZ + 0.27;
            this.setYaw(this.standYaw);
        },
        anchor: new THREE.Vector3(x, 1.48, z), label: () => 'Sit in office chair',
        collider: { minX: x - 0.27, maxX: x + 0.27, minZ: z - 0.27, maxZ: z + 0.27 },
    };
}

function buildRecordCrate(root, kit) {
    const x = W / 2 - 0.60;
    const z = BACK + 0.60;
    const yaw = -Math.PI / 4;
    const crate = new THREE.Group();
    crate.name = 'record collection crate';
    crate.position.set(x, 0, z);
    crate.rotation.y = yaw;
    root.add(crate);
    kit.box(crate, 0.59, 0.065, 0.67, '#543b2c', { y: 0.064 });
    const front = kit.box(crate, 0.59, 0.245, 0.045, '#97694b', { y: 0.196, z: 0.31 });
    kit.box(crate, 0.59, 0.35, 0.045, '#775039', { y: 0.239, z: -0.31 });
    for (const side of [-1, 1]) {
        for (let slat = 0; slat < 3; slat += 1) {
            kit.box(crate, 0.044, 0.086, 0.62, '#97694b', { x: side * 0.274, y: 0.122 + slat * 0.095 });
        }
        for (const z of [-0.28, 0.28]) kit.box(crate, 0.052, 0.34, 0.048, '#60412f', { x: side * 0.273, y: 0.204, z });
    }

    const loader = new THREE.TextureLoader();
    const records = RECORDS.map((record, index) => {
        const texture = loader.load(record.cover);
        texture.colorSpace = THREE.SRGBColorSpace;
        const album = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
        const edge = new THREE.MeshBasicMaterial({ color: '#28262b' });
        const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.39 / record.aspect, 0.012), [edge, edge, edge, edge, album, album]);
        sleeve.name = record.album;
        const mount = new THREE.Group();
        mount.position.set(0, 0.29 + index * 0.009, 0.221 - index * 0.048);
        mount.rotation.x = -0.16;
        crate.add(mount);
        mount.add(sleeve);
        return { record, texture, sleeve, mount };
    });
    return {
        id: 'record-crate', kind: 'crate', targets: [front, ...records.map(({ sleeve }) => sleeve)], records,
        standPoint: new THREE.Vector3(x + Math.sin(yaw) * 0.95, 0, z + Math.cos(yaw) * 0.95), standYaw: yaw + Math.PI,
        anchor: new THREE.Vector3(x, 0.79, z), label: () => 'Browse records',
        collider: { minX: x - 0.44, maxX: x + 0.44, minZ: z - 0.44, maxZ: z + 0.44 },
    };
}

function buildTurntableDisplay(station, kit) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 170;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const displayX = 0.302;
    const displayZ = 0.055;
    kit.box(station, 0.22, 0.012, 0.092, '#15161d', { x: displayX, y: 1.09, z: displayZ });
    kit.part(station, new THREE.PlaneGeometry(0.204, 0.078), null, {
        x: displayX, y: 1.097, z: displayZ, rx: -Math.PI / 2,
        material: new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), outline: false,
    });

    const timecode = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    let last;
    return (track, position, duration) => {
        const hasDuration = Number.isFinite(duration) && duration > 0;
        const seconds = track && hasDuration ? Math.floor(position) : 0;
        const total = track && hasDuration ? Math.ceil(duration) : 0;
        const progress = total ? Math.round(472 * THREE.MathUtils.clamp(position / duration, 0, 1)) : 0;
        const key = `${track ?? ''}|${seconds}|${total}|${progress}`;
        if (last === key) return;
        last = key;

        ctx.fillStyle = '#141d22';
        ctx.fillRect(0, 0, 512, 170);
        ctx.fillStyle = '#e0f5ea';
        ctx.font = 'bold 39px sans-serif';
        ctx.fillText(track ?? 'No record loaded', 20, 59, 472);
        ctx.fillStyle = '#344a4b';
        ctx.fillRect(20, 85, 472, 15);
        ctx.fillStyle = '#70dfb0';
        ctx.fillRect(20, 85, progress, 15);
        ctx.font = '30px monospace';
        ctx.fillText(timecode(seconds), 20, 145);
        ctx.textAlign = 'right';
        ctx.fillText(total ? timecode(total) : '–:––', 492, 145);
        ctx.textAlign = 'left';
        texture.needsUpdate = true;
    };
}

function buildTurntable(root, kit) {
    const { x, z } = TURNTABLE;
    const station = new THREE.Group();
    station.name = 'vinyl player';
    station.position.set(x, 0, z);
    station.rotation.y = -Math.PI / 2;
    root.add(station);
    kit.box(station, 1.42, 0.065, 0.77, COLOURS.deskTop, { y: 0.94 });
    for (const side of [-1, 1]) {
        kit.box(station, 0.065, 0.9, 0.61, '#252730', { x: side * 0.59, y: 0.45 });
    }

    const plinth = kit.box(station, 0.91, 0.095, 0.61, '#694730', { y: 1.025 });
    kit.box(station, 0.88, 0.015, 0.58, '#292830', { y: 1.076 });
    const platterX = -0.152;
    kit.cylinder(station, 0.218, 0.218, 0.029, '#777981', { x: platterX, y: 1.094, z: -0.035 }, 48);
    kit.cylinder(station, 0.204, 0.204, 0.012, '#18191f', { x: platterX, y: 1.111, z: -0.035 }, 48);
    kit.cylinder(station, 0.008, 0.008, 0.016, '#a6a7ae', { x: platterX, y: 1.123, z: -0.035 }, 16);
    const platter = new THREE.Group();
    platter.position.set(platterX, 1.124, -0.035);
    station.add(platter);
    kit.cylinder(platter, 0.198, 0.198, 0.009, '#11121a', {}, 48);
    kit.cylinder(platter, 0.175, 0.175, 0.002, '#202129', { y: 0.005, outline: false }, 48);
    const platterLabel = new THREE.Mesh(new THREE.CircleGeometry(0.056, 32), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    platterLabel.rotation.x = -Math.PI / 2;
    platterLabel.position.y = 0.007;
    platter.add(platterLabel);
    platter.visible = false;

    const controls = [];
    const control = (mesh, name, label) => {
        mesh.userData.turntableControl = { name, label };
        controls.push(mesh);
        return mesh;
    };
    const tonearm = new THREE.Group();
    tonearm.position.set(0.163, 1.156, -0.192);
    station.add(tonearm);
    kit.cylinder(station, 0.041, 0.048, 0.06, '#626471', { x: 0.163, y: 1.119, z: -0.192 }, 24);
    kit.box(tonearm, 0.012, 0.012, 0.29, '#b7b5b8', { z: 0.122 });
    const needle = control(kit.box(tonearm, 0.033, 0.016, 0.044, '#282a33', { y: -0.012, z: 0.264 }), 'needle', 'Lift or lower the tonearm');
    let needleDown = false;

    const lamp = kit.toon('#81ac89', { emissive: '#47dc84', emissiveIntensity: 0 });
    const playButton = control(kit.cylinder(station, 0.029, 0.029, 0.013, null, {
        x: 0.127, y: 1.09, z: 0.225, material: lamp,
    }, 20), 'play', 'Play / pause');
    kit.part(playButton, new THREE.CircleGeometry(0.012, 3), '#113022', { y: 0.008, rx: -Math.PI / 2, outline: false, cast: false });
    control(kit.box(station, 0.053, 0.012, 0.035, '#b5785f', { x: 0.21, y: 1.09, z: 0.225 }), 'eject', 'Return record to crate');
    const next = control(kit.box(station, 0.045, 0.012, 0.035, '#527aa3', { x: 0.275, y: 1.09, z: 0.225 }), 'next', 'Next track');
    kit.part(next, new THREE.CircleGeometry(0.008, 3), '#ececf2', { x: -0.006, y: 0.007, rx: -Math.PI / 2, outline: false, cast: false });
    kit.box(next, 0.003, 0.001, 0.014, '#ececf2', { x: 0.008, y: 0.007, outline: false, cast: false });
    const volume = control(kit.cylinder(station, 0.029, 0.03, 0.028, '#6c6b78', {
        x: 0.345, y: 1.098, z: 0.215,
    }, 20), 'volume', 'Volume · drag up or down');
    kit.box(volume, 0.007, 0.003, 0.014, '#ece9ee', { y: 0.015, z: 0.013, outline: false });
    const updateDisplay = buildTurntableDisplay(station, kit);

    return {
        id: 'turntable', targets: [plinth], controls, platter, needle, playButton,
        standPoint: new THREE.Vector3(x - 0.69, 0, z), standYaw: Math.PI / 2,
        anchor: new THREE.Vector3(x, 1.47, z),
        collider: { minX: x - 0.39, maxX: x + 0.39, minZ: z - 0.71, maxZ: z + 0.71 },
        shot: {
            centre: new THREE.Vector3(x, 1.085, z), normal: new THREE.Vector3(-0.63, 0.78, 0).normalize(),
            size: { width: 1.2, height: 0.83 },
        },
        get needleDown() { return needleDown; },
        setNeedle(progress) {
            tonearm.rotation.y = -1.02 * progress;
            needleDown = progress === 1;
        },
        load(texture) {
            platterLabel.material.map = texture;
            platterLabel.material.needsUpdate = true;
            platter.visible = Boolean(texture);
        },
        update(playing, level, dt) {
            lamp.emissiveIntensity = playing ? 0.85 : 0;
            volume.rotation.y = (level - 0.5) * 4.6;
            if (playing) platter.rotation.y -= dt * 3.49;
        },
        updateDisplay,
    };
}

function buildTurntableSpeakers(root, kit) {
    const x = TURNTABLE.x + 0.055;
    const fabric = kit.toon('#27262b', { side: THREE.DoubleSide });
    const darkFabric = kit.toon('#17171d', { side: THREE.DoubleSide });
    const sideFabric = kit.toon('#202127', { side: THREE.DoubleSide });
    const oak = kit.toon('#c7925e', { side: THREE.DoubleSide, emissive: '#8a5833', emissiveIntensity: 0.27 });
    const aluminium = kit.toon('#b8b7be', { emissive: '#757581', emissiveIntensity: 0.18 });

    // The alternating corners form the pinched, angular fabric panels on the front.
    const front = [
        [-0.31, 0.038, 0.27], [0.30, 0.038, 0.22], [0.215, 0.37, 0.20],
        [0.24, 0.67, 0.21], [0.15, 0.98, 0.19], [0.20, 1.22, 0.08],
        [-0.21, 1.25, 0.14], [-0.255, 0.94, 0.21], [-0.18, 0.68, 0.29], [-0.285, 0.32, 0.27],
    ];
    const lowerJoin = [0.055, 0.39, 0.309];
    const upperJoin = [0.035, 0.965, 0.29];
    const rear = front.map(([width, height], index) => [width * 0.78 - 0.027, height - (index === 5 ? 0.055 : 0.015), -0.21]);
    const panels = [
        { edge: [front[0], lowerJoin, front[1]], centre: [0.03, 0.147, 0.283], material: oak },
        { edge: [front[0], front[9], front[8], lowerJoin], centre: [-0.16, 0.42, 0.318], material: darkFabric },
        { edge: [front[1], lowerJoin, front[3], front[2]], centre: [0.225, 0.36, 0.255], material: fabric },
        { edge: [lowerJoin, front[8], upperJoin, front[3]], centre: [0.037, 0.665, 0.363], material: darkFabric },
        { edge: [front[8], front[7], front[6], upperJoin], centre: [-0.139, 0.98, 0.255], material: fabric },
        { edge: [front[3], upperJoin, front[5], front[4]], centre: [0.16, 1.00, 0.252], material: sideFabric },
        { edge: [front[6], front[5], upperJoin], centre: [-0.01, 1.15, 0.224], material: fabric },
    ];

    function surface(parent, edge, centre, material) {
        const vertices = edge.flatMap((point, index) => [...point, ...edge[(index + 1) % edge.length], ...centre]);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geometry.computeVertexNormals();
        kit.part(parent, geometry, null, { material, outline: false });
    }

    return [-1, 1].map((side) => {
        const z = TURNTABLE.z + side * TURNTABLE_SPEAKER_SPACING;
        const speaker = new THREE.Group();
        speaker.name = 'Beolab 90 speaker';
        speaker.position.set(x, 0, z);
        speaker.rotation.y = -Math.PI / 2 - side * 0.13;
        root.add(speaker);

        for (let index = 0; index < front.length; index += 1) {
            const next = (index + 1) % front.length;
            const edge = [front[index], front[next], rear[next], rear[index]];
            const centre = edge.reduce((point, corner) => point.add(new THREE.Vector3(...corner)), new THREE.Vector3()).multiplyScalar(0.25);
            surface(speaker, edge, centre.toArray(), sideFabric);
        }
        surface(speaker, rear, [-0.03, 0.65, -0.235], darkFabric);
        for (const { edge, centre, material } of panels) surface(speaker, edge, centre, material);

        for (const [from, to] of [[front[0], lowerJoin], [lowerJoin, front[1]], [lowerJoin, front[8]], [front[8], upperJoin], [upperJoin, front[3]], [front[3], lowerJoin]]) {
            const start = new THREE.Vector3(...from);
            const end = new THREE.Vector3(...to);
            const seam = new THREE.LineCurve3(start, end);
            kit.part(speaker, new THREE.TubeGeometry(seam, 1, 0.0045, 6, false), null, { material: aluminium, outline: false, cast: false });
        }
        kit.box(speaker, 0.5, 0.041, 0.38, '#141419', { y: 0.022, z: 0.01, outline: false });
        return { speaker, collider: { minX: x - 0.30, maxX: x + 0.25, minZ: z - 0.33, maxZ: z + 0.33 } };
    });
}

function buildPlant(root, kit, x, z, scale = 1) {
    const plant = new THREE.Group();
    plant.userData.occluder = true;
    plant.userData.keepWhenWallDrops = true;   // stays when its wall drops; only goes if it's in front of me
    plant.position.set(x, 0, z);
    plant.scale.setScalar(scale);
    root.add(plant);
    kit.cylinder(plant, 0.24, 0.18, 0.44, COLOURS.pot, { y: 0.22 });
    kit.cylinder(plant, 0.25, 0.25, 0.05, '#9c4f22', { y: 0.44 });
    const random = seeded(Math.round(x * 100 + z * 10));
    for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2 + random() * 0.4;
        const tilt = 0.35 + random() * 0.45;
        const len = 0.5 + random() * 0.35;
        kit.sphere(plant, 0.1, i % 2 ? COLOURS.leaf : COLOURS.leafDark, {
            x: Math.cos(a) * Math.sin(tilt) * len * 0.5,
            y: 0.5 + Math.cos(tilt) * len * 0.6,
            z: Math.sin(a) * Math.sin(tilt) * len * 0.5,
            sx: 0.75, sy: len * 4.5, sz: 0.25,
            rx: Math.sin(a) * tilt, rz: -Math.cos(a) * tilt, ry: -a,
        });
    }
    const r = 0.28 * scale;
    return { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r };
}

function buildDoor(mounts, kit) {
    const dx = -2.6;
    const z = D / 2 - 0.02;
    const opening = kit.box(mounts, 0.95, 2.1, 0.02, null, {
        x: dx, y: 1.05, z, material: new THREE.MeshBasicMaterial({ color: '#04090d' }), outline: false, cast: false,
    });
    const hinge = new THREE.Group();
    hinge.position.set(dx - 0.475, 0, z - 0.027);
    mounts.add(hinge);
    const panel = kit.box(hinge, 0.95, 2.1, 0.05, COLOURS.wood, { x: 0.475, y: 1.05 });
    kit.box(mounts, 1.1, 0.08, 0.1, COLOURS.rugEdge, { x: dx, y: 2.14, z });
    for (const side of [-1, 1]) kit.box(mounts, 0.08, 2.18, 0.1, COLOURS.rugEdge, { x: dx + side * 0.515, y: 1.09, z });
    const knob = kit.sphere(hinge, 0.035, '#f2c94c', { x: 0.835, y: 1, z: -0.04 });
    const haunting = buildHaunting(mounts, dx, z);
    const spill = new THREE.PointLight('#84d2b4', 0, 4.2, 2);
    spill.position.set(dx, 0.58, z - 0.21);
    mounts.add(spill);
    const darkness = new THREE.Color('#04090d');
    const glow = new THREE.Color('#327b69');
    return {
        id: 'door', targets: [panel, knob, opening], label: () => Math.abs(hinge.rotation.y) > 1 ? 'Enter hallway' : 'Knock on door',
        standPoint: new THREE.Vector3(dx, 0, z - 0.57),
        standYaw: 0,
        anchor: new THREE.Vector3(dx, 1.45, z - 0.08),
        knuckle: new THREE.Vector3(dx + 0.17, 1.38, z - 0.11),
        haunting,
        open(amount, time) {
            hinge.rotation.y = 1.43 * amount;
            const flicker = 0.87 + 0.08 * Math.sin(time * 7) + 0.05 * Math.sin(time * 21);
            spill.intensity = 6 * amount * flicker;
            opening.material.color.copy(darkness).lerp(glow, amount * flicker);
        },
    };
}

function buildWallEqualizer(mounts, kit) {
    const panel = new THREE.Group();
    panel.name = 'neon equalizer';
    panel.position.set(WALL_EQUALIZER.x, WALL_EQUALIZER.y, D / 2 - 0.042);
    panel.rotation.y = Math.PI;
    mounts.add(panel);

    kit.box(panel, WALL_EQUALIZER.width, 0.8, 0.065, '#555164');
    kit.box(panel, 1.89, 0.73, 0.016, '#181620', { z: 0.032 });
    for (const x of [-0.9, 0.9]) {
        for (const y of [-0.32, 0.32]) {
            kit.cylinder(panel, 0.013, 0.013, 0.007, '#888293', { x, y, z: 0.043, rx: Math.PI / 2, outline: false }, 12);
        }
    }

    const height = 0.5;
    const profile = [0.24, 0.41, 0.64, 0.85, 0.68, 0.44, 0.31, 0.38, 0.57, 0.72, 0.51, 0.3, 0.18];
    const bars = profile.map((idle, index) => {
        const x = (index - (profile.length - 1) / 2) * 0.128;
        const colour = new THREE.Color().setHSL(0.49 + index * 0.029, 0.92, 0.63);
        kit.box(panel, 0.086, height, 0.008, '#302a40', { x, z: 0.043, outline: false });
        const pivot = new THREE.Group();
        pivot.position.set(x, -height / 2, 0.052);
        panel.add(pivot);
        kit.box(pivot, 0.072, height, 0.012, null, {
            y: height / 2, material: new THREE.MeshBasicMaterial({ color: colour, toneMapped: false }), outline: false, cast: false,
        });
        pivot.scale.y = idle;
        return pivot;
    });

    const halo = new THREE.PointLight('#bb67fd', 0.22, 1.2, 2);
    halo.position.z = 0.25;
    panel.add(halo);
    return (beat, time, vinylBands) => {
        let energy = beat;
        bars.forEach((bar, index) => {
            const response = 0.35 + 0.65 * Math.sin(time * 7 - index * 0.54) ** 2;
            const vinyl = vinylBands?.[index] ?? 0;
            const level = 1 - (1 - beat * response) * (1 - vinyl);
            bar.scale.y = profile[index] + (1 - profile[index]) * level;
            energy = Math.max(energy, vinyl);
        });
        halo.intensity = 0.22 + 0.55 * energy;
    };
}

function buildRaceHatch(root, kit) {
    const x = 0.2;
    const z = 0.7;
    const radius = 1.65;
    const halfWidth = W / 2 + T;
    const halfDepth = D / 2 + T;
    const shape = new THREE.Shape([
        new THREE.Vector2(-halfWidth, -halfDepth), new THREE.Vector2(halfWidth, -halfDepth),
        new THREE.Vector2(halfWidth, halfDepth), new THREE.Vector2(-halfWidth, halfDepth),
    ]);
    const cutout = new THREE.Path();
    cutout.absarc(x, -z, radius, 0, Math.PI * 2, true);
    shape.holes.push(cutout);
    const floorGeometry = new THREE.ShapeGeometry(shape, 24);
    const { position, uv } = floorGeometry.attributes;
    for (let i = 0; i < position.count; i += 1) {
        uv.setXY(i, position.getX(i) / (2 * halfWidth) + 0.5, position.getY(i) / (2 * halfDepth) + 0.5);
    }
    const floor = kit.part(root, floorGeometry, null, {
        rx: -Math.PI / 2, outline: false, cast: false, material: kit.toon('#ffffff', { map: floorTexture() }),
    });
    floor.name = 'floor';
    const tunnel = kit.cylinder(root, radius, radius, 3.5, '#111020', {
        x, y: -1.75, z, material: kit.toon('#111020', { side: THREE.BackSide }), outline: false, cast: false,
    }, 48);
    tunnel.visible = false;
    const leaves = [1, -1].map((side) => {
        const pivot = new THREE.Group();
        pivot.position.set(x + side * radius, 0, z);
        root.add(pivot);
        for (const [r, height, y, colour] of [
            [radius, 0.09, -0.045, COLOURS.deskTop],
            [radius, 0.015, 0.0075, COLOURS.rugEdge],
            [1.45, 0.005, 0.015, COLOURS.rug],
            [0.7, 0.005, 0.018, '#368d82'],
        ]) {
            kit.part(pivot, new THREE.CylinderGeometry(r, r, height, 24, 1, false, side > 0 ? 0 : Math.PI, Math.PI), colour, {
                x: -side * radius, y, outline: false, cast: false,
            });
        }
        return pivot;
    });
    return {
        contains(point) { return Math.hypot(point.x - x, point.z - z) <= radius - 0.32; },
        open(amount) {
            tunnel.visible = amount > 0;
            leaves[0].rotation.z = amount * 1.3;
            leaves[1].rotation.z = -amount * 1.3;
        },
    };
}

export function buildRoom(gradientMap, terminalTexture, tvTexture) {
    const root = new THREE.Group();
    root.name = 'room';
    const kit = createKit(gradientMap);

    const raceHatch = buildRaceHatch(root, kit);

    const walls = buildWalls(root, kit, { bookshelfOpening: true });
    const byName = Object.fromEntries(walls.map((wall) => [wall.name, wall]));
    const bookshelf = buildBookshelf(root, byName.left.mounts, kit);
    const lab = buildAlienLab(kit, buildWalls, buildRayGunTrophy(root, kit));
    const blind = buildWindow(byName.back.mounts, kit);
    const updateClock = buildWallClock(byName.back.mounts, kit);
    buildBackWallDecor(byName.back.mounts);
    poster(byName.right.mounts, 'hello', W / 2 - 0.01, 1.84, TURNTABLE.z - TURNTABLE_SPEAKER_SPACING, -Math.PI / 2);
    poster(byName.right.mounts, 'code', W / 2 - 0.01, 1.84, TURNTABLE.z + TURNTABLE_SPEAKER_SPACING, -Math.PI / 2);
    poster(byName.left.mounts, 'live', -W / 2 + 0.01, 1.7, 2.65, Math.PI / 2, 0.7);
    const door = buildDoor(byName.front.mounts, kit);
    const updateEqualizer = buildWallEqualizer(byName.front.mounts, kit);
    const equalizerLeft = WALL_EQUALIZER.x + WALL_EQUALIZER.width / 2;
    const posterX = (equalizerLeft + W / 2) / 2;
    poster(byName.front.mounts, 'gorillaz', posterX, WALL_EQUALIZER.y, D / 2 - 0.025, Math.PI, 0.76);

    const desk = buildDesk(root, kit, terminalTexture);
    const chair = buildOfficeChair(root, kit, desk);
    const turntable = buildTurntable(root, kit);
    const crate = buildRecordCrate(root, kit);
    const vinylSpeakers = buildTurntableSpeakers(root, kit);
    const media = buildMediaWall(root, kit, tvTexture);
    const music = buildMusicCorner(root, kit);
    const colliders = [
        desk.collider,
        bookshelf.collider,
        music.collider,
        crate.collider,
        chair.collider,
        turntable.collider,
        ...vinylSpeakers.map(({ collider }) => collider),
        buildPlant(root, kit, -W / 2 + 0.5, BACK + 0.5, 1.1),
        buildPlant(root, kit, -W / 2 + 0.45, 2.65, 0.9),
        media.collider,
    ];

    // Free-standing props that get hidden if they come between the camera and me
    root.updateMatrixWorld(true);
    const occluders = root.children
        .filter((child) => child.userData.occluder)
        .map((object) => {
            const box = new THREE.Box3().setFromObject(object).expandByScalar(0.05);
            // Tall things against a wall go when that wall is cut away
            const against = box.max.y > 1.2 && !object.userData.keepWhenWallDrops ? walls.filter((wall) => {
                const near = (value, edge) => Math.abs(value - edge) < 0.35;
                if (wall.name === 'back') return near(box.min.z, BOUNDS.minZ);
                if (wall.name === 'front') return near(box.max.z, BOUNDS.maxZ);
                if (wall.name === 'left') return near(box.min.x, BOUNDS.minX);
                return near(box.max.x, BOUNDS.maxX);
            }) : [];
            return { object, box, against };
        });

    // Things on the walls sit outside the key light's reach: they mustn't throw shadows through the wall
    // into the room (and pop in and out as walls are cut away)
    for (const wall of walls) wall.mounts.traverse((object) => { object.castShadow = false; });

    // Everything you can walk up to and use, besides the computer
    const interactions = [desk.lamp, ...desk.heightControls, blind, chair, turntable, crate, media.tv, music.guitar, door, bookshelf];
    for (const interaction of interactions) {
        for (const target of interaction.targets) target.userData.interaction = interaction.id;
    }

    return { root, walls, desk, chair, raceHatch, turntable, vinylSpeakers, crate, bookshelf, lab, colliders, occluders, interactions, blind, door, updateClock, updateEqualizer, tv: media.tv, guitar: music.guitar, bounds: BOUNDS, ink: kit.ink };
}

// Drops any wall the camera is behind (or nearly) down to a stub, raises the rest back up
export function updateWalls(walls, cameraPosition, dt) {
    const offset = new THREE.Vector3();
    for (const wall of walls) {
        const side = offset.subVectors(cameraPosition, wall.point).dot(wall.normal);
        const target = side < 0.6 ? 1 : 0;
        wall.cut += (target - wall.cut) * Math.min(1, dt * 8);
        wall.slab.scale.y = 1 - wall.cut * 0.9;
        wall.mounts.visible = wall.cut < 0.5;
    }
}

/*
  Hides any prop in the line of sight from the camera to `points` (my head, then chest), and any tall
  one standing against a wall that's been cut away.
*/
const sight = new THREE.Ray();
const hitPoint = new THREE.Vector3();
export function updateOccluders(occluders, cameraPosition, points) {
    for (const occluder of occluders) {
        let blocking = occluder.against.some((wall) => wall.cut > 0.5);
        // Keep props visible when the character is inside their bounds.
        const [me] = points;
        const { min, max } = occluder.box;
        const inside = me && me.x > min.x && me.x < max.x && me.z > min.z && me.z < max.z;
        for (const point of blocking || inside ? [] : points) {
            sight.origin.copy(cameraPosition);
            sight.direction.subVectors(point, cameraPosition);
            const reach = sight.direction.length();
            sight.direction.divideScalar(reach);
            if (sight.intersectBox(occluder.box, hitPoint) && hitPoint.distanceTo(cameraPosition) < reach - 0.3) {
                blocking = true;
                break;
            }
        }
        if (occluder.hidden !== blocking) {
            occluder.hidden = blocking;
            occluder.object.traverse((object) => object.layers.set(blocking ? HIDDEN_LAYER : 0));
        }
    }
}
