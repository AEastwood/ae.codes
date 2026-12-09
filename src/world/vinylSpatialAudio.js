import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
const SPEED_OF_SOUND = 343;
const SMOOTHING = 0.075;
const COLOURS = ['#65e9d6', '#ab95ff'];

export function createVinylSpatialAudio(audio, speakers, ears, room, debug = false) {
    const zones = new THREE.Group();
    zones.name = 'Vinyl speaker coverage';
    zones.visible = false;
    const markerGeometry = debug ? new THREE.SphereGeometry(0.028, 10, 7) : null;
    const wire = debug ? new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 16, 8)) : null;
    const earMarkers = debug ? ears.map((ear, index) => {
        const marker = new THREE.Mesh(markerGeometry, new THREE.MeshBasicMaterial({
            color: COLOURS[index], toneMapped: false, depthTest: false,
        }));
        marker.visible = false;
        marker.renderOrder = 10;
        ear.add(marker);
        return marker;
    }) : [];
    const surfaces = [
        ['x', -room.width / 2, 0.46],
        ['x', room.width / 2, 0.40],
        ['z', -room.depth / 2, 0.52],
        ['z', room.depth / 2, 0.43],
        ['y', 0, 0.36],
        ['y', room.height, 0.32],
    ];
    // Facing the turntable, the cabinet at -Z is on the left.
    const emitters = speakers.map(({ speaker }, index) => {
        const position = speaker.localToWorld(new THREE.Vector3(0, 0.85, 0.27));
        const rotation = speaker.getWorldQuaternion(new THREE.Quaternion());
        const direction = FRONT.clone().applyQuaternion(rotation);
        const images = surfaces.map(([axis, plane, reflectivity]) => {
            const image = position.clone();
            image[axis] = 2 * plane - position[axis];
            return { image, reflectivity };
        });
        const lobe = debug ? new THREE.LineSegments(wire, new THREE.LineBasicMaterial({
            color: COLOURS[index], transparent: true, opacity: 0.28, depthWrite: false,
        })) : null;
        if (lobe) {
            lobe.quaternion.copy(rotation);
            zones.add(lobe);
        }
        return { position, direction, images, lobe };
    });
    let context;
    let channels;
    let roomOutput;
    let analyser;
    let spectrum;
    let bandEdges;
    const bands = new Float32Array(13);
    let volume = 0.55;
    let lastZoneVolume = -1;
    let hasPose = false;
    const listening = new THREE.Vector3();
    const midpoint = new THREE.Vector3();
    const rightEar = new THREE.Vector3();
    const relative = new THREE.Vector3();
    const orientation = new THREE.Quaternion();
    const targetOrientation = new THREE.Quaternion();
    const bindOrientation = ears[0].getWorldQuaternion(new THREE.Quaternion()).invert();
    const forward = new THREE.Vector3();
    const up = new THREE.Vector3();
    const roomReach = Math.hypot(room.width, room.depth) || 2;

    function enable() {
        if (!context && typeof AudioContext !== 'undefined') {
            try {
                context = new AudioContext();
                const input = context.createGain();
                input.channelCountMode = 'explicit';
                input.channelCount = 2;
                input.channelInterpretation = 'speakers';
                const splitter = context.createChannelSplitter(2);
                roomOutput = context.createGain();
                roomOutput.gain.value = 0;
                roomOutput.connect(context.destination);
                input.connect(splitter);
                const outputs = emitters.map(({ position, images }, channel) => {
                    const signal = context.createGain();
                    splitter.connect(signal, channel);

                    const tone = context.createBiquadFilter();
                    tone.type = 'highshelf';
                    tone.frequency.value = 2200;
                    const direct = context.createGain();
                    direct.gain.value = 0;
                    const panner = context.createPanner();
                    panner.panningModel = 'HRTF';
                    panner.rolloffFactor = 0;
                    panner.positionX.value = position.x;
                    panner.positionY.value = position.y;
                    panner.positionZ.value = position.z;
                    signal.connect(tone).connect(direct).connect(panner).connect(roomOutput);

                    const damping = context.createBiquadFilter();
                    damping.type = 'lowpass';
                    damping.frequency.value = 3400;
                    damping.Q.value = 0;
                    signal.connect(damping);
                    const reflections = images.map(({ image }) => {
                        const delay = context.createDelay(0.12);
                        const gain = context.createGain();
                        gain.gain.value = 0;
                        // A reflected path arrives from its mirrored source, relative to the listener.
                        const bounce = context.createPanner();
                        bounce.panningModel = 'equalpower';
                        bounce.rolloffFactor = 0;
                        bounce.positionX.value = image.x;
                        bounce.positionY.value = image.y;
                        bounce.positionZ.value = image.z;
                        damping.connect(delay).connect(gain).connect(bounce).connect(roomOutput);
                        return { delay, gain };
                    });
                    return { tone, direct, reflections };
                });
                context.createMediaElementSource(audio).connect(input);
                audio.volume = 1;
                channels = outputs;
                // Read the record before distance, speaker EQ and reflections shape the mix.
                analyser = context.createAnalyser();
                analyser.fftSize = 4096;
                analyser.minDecibels = -76;
                analyser.maxDecibels = -26;
                analyser.smoothingTimeConstant = 0.72;
                spectrum = new Uint8Array(analyser.frequencyBinCount);
                bandEdges = Array.from({ length: bands.length + 1 }, (_, index) => (
                    Math.round(40 * (11000 / 40) ** (index / bands.length) * analyser.fftSize / context.sampleRate)
                ));
                input.connect(analyser);
            } catch {
                // Browsers without a working audio graph retain normal playback.
            }
        }
        if (context?.state === 'suspended') void context.resume().catch(() => {});
    }

    function update(inLab, dt = 1 / 60) {
        const reach = THREE.MathUtils.lerp(2, roomReach, volume ** 1.4);
        if (debug && zones.visible && lastZoneVolume !== volume) {
            lastZoneVolume = volume;
            for (const { direction, position, lobe } of emitters) {
                const length = reach * 0.52;
                lobe.visible = volume > 0;
                lobe.position.copy(position).addScaledVector(direction, length * 0.69);
                lobe.scale.set(length * 0.75, length * 0.50, length);
            }
        }

        ears[0].getWorldPosition(midpoint);
        ears[1].getWorldPosition(rightEar);
        midpoint.lerp(rightEar, 0.5);
        ears[0].getWorldQuaternion(targetOrientation).multiply(bindOrientation);
        if (Number.isFinite(midpoint.lengthSq()) && Number.isFinite(targetOrientation.lengthSq())) {
            const blend = hasPose && Number.isFinite(dt) ? 1 - Math.exp(-Math.max(0, dt) / 0.045) : 1;
            listening.lerp(midpoint, blend);
            orientation.slerp(targetOrientation, blend);
            hasPose = true;
        }
        const loudness = volume ** 1.35;
        if (!channels) {
            const distance = Math.min(...emitters.map(({ position }) => position.distanceTo(listening)));
            const level = loudness / (1 + (distance / reach) ** 2);
            audio.volume = inLab || !Number.isFinite(level) ? 0 : level;
            return;
        }
        const now = context.currentTime;
        const listener = context.listener;
        forward.copy(FRONT).applyQuaternion(orientation);
        up.copy(UP).applyQuaternion(orientation);
        if (listener.positionX && listener.forwardX && listener.upX) {
            listener.positionX.value = listening.x;
            listener.positionY.value = listening.y;
            listener.positionZ.value = listening.z;
            listener.forwardX.value = forward.x;
            listener.forwardY.value = forward.y;
            listener.forwardZ.value = forward.z;
            listener.upX.value = up.x;
            listener.upY.value = up.y;
            listener.upZ.value = up.z;
        } else {
            listener.setPosition(listening.x, listening.y, listening.z);
            listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
        }
        roomOutput.gain.setTargetAtTime(inLab ? 0 : 0.86, now, SMOOTHING);

        emitters.forEach(({ position, direction, images }, channel) => {
            const { tone, direct, reflections } = channels[channel];
            relative.subVectors(listening, position);
            const distance = relative.length();
            const alignment = distance > 0.001 ? relative.dot(direction) / distance : 1;
            const offAxis = 1 - THREE.MathUtils.smoothstep(alignment, -0.55, 0.92);
            const distanceGain = 1 / (1 + (Math.max(0, distance - 0.65) / reach) ** 2);
            direct.gain.setTargetAtTime(loudness * distanceGain * (1 - 0.36 * offAxis) * 0.76, now, SMOOTHING);
            tone.gain.setTargetAtTime(-6 * offAxis, now, SMOOTHING);
            images.forEach(({ image, reflectivity }, index) => {
                const { delay, gain } = reflections[index];
                const path = listening.distanceTo(image);
                const excessTime = Math.max(0, path - distance) / SPEED_OF_SOUND;
                const reflectionReach = reach * 1.15;
                const reflectionLevel = loudness * reflectivity * (0.032 + 0.08 * volume ** 2)
                    / (1 + (path / reflectionReach) ** 2);
                delay.delayTime.setTargetAtTime(Math.min(0.11, 0.009 + index * 0.004 + excessTime), now, SMOOTHING);
                gain.gain.setTargetAtTime(reflectionLevel, now, SMOOTHING);
            });
        });
    }

    return {
        enable, update, zones,
        readSpectrum() {
            if (!spectrum || audio.paused || audio.ended || volume === 0 || context.state !== 'running') return null;
            analyser.getByteFrequencyData(spectrum);
            const displayGain = Math.sqrt(volume) / 255;
            for (let index = 0; index < bands.length; index += 1) {
                const start = bandEdges[index];
                const end = Math.min(spectrum.length, Math.max(start + 1, bandEdges[index + 1]));
                let peak = 0;
                for (let bin = start; bin < end; bin += 1) peak = Math.max(peak, spectrum[bin]);
                bands[index] = peak * displayGain;
            }
            return bands;
        },
        showEars(shown) { for (const marker of earMarkers) marker.visible = shown; },
        get volume() { return volume; },
        set volume(value) { if (Number.isFinite(value)) volume = THREE.MathUtils.clamp(value, 0, 1); },
        dispose() { if (context && context.state !== 'closed') void context.close().catch(() => {}); },
    };
}
