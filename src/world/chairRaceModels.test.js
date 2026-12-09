import * as THREE from 'three';
import { expect, it } from 'vitest';
import { attachRaceModels } from './chairRaceModels';

it('faces the racing chair forward regardless of its saved room swivel', () => {
    const avatar = new THREE.Group();
    const roomChair = new THREE.Group();
    const swivel = new THREE.Group();
    swivel.name = 'chair swivel';
    swivel.rotation.y = Math.PI;
    roomChair.add(swivel);
    const back = new THREE.Object3D();
    back.name = 'backrest';
    back.position.z = -0.264;
    swivel.add(back);

    const racer = new THREE.Group();
    racer.rotation.y = Math.PI / 3;
    const release = attachRaceModels([{ model: racer }], { avatar, chair: roomChair });

    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(racer.quaternion);
    const racingBack = racer.getObjectByName('backrest').getWorldPosition(new THREE.Vector3());
    expect(racingBack.dot(front)).toBeCloseTo(-0.264);
    expect(swivel.rotation.y).toBe(Math.PI);
    release();
    expect(racer.children).toHaveLength(0);
});
