import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createVinylSpatialAudio } from './vinylSpatialAudio';

afterEach(() => vi.unstubAllGlobals());

it('keeps native playback volume finite when an ear pose or knob input is invalid', () => {
    vi.stubGlobal('AudioContext', undefined);
    const media = new Audio();
    const speakers = [{ speaker: new THREE.Object3D() }, { speaker: new THREE.Object3D() }];
    const ears = [new THREE.Object3D(), new THREE.Object3D()];
    const sound = createVinylSpatialAudio(media, speakers, ears, { width: 9, depth: 7, height: 3 });
    sound.update(false);
    const initial = media.volume;
    ears[0].position.x = NaN;
    sound.volume = NaN;
    expect(() => sound.update(false)).not.toThrow();
    expect(media.volume).toBe(initial);
});

it.each(['AudioParams', 'legacy methods'])('routes spatial stereo using listener %s', (listenerApi) => {
    const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
    const node = () => ({ connect: vi.fn((destination) => destination), gain: param(), frequency: param(), Q: param(), positionX: param(), positionY: param(), positionZ: param() });
    const destination = node();
    const splitter = node();
    const gains = [];
    const panners = [];
    const delays = [];
    const analyser = {
        frequencyBinCount: 2048,
        getByteFrequencyData: (bins) => { bins[4] = 255; bins[680] = 128; },
    };
    const legacy = listenerApi === 'legacy methods';
    const listener = legacy
        ? { setPosition: vi.fn(), setOrientation: vi.fn() }
        : Object.fromEntries(['position', 'forward', 'up'].flatMap((key) => ['X', 'Y', 'Z'].map((axis) => [key + axis, param()])));
    const listenerHeight = () => legacy ? listener.setPosition.mock.lastCall[1] : listener.positionY.value;
    const listenerForwardX = () => legacy ? listener.setOrientation.mock.lastCall[0] : listener.forwardX.value;
    vi.stubGlobal('AudioContext', class {
        state = 'running';
        currentTime = 0;
        sampleRate = 48000;
        listener = listener;
        destination = destination;
        createChannelSplitter = () => splitter;
        createBiquadFilter = node;
        createPanner() {
            const panner = node();
            panners.push(panner);
            return panner;
        }
        createMediaElementSource = node;
        createAnalyser = () => analyser;
        createDelay() {
            const delay = { ...node(), delayTime: param() };
            delays.push(delay);
            return delay;
        }
        createGain() {
            const gain = node();
            gains.push(gain);
            return gain;
        }
    });
    const speakers = [-1, 1].map((side) => {
        const speaker = new THREE.Object3D();
        speaker.position.set(4, 0, side);
        speaker.rotation.y = -Math.PI / 2;
        return { speaker };
    });
    const head = new THREE.Group();
    const ears = [0.118, -0.118].map((x) => {
        const ear = new THREE.Object3D();
        ear.position.x = x;
        head.add(ear);
        return ear;
    });
    const media = { paused: false, volume: 1 };
    const audio = createVinylSpatialAudio(media, speakers, ears, { width: 9, depth: 7, height: 3 }, true);
    const listen = (x, z, yaw = Math.PI / 2, inLab = false) => {
        head.position.set(x, 1.38, z);
        head.rotation.y = yaw;
        audio.update(inLab, 1);
    };
    audio.enable();
    const cabinets = panners.filter((panner) => panner.panningModel === 'HRTF');
    const [leftDirect, rightDirect] = gains.filter((gain) => cabinets.includes(gain.connect.mock.calls[0]?.[0]));
    const reflectionGains = delays.map((delay) => delay.connect.mock.calls[0][0]);
    const roomOutput = gains.find((gain) => gain.connect.mock.calls[0]?.[0] === destination);
    const level = (node) => node.gain.setTargetAtTime.mock.lastCall[0];
    expect(cabinets).toHaveLength(2);
    expect(cabinets[0].positionZ.value).toBeLessThan(cabinets[1].positionZ.value);
    expect(splitter.connect.mock.calls.map(([, channel]) => channel)).toEqual([0, 1]);
    expect(delays).toHaveLength(12);
    const bounces = reflectionGains.map((gain) => gain.connect.mock.calls[0][0]);
    expect(bounces.every((bounce) => bounce.panningModel === 'equalpower')).toBe(true);
    expect(bounces[0].positionX.value).toBeCloseTo(-9 - cabinets[0].positionX.value);
    expect(bounces[6].positionZ.value).toBeCloseTo(cabinets[1].positionZ.value);
    expect(audio.zones.visible).toBe(false);
    audio.zones.visible = true;
    audio.volume = 1;
    const spectrum = audio.readSpectrum();
    expect(spectrum[0]).toBe(1);
    expect(spectrum[6]).toBe(0);
    expect(spectrum[12]).toBeCloseTo(128 / 255);
    media.paused = true;
    expect(audio.readSpectrum()).toBeNull();
    media.paused = false;
    listen(2, 0);
    expect(listenerHeight()).toBeCloseTo(1.38);
    expect(listenerForwardX()).toBeCloseTo(1);
    expect(level(leftDirect)).toBeCloseTo(level(rightDirect));
    const near = level(leftDirect);
    listen(2, 0, -Math.PI / 2);
    expect(listenerForwardX()).toBeCloseTo(-1);
    expect(level(leftDirect)).toBeCloseTo(near);
    listen(-3.8, 2.6, 0);
    expect(level(leftDirect)).toBeGreaterThan(0.35);
    expect(level(rightDirect)).toBeGreaterThan(0.35);
    expect(level(leftDirect)).toBeLessThan(near);
    const reflections = reflectionGains.reduce((sum, gain) => sum + level(gain), 0);
    expect(reflections).toBeGreaterThan(0.15);
    expect(reflections).toBeLessThan(level(leftDirect) + level(rightDirect));
    expect(delays.every((delay) => delay.delayTime.setTargetAtTime.mock.lastCall[0] > 0.008)).toBe(true);
    const zone = audio.zones.children[0];
    const fullReach = zone.scale.z;
    audio.volume = 0.25;
    listen(-3.8, 2.6, 0);
    expect(level(leftDirect)).toBeLessThan(0.05);
    expect(zone.scale.z).toBeLessThan(fullReach);
    listen(2, 0, 0, true);
    expect(level(roomOutput)).toBe(0);
});
