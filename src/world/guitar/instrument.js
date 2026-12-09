import * as THREE from 'three';
import guitarPhoto from '../../assets/purple-ltd.png';

// Outline points traced on the supplied front photo. The instrument's neck points up +y.
const BODY = [
    [98, 14], [123, 15], [151, 21], [236, 57], [269, 65], [301, 61], [357, 41],
    [388, 35], [422, 37], [445, 47], [451, 54], [448, 59], [395, 71], [369, 90],
    [361, 100], [359, 112], [363, 122], [373, 133], [312, 133], [310, 184], [317, 191],
    [323, 192], [316, 201], [315, 208], [315, 222], [321, 234], [340, 255],
    [356, 261], [380, 267], [385, 276], [372, 285], [346, 287], [320, 283],
    [265, 261], [246, 259], [164, 295], [138, 303], [107, 307], [76, 303],
    [48, 287], [31, 263], [21, 227], [19, 168], [21, 90], [33, 56], [51, 33], [73, 19],
];
const FRETBOARD = [[311, 134], [808, 142], [808, 181], [311, 187]];
const HEADSTOCK = [
    [803, 142], [814, 137], [826, 127], [899, 139], [932, 147], [946, 155],
    [955, 163], [957, 173], [949, 177], [911, 177], [880, 181], [833, 195],
    [820, 184], [803, 179],
];
const PHOTO_WIDTH = 970;
const PHOTO_HEIGHT = 326;
const UNIT = 0.00147;
const pointOnGuitar = ([along, across]) => [(across - 160) * UNIT, (along - 18) * UNIT + 0.03];

function trace(points, rounded) {
    const outline = points.map(pointOnGuitar);
    const shape = new THREE.Shape();
    if (rounded) {
        const last = outline.at(-1);
        shape.moveTo((last[0] + outline[0][0]) / 2, (last[1] + outline[0][1]) / 2);
        outline.forEach(([x, y], i) => {
            const next = outline[(i + 1) % outline.length];
            shape.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
        });
    } else {
        shape.moveTo(...outline[0]);
        outline.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
    }
    shape.closePath();
    return shape;
}

export function buildPurpleGuitar(instrument, kit) {
    const texture = new THREE.TextureLoader().load(guitarPhoto);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const face = kit.toon('#ffffff', { map: texture, emissive: '#230c3d', emissiveIntensity: 0.22 });

    function part(points, colour, front, depth, bevel, rounded = false) {
        const shape = trace(points, rounded);
        const shell = new THREE.ExtrudeGeometry(shape, {
            depth, curveSegments: 4, bevelEnabled: true, bevelSegments: 2, bevelSize: bevel, bevelThickness: bevel,
        });
        const target = kit.part(instrument, shell, colour, { z: front - depth - 0.0006 });
        const skin = new THREE.ShapeGeometry(shape, 4);
        const positions = skin.getAttribute('position');
        const uv = skin.getAttribute('uv');
        for (let i = 0; i < positions.count; i += 1) {
            uv.setXY(i, ((positions.getY(i) - 0.03) / UNIT + 18) / PHOTO_WIDTH,
                1 - (positions.getX(i) / UNIT + 160) / PHOTO_HEIGHT);
        }
        kit.part(instrument, skin, null, { z: front + bevel, material: face, outline: false, cast: false });
        return target;
    }

    const body = part(BODY, '#24113c', 0.031, 0.059, 0.004, true);
    const neck = part(FRETBOARD, '#1a1920', 0.038, 0.025, 0.0018);
    const head = part(HEADSTOCK, '#221436', 0.03, 0.027, 0.002, true);
    for (const position of [[834, 116], [867, 122], [898, 129], [840, 204], [873, 198], [903, 190]]) {
        const [x, y] = pointOnGuitar(position);
        const towardHead = Math.sign(160 - position[1]);
        kit.box(instrument, 0.021, 0.006, 0.007, '#18181d', { x: x + towardHead * 0.009, y, z: 0.016, outline: false });
        kit.cylinder(instrument, 0.01, 0.009, 0.012, '#1d1c23', { x, y, z: 0.016, rx: Math.PI / 2, outline: false }, 10);
    }
    for (const position of [[154, 239], [106, 263]]) {
        const [x, y] = pointOnGuitar(position);
        kit.cylinder(instrument, 0.011, 0.012, 0.008, '#23212b', { x, y, z: 0.039, rx: Math.PI / 2, outline: false }, 12);
    }
    return [body, neck, head];
}
