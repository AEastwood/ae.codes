import * as THREE from 'three';
import { expect, it } from 'vitest';
import { buildLabEquipment } from './labEquipment';
import { walkAroundFixtures } from './movement';

it('requires power, a completed scan, a locked signal and a sample for the archive', () => {
    function part(parent, geometry, colour, { x = 0, y = 0, z = 0, material } = {}) {
        const mesh = new THREE.Mesh(geometry, material ?? new THREE.MeshBasicMaterial({ color: colour }));
        mesh.position.set(x, y, z);
        parent.add(mesh);
        return mesh;
    }
    const box = (parent, w, h, d, colour, options) => part(parent, new THREE.BoxGeometry(w, h, d), colour, options);
    const cylinder = (parent, r1, r2, h, colour, options) => part(parent, new THREE.CylinderGeometry(r1, r2, h), colour, options);
    const sphere = (parent, r, colour, options) => part(parent, new THREE.SphereGeometry(r), colour, options);
    const root = new THREE.Group();
    const colliders = [];
    const lab = buildLabEquipment(root, { part, box, cylinder, sphere, toon: (color, options) => new THREE.MeshBasicMaterial({ color, ...options }) }, [], colliders);
    const activate = (id) => lab.interactions.find((interaction) => interaction.id === id).act();

    activate('lab-archive');
    expect(lab.status().message).toMatch(/locked/);
    activate('lab-power');
    expect(lab.scanSpecimen()).toBe(false);
    activate('lab-power');
    expect(lab.scanSpecimen()).toBe(true);
    lab.update(2, 2);
    activate('lab-relay');
    activate('lab-relay');
    activate('lab-sample-2');
    expect(lab.status()).toMatchObject({ scanned: false, signal: true, analysed: true });
    lab.update(2.1, 4.1);
    activate('lab-archive');
    expect(lab.status().message).toMatch(/Recovered log 07/);
    lab.update(0.1, 4.2);
    expect(root.getObjectByName('Holographic archive').children[2].visible).toBe(true);

    const room = { minX: -4.5, maxX: 4.5, minZ: -3.5, maxZ: 3.5 };
    const pod = { minX: -0.79, maxX: 0.99, minZ: -2.84, maxZ: -1.06 };
    const route = walkAroundFixtures({ x: 3.56, z: -1.7 }, { x: -2.68, z: -1.86 }, [...colliders, pod], room);
    expect(route.some((point) => point.z > pod.maxZ)).toBe(true);
});
