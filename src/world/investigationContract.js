import { GHOST_PROFILES } from './GhostTypes';

export { GHOST_PROFILES };

export const CONTRACT_DIFFICULTIES = [
    { id: 'casual', label: 'Casual', setup: 300, signs: 3, drain: 0.72, grace: 3, huntBonus: 0, reward: 1, tonic: 25 },
    { id: 'standard', label: 'Standard', setup: 120, signs: 3, drain: 1, grace: 3, huntBonus: 0, reward: 2, tonic: 35 },
    { id: 'hard', label: 'Hard', setup: 0, signs: 2, drain: 1.5, grace: 2, huntBonus: 10, reward: 3, tonic: 40 },
    { id: 'nightmare', label: 'Nightmare', setup: 0, signs: 1, drain: 1.78, grace: 2, huntBonus: 10, reward: 4, tonic: 40 },
];

export const INVESTIGATION_EVIDENCE = [
    { id: 'surge', label: 'Static spike' },
    { id: 'voice', label: 'Whisper' },
    { id: 'trace', label: 'Ash prints' },
    { id: 'motes', label: 'Lens motes' },
    { id: 'script', label: 'Scrawl' },
    { id: 'cold', label: 'Cold spot' },
];

export const INVESTIGATION_TOOLS = [
    { id: 'meter', label: 'Static meter', description: 'Check for spikes where objects reacted.', evidence: 'surge' },
    { id: 'radio', label: 'Whisper radio', description: 'Call out near the source with room lights off.', evidence: 'voice' },
    { id: 'uv', label: 'UV lamp', description: 'Sweep handles and surfaces after a disturbance.', evidence: 'trace' },
    { id: 'camera', label: 'Lens camera', description: 'Check the room for motes or photograph an apparition.', evidence: 'motes' },
    { id: 'logbook', label: 'Notebook', description: 'Leave it in a room and come back for a reading.', evidence: 'script', placed: true },
    { id: 'thermometer', label: 'Thermal probe', description: 'Compare rooms. The source cools as the contract progresses.', evidence: 'cold' },
    { id: 'snapshot', label: 'Snapshot camera', description: 'Photograph apparitions and disturbances.' },
    { id: 'mic', label: 'Directional microphone', description: 'Listen for disturbances.' },
    { id: 'tripwire', label: 'Motion tripwire', description: 'Register movement near the source.', placed: true },
    { id: 'salt', label: 'Salt line', description: 'Check whether the entity leaves tracks.', placed: true },
    { id: 'candle', label: 'Candle', description: 'Set down a lit candle.', placed: true },
];

const OBJECTIVES = {
    signs: 'Document two different signs',
    photo: 'Photograph an apparition',
    cold: 'Locate the unusually cold room',
    survive: 'Survive a hunt inside the house',
    relic: 'Consult the listening relic',
    bone: 'Recover the bone sample',
};

const clamp = (number, min, max) => Math.max(min, Math.min(max, number));

export function createInvestigationContract({ difficulty = 'standard', rooms, random = Math.random, huntDuration = 25, weatherFactor = 1 }) {
    const rules = CONTRACT_DIFFICULTIES.find((entry) => entry.id === difficulty) ?? CONTRACT_DIFFICULTIES[1];
    const possibleRooms = rooms.filter((room) => room.ghostEligible !== false && !room.safe);
    const select = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
    let ghost = select(GHOST_PROFILES);
    const room = select(possibleRooms.length ? possibleRooms : rooms);
    function rollSigns() {
        const signs = [...ghost.evidence];
        while (rules.signs < signs.length) signs.splice(Math.min(signs.length - 1, Math.floor(random() * signs.length)), 1);
        return signs;
    }
    let signs = rollSigns();
    const objectiveIds = ['signs', 'photo', select(['cold', 'survive', 'relic', 'bone'])];
    const completed = new Set();
    const evidence = new Set();
    const placements = new Map();
    const supplies = { incense: 2, wards: 2, tonic: 1 };
    const found = (id) => {
        evidence.add(id);
        if (evidence.size >= 2) completed.add('signs');
        return INVESTIGATION_EVIDENCE.find((entry) => entry.id === id).label;
    };

    let phase = rules.setup > 0 ? 'setup' : 'investigation';
    let remaining = rules.setup;
    let elapsed = 0;
    let sanity = 100;
    let activity = 7;
    let reading = 'Compare the rooms and follow disturbances. Record your identification before leaving.';
    let guess = null;
    let result = null;
    let lastContext = {};
    let roomNoise = 0;
    let nextActivity = 4.8;
    let cooldown = 10;
    let repelRemaining = 0;
    const wards = new Set();
    let event = null;
    let eventId = 0;
    let huntCount = 0;
    let insideDuringHunt = false;
    let usedRelic = false;
    let checkedMeter = 0;
    let checkedTrace = 0;
    let localInteractions = 0;
    let nextHuntCheck = 3;
    let seenEvent = null;
    let sourceTime = 0;
    let sightTime = 0;
    let snuffs = 0;
    let temperature = 19;
    const photos = [];
    const entityAge = 18 + Math.floor(random() * 82);
    const entityName = select(['Morgan Vale', 'Eleanor Voss', 'Rowan Pike', 'Iris Marsh', 'Edwin Shaw', 'Ada Crowe']);
    const boneRoomId = select(possibleRooms.length ? possibleRooms : rooms).id;

    function huntContext(context = lastContext) {
        return { elapsed, sourceTime, inSource: context.roomId === room.id, powered: context.powered ?? true,
            temperature: context.temperature ?? temperature, visible: Boolean(context.visible),
            candlesNear: placements.get('candle')?.has(room.id) ?? false };
    }

    function resolveResult(survived) {
        const correct = guess === ghost.id;
        const objectiveCount = objectiveIds.filter((id) => completed.has(id)).length;
        const subtotal = (correct ? 125 : 0) + objectiveCount * 30 + evidence.size * 12 + photos.reduce((total, photo) => total + photo.stars * 12, 0);
        result = {
            ghostId: ghost.id, ghostLabel: ghost.label, ghostDescription: ghost.description, ghostRoom: room.label,
            correct, survived, reward: Math.round(subtotal * rules.reward * (survived ? 1 : 0.32)),
            objectiveCount, evidenceCount: evidence.size, entityName, entityAge, photos: photos.slice(),
        };
        phase = 'results';
        remaining = 0;
        return result;
    }

    function beginHunt(cursed = false) {
        if (phase === 'warning' || phase === 'hunt' || phase === 'results') return;
        if (!cursed && wards.delete(room.id)) {
            cooldown = 13;
            reading = 'The ward cracked. It stopped a hunt.';
            return;
        }
        event = null;
        phase = 'warning';
        remaining = cursed ? Math.min(2.4, rules.grace) : rules.grace;
        insideDuringHunt = false;
        activity = 100;
        reading = 'It is coming. Break line of sight and turn off your equipment.';
    }

    function activeEvidence(tool, context) {
        const local = context.roomId === room.id;
        const supported = signs.includes(tool.evidence);
        const timestamp = placements.get(tool.id)?.get(context.roomId);
        if (tool.id === 'thermometer') {
            if (!local) return 'Temperature: 18–20 °C.';
            completed.add('cold');
            const text = 'Temperature: ' + temperature.toFixed(1) + ' °C.';
            return supported && temperature < 0 ? text + ' ' + found('cold') + ' recorded.' : text;
        }
        if (tool.id === 'mic') return local && roomNoise > 0 ? ghost.tell : 'Only background noise.';
        if (tool.id === 'tripwire') return local && localInteractions ? 'Motion recorded near the sensor.' : 'No contacts.';
        if (tool.id === 'salt') return local && ghost.id !== 'drifter' ? 'Something crossed the salt.' : 'The salt is undisturbed.';
        if (tool.id === 'candle') return 'Candle lit.';
        if (tool.id === 'snapshot') return 'Frame an apparition or fresh disturbance.';
        if (!local) return ({ meter: 'Static meter: 1 / 5. Stable.', radio: 'Only static comes back.', uv: 'No fresh traces here.',
            camera: 'No unusual movement on this feed.', logbook: 'Notebook remains blank.' })[tool.id];

        if (tool.id === 'radio' && context.lit) return 'Whisper radio: no reply. Try again with the lights off.';
        if (tool.id === 'radio' && supported) {
            const answer = context.phrase === 'How old are you?' ? String(entityAge)
                : context.phrase === 'Where are you?' ? '… behind you' : '… still here';
            return 'Radio: “' + answer + '.” ' + found('voice') + ' recorded.';
        }
        if (tool.id === 'meter') {
            checkedMeter += 1;
            if (supported && (roomNoise > 0 || checkedMeter >= 2)) return 'Static meter: 5 / 5. ' + found('surge') + ' recorded.';
            if (roomNoise > 0 && ghost.id === 'echo') return 'Static meter: 4 / 5. Unconfirmed spike.';
            return roomNoise > 0 ? 'Static meter: 3 / 5. Recent disturbance.' : 'Static meter: 2 / 5. Wait for another disturbance.';
        }
        if (tool.id === 'uv') {
            checkedTrace += 1;
            if (supported && (roomNoise > 0 || checkedTrace >= 2)) return 'Fresh trace on the frame. ' + found('trace') + ' recorded.';
            return 'Faint reflections. Try again after a disturbance.';
        }
        if (tool.id === 'camera' && supported) return 'Motes drift against the airflow. ' + found('motes') + ' recorded.';
        if (tool.id === 'logbook' && supported && elapsed - timestamp >= 5) return 'The page is marked with an unfamiliar hand. ' + found('script') + ' recorded.';
        return ({ radio: 'Only static comes back. Try another tool.', camera: 'No motes on this feed.', logbook: 'The witness book is still blank.' })[tool.id];
    }

    function useTool(toolId, context = lastContext) {
        if (phase === 'results') return reading;
        const tool = INVESTIGATION_TOOLS.find(({ id }) => id === toolId);
        if (!tool) return reading;
        if (context.safe || !context.roomId) return reading = 'Take the instrument inside the house.';
        if (phase === 'hunt' || phase === 'warning') return reading = 'The signal is breaking up. Put the tools away and hide.';
        if (toolId === 'snapshot' && event && context.eventVisible && !photos.some((photo) => photo.id === event.id)) {
            const apparition = event.kind === 'apparition';
            if (apparition) completed.add('photo');
            const stars = context.photoDistance < 3 ? 3 : context.photoDistance < 6 ? 2 : 1;
            photos.push({ id: event.id, subject: apparition ? 'Apparition' : 'Disturbance', stars });
            return reading = 'Photo added to the journal.';
        }
        if (tool.placed) {
            const locations = placements.get(tool.id) ?? new Map();
            if (context.inspect && !locations.has(context.roomId)) return reading = 'The instrument is inactive.';
            if (!locations.has(context.roomId)) {
                // One copy of each deployable instrument. Moving it resets its observation window.
                locations.clear();
                locations.set(context.roomId, elapsed);
                placements.set(tool.id, locations);
                return reading = tool.label + ' deployed. Give it a few seconds before checking.';
            }
        }
        return reading = activeEvidence(tool, context);
    }

    function snapshot() {
        return {
            phase, sanity, remaining, elapsed, evidence: [...evidence], reading,
            objectives: objectiveIds.map((id) => ({ id, label: OBJECTIVES[id], done: completed.has(id) })),
            guess, result, activity, supplies: { ...supplies }, huntCount, difficulty: rules.id,
            event: event ? { ...event } : null, repelRemaining, relicUsed: usedRelic, photos: photos.slice(), temperature,
            placements: [...placements].flatMap(([id, locations]) => [...locations.keys()].map((roomId) => ({ id, roomId }))),
        };
    }

    function tick(dt, context = {}) {
        if (phase === 'results' || !Number.isFinite(dt) || dt <= 0) return;
        lastContext = context;
        elapsed += dt;
        temperature += ((signs.includes('cold') ? -4 : 6) - temperature) * Math.min(1, dt / 17);
        sourceTime = context.roomId === room.id ? sourceTime + dt : 0;
        sightTime = clamp(sightTime + dt * (context.visible ? 1 : -2), 0, 12);
        cooldown = Math.max(0, cooldown - dt);
        roomNoise = Math.max(0, roomNoise - dt);
        repelRemaining = Math.max(0, repelRemaining - dt);
        if (event) {
            if (event.kind === 'apparition' && context.eventVisible && seenEvent !== event.id) {
                seenEvent = event.id;
                sanity = Math.max(0, sanity - (8 + random() * 7));
            }
            event.remaining -= dt;
            if (event.remaining <= 0) event = null;
        }
        if (!context.safe && context.roomId && !context.lit) {
            sanity = clamp(sanity - rules.drain * weatherFactor * dt * (context.roomId === room.id ? 1 : 0.62), 0, 100);
        }

        if (phase === 'warning' || phase === 'hunt') {
            remaining -= dt;
            if (phase === 'warning' && remaining <= 0) {
                phase = 'hunt';
                remaining += huntDuration + rules.huntBonus;
                huntCount += 1;
            }
            if (phase === 'hunt') {
                insideDuringHunt ||= !context.safe;
                if (context.contact && !context.safe && repelRemaining <= 0) {
                    reading = 'The investigator was lost.';
                    resolveResult(false);
                } else if (remaining <= 0) {
                    if (insideDuringHunt) completed.add('survive');
                    phase = 'investigation';
                    cooldown = 25;
                    remaining = 0;
                    reading = 'The hunt has ended. The exit is clear.';
                }
            }
            activity = phase === 'hunt' || phase === 'warning' ? 100 : 58;
            return;
        }

        if (phase === 'setup') {
            remaining -= dt;
            if (remaining <= 0) {
                phase = 'investigation';
                remaining = 0;
                reading = 'The setup window has ended. Keep an exit route in mind.';
            }
        }

        activity = clamp(activity - dt * 3.5, 3, 100);
        if (elapsed >= nextHuntCheck) {
            nextHuntCheck = elapsed + 3;
            const traits = huntContext(context);
            const threshold = ghost.huntThreshold?.(traits) ?? ghost.threshold;
            if (phase === 'investigation' && !context.safe && cooldown === 0 && repelRemaining === 0
                && sanity <= threshold && (ghost.canHunt?.(traits) ?? true) && random() < 0.20) {
                beginHunt();
                return;
            }
        }
        if (elapsed >= nextActivity) {
            nextActivity = elapsed + (ghost.id === 'sleeper' && elapsed < 300 ? 15 : 2) + random() * 4;
            activity = clamp(29 + (100 - sanity) * 0.45 + random() * 21, 0, 94);
            roomNoise = 9;
            const local = !context.safe && context.roomId === room.id;
            if (local) localInteractions += 1;
            if (ghost.id === 'tallow' && placements.get('candle')?.delete(room.id)) {
                snuffs += 1;
                reading = 'The candle went out.';
                if (snuffs >= 3 && phase === 'investigation' && !context.safe && !repelRemaining) {
                    beginHunt();
                    return;
                }
            }
            const manifestation = local && (localInteractions % 3 === 0 || random() < (phase === 'setup' ? 0.3 : 0.58));
            event = { id: ++eventId, kind: manifestation ? 'apparition' : 'disturbance', trait: ghost.id, roomId: room.id, remaining: manifestation ? 2.8 : 2.2 };
            if (manifestation) {
                if (ghost.id === 'echo') cooldown = Math.max(cooldown, 9);
                reading = ghost.tell + ' Photograph the apparition while it lasts.';
            } else if (local) {
                if (ghost.id === 'rattler') sanity = Math.max(0, sanity - 5);
                reading = ghost.tell;
            }
        }
    }

    return {
        tick,
        useTool,
        recoverTool(id) { placements.delete(id); },
        lensHasMotes(roomId) { return roomId === room.id && signs.includes('motes'); },
        snapshot,
        get ghostRoomId() { return room.id; },
        ghostSpeed(context) { return ghost.speed?.(huntContext(context), 1.7 + sightTime * (1.1 / 12)) ?? (1.7 + sightTime * (1.1 / 12)); },
        get ghostVisibility() { return 0.56; },
        get ghostId() { return ghost.id; },
        get boneRoomId() { return boneRoomId; },
        get temperature() { return temperature; },
        forceHunt() { if (phase === 'setup') phase = 'investigation'; beginHunt(true); },
        setNerve(value) { sanity = clamp(value, 0, 100); },
        cycleType() {
            if (result) return;
            ghost = GHOST_PROFILES[(GHOST_PROFILES.indexOf(ghost) + 1) % GHOST_PROFILES.length];
            signs = rollSigns();
            evidence.clear();
            temperature = 19;
            checkedMeter = 0;
            checkedTrace = 0;
        },
        collectBone() {
            if (result || completed.has('bone')) return;
            completed.add('bone');
            reading = 'Bone sample bagged.';
        },
        get phase() { return phase; },
        setGuess(id) { if (!result && (id === null || GHOST_PROFILES.some((entry) => entry.id === id))) guess = id; },
        finish() {
            if (result) return result;
            if (phase === 'hunt' || phase === 'warning') {
                reading = 'The exit is locked until the hunt ends.';
                return null;
            }
            return resolveResult(true);
        },
        useIncense(context = lastContext) {
            if (result || context.safe || !supplies.incense) return;
            supplies.incense -= 1;
            repelRemaining = phase === 'hunt' || phase === 'warning' ? 6 : 90;
            reading = 'Incense burning. Use the opening to move.';
        },
        placeWard(context = lastContext) {
            if (result || context.safe || !context.roomId || !supplies.wards || wards.has(context.roomId) || phase === 'hunt' || phase === 'warning') return;
            supplies.wards -= 1;
            wards.add(context.roomId);
            reading = 'Ward placed. It can stop one hunt from starting in this room.';
        },
        restoreSanity(context = lastContext) {
            if (result || !context.safe || !supplies.tonic || sanity >= 100) return;
            supplies.tonic -= 1;
            sanity = Math.min(100, sanity + rules.tonic);
            reading = 'Tonic taken. Resolve restored.';
        },
        useRelic(context = lastContext) {
            if (result || context.safe || usedRelic || phase === 'warning' || phase === 'hunt') return;
            usedRelic = true;
            completed.add('relic');
            sanity = Math.max(0, sanity - 26);
            reading = 'The relic whispered: ' + room.label + '.';
            if (sanity <= 42) beginHunt(true);
        },
    };
}
