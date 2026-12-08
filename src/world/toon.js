import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const INK = 0x060d0d;

// Three flat bands of light (shadow, mid, lit) for the cel look
export function createGradientMap() {
    const data = new Uint8Array([70, 70, 70, 255, 160, 160, 160, 255, 255, 255, 255, 255]);
    const texture = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    return texture;
}

/*
  Ink line material for the inverted hull: the back faces of a copy of the mesh, pushed out along
  the normals before morphs and skinning run, so the line bends with every pose and mouth shape.
*/
export function createOutlineMaterial(width) {
    const material = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    material.userData.outlineWidth = { value: width };
    material.onBeforeCompile = (shader) => {
        shader.uniforms.outlineWidth = material.userData.outlineWidth;
        shader.vertexShader = shader.vertexShader
            .replace('void main() {', 'uniform float outlineWidth;\nvoid main() {')
            .replace('#include <begin_vertex>', 'vec3 transformed = vec3( position ) + normalize( normal ) * outlineWidth;');
    };
    material.customProgramCacheKey = () => 'world-outline';
    return material;
}

const isInk = (material) => /outline|ink/i.test(material?.name ?? '');

// A flat-shaded copy of a glTF material, keeping its colour and texture
function toToon(material, gradientMap) {
    if (isInk(material)) {
        const ink = new THREE.MeshBasicMaterial({ color: INK, side: material.side ?? THREE.FrontSide });
        ink.name = material.name;
        return ink;
    }
    const toon = new THREE.MeshToonMaterial({
        color: material.color ? material.color.clone() : new THREE.Color(0xffffff),
        map: material.map ?? null,
        gradientMap,
        transparent: Boolean(material.transparent),
        opacity: material.opacity ?? 1,
        side: material.side ?? THREE.FrontSide,
    });
    toon.name = material.name;
    return toon;
}

// Swaps every mesh's materials for toon ones, sharing duplicates
export function toonify(root, gradientMap) {
    const converted = new Map();
    const convert = (material) => {
        if (!converted.has(material)) converted.set(material, toToon(material, gradientMap));
        return converted.get(material);
    };
    root.traverse((object) => {
        if (!object.isMesh) return;
        const old = object.material;
        object.material = Array.isArray(old) ? old.map(convert) : convert(old);
    });
    for (const old of converted.keys()) old.dispose();
}

/*
  Gives every visible skinned/static mesh under `root` an ink outline. Skinned meshes get a second
  skinned mesh bound to the same skeleton and sharing the morph weights, so the line follows exactly.
*/
export function addCharacterOutlines(root, width) {
    const meshes = [];
    root.traverse((object) => {
        if (object.isMesh && object.visible && !object.userData.isOutline) meshes.push(object);
    });
    const material = createOutlineMaterial(width);
    for (const mesh of meshes) {
        if (!mesh.geometry.attributes.normal || !mesh.parent) continue;
        let outline;
        if (mesh.isSkinnedMesh) {
            outline = new THREE.SkinnedMesh(mesh.geometry, material);
            outline.bindMode = mesh.bindMode;
            outline.bind(mesh.skeleton, mesh.bindMatrix);
        } else {
            outline = new THREE.Mesh(mesh.geometry, material);
        }
        if (mesh.morphTargetInfluences) {
            outline.morphTargetInfluences = mesh.morphTargetInfluences;
            outline.morphTargetDictionary = mesh.morphTargetDictionary;
        }
        outline.position.copy(mesh.position);
        outline.quaternion.copy(mesh.quaternion);
        outline.scale.copy(mesh.scale);
        outline.frustumCulled = false;
        outline.userData.isOutline = true;
        mesh.frustumCulled = false;
        mesh.parent.add(outline);
    }
    return material;
}

/*
  For hard-edged props: a hull from the geometry with its corners welded and normals averaged, so
  pushing it out along the normals stays closed at every edge instead of splitting into loose faces.
*/
const hulls = new WeakMap();
export function hullGeometry(geometry) {
    if (!hulls.has(geometry)) {
        const bare = new THREE.BufferGeometry();
        bare.setAttribute('position', geometry.attributes.position);
        if (geometry.index) bare.setIndex(geometry.index);
        const welded = mergeVertices(bare, 1e-4);
        welded.computeVertexNormals();
        hulls.set(geometry, welded);
    }
    return hulls.get(geometry);
}

// Frees every geometry, material and texture under `root`
export function disposeObject(root) {
    const textures = new Set();
    const materials = new Set();
    const geometries = new Set();
    root.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        const list = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of list) {
            if (!material) continue;
            materials.add(material);
            for (const value of Object.values(material)) {
                if (value?.isTexture) textures.add(value);
            }
        }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
}
