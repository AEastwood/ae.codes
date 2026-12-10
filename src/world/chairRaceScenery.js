import * as THREE from 'three';
import { inTrackZone, raceWidthAt } from './chairCircuits';
import { batchChairParts } from './chairRaceBatch';

export function buildRaceScenery(scene, circuit, index, curve, length, trackPose, floorY, room) {
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    const matte = (color) => new THREE.MeshLambertMaterial({ color });
    const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const shell = matte(['#3c4158', '#72534a', '#344b68'][index]);
    const edge = matte(['#697891', '#b98c72', '#536c91'][index]);
    const dark = matte('#212533');
    const white = matte(['#b0c5cd', '#e6c6a1', '#9eaccc'][index]);
    const accent = glow(circuit.light);
    const warm = glow(index === 1 ? '#fff0ae' : '#f6ab74');
    const trim = matte(circuit.trim);
    const route = curve.getSpacedPoints(420);
    const nearRoad = (x, z, gap) => route.some((point) => Math.hypot(point.x - x, point.z - z) < gap);
    const bounds = new THREE.Box3();
    function keepRoadClear(group) {
        bounds.setFromObject(group);
        group.visible = !route.some((point, sample) => {
            if (point.y > bounds.max.y + 0.25 || point.y + 3.8 < bounds.min.y) return false;
            const dx = Math.max(bounds.min.x - point.x, point.x - bounds.max.x, 0);
            const dz = Math.max(bounds.min.z - point.z, point.z - bounds.max.z, 0);
            return Math.hypot(dx, dz) < raceWidthAt(circuit, sample / (route.length - 1)) + 1.95;
        });
    }
    const signGeometry = new THREE.PlaneGeometry(1, 1);
    const borrowed = [];
    const pieces = [];
    const exhibitNames = [
        ['vinyl player', 'Beolab 90 speaker', 'neon equalizer'],
        ['record collection crate', 'Z906 control console'],
        ['gaming PC', 'ROG Strix XG49WCR', 'Z906 subwoofer'],
    ][index];

    function part(parent, material, x, y, z, w, h, d, geometry = cube) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.scale.set(w, h, d);
        parent.add(mesh);
        pieces.push(mesh);
        return mesh;
    }
    function sign(parent, text, x, y, z, width, height) {
        if (typeof CanvasRenderingContext2D === 'undefined') return;
        const canvas = document.createElement('canvas');
        canvas.width = 768;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#131927';
        ctx.fillRect(0, 0, 768, 128);
        ctx.fillStyle = circuit.light;
        ctx.fillRect(0, 3, 768, 4);
        ctx.fillRect(0, 121, 768, 4);
        ctx.fillStyle = '#f4f8ff';
        ctx.font = '800 66px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 384, 64, 724);
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        const mesh = new THREE.Mesh(signGeometry, new THREE.MeshBasicMaterial({ map, toneMapped: false }));
        mesh.position.set(x, y, z);
        mesh.scale.set(width, height, 1);
        mesh.rotation.y = Math.PI;
        parent.add(mesh);
    }

    const sky = new THREE.Mesh(new THREE.SphereGeometry(460, 32, 20), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: {
            horizon: { value: new THREE.Color(circuit.fog).multiplyScalar(1.8) },
            zenith: { value: new THREE.Color(['#1a2349', '#572b53', '#101c39'][index]) },
            sunset: { value: new THREE.Color(['#f07881', '#ffab69', '#74a2ff'][index]) },
        },
        vertexShader: `varying vec3 ray;
            void main() {
                ray = normalize(position);
                gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
                gl_Position.z = gl_Position.w * 0.999;
            }`,
        fragmentShader: `uniform vec3 horizon; uniform vec3 zenith; uniform vec3 sunset; varying vec3 ray;
            void main() {
                vec3 d = normalize(ray);
                vec3 colour = mix(horizon, zenith, smoothstep(-0.04, 0.64, d.y));
                float glow = pow(max(0., dot(d, normalize(vec3(-0.75, 0.03, 0.67)))), 6.);
                colour = mix(colour, sunset, glow * 0.45);
                gl_FragColor = vec4(colour, 1.);
                #include <colorspace_fragment>
            }`,
    }));
    sky.frustumCulled = false;
    scene.add(sky);

    for (let n = 0; n < 34; n += 1) {
        const angle = n / 34 * Math.PI * 2;
        const x = Math.cos(angle) * (276 + n % 5 * 7);
        const z = Math.sin(angle) * (260 + n % 7 * 7);
        const height = 12 + (n * 13 % 37);
        const tower = new THREE.Group();
        tower.position.set(x, floorY, z);
        tower.rotation.y = angle;
        scene.add(tower);
        part(tower, shell, 0, height / 2, 0, 8 + n % 4, height, 7 + n % 4);
        for (let level = 2; level < height - 1; level += 3) {
            part(tower, n % 3 ? warm : accent, 4 + n % 4 / 2 + 0.02, level, 0, 0.04, 0.42, 2.4 + n % 3);
        }
        keepRoadClear(tower);
    }

    const header = new THREE.Group();
    trackPose(0, 0, header);
    scene.add(header);
    sign(header, circuit.name.toUpperCase(), 0, 4.51, -0.39, 9.3, 0.76);

    const featureLocations = [[0.014, 0.43, 0.87], [0.027, 0.22, 0.57, 0.87], [0.035, 0.16, 0.35, 0.79]][index];
    for (const [featureIndex, fraction] of featureLocations.entries()) {
        const side = featureIndex === 1 ? 1 : -1;
        const feature = new THREE.Group();
        trackPose(fraction * length, side * (raceWidthAt(circuit, fraction) + (index === 0 ? 10 : 8)), feature);
        if (nearRoad(feature.position.x, feature.position.z, circuit.width + 5)) continue;
        scene.add(feature);
        if (index === 0) {
            for (let tier = 0; tier < 7; tier += 1) {
                part(feature, tier % 2 ? shell : edge, side * tier * 1.22, tier * 0.58, 0, 1.54, 0.65, 22);
                part(feature, tier % 2 ? trim : white, side * tier * 1.22, tier * 0.58 + 0.33, 0, 0.76, 0.1, 21.6);
            }
            part(feature, dark, side * 5.8, 5.6, 0, 5.8, 0.27, 24);
            for (const end of [-1, 1]) part(feature, edge, side * 6, 4.55, end * 10.8, 0.31, 2.3, 0.32);
        } else if (index === 1) {
            for (let row = 0; row < 5; row += 1) {
                const z = (row - 2) * 4;
                const container = [trim, shell, edge, white, dark][row];
                const tiers = 1 + (row + featureIndex) % 3;
                for (let tier = 0; tier < tiers; tier += 1) {
                    const y = 0.85 + tier * 1.7;
                    part(feature, container, side * 1.1, y, z, 6.4, 1.7, 3.4);
                    for (let seam = -2; seam <= 2; seam += 1) {
                        part(feature, dark, side * -2.13, y, z + seam * 0.54, 0.09, 1.5, 0.065);
                    }
                }
            }
            for (const end of [-1, 1]) part(feature, edge, side * 4.2, 4.1, end * 8, 0.5, 8.2, 0.5);
            part(feature, trim, side * 2.6, 8.25, 0, 4.1, 0.48, 17);
            part(feature, warm, side * 0.6, 7.97, 0, 0.15, 0.12, 15.7);
        } else {
            for (const end of [-1, 1]) {
                part(feature, edge, 0.8 * side, 2.7, end * 6, 2.05, 5.4, 2.1);
                part(feature, accent, -0.26 * side, 2.8, end * 6, 0.07, 4.9, 0.16);
            }
            for (let pipe = -1; pipe <= 1; pipe += 1) {
                part(feature, pipe % 2 ? edge : dark, side * pipe * 1.1, 5.1, 0, 0.77, 12.6, 0.77, cylinder).rotation.x = Math.PI / 2;
            }
        }
        keepRoadClear(feature);
    }

    const railCount = 124;
    for (let n = 0; n < railCount; n += 1) {
        const side = n % 2 === 0 ? 1 : -1;
        const fraction = (n + 0.35) / railCount;
        if (inTrackZone(circuit, 'drop', fraction)) continue;
        const distance = fraction * length;
        const width = raceWidthAt(circuit, fraction);
        const rail = new THREE.Group();
        trackPose(distance, side * (width + 1.47), rail);
        scene.add(rail);
        part(rail, dark, 0, 0.19, 0, 0.28, 0.4, 2.3);
        part(rail, edge, 0, 0.44, 0, 0.32, 0.14, 2.4);
        part(rail, n % 4 ? accent : warm, -side * 0.17, 0.42, 0, 0.045, 0.055, 1.85);
        if (rail.position.y - floorY > 0.55 && !route.some((point) =>
            point.y < rail.position.y - 3 && Math.hypot(point.x - rail.position.x, point.z - rail.position.z) < circuit.width + 1)) {
            part(rail, dark, 0, (floorY - rail.position.y) / 2, 0,
                0.55, rail.position.y - floorY, 0.71);
        }

        if (n % 4 === 0) {
            part(rail, edge, 0.45 * side, 1.75, 0, 0.13, 3.5, 0.13);
            part(rail, dark, -0.15 * side, 3.48, 0, 1.35, 0.15, 0.4);
            part(rail, warm, -0.36 * side, 3.39, 0, 0.79, 0.044, 0.29);
        }
        if (width < circuit.width * 0.86 && n % 3 === 0) {
            const caution = part(rail, dark, -side * 0.12, 1.05, 0, 0.1, 0.67, 1.65);
            part(caution, warm, -side * 0.57, 0, 0, 0.12, 0.67, 0.16).rotation.x = Math.PI / 4;
        }

        if (n % 3 !== 0) continue;
        const staging = new THREE.Group();
        trackPose(distance + length * 0.005, side * (width + 5.1 + n % 4), staging);
        const { x, z } = staging.position;
        if (nearRoad(x, z, circuit.width + 3.9)) continue;
        staging.position.y = floorY;
        staging.rotation.y += side * 0.54;
        scene.add(staging);

        if (room && n % 12 === 0) {
            const source = room.getObjectByName(exhibitNames[n % exhibitNames.length]);
            if (source) {
                const exhibit = source.clone();
                exhibit.position.set(0, 0, 0);
                exhibit.scale.setScalar(1);
                exhibit.quaternion.identity();
                const lights = [];
                exhibit.traverse((object) => {
                    object.layers.set(0);
                    if (object.isLight) lights.push(object);
                });
                for (const light of lights) light.removeFromParent();
                const bounds = new THREE.Box3().setFromObject(exhibit);
                const size = bounds.getSize(new THREE.Vector3());
                const centre = bounds.getCenter(new THREE.Vector3());
                const scale = 4.5 / Math.max(size.x, size.y, size.z, 0.01);
                exhibit.scale.setScalar(scale);
                exhibit.position.set(-centre.x * scale, 0.36 - bounds.min.y * scale, -centre.z * scale);
                staging.add(exhibit);
                part(staging, shell, 0, 0.15, 0, size.x * scale + 0.5, 0.3, size.z * scale + 0.5);
                part(staging, accent, 0, 0.32, -size.z * scale * 0.5, size.x * scale + 0.25, 0.04, 0.065);
                borrowed.push(exhibit);
                keepRoadClear(staging);
                continue;
            }
        }

        if (index === 0) {
            const height = 3.2 + n % 5 * 0.7;
            part(staging, shell, 0, height / 2, 0, 3.3, height, 2.45);
            part(staging, edge, 0, height + 0.12, 0, 3.55, 0.24, 2.68);
            for (let y = 0.6; y < height; y += 0.78) {
                part(staging, dark, 0, y, 1.26, 2.95, 0.62, 0.11);
                part(staging, y % 2 > 1 ? accent : warm, 0, y, 1.33, 1.58, 0.17, 0.035);
            }
        } else if (index === 1) {
            part(staging, trim, 0, 0.16, 0, 3.7, 0.32, 2.7);
            for (let sheet = 0; sheet < 7 + n % 5; sheet += 1) {
                const stack = part(staging, sheet % 4 ? white : edge, 0.25 * Math.sin(sheet), 0.4 + sheet * 0.19, 0,
                    3.3, 0.17, 2.42);
                stack.rotation.y = 0.12 * Math.cos(sheet + n);
            }
            part(staging, shell, 0.5, 1.8 + n % 5 * 0.18, 0, 0.85, 0.3, 2.3).rotation.y = 0.25;
        } else {
            const height = 3.7 + n % 5 * 0.48;
            for (const offset of [-1, 1]) {
                part(staging, dark, offset, height / 2, 0, 1.72, height, 2.3);
                part(staging, edge, offset, height / 2, -1.16, 1.48, height - 0.38, 0.07);
                for (let slot = 0.4; slot < height - 0.25; slot += 0.48) {
                    part(staging, shell, offset, slot, -1.24, 1.36, 0.38, 0.14);
                    part(staging, slot % 1 < 0.48 ? accent : warm, offset + 0.43, slot, -1.32, 0.14, 0.068, 0.06);
                }
                part(staging, accent, offset - 0.72, height / 2, -1.32, 0.055, height - 0.45, 0.07);
            }
            part(staging, shell, 0, height + 0.26, 0, 0.43, 0.64, 0.43, cylinder);
        }
        keepRoadClear(staging);
    }
    batchChairParts(scene, pieces);
    return () => {
        for (const exhibit of borrowed) exhibit.removeFromParent();
        signGeometry.dispose();
        cylinder.dispose();
    };
}
