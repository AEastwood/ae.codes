import * as THREE from 'three';
import demonDaysPoster from '../assets/gorillaz-demon-days.png';
import { buildPurpleGuitar } from './guitar/instrument';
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

const DESK = { x: 1.1, width: 2.65, depth: 0.76, top: 1.02 };
const WALL_EQUALIZER = { x: 0.28, y: 1.72, width: 1.96 };
// XG49WCR active panel: 32:9 with an 1800 mm horizontal curve.
const SCREEN = { width: 1.17, height: 1.17 * 9 / 32, radius: 1.8, y: 1.36, z: BACK + 0.235 };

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
    sofa: '#c9902e', sofaDark: '#a87320', cushion: '#368d82', rug: '#2c6f68', rugEdge: '#e2dccb',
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

function skyTexture() {
    const random = seeded(11);
    const texture = canvasTexture(1024, 512, (ctx, w, h) => {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#070a22');
        sky.addColorStop(0.55, '#1c1640');
        sky.addColorStop(0.85, '#2a1f4d');
        sky.addColorStop(1, '#6b3a5e');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 260; i += 1) {
            ctx.globalAlpha = 0.3 + random() * 0.7;
            ctx.fillRect(random() * w, random() * h * 0.75, 1.5, 1.5);
        }
        ctx.globalAlpha = 1;
        const mx = w * 0.62;
        const my = h * 0.25;
        ctx.fillStyle = '#f4ecc8';
        ctx.beginPath();
        ctx.arc(mx, my, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e1844';
        ctx.beginPath();
        ctx.arc(mx - 9, my - 4, 20, 0, Math.PI * 2);
        ctx.fill();
    });
    texture.wrapS = THREE.RepeatWrapping;
    return texture;
}

// One row of buildings on a clear background, with a solid band of street at the bottom
function skylineTexture(seed, colour, lit, tallest) {
    const random = seeded(seed);
    const texture = canvasTexture(1024, 512, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const street = h * 0.12;
        let x = 0;
        while (x < w) {
            const bw = 30 + random() * 70;
            const bh = street + (h * tallest - street) * (0.35 + random() * 0.65);
            ctx.fillStyle = colour;
            ctx.fillRect(x, h - bh, bw, bh);
            for (let wy = h - bh + 10; wy < h - street - 8; wy += 16) {
                for (let wx = x + 6; wx < x + bw - 8; wx += 12) {
                    if (random() < lit) {
                        ctx.fillStyle = random() < 0.8 ? '#f2c94c' : '#5fd3c7';
                        ctx.fillRect(wx, wy, 5, 7);
                    }
                }
            }
            x += bw + 3 + random() * 10;
        }
        ctx.fillStyle = colour;
        ctx.fillRect(0, h - street, w, street);
    });
    texture.wrapS = THREE.RepeatWrapping;
    return texture;
}

/*
  The view out of the window: sky, a far skyline and a near one, each a picture at its own depth behind
  the glass. The shader follows each view ray through the glass to each depth, so the layers slide past
  one another as the camera moves, like a real window.
*/
function windowViewMaterial() {
    // How far each layer slides (its depth behind the glass), its picture's width and height (m), and the
    // picture's bottom edge below the glass centre. Laid out as seen from the usual camera angle (VIEW_SLOPE);
    // the depths are kept shallow so panning shifts the city gently rather than swinging it about.
    const layers = [
        { map: skyTexture(), depth: 3, size: [12, 6], bottom: 4.15 },
        { map: skylineTexture(5, '#241b40', 0.12, 0.8), depth: 1.2, size: [6, 3], bottom: 1.85 },
        { map: skylineTexture(9, '#0d0a1a', 0.35, 0.75), depth: 0.5, size: [4, 2], bottom: 1.25 },
    ];
    const uniforms = {};
    layers.forEach((layer, i) => {
        uniforms[`map${i}`] = { value: layer.map };
        uniforms[`layer${i}`] = { value: new THREE.Vector4(layer.depth, layer.size[0], layer.size[1], layer.bottom) };
    });
    return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: /* glsl */ `
            varying vec3 vPosition;
            varying vec3 vCamera;
            void main() {
                vPosition = position;
                vCamera = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform sampler2D map0;
            uniform sampler2D map1;
            uniform sampler2D map2;
            uniform vec4 layer0;
            uniform vec4 layer1;
            uniform vec4 layer2;
            varying vec3 vPosition;
            varying vec3 vCamera;
            const vec2 VIEW_SLOPE = vec2(0.0, -0.7);
            vec4 sampleLayer(sampler2D map, vec4 layer, vec3 ray) {
                // where the ray through this point of the glass meets a picture layer.x metres behind it
                // measured from the usual downward view, so that's where the city sits as drawn
                vec2 slope = ray.xy / max(-ray.z, 0.05) - VIEW_SLOPE;
                vec2 hit = vPosition.xy + vec2(slope.x, slope.y * 0.5) * layer.x;
                vec2 uv = vec2(hit.x / layer.y + 0.5, (hit.y + layer.w) / layer.z);
                return texture2D(map, vec2(uv.x, clamp(uv.y, 0.002, 0.998)));
            }
            void main() {
                vec3 ray = normalize(vPosition - vCamera);
                vec3 colour = sampleLayer(map0, layer0, ray).rgb;
                vec4 far = sampleLayer(map1, layer1, ray);
                colour = mix(colour, far.rgb, far.a);
                vec4 near = sampleLayer(map2, layer2, ray);
                colour = mix(colour, near.rgb, near.a);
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
function buildWalls(root, kit) {
    const defs = [
        { name: 'back', length: W + T * 2, pos: [0, 0, BACK - T / 2], ry: 0, normal: [0, 0, 1], point: [0, 0, BACK] },
        { name: 'front', length: W + T * 2, pos: [0, 0, D / 2 + T / 2], ry: 0, normal: [0, 0, -1], point: [0, 0, D / 2] },
        { name: 'left', length: D, pos: [-W / 2 - T / 2, 0, 0], ry: Math.PI / 2, normal: [1, 0, 0], point: [-W / 2, 0, 0] },
        { name: 'right', length: D, pos: [W / 2 + T / 2, 0, 0], ry: Math.PI / 2, normal: [-1, 0, 0], point: [W / 2, 0, 0] },
    ];
    return defs.map((def) => {
        const slabGeometry = new THREE.BoxGeometry(def.length, H, T);
        slabGeometry.translate(0, H / 2, 0);
        const slab = kit.part(root, slabGeometry, COLOURS.wall, {
            x: def.pos[0], z: def.pos[2], ry: def.ry, cast: false, material: new THREE.MeshLambertMaterial({ color: COLOURS.wall }),
        });
        const skirtingGeometry = new THREE.BoxGeometry(def.length, 0.14, T + 0.04);
        skirtingGeometry.translate(0, 0.07, 0);
        kit.part(slab, skirtingGeometry, COLOURS.wallTrim, { outline: false, cast: false });
        const capGeometry = new THREE.BoxGeometry(def.length, 0.06, T + 0.04);
        capGeometry.translate(0, H - 0.03, 0);
        kit.part(slab, capGeometry, COLOURS.wallTrim, { outline: false, cast: false });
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

function buildDeskAudio(desk, kit, x, top, underside, frontEdge) {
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
    speaker(desk, 'Z906 subwoofer', 0.28, 0.292, 0.318, 0.109, { x: x + 0.88, y: 0.146, z: BACK + 0.31 });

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
    const desk = new THREE.Group();
    desk.name = 'desk';
    root.add(desk);
    const { x, width, depth, top } = DESK;
    const zc = BACK + 0.02 + depth / 2;
    const topThickness = 0.045;

    kit.box(desk, width, topThickness, depth, COLOURS.deskTop, { x, y: top - topThickness / 2, z: zc });
    for (const side of [-1, 1]) {
        const lx = x + side * (width / 2 - 0.14);
        kit.box(desk, 0.07, top - 0.045, 0.07, COLOURS.metal, { x: lx, y: (top - 0.045) / 2, z: zc });
        kit.box(desk, 0.09, 0.04, depth - 0.08, COLOURS.metal, { x: lx, y: 0.02, z: zc });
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

    const tower = buildPcTower(desk, kit, x + 1.02, top, BACK + 0.38, rgb, accent);

    const speakers = buildDeskAudio(desk, kit, x, top, top - topThickness, zc + depth / 2);

    // Keep the lamp at the far end, clear of the monitor when the camera moves in.
    const lampX = x - 1.06;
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

    return {
        computer,
        targets: [housing, screen, keyboard, mouse, ...tower],
        screen,
        collider: { minX: x - width / 2, maxX: x + width / 2, minZ: BACK, maxZ: BACK + depth + 0.02 },
        standPoint: new THREE.Vector3(x, 0, BACK + depth + 0.44),
        standYaw: Math.PI,
        screenCentre: new THREE.Vector3(x, SCREEN.y, sz),
        screenNormal: new THREE.Vector3(0, 0, 1),
        screenSize: { width: housingWidth, height: housingHeight, frontOffset: screenCurve(housingWidth / 2) },
        speakers,
        updateRgb(seconds) {
            rainbow.offset.x = (seconds * 0.14) % 1;
            accent.color.setHSL((0.96 + seconds * 0.13) % 1, 0.87, 0.61);
        },
        promptAnchor: new THREE.Vector3(x, SCREEN.y + SCREEN.height / 2 + 0.16, sz),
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
    const frame = COLOURS.rugEdge;
    kit.box(mounts, w + 0.16, 0.08, 0.1, frame, { x: cx, y: cy + h / 2 + 0.04, z: z + 0.03 });
    kit.box(mounts, w + 0.3, 0.06, 0.2, frame, { x: cx, y: cy - h / 2 - 0.03, z: z + 0.08 });
    for (const side of [-1, 1]) kit.box(mounts, 0.08, h, 0.1, frame, { x: cx + side * (w / 2 + 0.04), y: cy, z: z + 0.03 });
    kit.box(mounts, 0.04, h, 0.05, frame, { x: cx, y: cy, z: z + 0.02, outline: false });
    kit.box(mounts, w, 0.04, 0.05, frame, { x: cx, y: cy + 0.1, z: z + 0.02, outline: false });
    const moon = new THREE.DirectionalLight(0x8fa6ff, 0.6);
    moon.position.set(cx, cy + 1, BACK - 2);
    moon.target.position.set(cx + 0.5, 0, BACK + 2);
    mounts.parent.add(moon, moon.target);

    // Electric roller blind: a cassette over the frame, a fabric panel that unrolls from it, a weighted bar
    const topY = cy + h / 2 + 0.07;
    const drop = h + 0.07;               // stops just above the sill
    const bw = w + 0.24;
    kit.box(mounts, bw + 0.08, 0.11, 0.13, COLOURS.blindCase, { x: cx, y: topY + 0.05, z: z + 0.1 });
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
        ctx.fillStyle = '#d9cfb8';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(80, 60, 40, 0.18)';
        for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 3);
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

function buildBackWallDecor(mounts, kit) {
    const neon = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.42),
        new THREE.MeshBasicMaterial({ map: neonTexture(), transparent: true, toneMapped: false, depthWrite: false }),
    );
    neon.position.set(DESK.x, 2.42, BACK + 0.02);
    mounts.add(neon);
    const neonLight = new THREE.PointLight(0xff5fa2, 1.4, 2.6, 1.6);
    neonLight.position.set(DESK.x, 2.4, BACK + 0.4);
    mounts.parent.add(neonLight);

    // A few framed records
    ['#f2c94c', '#5fd3c7', '#ff6fae'].forEach((label, i) => {
        const rx = 2.95 + (i % 2) * 0.55;
        const ry = 1.35 + i * 0.42;
        kit.box(mounts, 0.42, 0.42, 0.03, COLOURS.rugEdge, { x: rx, y: ry, z: BACK + 0.016 });
        kit.cylinder(mounts, 0.17, 0.17, 0.01, '#101214', { x: rx, y: ry, z: BACK + 0.036, rx: Math.PI / 2, outline: false }, 28);
        kit.cylinder(mounts, 0.055, 0.055, 0.012, label, { x: rx, y: ry, z: BACK + 0.037, rx: Math.PI / 2, outline: false }, 20);
    });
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

function buildBookshelf(root, kit) {
    const shelf = new THREE.Group();
    shelf.userData.occluder = true;
    shelf.userData.keepWhenWallDrops = true;   // stays when its wall drops; only goes if it's in front of me
    root.add(shelf);
    const x0 = -W / 2;
    const depth = 0.36;
    const len = 1.4;
    const zc = -1.7;
    const h = 2.1;
    const cx = x0 + depth / 2;
    kit.box(shelf, 0.03, h, len, COLOURS.woodDark, { x: x0 + 0.015, y: h / 2, z: zc });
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
    return { minX: x0, maxX: x0 + depth + 0.02, minZ: zc - len / 2, maxZ: zc + len / 2 };
}

function buildMusicCorner(root, kit) {
    const corner = new THREE.Group();
    // Never hidden: the guitar is thin enough that it doesn't get in the way
    root.add(corner);
    // Amp against the right wall at the sofa's end, guitar in the front corner beyond it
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
  The left wall faces the sofa across the room: a big TV on the wall, a low console under it, and the
  Xbox (a Series X: a plain black tower with the green-lit vent on top) plugged in, its cable running
  up the wall into the TV.
*/
function buildMediaWall(root, kit, tvTexture) {
    const wall = -W / 2;
    const zc = 0.7;                       // in line with the sofa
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
        // Standing by the console still offers a game: he goes and sits down for it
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

function buildLounge(root, kit) {
    const lounge = new THREE.Group();
    root.add(lounge);
    const x1 = W / 2;
    const depth = 0.92;
    const len = 2.3;
    const zc = 0.7;
    const cx = x1 - depth / 2;
    kit.box(lounge, depth, 0.3, len, COLOURS.sofaDark, { x: cx, y: 0.2, z: zc });
    for (const side of [-1, 1]) {
        kit.box(lounge, depth - 0.25, 0.16, len / 2 - 0.18, COLOURS.sofa, { x: cx - 0.08, y: 0.43, z: zc + side * (len / 4 - 0.045) });
        kit.box(lounge, depth, 0.58, 0.2, COLOURS.sofa, { x: cx, y: 0.34, z: zc + side * (len / 2 - 0.1) });
    }
    kit.box(lounge, 0.24, 0.62, len - 0.4, COLOURS.sofa, { x: x1 - 0.14, y: 0.61, z: zc });
    for (const leg of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        kit.cylinder(lounge, 0.025, 0.02, 0.06, COLOURS.woodDark, { x: cx + leg[0] * (depth / 2 - 0.08), y: 0.03, z: zc + leg[1] * (len / 2 - 0.08), outline: false }, 8);
    }
    kit.box(lounge, 0.1, 0.34, 0.34, COLOURS.cushion, { x: x1 - 0.32, y: 0.66, z: zc - 0.6, rx: 0.15, rz: 0.25 });
    kit.box(lounge, 0.1, 0.3, 0.3, '#f2c94c', { x: x1 - 0.32, y: 0.64, z: zc + 0.55, rx: -0.1, rz: 0.25 });

    // Floor lamp in the back corner
    const lx = x1 - 0.45;
    const lz = BACK + 0.45;
    const lamp = new THREE.Group();
    root.add(lamp);
    kit.cylinder(lamp, 0.16, 0.18, 0.04, COLOURS.metal, { x: lx, y: 0.02, z: lz });
    const pole = kit.cylinder(lamp, 0.015, 0.015, 1.55, COLOURS.metal, { x: lx, y: 0.8, z: lz }, 8);
    const shade = new THREE.CylinderGeometry(0.17, 0.26, 0.32, 24, 1, true);
    const shadeMaterial = kit.toon(COLOURS.lampShade, { side: THREE.DoubleSide, emissive: '#5a3a10' });
    const shadeMesh = kit.part(lamp, shade, COLOURS.lampShade, { x: lx, y: 1.68, z: lz, material: shadeMaterial });
    const light = new THREE.PointLight(0xffc27a, 4, 6, 1.4);
    light.position.set(lx, 1.6, lz);
    root.add(light);
    const floorLamp = lightSwitch('floor-lamp', 'lamp', [shadeMesh, pole], light, shadeMaterial, {
        standPoint: new THREE.Vector3(lx - 0.55, 0, lz + 0.6),
        standYaw: Math.atan2(0.55, -0.6),
        anchor: new THREE.Vector3(lx, 2.05, lz),
    });

    // Somewhere to sit: one place on each cushion, facing into the room
    const seats = [-1, 1].map((side) => {
        const z = zc + side * (len / 4 - 0.045);
        const cushion = lounge.children.find((child) => Math.abs(child.position.z - z) < 0.01 && Math.abs(child.position.y - 0.43) < 0.01);
        return {
            id: `seat-${side < 0 ? 'left' : 'right'}`,
            kind: 'seat',
            targets: [cushion],
            seatPoint: new THREE.Vector3(x1 - 0.64, 0, z),
            standPoint: new THREE.Vector3(x1 - depth - 0.42, 0, z),
            standYaw: -Math.PI / 2,
            anchor: new THREE.Vector3(x1 - 0.64, 1.45, z),
            label: () => 'Sit down',
        };
    });
    lamp.userData.occluder = true;
    lamp.userData.keepWhenWallDrops = true;   // stays when its wall drops; only goes if it's in front of me
    lounge.userData.occluder = true;
    lounge.userData.keepWhenWallDrops = true;   // stays when its wall drops; only goes if it's in front of me
    return {
        colliders: [
            { minX: x1 - depth, maxX: x1, minZ: zc - len / 2, maxZ: zc + len / 2 },
            { minX: lx - 0.2, maxX: lx + 0.2, minZ: lz - 0.2, maxZ: lz + 0.2 },
        ],
        floorLamp,
        seats,
    };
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
    kit.box(mounts, 0.95, 2.1, 0.05, COLOURS.wood, { x: dx, y: 1.05, z });
    kit.box(mounts, 1.1, 0.08, 0.1, COLOURS.rugEdge, { x: dx, y: 2.14, z });
    for (const side of [-1, 1]) kit.box(mounts, 0.08, 2.18, 0.1, COLOURS.rugEdge, { x: dx + side * 0.515, y: 1.09, z });
    kit.sphere(mounts, 0.035, '#f2c94c', { x: dx + 0.36, y: 1.0, z: z - 0.05 });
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
    return (beat, time) => {
        bars.forEach((bar, index) => {
            const response = 0.35 + 0.65 * Math.sin(time * 7 - index * 0.54) ** 2;
            bar.scale.y = profile[index] + (1 - profile[index]) * beat * response;
        });
        halo.intensity = 0.22 + 0.55 * beat;
    };
}

export function buildRoom(gradientMap, terminalTexture, tvTexture) {
    const root = new THREE.Group();
    root.name = 'room';
    const kit = createKit(gradientMap);

    const floor = kit.part(root, new THREE.BoxGeometry(W + T * 2, 0.1, D + T * 2), null, {
        y: -0.05, outline: false, cast: false, material: kit.toon('#ffffff', { map: floorTexture() }),
    });
    floor.name = 'floor';
    const rug = kit.cylinder(root, 1.65, 1.65, 0.015, COLOURS.rugEdge, { x: 0.2, y: 0.0075, z: 0.7, cast: false }, 48);
    kit.cylinder(rug, 1.45, 1.45, 0.004, COLOURS.rug, { y: 0.009, outline: false, cast: false }, 48);
    kit.cylinder(rug, 0.7, 0.7, 0.004, '#368d82', { y: 0.012, outline: false, cast: false }, 48);

    const walls = buildWalls(root, kit);
    const byName = Object.fromEntries(walls.map((wall) => [wall.name, wall]));
    const blind = buildWindow(byName.back.mounts, kit);
    const updateClock = buildWallClock(byName.back.mounts, kit);
    buildBackWallDecor(byName.back.mounts, kit);
    poster(byName.right.mounts, 'hello', W / 2 - 0.01, 1.75, 0.15, -Math.PI / 2);
    poster(byName.right.mounts, 'code', W / 2 - 0.01, 1.75, 1.25, -Math.PI / 2);
    poster(byName.left.mounts, 'live', -W / 2 + 0.01, 1.7, 2.65, Math.PI / 2, 0.7);
    buildDoor(byName.front.mounts, kit);
    const updateEqualizer = buildWallEqualizer(byName.front.mounts, kit);
    const equalizerLeft = WALL_EQUALIZER.x + WALL_EQUALIZER.width / 2;
    const posterX = (equalizerLeft + W / 2) / 2;
    poster(byName.front.mounts, 'gorillaz', posterX, WALL_EQUALIZER.y, D / 2 - 0.025, Math.PI, 0.76);

    const desk = buildDesk(root, kit, terminalTexture);
    const lounge = buildLounge(root, kit);
    const media = buildMediaWall(root, kit, tvTexture);
    const music = buildMusicCorner(root, kit);
    const colliders = [
        desk.collider,
        buildBookshelf(root, kit),
        music.collider,
        ...lounge.colliders,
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
    const interactions = [desk.lamp, lounge.floorLamp, blind, ...lounge.seats, media.tv, music.guitar];
    for (const interaction of interactions) {
        for (const target of interaction.targets) target.userData.interaction = interaction.id;
    }

    return { root, walls, desk, colliders, occluders, interactions, blind, updateClock, updateEqualizer, tv: media.tv, guitar: music.guitar, bounds: BOUNDS, ink: kit.ink };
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
        // Never the thing I'm in (sat on the sofa)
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
