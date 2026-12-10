import * as THREE from 'three';

export function batchChairParts(root, parts) {
    root.updateMatrixWorld(true);
    const inverse = root.matrixWorld.clone().invert();
    const groups = new Map();
    for (const mesh of parts) {
        if (!mesh.parent) continue;
        let visible = true;
        for (let parent = mesh; parent !== root; parent = parent.parent) {
            if (!parent?.visible) { visible = false; break; }
        }
        if (!visible) continue;
        const key = mesh.geometry.uuid + mesh.material.uuid;
        const group = groups.get(key) ?? [];
        group.push(mesh);
        groups.set(key, group);
    }
    const local = new THREE.Matrix4();
    for (const group of groups.values()) {
        if (group.length < 2) continue;
        const batch = new THREE.InstancedMesh(group[0].geometry, group[0].material, group.length);
        group.forEach((mesh, index) => {
            batch.setMatrixAt(index, local.multiplyMatrices(inverse, mesh.matrixWorld));
            mesh.removeFromParent();
        });
        root.add(batch);
    }
}
