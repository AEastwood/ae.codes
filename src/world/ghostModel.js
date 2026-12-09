import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeObject } from './toon';

// Mint, Ghost Woman in White Dress. Released under CC0 1.0.
// https://mint.gg/free-3d-models/ghost-woman-in-white-dress
const MODEL_URL = `${import.meta.env.BASE_URL}models/door-ghost.glb`;

function addMotion(mesh) {
    const position = mesh.geometry.attributes.position;
    const lean = new Float32Array(position.count * 3);
    const lunge = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 1) {
        const upperBody = THREE.MathUtils.smoothstep(position.getY(i), -0.20, 0.86);
        lean[i * 3] = -0.19 * upperBody;
        lean[i * 3 + 1] = -0.05 * upperBody ** 2;
        lunge[i * 3 + 1] = -0.08 * upperBody;
        lunge[i * 3 + 2] = 0.23 * upperBody;
    }
    mesh.geometry.morphTargetsRelative = true;
    mesh.geometry.morphAttributes.position = [
        new THREE.BufferAttribute(lean, 3),
        new THREE.BufferAttribute(lunge, 3),
    ];
    mesh.geometry.computeBoundingSphere();
    mesh.updateMorphTargets();
}

export function buildGhostModel() {
    const root = new THREE.Group();
    root.name = 'Door apparition';
    const meshes = [];
    let disposed = false;

    new GLTFLoader().load(MODEL_URL, ({ scene }) => {
        if (disposed) {
            disposeObject(scene);
            return;
        }
        const bounds = new THREE.Box3().setFromObject(scene);
        const centre = bounds.getCenter(new THREE.Vector3());
        scene.position.set(-centre.x, -bounds.min.y, -centre.z);
        scene.traverse((mesh) => {
            if (!mesh.isMesh) return;
            addMotion(mesh);
            mesh.material.alphaHash = true;
            mesh.material.color.set('#a9aba3');
            mesh.material.roughness = 0.9;
            mesh.material.metalness = 0;
            meshes.push(mesh);
        });
        root.add(scene);
    }, undefined, (error) => {
        if (!disposed) console.warn('Could not load the door ghost model', error);
    });

    return {
        root,
        pose(strength, peek, advance) {
            root.visible = strength > 0;
            const reach = THREE.MathUtils.smoothstep(advance, 0.57, 1.12);
            for (const mesh of meshes) {
                mesh.material.opacity = strength;
                mesh.morphTargetInfluences[0] = peek;
                mesh.morphTargetInfluences[1] = reach;
            }
        },
        dispose() { disposed = true; },
    };
}
