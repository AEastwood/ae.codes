import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { blinkAmount, nextBlinkDelay } from '../components/gig/gigMaths';
import { approach, walkTimeScale } from './movement';
import { addCharacterOutlines, createOutlineMaterial, toonify } from './toon';

// The room build of the gig character: open hands, no mic, Walk/Stand/Sit (build_character.py --room)
export const MODEL_URL = `${import.meta.env.BASE_URL}models/adam-room.glb`;
const OUTLINE_WIDTH = 0.011;
// The gig mic is part of the model; off stage his hands are empty
const HIDDEN_MATERIALS = /^mic/i;

export async function loadCharacter(onProgress = () => {}) {
    try {
        const gltf = await new GLTFLoader().loadAsync(MODEL_URL, (event) => {
            if (event.lengthComputable) onProgress(event.loaded / event.total);
        });
        return { scene: gltf.scene, animations: gltf.animations };
    } catch {
        return null;
    }
}

// A simple stand-in so the room still works if the model can't load
function placeholder(gradientMap) {
    const group = new THREE.Group();
    const body = new THREE.MeshToonMaterial({ color: '#121617', gradientMap });
    const skin = new THREE.MeshToonMaterial({ color: '#368d82', gradientMap });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.8, 6, 12), body);
    torso.position.y = 0.85;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 12), skin);
    head.position.y = 1.58;
    group.add(torso, head);
    const ink = createOutlineMaterial(OUTLINE_WIDTH);
    for (const mesh of [torso, head]) {
        mesh.castShadow = true;
        const hull = new THREE.Mesh(mesh.geometry, ink);
        hull.userData.isOutline = true;
        mesh.add(hull);
    }
    return group;
}

/*
  The walking me: the gig character with his Stand and Walk clips blended by speed, blinking now and
  then. The holder is what moves and turns; the model faces +z.
*/
export function createPlayer(asset, gradientMap) {
    const holder = new THREE.Group();
    holder.name = 'player';

    if (!asset) {
        holder.add(placeholder(gradientMap));
        return { object: holder, update() {}, dispose() {} };
    }

    const model = asset.scene;
    holder.add(model);
    model.traverse((object) => {
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        if (materials.some((material) => HIDDEN_MATERIALS.test(material.name))) object.visible = false;
        object.castShadow = true;
    });
    toonify(model, gradientMap);
    const outline = addCharacterOutlines(model, OUTLINE_WIDTH);

    // Feet on the floor, centred on the holder
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const centre = box.getCenter(new THREE.Vector3());
    model.position.x -= centre.x;
    model.position.z -= centre.z;
    model.position.y -= box.min.y;

    const blinks = [];
    model.traverse((object) => {
        const index = object.morphTargetDictionary?.blink;
        if (object.isMesh && !object.userData.isOutline && index != null) blinks.push([object, index]);
    });

    const mixer = new THREE.AnimationMixer(model);
    const clip = (name) => asset.animations.find((entry) => entry.name === name);
    const standClip = clip('Stand') ?? clip('Idle') ?? asset.animations[0];
    const walkClip = clip('Walk');
    const stand = standClip ? mixer.clipAction(standClip).play() : null;
    const walk = walkClip ? mixer.clipAction(walkClip).play() : null;
    const sitClip = clip('Sit');
    const sit = sitClip ? mixer.clipAction(sitClip).play() : null;
    walk?.setEffectiveWeight(0);
    sit?.setEffectiveWeight(0);

    const state = { walkWeight: 0, sitWeight: 0, blinkIn: nextBlinkDelay(), blinkAge: Infinity };

    // sitting: 0 standing .. 1 sat down, driven by the engine as he lowers onto the sofa
    function update(dt, speed, sitting = 0) {
        state.walkWeight = approach(state.walkWeight, speed > 0.05 ? 1 : 0, 6, dt);
        state.sitWeight = sit ? sitting : 0;
        const upright = 1 - state.sitWeight;
        if (walk) {
            walk.setEffectiveWeight(state.walkWeight * upright);
            walk.setEffectiveTimeScale(walkTimeScale(Math.max(speed, 0.9)));
        }
        sit?.setEffectiveWeight(state.sitWeight);
        stand?.setEffectiveWeight((walk ? 1 - state.walkWeight : 1) * upright);
        mixer.update(dt);

        state.blinkIn -= dt;
        state.blinkAge += dt;
        if (state.blinkIn <= 0) {
            state.blinkAge = 0;
            state.blinkIn = nextBlinkDelay();
        }
        const amount = blinkAmount(state.blinkAge);
        for (const [mesh, index] of blinks) mesh.morphTargetInfluences[index] = amount;
    }

    return {
        object: holder,
        update,
        dispose() {
            mixer.stopAllAction();
            mixer.uncacheRoot(model);
            outline.dispose();
        },
    };
}
