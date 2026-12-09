import * as THREE from 'three';
import { PASSAGE_Z } from './alienLab';
import { loadAnalysis, pulseAt } from '../utils/spectrum';
import { createDesktopScreen } from './desktop/desktopScreen';
import { projectMonitor } from './desktop/monitorProjection';
import { soundFor, STYLES } from './guitar/music';
import { createGuitarSound } from './guitar/sound';
import { createHauntingSound, createKnockSequence } from './hauntedDoor';
import { createGame } from './xbox/game';
import { HEIGHT as TV_HEIGHT, WIDTH as TV_WIDTH } from './xbox/runner';
import {
    approach,
    directionTo,
    distanceToBox,
    easeInOutCubic,
    fitDistance,
    inputDirection,
    PLAYER_RADIUS,
    resolveCollisions,
    turnTowards,
    WALK_SPEED,
    wrapAngle,
    yawOf,
} from './movement';
import { createPlayer, loadCharacter } from './player';
import { createRecordPlayback } from './recordPlayback';
import { buildRoom, HIDDEN_LAYER, ROOM, updateOccluders, updateWalls } from './room';
import { createVinylSpatialAudio } from './vinylSpatialAudio';
import { createGradientMap, disposeObject } from './toon';

const FOV = 42;
// On tall screens, keep the width of view a landscape screen gets instead of zooming in on me
const viewFov = (aspect) => Math.min(78, (2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * Math.max(1, 1.3 / aspect)) * 180) / Math.PI);
const FOCUS_SECONDS = 1.1;
const NEAR_DESK = 0.75;            // how close (to the desk's edge) before "use computer" shows
const NEAR_THING = 0.9;            // how close to a lamp, the blind remote or a seat before its prompt shows
const DOOR_RAPS = [0.18, 0.31, 0.48];
const DOOR_KNOCK_SECONDS = 0.68;
const SIT_SECONDS = 0.7;
const CHAIR_YAW_KEY = 'ae.codes:chair-yaw';
const BLIND_REACH_SECONDS = 0.34;
const BLIND_HOLD_SECONDS = 0.1;
const TV_SIZE = { width: TV_WIDTH, height: TV_HEIGHT };
// Playing guitar: the camera stands off a little to his right, framing him from the knees up
const GUITAR_VIEW = { side: -0.45, height: 1.15, size: { width: 2.5, height: 2.1 } };
const STRUM_DOWN = 0.06;            // seconds to sweep across the strings, then the hand drifts back
const STRUM_BACK = 0.28;
// Keyboard as the controller while I'm on the Xbox
const PAD = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    Enter: 'a', Space: 'a', KeyE: 'a', Escape: 'b', Backspace: 'b', KeyQ: 'b',
};
const PITCH_RANGE = [0.28, 1.15];
const DISTANCE_RANGE = [3.2, 9];
const KEYS = {
    KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};

/*
  Modes:
    explore   walking about
    approach  walking himself to the desk after "use computer"
    focus     camera moving in to the monitor
    desk      at the computer: the HTML desktop sits over the monitor
    leave     camera pulling back out
    approach / sit / tvfocus / play / tvleave         the chair and the Xbox
    guitarfocus  picking up the guitar and turning round to play, camera coming round to face him
    guitar       playing it: keys 1-9
    guitarleave  putting it back on its stand
*/
export async function createWorld({
    canvas,
    isCancelled = () => false,
    onProgress = () => {},
    onMode = () => {},
    onPrompt = () => {},
    onScreenRect = () => {},
    onGuitar = () => {},
    onRecord = () => {},
    onTurntableControl = () => {},
    onAudioZones = () => {},
    audioDebug = false,
    getDesktop = () => null,
}) {
    // Fetch the model first: nothing touches the GPU until it's here and we're still wanted
    const asset = await loadCharacter(onProgress);
    if (isCancelled()) return null;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0d0f1a');
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);

    const gradientMap = createGradientMap();
    const screen = createDesktopScreen();

    const game = createGame();
    const guitarSound = createGuitarSound();
    const room = buildRoom(gradientMap, screen.texture, game.texture);
    try {
        const savedYaw = window.localStorage.getItem(CHAIR_YAW_KEY);
        if (savedYaw && Number.isFinite(Number(savedYaw))) room.chair.setYaw(wrapAngle(Number(savedYaw)));
    } catch {
        // The chair still swivels when browser storage is unavailable.
    }
    let chairRotated = false;
    function saveChairYaw() {
        if (!chairRotated) return;
        try {
            window.localStorage.setItem(CHAIR_YAW_KEY, String(room.chair.standYaw));
            chairRotated = false;
        } catch {
            // Keep the current angle for this visit.
        }
    }
    scene.add(room.root, room.lab.root);
    let inLab = false;

    const ambient = new THREE.HemisphereLight(0xa9b8ff, 0x3b2a24, 1.5);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xfff1dc, 1.7);
    key.position.set(3.5, 9, 5.5);
    key.target.position.set(0, 0, -0.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 25 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    // Props hidden from the camera still cast, so their shadows don't blink as I walk behind them
    key.shadow.camera.layers.enable(HIDDEN_LAYER);
    scene.add(key, key.target);

    const player = createPlayer(asset, gradientMap);
    scene.add(player.object);

    // Where he is, and where he's going if he's walking himself somewhere
    const spawn = new THREE.Vector3(-0.6, 0, 1.6);
    const me = {
        position: spawn.clone(),
        yaw: 0.7,
        speed: 0,
        goal: null,          // { point, then, stuck }
        seat: null,          // { seat, t, rising } while sitting down, sat, or getting up
        blindPress: null,
        // With the guitar: how far picked up and turned round (0..1), and the hands
        guitar: { t: 0, strumAge: Infinity, strumSize: 1, fret: 0, fretTo: 0, style: STYLES[0], up: false, lastAt: -Infinity },
    };
    player.object.position.copy(me.position);
    const knockOnDoor = createKnockSequence();
    const ghostSound = createHauntingSound();
    let knocking = null;
    let encounter = null;

    let carriedRecord = null;
    let loadedRecord = null;
    let recordCue = null;
    let recordStatus = {};
    const recordAudio = new Audio();
    const vinylSound = createVinylSpatialAudio(recordAudio, room.vinylSpeakers, player.ears, ROOM, audioDebug);
    room.root.add(vinylSound.zones);
    function toggleAudioZones() {
        if (!audioDebug || inLab) return;
        vinylSound.zones.visible = !vinylSound.zones.visible;
        vinylSound.showEars(vinylSound.zones.visible);
        onAudioZones(vinylSound.zones.visible);
    }
    function reportRecord() {
        onRecord({ carried: carriedRecord?.record, loaded: loadedRecord?.record, ...recordStatus });
    }
    const playback = createRecordPlayback(recordAudio, (status) => {
        recordStatus = status;
        reportRecord();
    });

    function takeRecord(thing) {
        carriedRecord = thing;
        player.object.add(thing.sleeve);
        thing.sleeve.position.set(0, 1.04, 0.34);
        thing.sleeve.rotation.set(-0.16, 0, 0);
        thing.sleeve.scale.setScalar(0.9);
        reportRecord();
        setMode('explore');
    }

    function returnRecord() {
        if (!loadedRecord) return;
        loadedRecord.sleeve.visible = true;
        loadedRecord = null;
        playback.clear();
        room.turntable.load(null);
        room.turntable.setNeedle(0);
    }

    function putRecordInCrate(record) {
        const { sleeve, mount } = record;
        mount.add(sleeve);
        sleeve.position.set(0, 0, 0);
        sleeve.rotation.set(0, 0, 0);
        sleeve.scale.setScalar(1);
        sleeve.visible = true;
    }

    const marker = new THREE.Mesh(
        new THREE.RingGeometry(0.16, 0.22, 32),
        new THREE.MeshBasicMaterial({ color: '#5fd3c7', transparent: true, opacity: 0, depthWrite: false }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.02;
    scene.add(marker);

    const view = {
        yaw: 0.38,
        pitch: 0.6,
        distance: 6.4,
        target: new THREE.Vector3(me.position.x, 1.1, me.position.z),
        focus: 0,
        shot: null,          // what the camera moves in on: the monitor or the TV
    };
    const deskShot = { centre: room.desk.screenCentre, normal: room.desk.screenNormal, size: room.desk.screenSize };

    let mode = 'explore';
    const setMode = (next) => {
        if (mode === next) return;
        mode = next;
        onMode(next);
    };

    // --- Input -----------------------------------------------------------------------------------------
    const held = {};
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const computer = {
        id: 'computer', targets: room.desk.targets, standPoint: room.desk.standPoint, standYaw: room.desk.standYaw,
        anchor: room.desk.promptAnchor, label: () => 'Use computer',
    };
    const labEntrance = {
        id: 'lab-entrance', kind: 'passage', targets: [room.bookshelf.opening],
        standPoint: new THREE.Vector3(-3.76, 0, PASSAGE_Z),
        threshold: new THREE.Vector3(-4.23, 0, PASSAGE_Z),
        anchor: new THREE.Vector3(-4.41, 1.36, PASSAGE_Z), label: () => 'Enter passage',
    };
    const labExit = {
        id: 'lab-exit', kind: 'passage', lab: true, targets: [room.lab.exit],
        standPoint: new THREE.Vector3(3.76, 0, PASSAGE_Z),
        threshold: new THREE.Vector3(4.23, 0, PASSAGE_Z),
        anchor: new THREE.Vector3(4.42, 1.36, PASSAGE_Z), label: () => 'Return to bedroom',
    };
    const things = [computer, ...room.interactions, labEntrance, labExit, room.lab.console];
    const thingById = Object.fromEntries(things.map((thing) => [thing.id, thing]));
    for (const thing of things) for (const target of thing.targets) target.userData.interaction = thing.id;
    const interactables = things.flatMap((thing) => thing.targets);
    const roaming = () => mode === 'explore' || mode === 'approach' || mode === 'sit';
    const withGuitar = () => mode === 'guitarfocus' || mode === 'guitar' || mode === 'guitarleave';
    function canUse(thing) {
        if (!thing || Boolean(thing.lab) !== inLab) return false;
        if (thing === room.door) return !room.door.haunting.sealed;
        if (thing === labEntrance) return room.bookshelf.open && !room.bookshelf.moving;
        if (thing === room.bookshelf) return !room.bookshelf.moving && (room.bookshelf.open || room.blind.lowered === 1);
        return true;
    }
    // What a click on the scene landed on, if it's something to use
    const thingHit = () => {
        const hit = raycaster.intersectObjects(interactables, false)
            .find(({ object }) => isShown(object) && canUse(thingById[object.userData.interaction]));
        const thing = hit ? thingById[hit.object.userData.interaction] : null;
        return canUse(thing) ? thing : null;
    };
    const clickables = [];
    for (const root of [room.root, room.lab.root]) {
        root.traverse((object) => {
            if (object.isMesh && !object.userData.isOutline) clickables.push(object);
        });
    }
    let drag = null;
    let turntableDrag = null;
    let hoveredTurntableControl = null;

    function turntableControlAtPointer() {
        const hit = raycaster.intersectObjects(room.turntable.controls, false).find(({ object }) => isShown(object));
        return hit?.object.userData.turntableControl;
    }

    function showTurntableControl(control) {
        if (hoveredTurntableControl === control) return;
        hoveredTurntableControl = control;
        onTurntableControl(control?.label ?? null);
    }

    // Raycasts don't care about visibility; clicks should
    const isShown = (object) => {
        for (let node = object; node; node = node.parent) if (!node.visible) return false;
        return true;
    };

    const nearDesk = () => distanceToBox(me.position, room.desk.collider) < NEAR_DESK + PLAYER_RADIUS;

    // The closest thing I'm standing by, to offer in the prompt
    function nearestThing() {
        let best = null;
        let bestDistance = Infinity;
        for (const thing of things) {
            if (!canUse(thing)) continue;
            const distance = Math.hypot(thing.standPoint.x - me.position.x, thing.standPoint.z - me.position.z);
            const inReach = thing === computer ? nearDesk() : distance < NEAR_THING;
            if (inReach && distance < bestDistance) {
                best = thing;
                bestDistance = distance;
            }
        }
        return best;
    }

    function walkTo(point, then = null, waypoints = []) {
        const route = [...waypoints, new THREE.Vector3(point.x, 0, point.z)];
        me.goal = { point: route.shift(), route, then, stuck: 0 };
        if (!then) {
            marker.position.set(point.x, 0.02, point.z);
            marker.material.opacity = 0.9;
        }
    }

    function standUp() {
        if (mode === 'sit' && me.seat && me.seat.t === 1) me.seat.rising = true;
    }

    function chairApproach(chair) {
        const { collider, standPoint } = chair;
        const probe = new THREE.Vector3();
        const clear = (from, to) => {
            const steps = Math.ceil(from.distanceTo(to) / 0.075);
            for (let step = 1; step < steps; step += 1) {
                probe.lerpVectors(from, to, step / steps);
                if (distanceToBox(probe, collider) < PLAYER_RADIUS + 0.035) return false;
            }
            return true;
        };
        if (clear(me.position, standPoint)) return [];

        const margin = PLAYER_RADIUS + 0.11;
        const corners = [collider.minX - margin, collider.maxX + margin].flatMap((x) =>
            [collider.minZ - margin, collider.maxZ + margin].map((z) => new THREE.Vector3(x, 0, z)),
        );
        let shortest = Infinity;
        let route = [];
        for (const first of corners) {
            if (!clear(me.position, first)) continue;
            for (const last of corners) {
                if (!clear(first, last) || !clear(last, standPoint)) continue;
                const length = me.position.distanceTo(first) + first.distanceTo(last) + last.distanceTo(standPoint);
                if (length >= shortest) continue;
                shortest = length;
                route = first === last ? [first] : [first, last];
            }
        }
        return route;
    }

    // Walk over to a thing (the nearest one if none is given) and use it when I get there
    function interact(thing = nearestThing()) {
        if (mode === 'sit') {
            standUp();
            return;
        }
        if (!thing || !canUse(thing) || (mode !== 'explore' && mode !== 'approach')) return;
        if (thing.kind === 'passage') {
            setMode('explore');
            const route = thing === labExit && me.position.x < 1.3
                ? [new THREE.Vector3(me.position.x, 0, -0.63), new THREE.Vector3(3.76, 0, -0.63)]
                : [];
            walkTo(thing.threshold, thing.id, [...route, thing.standPoint]);
            return;
        }
        if (thing === room.door) ghostSound.enable();
        if (thing === room.turntable) vinylSound.enable();
        setMode('approach');
        const chair = thing === computer ? room.chair : thing.kind === 'seat' ? thing : null;
        const route = chair ? chairApproach(chair) : [];
        if (thing === room.lab.console && me.position.x > -0.9) {
            route.push(new THREE.Vector3(1.32, 0, -0.63), new THREE.Vector3(-2.68, 0, -0.63));
        }
        walkTo(chair?.standPoint ?? thing.standPoint, thing.id, route);
    }

    function faceDesk() {
        saveChairYaw();
        if (me.seat.previousYaw === undefined) me.seat.previousYaw = me.seat.seat.standYaw;
        me.seat.useComputer = true;
    }

    function backXbox() {
        if (mode === 'play' && game.press('b') === 'exit') leave();
    }

    function arrive(thing) {
        if (thing === computer || thing.kind === 'seat') {
            me.seat = { seat: thing === computer ? room.chair : thing, t: 0, rising: false };
            if (thing === computer) faceDesk();
            releaseKeys();
            setMode('sit');
        } else if (thing === room.door) {
            releaseKeys();
            knocking = { age: 0 };
            setMode('knocking');
        } else if (thing.kind === 'tv') {
            view.shot = room.tv;
            setMode('tvfocus');
        } else if (thing.kind === 'crate') {
            if (carriedRecord) {
                putRecordInCrate(carriedRecord);
                carriedRecord = null;
                reportRecord();
                setMode('explore');
            } else setMode('records');
        } else if (thing === room.turntable && carriedRecord) {
            returnRecord();
            const { sleeve } = carriedRecord;
            const turntable = room.turntable;
            const position = turntable.platter.getWorldPosition(new THREE.Vector3());
            position.y += 0.015;
            player.object.worldToLocal(position);
            recordCue = { age: 0, from: sleeve.position.clone(), to: position, buttonY: turntable.playButton.position.y };
            playback.load(carriedRecord.record.tracks);
            setMode('recordcue');
        } else if (thing === room.turntable) {
            view.shot = room.turntable.shot;
            setMode('turntablefocus');
        } else if (thing.kind === 'guitar') {
            pickUpGuitar();
        } else if (thing === room.blind) {
            const button = thing.button();
            const wristTarget = button.getWorldPosition(new THREE.Vector3());
            wristTarget.z += 0.12;
            me.blindPress = { button, wristTarget, restZ: button.position.z, age: 0 };
            setMode('blindpress');
        } else {
            thing.act();
            setMode('explore');
        }
    }

    function leave() {
        if (mode === 'records') setMode('explore');
        if (mode === 'turntable' || mode === 'turntablefocus') {
            turntableDrag = null;
            showTurntableControl(null);
            setMode('turntableleave');
        }
        if (mode === 'desk' || mode === 'focus') setMode('leave');
        if (mode === 'play' || mode === 'tvfocus') setMode('tvleave');
        if (mode === 'guitar' || mode === 'guitarfocus') setMode('guitarleave');
    }

    // --- Guitar ----------------------------------------------------------------------------------------
    const { guitar: guitarThing } = room;
    const instrument = guitarThing.instrument;
    const standPose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    const gripPose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    const unit = new THREE.Vector3();
    const guitarShot = { centre: new THREE.Vector3(), normal: new THREE.Vector3(), size: GUITAR_VIEW.size, keepPlayer: true };

    function pickUpGuitar() {
        // Frame him where he'll stand to play, facing back into the room
        const yaw = guitarThing.playYaw;
        guitarShot.centre.set(me.position.x + Math.sin(yaw) * 0.12, GUITAR_VIEW.height, me.position.z + Math.cos(yaw) * 0.12);
        guitarShot.normal.set(Math.sin(yaw + GUITAR_VIEW.side), 0, Math.cos(yaw + GUITAR_VIEW.side));
        view.shot = guitarShot;
        // Off the stand and into the room, so it can go where his hands are
        guitarThing.stand.updateMatrixWorld(true);
        guitarThing.stand.matrixWorld.decompose(standPose.position, standPose.quaternion, unit);
        room.root.attach(instrument);
        setMode('guitarfocus');
        onGuitar({ style: me.guitar.style, key: null });
    }

    function putBackGuitar() {
        guitarThing.stand.add(instrument);
        instrument.position.set(0, 0, 0);
        instrument.quaternion.identity();
        me.guitar.t = 0;
    }

    // Keys 1-9: a note or a chord, with a strum of the right hand and the left hand moving on the neck
    function pluck(key) {
        if (mode !== 'guitar') return;
        const sound = me.guitar.chartSounds ? me.guitar.chartSounds[key - 1] : soundFor(me.guitar.style, key);
        if (!sound) return;
        const now = performance.now() / 1000;
        const chord = sound.frequencies.length > 1;
        // Quick chords alternate down and up strokes, like strumming in time
        me.guitar.up = chord && now - me.guitar.lastAt < 0.4 ? !me.guitar.up : false;
        me.guitar.lastAt = now;
        me.guitar.strumAge = 0;
        me.guitar.strumSize = chord ? 1 : 0.45;
        me.guitar.fretTo = sound.fret;
        if (!me.guitar.chartSounds) guitarSound.play(sound.frequencies, { up: me.guitar.up });
        onGuitar({ style: me.guitar.style, key, time: now });
    }

    function setGuitarStyle(style, chartSounds = null) {
        if (style === undefined) {
            if (me.guitar.chartSounds) return;
            style = STYLES[(STYLES.indexOf(me.guitar.style) + 1) % STYLES.length];
        }
        if (!STYLES.includes(style)) return;
        me.guitar.style = style;
        me.guitar.chartSounds = chartSounds;
        onGuitar({ style, key: null });
    }

    // How far down the strings his right hand is, 0..1, from the last strum
    function strumAmount() {
        const { strumAge: age, strumSize: size, up } = me.guitar;
        if (age < STRUM_DOWN) return size * (up ? 1 - age / STRUM_DOWN : age / STRUM_DOWN);
        const back = Math.max(0, 1 - (age - STRUM_DOWN) / STRUM_BACK);
        return size * (up ? 0 : easeInOutCubic(back));
    }

    function moveGuitar(dt) {
        const g = me.guitar;
        if (mode === 'guitarfocus' || mode === 'guitar') g.t = view.focus;
        if (mode === 'guitarleave') g.t = view.focus;
        g.strumAge += dt;
        g.fret = approach(g.fret, g.fretTo, 10, dt);
        // First lift it off the stand while still facing it, then turn round with it
        const lift = easeInOutCubic(THREE.MathUtils.clamp(g.t * 2, 0, 1));
        const turn = easeInOutCubic(THREE.MathUtils.clamp(g.t * 2 - 0.6, 0, 1));
        me.yaw = guitarThing.standYaw + wrapAngle(guitarThing.playYaw - guitarThing.standYaw) * turn;
        player.object.position.copy(me.position);
        player.object.rotation.y = me.yaw;
        player.object.updateMatrixWorld(true);
        player.grip.matrixWorld.decompose(gripPose.position, gripPose.quaternion, unit);
        instrument.position.lerpVectors(standPose.position, gripPose.position, lift);
        instrument.quaternion.slerpQuaternions(standPose.quaternion, gripPose.quaternion, lift);
        // The room is at the origin, unrotated, so its space is the world's
        return { hold: lift, strum: strumAmount() * lift, fret: g.fret * lift };
    }

    function aim(event) {
        const rect = canvas.getBoundingClientRect();
        pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(pointer, camera);
    }

    function onPointerDown(event) {
        if (event.button !== 0 && event.pointerType === 'mouse') return;
        if (mode === 'turntable') {
            aim(event);
            const control = turntableControlAtPointer();
            if (!control) return;
            showTurntableControl(control);
            turntableDrag = { control, id: event.pointerId, y: event.clientY, volume: vinylSound.volume };
            canvas.setPointerCapture?.(event.pointerId);
            return;
        }
        if (mode === 'play') {
            aim(event);
            const hit = raycaster.intersectObject(room.tv.targets[0], false)[0];
            if (hit?.uv) game.tap(hit.uv.x * TV_SIZE.width, (1 - hit.uv.y) * TV_SIZE.height);
            return;
        }
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        canvas.setPointerCapture?.(event.pointerId);
    }

    function onPointerMove(event) {
        if (mode === 'turntable') {
            if (turntableDrag?.id === event.pointerId && turntableDrag.control.name === 'volume') {
                vinylSound.volume = turntableDrag.volume + (turntableDrag.y - event.clientY) / 145;
                return;
            }
            aim(event);
            const control = turntableControlAtPointer();
            showTurntableControl(control);
            canvas.style.cursor = !control ? '' : control.name === 'volume' ? 'grab' : 'pointer';
            return;
        }
        if (drag && drag.id === event.pointerId) {
            const dx = event.clientX - drag.x;
            const dy = event.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
            if (drag.moved && roaming()) {
                view.yaw -= dx * 0.006;
                view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.004, ...PITCH_RANGE);
                drag.x = event.clientX;
                drag.y = event.clientY;
            }
            return;
        }
        if (!roaming()) {
            canvas.style.cursor = '';
            return;
        }
        aim(event);
        canvas.style.cursor = thingHit() ? 'pointer' : '';
    }

    function onPointerUp(event) {
        if (turntableDrag?.id === event.pointerId) {
            const { name } = turntableDrag.control;
            turntableDrag = null;
            if (mode !== 'turntable' || event.type === 'pointercancel') return;
            if (name === 'eject') returnRecord();
            if (name === 'next') playback.next();
            if (name === 'needle' && loadedRecord) {
                room.turntable.setNeedle(room.turntable.needleDown ? 0 : 1);
                if (room.turntable.needleDown) {
                    vinylSound.enable();
                    void playback.play();
                }
                else recordAudio.pause();
            }
            if (name === 'play' && loadedRecord) {
                if (recordAudio.paused) {
                    vinylSound.enable();
                    room.turntable.setNeedle(1);
                    void playback.play();
                } else recordAudio.pause();
            }
            return;
        }
        if (!drag || drag.id !== event.pointerId) return;
        const clicked = !drag.moved && event.type !== 'pointercancel';
        drag = null;
        if (!clicked || !roaming()) return;
        aim(event);
        if (mode === 'sit') {
            if (me.seat.t === 1 && !me.seat.rising && thingHit() === computer) faceDesk();
            else standUp();
            return;
        }
        const thing = thingHit();
        if (thing) {
            interact(thing);
            return;
        }
        const hit = raycaster.intersectObjects(clickables, false).find((entry) => isShown(entry.object));
        if (hit) {
            setMode('explore');
            walkTo(hit.point);
        }
    }

    function onWheel(event) {
        if (mode === 'turntable') {
            aim(event);
            if (turntableControlAtPointer()?.name === 'volume') {
                event.preventDefault();
                vinylSound.volume -= Math.sign(event.deltaY) * 0.035;
            }
            return;
        }
        if (!roaming()) return;
        event.preventDefault();
        view.distance = THREE.MathUtils.clamp(view.distance * (1 + Math.sign(event.deltaY) * 0.1), ...DISTANCE_RANGE);
    }

    function onKeyDown(event) {
        if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable="true"]')) return;
        if (audioDebug && event.code === 'KeyV' && (roaming() || mode === 'turntable') && !inLab) {
            event.preventDefault();
            if (!event.repeat) toggleAudioZones();
            return;
        }
        if (['records', 'turntable', 'turntablefocus'].includes(mode) && event.code === 'Escape') {
            event.preventDefault();
            leave();
            return;
        }
        if (mode === 'play') {
            const action = PAD[event.code];
            if (!action) return;
            event.preventDefault();
            if (game.press(action, event.repeat) === 'exit') leave();
            return;
        }
        if (mode === 'guitar') {
            const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
            if (digit) {
                event.preventDefault();
                if (!event.repeat) pluck(Number(digit[1]));
            } else if (event.code === 'Tab' && !me.guitar.chartSounds) {
                event.preventDefault();
                setGuitarStyle();
            } else if (event.code === 'Escape' || KEYS[event.code]) {
                event.preventDefault();
                leave();
            }
            return;
        }
        if (!roaming()) return;
        const name = KEYS[event.code];
        if (mode === 'sit') {
            if (name === 'left' || name === 'right') held[name] = true;
            else if (name || ['KeyE', 'Enter', 'Escape'].includes(event.code)) standUp();
            else return;
            event.preventDefault();
            return;
        }
        if (name) {
            held[name] = true;
            event.preventDefault();
            if (mode === 'approach') setMode('explore');
            me.goal = null;
            return;
        }
        if (!event.repeat && (event.code === 'KeyE' || event.code === 'Enter') && nearestThing()) {
            event.preventDefault();
            interact();
        }
    }

    function onKeyUp(event) {
        if (PAD[event.code]) game.release(PAD[event.code]);
        const name = KEYS[event.code];
        if (name) held[name] = false;
        if (name === 'left' || name === 'right') saveChairYaw();
    }

    const releaseKeys = () => {
        Object.keys(held).forEach((name) => { held[name] = false; });
        game.releaseAll();
        saveChairYaw();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseKeys);
    window.addEventListener('pagehide', saveChairYaw);

    // --- Layout ----------------------------------------------------------------------------------------
    let viewportWidth = 0;
    let viewportHeight = 0;
    function resize() {
        const { clientWidth, clientHeight } = canvas.parentElement ?? canvas;
        if (!clientWidth || !clientHeight) return;
        viewportWidth = clientWidth;
        viewportHeight = clientHeight;
        renderer.setSize(clientWidth, clientHeight, false);
        camera.aspect = clientWidth / clientHeight;
        camera.fov = viewFov(camera.aspect);
        camera.updateProjectionMatrix();
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas.parentElement ?? canvas);
    resize();

    // --- Frame -----------------------------------------------------------------------------------------
    const followPosition = new THREE.Vector3();
    const followTarget = new THREE.Vector3();
    const shotPosition = new THREE.Vector3();
    const look = new THREE.Vector3();
    const projected = new THREE.Vector3();
    const sightLines = [new THREE.Vector3(), new THREE.Vector3()];
    let last = performance.now();
    let promptShown = null;

    const recordHandDirection = new THREE.Vector3(0.65, -0.76, 0).normalize();
    const recordElbow = new THREE.Vector3(0, 0.2, 1);
    const recordWrist = new THREE.Vector3();
    function moveRecordCue(dt) {
        if (!recordCue) return null;
        const turntable = room.turntable;
        const cue = recordCue;
        const previous = cue.age;
        cue.age += dt;
        const placeAt = 0.45;
        const needleAt = 0.8;
        const swingEnd = 1.12;
        const playAt = 1.58;
        const finishAt = 1.94;
        const progress = (start, end) => easeInOutCubic(THREE.MathUtils.clamp((cue.age - start) / (end - start), 0, 1));
        if (carriedRecord && cue.age < placeAt) {
            const puttingDown = progress(0, placeAt);
            carriedRecord.sleeve.position.lerpVectors(cue.from, cue.to, puttingDown);
            carriedRecord.sleeve.rotation.x = THREE.MathUtils.lerp(-0.16, -Math.PI / 2, puttingDown);
            return null;
        }
        if (carriedRecord) {
            loadedRecord = carriedRecord;
            putRecordInCrate(loadedRecord);
            loadedRecord.sleeve.visible = false;
            carriedRecord = null;
            turntable.load(loadedRecord.texture);
        }

        turntable.setNeedle(progress(needleAt, swingEnd));
        const needleRelease = progress(swingEnd, 1.28);
        if (cue.age < 1.28) {
            turntable.needle.getWorldPosition(recordWrist);
            return { target: recordWrist.addScaledVector(recordHandDirection, -0.085), direction: recordHandDirection, elbow: recordElbow, weight: progress(placeAt, needleAt) * (1 - needleRelease) };
        }

        const weight = progress(1.28, playAt) * (1 - progress(playAt + 0.08, finishAt));
        const depression = progress(playAt - 0.065, playAt) * (1 - progress(playAt + 0.08, playAt + 0.16));
        turntable.playButton.position.y = cue.buttonY - depression * 0.007;
        if (previous < playAt && cue.age >= playAt) void playback.play();
        if (cue.age >= finishAt) {
            recordCue = null;
            reportRecord();
            setMode('explore');
        }
        turntable.playButton.getWorldPosition(recordWrist);
        return { target: recordWrist.addScaledVector(recordHandDirection, -0.085), direction: recordHandDirection, elbow: recordElbow, weight };
    }

    function moveBlindPress(dt) {
        const press = me.blindPress;
        if (!press) return null;
        const releaseAt = BLIND_REACH_SECONDS + BLIND_HOLD_SECONDS;
        const endAt = releaseAt + BLIND_REACH_SECONDS;
        if (press.age < BLIND_REACH_SECONDS && press.age + dt >= BLIND_REACH_SECONDS) room.blind.act();
        press.age += dt;
        const extension = Math.min(press.age, endAt - press.age) / BLIND_REACH_SECONDS;
        const weight = easeInOutCubic(THREE.MathUtils.clamp(extension, 0, 1));
        const depression = 1 - Math.min(1, Math.max(BLIND_REACH_SECONDS - press.age, press.age - releaseAt, 0) / 0.05);
        press.button.position.z = press.restZ - depression * 0.007;
        if (press.age >= endAt) {
            me.blindPress = null;
            setMode('explore');
        }
        return { target: press.wristTarget, weight };
    }

    function moveMe(dt) {
        let direction = null;
        if (mode === 'explore' || mode === 'approach') {
            direction = inputDirection(held, view.yaw);
            if (direction) me.goal = null;
        }

        if (!direction && me.goal) {
            const to = directionTo(me.position, me.goal.point);
            const arriveAt = me.goal.then ? 0.06 : 0.12;
            if (to.distance <= arriveAt) {
                if (me.goal.route.length) {
                    me.goal.point = me.goal.route.shift();
                    me.goal.stuck = 0;
                } else {
                    const then = me.goal.then;
                    me.goal = null;
                    if (then) me.arrivedAt = then;
                }
            } else {
                direction = to;
            }
        }

        const wanted = direction ? WALK_SPEED : 0;
        me.speed = approach(me.speed, wanted, direction ? 9 : 12, dt);
        if (direction) {
            // Slow into a goal so he doesn't overshoot it
            const step = me.goal ? Math.min(me.speed * dt, directionTo(me.position, me.goal.point).distance) : me.speed * dt;
            const before = me.position.clone();
            const next = resolveCollisions(
                { x: me.position.x + direction.x * step, z: me.position.z + direction.z * step },
                PLAYER_RADIUS, inLab ? room.lab.colliders : room.colliders, room.bounds,
            );
            me.position.set(next.x, 0, next.z);
            me.yaw = turnTowards(me.yaw, yawOf(direction), dt * 11);
            // Walking into furniture: give up on the goal after a moment rather than moonwalking forever
            if (me.goal && before.distanceTo(me.position) < step * 0.25) {
                me.goal.stuck += dt;
                if (me.goal.stuck > 0.4) {
                    const then = thingById[me.goal.then];
                    if (then && then !== computer && then.kind !== 'seat' && nearestThing() === then) me.arrivedAt = then.id;
                    me.goal = null;
                }
            }
        }

        const inDoorway = Math.abs(me.position.z - PASSAGE_Z) < 0.39;
        if (direction && inDoorway && (inLab ? me.position.x > 4.11 : room.bookshelf.open && me.position.x < -4.11)) {
            inLab = !inLab;
            room.root.visible = !inLab;
            room.lab.root.visible = inLab;
            if (vinylSound.zones.visible) {
                onAudioZones(!inLab);
                vinylSound.showEars(!inLab);
            }
            ambient.intensity = inLab ? 0.76 : 1.5;
            key.intensity = inLab ? 0.78 : 1.7;
            me.position.x = inLab ? 3.56 : -3.56;
            view.target.set(me.position.x, 1.15, me.position.z);
            view.yaw = inLab ? -0.18 : 0.38;
            marker.material.opacity = 0;
            me.goal = null;
            me.arrivedAt = null;
            setMode('explore');
        }

        // Got there: face the thing, then use it
        const arrived = me.arrivedAt && thingById[me.arrivedAt];
        if (arrived) {
            const yaw = arrived === computer ? room.chair.standYaw : arrived.standYaw;
            me.yaw = turnTowards(me.yaw, yaw, dt * 8);
            if (Math.abs(wrapAngle(me.yaw - yaw)) < 0.02) {
                me.arrivedAt = null;
                if (mode === 'approach') {
                    if (canUse(arrived)) arrive(arrived);
                    else setMode('explore');
                }
            }
        }
        if (mode !== 'approach' && me.arrivedAt) me.arrivedAt = null;

        // Keep the chair and its front access point aligned as it swivels.
        let sitting = 0;
        if (me.seat) {
            const { seat } = me.seat;
            me.seat.t = me.seat.rising ? Math.max(0, me.seat.t - dt / SIT_SECONDS) : Math.min(1, me.seat.t + dt / SIT_SECONDS);
            sitting = easeInOutCubic(me.seat.t);
            me.position.lerpVectors(seat.standPoint, seat.seatPoint, easeInOutCubic(Math.min(1, me.seat.t * 1.6)));
            if (me.seat.useComputer && me.seat.t === 1) {
                const deskYaw = Math.PI;
                seat.setYaw(turnTowards(seat.standYaw, deskYaw, dt * 5));
                if (Math.abs(wrapAngle(seat.standYaw - deskYaw)) < 0.02) {
                    seat.setYaw(deskYaw);
                    me.seat.useComputer = false;
                    view.shot = deskShot;
                    setMode('focus');
                }
            } else if (mode === 'sit' && !me.seat.rising && me.seat.t === 1) {
                const spin = Number(Boolean(held.left)) - Number(Boolean(held.right));
                if (spin) {
                    me.seat.previousYaw = undefined;
                    seat.setYaw(wrapAngle(seat.standYaw + spin * dt * 2.8));
                    chairRotated = true;
                }
            }
            me.yaw = seat.standYaw;
            if (me.seat.rising && me.seat.t === 0) {
                if (me.seat.previousYaw !== undefined) seat.setYaw(me.seat.previousYaw);
                me.seat = null;
                releaseKeys();
                setMode('explore');
            }
        }

        const playing = withGuitar() ? moveGuitar(dt) : null;
        player.object.position.copy(me.position);
        player.object.rotation.set(0, me.yaw, 0);
        const pressing = moveBlindPress(dt) ?? moveRecordCue(dt) ?? moveDoorKnock(dt);
        const sleeve = carriedRecord?.sleeve;
        if (sleeve) {
            if (!recordCue) sleeve.position.y = 1.04 - sitting * 0.34;
            sleeve.visible = !playing && !pressing;
        }
        const age = encounter?.hunt ? encounter.age : 0;
        const buckle = THREE.MathUtils.smoothstep(age, 2.41, 2.65) * (1 - THREE.MathUtils.smoothstep(age, 2.77, 3.12));
        const recovery = THREE.MathUtils.smoothstep(age, 4.64, 5.32) * (1 - THREE.MathUtils.smoothstep(age, 5.32, 6.04));
        const onSide = THREE.MathUtils.smoothstep(age, 2.77, 3.12) * (1 - THREE.MathUtils.smoothstep(age, 4.64, 5.32));
        player.update(dt, direction ? me.speed : 0, Math.max(sitting, buckle * 0.8 + onSide * 0.16 + recovery * 0.75), playing, pressing, sleeve?.visible ? sleeve : null);
    }

    function moveDoorKnock(dt) {
        if (!knocking) return null;
        const previous = knocking.age;
        knocking.age += dt;
        for (const rap of DOOR_RAPS) {
            if (previous < rap && knocking.age >= rap) ghostSound.play('knock');
        }
        const reach = easeInOutCubic(THREE.MathUtils.clamp(Math.min(knocking.age, DOOR_KNOCK_SECONDS - knocking.age) / 0.16, 0, 1));
        const recoil = Math.min(...DOOR_RAPS.map((rap) => Math.abs(knocking.age - rap)));
        const weight = reach * (1 - Math.min(1, recoil / 0.061) * 0.28);
        if (knocking.age >= DOOR_KNOCK_SECONDS) {
            knocking = null;
            const event = knockOnDoor();
            if (event === 'knock') setMode('explore');
            else {
                encounter = { hunt: event === 'hunt', age: 0, respawned: false };
                ghostSound.play(event);
                setMode('haunted');
            }
        }
        return { target: room.door.knuckle, weight };
    }

    function updateHaunting(dt) {
        if (!encounter) return;
        const cue = encounter;
        cue.age += dt;
        const { age, hunt } = cue;
        const ramp = (from, to) => easeInOutCubic(THREE.MathUtils.clamp((age - from) / (to - from), 0, 1));
        const darkness = ramp(0.12, 0.53) * (1 - ramp(hunt ? 3.4 : 2.35, hunt ? 3.75 : 3.05));
        const cut = hunt ? ramp(2.76, 3.02) * (1 - ramp(3.55, 4.08)) : 0;
        const snap = hunt ? ramp(2.32, 2.43) : 0;
        if (hunt && snap > 0 && !cue.snapped) {
            cue.snapped = true;
            ghostSound.play('snap');
        }
        if (hunt && age >= 3.15 && !cue.respawned) {
            cue.respawned = true;
            me.position.copy(spawn);
            me.yaw = 0.7;
            view.target.set(spawn.x, 1.15, spawn.z);
            room.door.haunting.unlock();
        }
        if (hunt && age >= 4.04 && age < 5.05) setMode('hauntwake');
        if (mode === 'hauntwake' && age >= 5.05) setMode('haunted');
        if (hunt) {
            const fall = ramp(2.49, 3.00);
            const sitUp = ramp(4.64, 5.32);
            const stand = ramp(5.32, 6.06);
            const side = fall * (1 - sitUp);
            player.object.rotateZ(1.57 * side);
            player.object.rotateX(0.40 * sitUp * (1 - stand));
            player.object.position.x -= side * 0.33;
            player.object.position.z -= fall * (1 - stand) * 0.16;
            if (cue.respawned) {
                player.twistNeck?.(Math.sin(age * 6) * 0.17 * ramp(3.7, 4.35) * (1 - sitUp));
            } else {
                player.twistNeck?.(snap * (1 - fall * 0.75));
                player.braceForImpact?.(ramp(2.09, 2.25) * (1 - ramp(2.45, 2.67)));
            }
            player.settleOnFloor?.(ramp(2.46, 2.76) * (1 - stand));
            cue.wakeBlend = cue.respawned ? 1 - ramp(5.67, 6.22) : 0;
        }
        ambient.intensity = 1.5 - darkness * 1.25;
        key.intensity = 1.7 * (1 - darkness);
        canvas.style.filter = `brightness(${(1 - darkness * 0.49) * (1 - cut)})`;
        const threat = hunt ? ramp(1.62, 2.45) : 0;
        const peek = ramp(0.85, 1.38) * (1 - ramp(hunt ? 1.48 : 1.85, hunt ? 1.92 : 2.37));
        const doorOpening = hunt
            ? ramp(0.68, 1.59) * (1 - ramp(2.98, 3.16))
            : 0.31 * ramp(0.56, 1.02) * (1 - ramp(2.16, 2.68));
        room.door.open(doorOpening);
        const apparition = hunt ? ramp(0.82, 1.2) * (1 - ramp(2.93, 3.17)) : peek;
        room.door.haunting.show(apparition, threat * 1.12, age, peek);
        cue.cameraBlend = cue.respawned ? 0 : ramp(0, 0.65) * (hunt ? 1 : 1 - ramp(2.36, 3.16));
        cue.impact = hunt && !cue.respawned ? ramp(2.05, 2.4) : 0;
        cue.recoil = hunt && !cue.respawned ? ramp(2.32, 2.45) * (1 - ramp(2.59, 2.87)) : 0;
        if (age >= (hunt ? 6.23 : 3.2)) {
            canvas.style.filter = '';
            encounter = null;
            setMode('explore');
        }
    }

    function moveCamera(dt) {
        const smoothing = 1 - Math.exp(-dt * 7);
        view.target.lerp(followTarget.set(me.position.x, 1.15, me.position.z), smoothing);
        const flat = Math.cos(view.pitch) * view.distance;
        followPosition.set(
            view.target.x + Math.sin(view.yaw) * flat,
            view.target.y + Math.sin(view.pitch) * view.distance,
            view.target.z + Math.cos(view.yaw) * flat,
        );

        if (['focus', 'tvfocus', 'guitarfocus', 'turntablefocus'].includes(mode)) view.focus = Math.min(1, view.focus + dt / FOCUS_SECONDS);
        if (['leave', 'tvleave', 'guitarleave', 'turntableleave'].includes(mode)) view.focus = Math.max(0, view.focus - dt / FOCUS_SECONDS);
        if (mode === 'focus' && view.focus >= 1) setMode('desk');
        if (mode === 'leave' && view.focus <= 0) setMode(me.seat ? 'sit' : 'explore');
        if (mode === 'tvfocus' && view.focus >= 1) setMode('play');
        if (mode === 'tvleave' && view.focus <= 0) setMode('explore');
        if (mode === 'turntablefocus' && view.focus >= 1) setMode('turntable');
        if (mode === 'turntableleave' && view.focus <= 0) setMode('explore');
        if (mode === 'guitarfocus' && view.focus >= 1) setMode('guitar');
        if (mode === 'guitarleave' && view.focus <= 0) {
            putBackGuitar();
            setMode('explore');
        }

        const shot = view.shot ?? deskShot;
        const distance = fitDistance(shot.size.width, shot.size.height, camera.fov, camera.aspect) + (shot.size.frontOffset ?? 0);
        shotPosition.copy(shot.centre).addScaledVector(shot.normal, distance);
        const t = easeInOutCubic(view.focus);
        camera.position.lerpVectors(followPosition, shotPosition, t);
        look.lerpVectors(view.target, shot.centre, t);
        if (encounter) {
            camera.position.lerp(room.door.cameraPosition, encounter.cameraBlend);
            look.lerp(room.door.anchor, encounter.cameraBlend);
            if (encounter.impact) {
                camera.position.lerp(shotPosition.set(me.position.x + 0.68, 1.59, me.position.z - 0.94), encounter.impact);
                look.lerp(followTarget.set(me.position.x, 1.57 + encounter.recoil * 0.53, me.position.z + 0.02), encounter.impact);
            }
            if (encounter.wakeBlend) {
                const rise = THREE.MathUtils.smoothstep(encounter.age, 4.64, 6.06);
                camera.position.lerp(shotPosition.set(spawn.x - 1.8, 2.05, spawn.z - 1.6), encounter.wakeBlend);
                look.lerp(followTarget.set(spawn.x - 0.69 * (1 - rise), 0.39 + rise * 0.74, spawn.z + 0.34 * (1 - rise)), encounter.wakeBlend);
            }
        }
        camera.lookAt(look);
        if (encounter?.recoil) camera.rotateZ(-encounter.recoil * 0.19);
        // The renderer only refreshes this when it draws; the prompt and the desk overlay are placed from it
        // before that, so without this they trail the camera by a frame and swim whenever it moves
        camera.updateMatrixWorld();

        // He'd fill the lens as it passes his head (unless the shot is of him)
        player.object.visible = shot.keepPlayer || t < 0.45;
    }

    function updatePrompt() {
        let thing = null;
        let label = null;
        if (mode === 'sit' && me.seat && me.seat.t === 1 && !me.seat.rising && !me.seat.useComputer) {
            thing = me.seat.seat;
            label = 'Stand up';
        } else if ((mode === 'explore' || mode === 'approach') && !me.goal) {
            thing = nearestThing();
            if (thing === room.turntable) {
                label = carriedRecord ? (loadedRecord ? 'Swap records' : 'Put record on turntable') : 'Use turntable';
            } else if (thing === room.crate && carriedRecord) label = 'Return held record';
            else label = thing?.label();
        }
        if (thing) projected.copy(thing.anchor).project(camera);
        // Not over something you can't see: a wall that's dropped, a prop hidden from view, or behind the camera
        const seen = thing && projected.z < 1 && thing.targets.some((target) => isShown(target) && target.layers.test(camera.layers));
        if (seen) {
            const rect = canvas.getBoundingClientRect();
            // Whole pixels, so the label doesn't shimmer as the camera eases
            onPrompt({
                visible: true,
                label,
                x: Math.round((projected.x * 0.5 + 0.5) * rect.width),
                y: Math.round((-projected.y * 0.5 + 0.5) * rect.height),
            });
            promptShown = true;
        } else if (promptShown !== false) {
            onPrompt({ visible: false });
            promptShown = false;
        }
    }

    // The monitor glass in CSS pixels, for laying the real desktop over it
    let lastScreenWidth = 0;
    let lastScreenHeight = 0;
    function reportScreenRect() {
        if (mode !== 'desk') {
            lastScreenWidth = 0;
            lastScreenHeight = 0;
            return;
        }
        // Project with the same size that set the camera aspect, even during a pending resize.
        if (!viewportWidth || !viewportHeight || (viewportWidth === lastScreenWidth && viewportHeight === lastScreenHeight)) return;
        lastScreenWidth = viewportWidth;
        lastScreenHeight = viewportHeight;
        onScreenRect(projectMonitor(room.desk.screen, camera, viewportWidth, viewportHeight));
    }

    // PC speakers follow the desktop track. The wall display also reads the turntable.
    let analysis = null;
    let analysisRequested = false;
    function updateMusicEffects(desktop) {
        const playing = desktop?.music?.playing;
        if (playing && !analysisRequested) {
            analysisRequested = true;
            loadAnalysis().then((loaded) => { analysis = loaded; }).catch(() => { analysisRequested = false; });
        }
        const time = playing ? desktop.getPlaybackTime() : 0;
        const beat = playing && analysis ? pulseAt(analysis, time).beat : 0;
        for (const speaker of room.desk.speakers) speaker.scale.setScalar(1 + beat * 0.08);
        room.updateEqualizer(beat, time, vinylSound.readSpectrum());
    }

    function frame() {
        const now = performance.now();
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        moveMe(dt);
        updateHaunting(dt);
        moveCamera(dt);
        updateWalls(inLab ? room.lab.walls : room.walls, camera.position, dt);
        room.bookshelf.update(dt);
        if (inLab) room.lab.update(dt, now / 1000);
        room.blind.update(dt);
        room.updateClock();
        room.desk.updateRgb(now / 1000);
        game.update(dt, mode === 'play');
        sightLines[0].set(me.position.x, 1.6, me.position.z);
        sightLines[1].set(me.position.x, 0.9, me.position.z);
        if (!inLab) updateOccluders(room.occluders, camera.position, view.focus > 0 && !view.shot?.keepPlayer ? [] : sightLines);
        marker.material.opacity = Math.max(0, marker.material.opacity - dt * 1.2);
        marker.scale.setScalar(1 + (0.9 - marker.material.opacity) * 0.6);
        const desktop = getDesktop();
        screen.update(now, desktop);
        updateMusicEffects(desktop);
        vinylSound.update(inLab, dt);
        room.turntable.update(!recordAudio.paused && !recordAudio.ended, vinylSound.volume, dt);
        room.turntable.updateDisplay(recordStatus.track, recordAudio.currentTime, recordAudio.duration);
        reportScreenRect();
        updatePrompt();
        renderer.render(scene, camera);
    }
    renderer.setAnimationLoop(frame);
    onMode(mode);

    return {
        interact: () => interact(),
        backXbox,
        toggleAudioZones,
        // The guitar's on-screen keys
        pluck,
        setGuitarStyle,
        // A beat of the play-along's backing, or its count-in click
        drum: guitarSound.drum,
        // A picture of the desktop as I left it, for the monitor to keep showing
        setScreenImage: (image) => screen.show(image),
        pickRecord(index) {
            const selected = room.crate.records[index];
            if (mode === 'records' && selected && selected !== loadedRecord) takeRecord(selected);
        },
        leave,
        dispose() {
            renderer.setAnimationLoop(null);
            resizeObserver.disconnect();
            canvas.removeEventListener('pointerdown', onPointerDown);
            canvas.removeEventListener('pointermove', onPointerMove);
            canvas.removeEventListener('pointerup', onPointerUp);
            canvas.removeEventListener('pointercancel', onPointerUp);
            canvas.removeEventListener('wheel', onWheel);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', releaseKeys);
            window.removeEventListener('pagehide', saveChairYaw);
            saveChairYaw();
            player.dispose();
            screen.dispose();
            game.dispose();
            guitarSound.dispose();
            ghostSound.dispose();
            room.door.haunting.dispose();
            room.lab.dispose();
            playback.dispose();
            vinylSound.dispose();
            room.ink.dispose();
            disposeObject(scene);
            gradientMap.dispose();
            renderer.dispose();
        },
    };
}
