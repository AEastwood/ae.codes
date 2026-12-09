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
// Where the guitar sits in his hands, in the model's space: the Guitar clip's hands are posed around this
// (GUITAR_POS and GUITAR_ROT in build_character.py)
export const GUITAR_HOLD = { position: [-0.36, 0.84, 0.11], rotation: [0, -0.24, -1.13, 'YZX'] };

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

function createArmReach(model, side) {
    const upper = model.getObjectByName(`upperarm_${side}`);
    const forearm = model.getObjectByName(`forearm_${side}`);
    const hand = model.getObjectByName(`hand_${side}`);
    if (!upper || !forearm || !hand) return null;

    const shoulder = new THREE.Vector3();
    const elbow = new THREE.Vector3();
    const wrist = new THREE.Vector3();
    const reach = new THREE.Vector3();
    const bend = new THREE.Vector3();
    const aim = new THREE.Vector3();
    const current = new THREE.Vector3();
    const upperRest = new THREE.Quaternion();
    const forearmRest = new THREE.Quaternion();
    const handRest = new THREE.Quaternion();
    const parentRotation = new THREE.Quaternion();
    const correction = new THREE.Quaternion();
    let posed = false;

    // The arm and hand bones point along their local Y axes.
    function aimBone(bone, direction) {
        bone.parent.getWorldQuaternion(parentRotation).invert();
        aim.copy(direction).normalize().applyQuaternion(parentRotation);
        current.set(0, 1, 0).applyQuaternion(bone.quaternion);
        bone.quaternion.premultiply(correction.setFromUnitVectors(current, aim));
    }

    return {
        reset() {
            if (!posed) return;
            upper.quaternion.copy(upperRest);
            forearm.quaternion.copy(forearmRest);
            hand.quaternion.copy(handRest);
            posed = false;
        },
        pose(target, weight, handDirection, elbowDirection) {
            upperRest.copy(upper.quaternion);
            forearmRest.copy(forearm.quaternion);
            handRest.copy(hand.quaternion);
            upper.getWorldPosition(shoulder);
            forearm.getWorldPosition(elbow);
            hand.getWorldPosition(wrist);
            const upperLength = shoulder.distanceTo(elbow);
            const lowerLength = elbow.distanceTo(wrist);
            reach.subVectors(target, shoulder);
            const distance = THREE.MathUtils.clamp(reach.length(), Math.abs(upperLength - lowerLength) + 0.001, upperLength + lowerLength - 0.001);
            reach.normalize();
            // Choose the elbow plane while keeping both bone lengths intact.
            bend.copy(elbowDirection).addScaledVector(reach, -elbowDirection.dot(reach)).normalize();
            const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
            const across = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
            bend.multiplyScalar(across).addScaledVector(reach, along);
            aimBone(upper, bend);
            aimBone(forearm, reach.multiplyScalar(distance).sub(bend));
            aimBone(hand, handDirection);
            upper.quaternion.slerp(upperRest, 1 - weight);
            forearm.quaternion.slerp(forearmRest, 1 - weight);
            hand.quaternion.slerp(handRest, 1 - weight);
            posed = true;
        },
    };
}

/*
  The walking me: the gig character with his Stand and Walk clips blended by speed, blinking now and
  then. The holder is what moves and turns; the model faces +z.
*/
export function createPlayer(asset, gradientMap) {
    const holder = new THREE.Group();
    holder.name = 'player';
    const ears = [new THREE.Object3D(), new THREE.Object3D()];
    ears[0].name = 'Left ear';
    ears[1].name = 'Right ear';
    const placeEars = (source, parent, height, depth) => {
        ears.forEach((ear, index) => {
            ear.position.set(index === 0 ? 0.118 : -0.118, height, depth);
            parent.worldToLocal(source.localToWorld(ear.position));
            parent.add(ear);
        });
    };

    if (!asset) {
        holder.add(placeholder(gradientMap));
        const grip = new THREE.Object3D();
        grip.position.fromArray(GUITAR_HOLD.position);
        grip.rotation.fromArray(GUITAR_HOLD.rotation);
        holder.add(grip);
        placeEars(holder, holder, 1.57, 0);
        return { object: holder, grip, ears, update() {}, dispose() {} };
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
    placeEars(model, model.getObjectByName('head') ?? model, 1.668, 0.012);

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

    // Playing guitar: the hold pose, with the strum (right hand down across the strings) and the fret (left
    // hand down the neck) layered on top as differences from it, so each can move on its own
    const guitarClip = clip('Guitar');
    const guitar = guitarClip ? mixer.clipAction(guitarClip).play() : null;
    const layer = (name) => {
        const source = clip(name);
        if (!source || !guitarClip) return null;
        const additive = THREE.AnimationUtils.makeClipAdditive(source.clone(), 0, guitarClip);
        return mixer.clipAction(additive, undefined, THREE.AdditiveAnimationBlendMode).play();
    };
    const strum = layer('Strum');
    const fret = layer('Fret');
    for (const action of [guitar, strum, fret]) action?.setEffectiveWeight(0);

    // The guitar goes here; it's on the model so it shares the clips' space exactly
    const grip = new THREE.Object3D();
    grip.position.fromArray(GUITAR_HOLD.position);
    grip.rotation.fromArray(GUITAR_HOLD.rotation);
    model.add(grip);

    const state = { walkWeight: 0, sitWeight: 0, blinkIn: nextBlinkDelay(), blinkAge: Infinity };
    const rightArm = createArmReach(model, 'R');
    const leftArm = createArmReach(model, 'L');
    const recordArms = [[-1, rightArm], [1, leftArm]];
    const towardWall = new THREE.Vector3(0, 0, -1);
    const buttonElbow = new THREE.Vector3(0.5, -1, 0);
    const keyboardElbow = new THREE.Vector3(-0.45, -1, 0.15);
    const mouseElbow = new THREE.Vector3(0.45, -1, 0.15);
    const wristTarget = new THREE.Vector3();
    const handDirection = new THREE.Vector3();
    const elbowDirection = new THREE.Vector3();
    const neck = model.getObjectByProperty('type', 'Bone')
        ? model.getObjectByName('neck')
        : null;
    const neckRest = new THREE.Quaternion();
    const neckTwist = new THREE.Quaternion();
    const neckAngles = new THREE.Euler();
    const floorContacts = [
        ['hips', 0.13], ['chest', 0.14], ['head', 0.15],
        ['hand_L', 0.048], ['hand_R', 0.048],
        ['shin_L', 0.075], ['shin_R', 0.075], ['foot_L', 0.064], ['foot_R', 0.064],
    ].flatMap(([name, padding]) => {
        const bone = model.getObjectByName(name);
        return bone ? [{ bone, padding }] : [];
    });
    const contactPosition = new THREE.Vector3();
    let posedNeck = false;

    /*
      sitting: 0 standing .. 1 sat down, driven by the engine as he lowers onto the chair
      playing: { hold, strum, fret }, each 0..1, while he has the guitar
    */
    function update(dt, speed, sitting = 0, playing = null, pressing = null, sleeve = null, deskHands = null, keyTap = 0) {
        if (posedNeck) {
            neck.quaternion.copy(neckRest);
            posedNeck = false;
        }
        state.walkWeight = approach(state.walkWeight, speed > 0.05 ? 1 : 0, 6, dt);
        state.sitWeight = sit ? sitting : 0;
        const hold = guitar && playing ? playing.hold : 0;
        const upright = (1 - state.sitWeight) * (1 - hold);
        if (walk) {
            walk.setEffectiveWeight(state.walkWeight * upright);
            walk.setEffectiveTimeScale(walkTimeScale(Math.max(speed, 0.9)));
        }
        sit?.setEffectiveWeight(state.sitWeight);
        stand?.setEffectiveWeight((walk ? 1 - state.walkWeight : 1) * upright);
        guitar?.setEffectiveWeight(hold);
        strum?.setEffectiveWeight(hold * (playing?.strum ?? 0));
        fret?.setEffectiveWeight(hold * (playing?.fret ?? 0));
        rightArm?.reset();
        leftArm?.reset();
        mixer.update(dt);
        if (pressing?.weight > 0) {
            rightArm?.pose(pressing.target, pressing.weight, pressing.direction ?? towardWall, pressing.elbow ?? buttonElbow);
        }
        if (deskHands) {
            wristTarget.copy(deskHands.left);
            wristTarget.y -= keyTap * 0.018;
            leftArm?.pose(wristTarget, 1, towardWall, keyboardElbow);
            rightArm?.pose(deskHands.right, 1, towardWall, mouseElbow);
        }
        if (sleeve) {
            for (const [side, arm] of recordArms) {
                // Wrists sit below the sleeve so the hands cradle its bottom corners.
                sleeve.localToWorld(wristTarget.set(side * 0.2, -0.23, -0.071));
                handDirection.set(-side * 0.29, 0.85, 0.42).applyQuaternion(holder.quaternion);
                elbowDirection.set(side * 0.7, -1, 0).applyQuaternion(holder.quaternion);
                arm?.pose(wristTarget, 1, handDirection, elbowDirection);
            }
        }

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
        grip,
        ears,
        update,
        settleOnFloor(weight) {
            if (!floorContacts.length || weight <= 0) return;
            holder.updateMatrixWorld(true);
            const bottom = Math.min(...floorContacts.map(({ bone, padding }) => bone.getWorldPosition(contactPosition).y - padding));
            holder.position.y -= bottom * weight;
        },
        twistNeck(amount) {
            if (!neck || !amount) return;
            neckRest.copy(neck.quaternion);
            neckAngles.set(-amount * 0.39, amount * 0.98, -amount * 0.55);
            neck.quaternion.multiply(neckTwist.setFromEuler(neckAngles));
            posedNeck = true;
        },
        braceForImpact(weight) {
            if (weight <= 0) return;
            for (const [side, arm] of recordArms) {
                holder.localToWorld(wristTarget.set(side * 0.31, 1.48, 0.28));
                handDirection.set(side * 0.2, 0.7, 0.4).applyQuaternion(holder.quaternion);
                elbowDirection.set(side, -0.44, 0).applyQuaternion(holder.quaternion);
                arm?.pose(wristTarget, weight, handDirection, elbowDirection);
            }
        },
        dispose() {
            mixer.stopAllAction();
            mixer.uncacheRoot(model);
            outline.dispose();
        },
    };
}
