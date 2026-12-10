import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function createFrequencyPost() {
    const frame = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const pass = new ShaderPass({
        uniforms: {
            tDiffuse: { value: null },
            pixel: { value: new THREE.Vector2() },
            age: { value: 0 },
            hunt: { value: 0 },
            nerve: { value: 1 },
        },
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform sampler2D tDiffuse;
            uniform vec2 pixel;
            uniform float age, hunt, nerve;
            varying vec2 vUv;
            vec3 bright(vec2 uv) { return max(texture2D(tDiffuse, uv).rgb - vec3(0.65), vec3(0.0)); }
            void main() {
                vec2 fromCenter = vUv - 0.5;
                vec2 fringe = fromCenter * 0.008 * hunt;
                vec3 scene = texture2D(tDiffuse, vUv).rgb;
                scene.r = mix(scene.r, texture2D(tDiffuse, vUv + fringe).r, hunt);
                scene.b = mix(scene.b, texture2D(tDiffuse, vUv - fringe).b, hunt);
                vec2 blur = pixel * 5.0;
                scene += 0.15 * (bright(vUv + vec2(blur.x, 0.0)) + bright(vUv - vec2(blur.x, 0.0))
                    + bright(vUv + vec2(0.0, blur.y)) + bright(vUv - vec2(0.0, blur.y)));
                // ACES fitted curve. The target stores linear scene radiance.
                scene = clamp(scene * (2.51 * scene + 0.03) / (scene * (2.43 * scene + 0.59) + 0.14), 0.0, 1.0);
                float edge = smoothstep(0.27, 0.71, length(fromCenter));
                float grain = fract(sin(dot(gl_FragCoord.xy + floor(age * 20.0), vec2(12.9898, 78.233))) * 43758.5453);
                scene *= 1.0 - edge * (0.22 + 0.38 * (1.0 - nerve) + hunt * 0.15);
                scene += (grain - 0.5) * (0.011 + hunt * 0.009);
                gl_FragColor = vec4(max(scene, vec3(0.0)), 1.0);
                #include <colorspace_fragment>
            }
        `,
    });
    pass.renderToScreen = true;
    const size = new THREE.Vector2();
    return {
        render(renderer, scene, camera, age, nerve, hunt) {
            renderer.getDrawingBufferSize(size);
            if (frame.width !== size.x || frame.height !== size.y) frame.setSize(size.x, size.y);
            pass.uniforms.pixel.value.set(1 / size.x, 1 / size.y);
            pass.uniforms.age.value = age;
            pass.uniforms.nerve.value = nerve / 100;
            pass.uniforms.hunt.value = hunt ? 1 : 0;
            renderer.setRenderTarget(frame);
            renderer.render(scene, camera);
            const calls = renderer.info.render.calls;
            pass.render(renderer, null, frame);
            return calls + renderer.info.render.calls;
        },
        dispose() { frame.dispose(); pass.dispose(); },
    };
}
