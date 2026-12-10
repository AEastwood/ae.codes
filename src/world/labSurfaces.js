import * as THREE from 'three';

function surfaceTexture(floor) {
    const size = 128;
    const pixels = new Uint8Array(size * size * 4);
    let seed = 3729;
    const noise = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    for (let y = 0; y < size; y += 1) {
        const brush = noise() * 24;
        for (let x = 0; x < size; x += 1) {
            const row = y >> 4;
            const across = ((x + (row % 2) * 8) % 16) - 8;
            const down = (y % 16) - 8;
            const rib = Math.max(0, 1 - Math.hypot(across / 5, (down - across * 0.45) / 2.6));
            const value = floor ? 192 + rib * 46 + noise() * 29 : 208 + brush + noise() * 16;
            pixels.set([value, value, value, 255], (y * size + x) * 4);
        }
    }
    const map = new THREE.DataTexture(pixels, size, size);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
}

export function createLabSurfaces() {
    const steel = surfaceTexture(false);
    const tread = surfaceTexture(true);
    return {
        wall: (color) => new THREE.MeshStandardMaterial({
            color, map: steel, bumpMap: steel, bumpScale: 0.008, roughness: 0.72, metalness: 0.22,
        }),
        tile: (color) => new THREE.MeshStandardMaterial({
            color, map: tread, bumpMap: tread, bumpScale: 0.025, roughness: 0.84, metalness: 0.12,
        }),
    };
}
