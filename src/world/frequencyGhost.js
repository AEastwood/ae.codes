import * as THREE from 'three';

export function buildFrequencyGhost() {
    const root = new THREE.Group();
    root.name = 'Hollow Frequency entity';
    const dissolve = { value: 1 };
    const skin = new THREE.MeshStandardMaterial({ color: '#8d9a87', roughness: 0.91 });
    const cloth = new THREE.MeshStandardMaterial({ color: '#262c2b', roughness: 1, side: THREE.DoubleSide });
    const eyes = new THREE.MeshBasicMaterial({ color: '#c4e1b6' });
    for (const material of [skin, cloth, eyes]) {
        material.onBeforeCompile = (shader) => {
            shader.uniforms.erasure = dissolve;
            shader.fragmentShader = 'uniform float erasure;\n' + shader.fragmentShader;
            shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
                vec2 cell = floor(gl_FragCoord.xy / 2.0);
                float grain = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
                if (grain < erasure) discard;
            `);
        };
    }
    const part = (parent, geometry, material, x, y, z) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        parent.add(mesh);
        return mesh;
    };
    const globe = new THREE.SphereGeometry(1, 18, 12);
    function oval(parent, material, x, y, z, sx, sy, sz) {
        const shape = part(parent, globe, material, x, y, z);
        shape.scale.set(sx, sy, sz);
        return shape;
    }
    const torso = new THREE.Group();
    root.add(torso);
    oval(torso, cloth, 0, 1.31, 0, 0.29, 0.37, 0.12);
    const robe = new THREE.CylinderGeometry(0.18, 0.34, 1.17, 22, 8, true);
    const positions = robe.attributes.position;
    for (let i = 0; i < positions.count; i += 1) {
        const angle = Math.atan2(positions.getX(i), positions.getZ(i));
        positions.setZ(i, positions.getZ(i) * (0.62 + 0.11 * Math.cos(angle * 9)));
        if (positions.getY(i) < -0.57) positions.setY(i, -0.53 + 0.09 * Math.sin(angle * 8));
    }
    robe.computeVertexNormals();
    part(torso, robe, cloth, 0, 0.69, 0);
    oval(torso, skin, 0, 1.60, 0, 0.054, 0.15, 0.048);
    const head = new THREE.Group();
    head.position.set(0, 1.78, 0.025);
    torso.add(head);
    oval(head, cloth, 0, 0.035, -0.030, 0.151, 0.210, 0.119);
    oval(head, skin, 0, -0.01, 0.032, 0.114, 0.153, 0.085);
    oval(head, skin, 0, -0.026, 0.108, 0.024, 0.052, 0.029);
    oval(head, cloth, 0, -0.075, 0.102, 0.034, 0.044, 0.017);
    const arms = [];
    for (const side of [-1, 1]) {
        oval(head, cloth, side * 0.047, 0.019, 0.106, 0.033, 0.024, 0.016);
        oval(head, eyes, side * 0.047, 0.019, 0.116, 0.014, 0.006, 0.006);
        const arm = new THREE.Group();
        arm.position.set(side * 0.253, 1.49, 0.008);
        torso.add(arm);
        oval(arm, cloth, 0, -0.183, 0, 0.074, 0.255, 0.065);
        const elbow = new THREE.Group();
        elbow.position.y = -0.36;
        arm.add(elbow);
        oval(elbow, skin, 0, -0.19, 0, 0.041, 0.216, 0.043);
        oval(elbow, skin, 0, -0.40, 0.014, 0.048, 0.08, 0.033);
        for (let finger = 0; finger < 4; finger += 1) {
            oval(elbow, skin, (finger - 1.5) * 0.022, -0.48, 0.022, 0.011, 0.057 - Math.abs(finger - 1.5) * 0.007, 0.015);
        }
        arms.push({ arm, elbow, side });
    }
    return {
        root,
        pose(strength, sway, reach) {
            root.visible = strength > 0;
            dissolve.value = Math.max(0, 1 - strength);
            torso.rotation.z = sway * 0.13;
            head.rotation.z = 0.12 + sway * 0.3;
            for (const { arm, elbow, side } of arms) {
                arm.rotation.set(-1.22 * reach + sway * side * 0.31, 0, side * (0.11 + 0.24 * reach));
                elbow.rotation.x = -0.11 - reach * 0.49;
            }
        },
    };
}
