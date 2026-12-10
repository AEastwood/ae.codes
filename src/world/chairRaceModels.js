import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { disposeObject } from './toon';

export function attachRaceModels(racers, { avatar, chair, sleeve }) {
    const borrowed = [];
    const ghost = 'door-ghost';
    const alien = 'cryo-alien';
    let disposed = false;

    function borrow(parent, source, skeleton = false) {
        const copy = skeleton ? clone(source) : source.clone();
        copy.position.set(0, 0, 0);
        copy.rotation.set(0, 0, 0);
        copy.visible = true;
        copy.traverse((part) => part.layers.set(0));
        parent.add(copy);
        borrowed.push(copy);
        return copy;
    }

    for (const [index, racer] of racers.entries()) {
        const character = racer.character ?? index;
        if (character >= 3) continue;
        const seat = racer.customChair ? null : borrow(racer.model, chair);
        const swivel = seat?.getObjectByName('chair swivel');
        // Cloning a half-turn can represent it as flips around X and Z.
        // Reset the whole swivel so the seat and rider both face local +Z.
        if (swivel) swivel.quaternion.identity();
        if (character === 0) {
            const rider = borrow(racer.model, avatar, true);
            if (sleeve) {
                // SkeletonUtils preserves child order, including objects attached to the holder.
                rider.children[avatar.children.indexOf(sleeve)]?.removeFromParent();
            }
            continue;
        }
        const file = character === 1 ? ghost : alien;
        new GLTFLoader().load(`${import.meta.env.BASE_URL}models/${file}.glb`, ({ scene }) => {
            if (disposed) {
                disposeObject(scene);
                return;
            }
            const bounds = new THREE.Box3().setFromObject(scene);
            const centre = bounds.getCenter(new THREE.Vector3());
            const height = bounds.max.y - bounds.min.y;
            if (height <= 0) {
                disposeObject(scene);
                return;
            }
            const relative = new THREE.Vector3();
            const inverse = new THREE.Matrix4();
            // These two models are unrigged. Shape the lower mesh into a seated pose.
            scene.updateMatrixWorld(true);
            scene.traverse((mesh) => {
                if (!mesh.isMesh) return;
                const positions = mesh.geometry.getAttribute('position');
                inverse.copy(mesh.matrixWorld).invert();
                for (let i = 0; i < positions.count; i += 1) {
                    relative.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
                    const y = (relative.y - bounds.min.y) / height;
                    const belowHip = Math.max(0, 0.48 - y);
                    const thigh = Math.min(0.24, belowHip);
                    const shin = Math.max(0, belowHip - 0.24);
                    relative.set(
                        (relative.x - centre.x) * 0.95,
                        0.52 + (y - 0.48 + belowHip) * 1.73 - thigh * 0.18 - shin * 1.1,
                        (relative.z - centre.z) * 0.84 + thigh * 1.44 + shin * 0.30,
                    ).applyMatrix4(inverse);
                    positions.setXYZ(i, relative.x, relative.y, relative.z);
                }
                positions.needsUpdate = true;
                mesh.geometry.computeVertexNormals();
                mesh.geometry.computeBoundingBox();
                mesh.geometry.computeBoundingSphere();
            });
            racer.model.add(scene);
        }, undefined, (error) => {
            if (!disposed) console.warn('Could not load the racing opponent', error);
        });
    }

    return () => {
        disposed = true;
        for (const model of borrowed) {
            model.traverse((part) => { if (part.isSkinnedMesh) part.skeleton.dispose(); });
            model.removeFromParent();
        }
    };
}
