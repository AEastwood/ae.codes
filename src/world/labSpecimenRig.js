import * as THREE from 'three';

// Joint locations are in the specimen mesh's bind space.
export function rigLabSpecimen(mesh) {
    const geometry = mesh.geometry;
    const rig = new THREE.SkinnedMesh(geometry, mesh.material);
    const torso = new THREE.Bone();
    const bones = [torso];
    rig.add(torso);
    const joint = (parent, x, y, z) => {
        const bone = new THREE.Bone();
        bone.position.set(x, y, z);
        parent.add(bone);
        bones.push(bone);
        return bone;
    };
    const limbs = [-1, 1].map((side) => {
        const hip = joint(torso, side * 0.079, -0.27, -0.043);
        const knee = joint(hip, side * 0.013, -0.31, -0.008);
        const shoulder = joint(torso, side * 0.155, 0.23, 0.018);
        const elbow = joint(shoulder, side * 0.087, -0.32, -0.029);
        return { side, hip, knee, shoulder, elbow };
    });
    const positions = geometry.attributes.position;
    const indices = new Uint16Array(positions.count * 4);
    const weights = new Float32Array(indices.length);
    for (let i = 0; i < positions.count; i += 1) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const { hip, knee, shoulder, elbow } = limbs[x < 0 ? 0 : 1];
        const arm = THREE.MathUtils.smoothstep(Math.abs(x), 0.16, 0.235)
            * (1 - THREE.MathUtils.smoothstep(y, 0.13, 0.28));
        const leg = (1 - arm) * (1 - THREE.MathUtils.smoothstep(y, -0.34, -0.20));
        const lowerLeg = 1 - THREE.MathUtils.smoothstep(y, -0.65, -0.51);
        const forearm = 1 - THREE.MathUtils.smoothstep(y, -0.15, -0.025);
        const influences = [
            [torso, 1 - arm - leg], [hip, leg * (1 - lowerLeg)], [knee, leg * lowerLeg],
            [shoulder, arm * (1 - forearm)], [elbow, arm * forearm],
        ].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const total = influences.reduce((sum, [, weight]) => sum + weight, 0);
        influences.forEach(([bone, weight], slot) => {
            indices[i * 4 + slot] = bones.indexOf(bone);
            weights[i * 4 + slot] = weight / total;
        });
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    rig.bind(new THREE.Skeleton(bones));
    rig.frustumCulled = false;
    mesh.parent.add(rig);
    mesh.removeFromParent();
    return function pose(distance, stride, time, attack = 0) {
        const cycle = distance / 1.05 * Math.PI * 2;
        torso.rotation.y = Math.sin(cycle) * stride * 0.09;
        for (const { side, hip, knee, shoulder, elbow } of limbs) {
            const swing = Math.cos(cycle) * side;
            hip.rotation.x = swing * stride * 0.49;
            knee.rotation.x = Math.max(0, Math.sin(cycle) * side) * stride * 0.75;
            shoulder.rotation.x = -swing * stride * 0.36 + Math.sin(time * 1.7) * (1 - stride) * 0.037 - attack * 1.08;
            shoulder.rotation.z = side * attack * 0.48;
            elbow.rotation.x = -(0.10 + Math.max(0, swing) * 0.20) * stride - Math.abs(attack) * 0.42;
        }
    };
}
