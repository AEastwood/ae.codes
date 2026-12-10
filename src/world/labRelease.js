export function createLabRelease() {
    const voltageOrder = [2, 3, 1];
    let voltage = 0;
    let frequency = 0;
    let alignment = 0;
    let released = false;
    let transit = false;
    const discoveries = new Set();
    return {
        routePower(value) {
            if (voltage === voltageOrder.length) return 'Coolant loop is already stable.';
            if (value !== voltageOrder[voltage]) {
                voltage = value === voltageOrder[0] ? 1 : 0;
                return 'Coolant routing reset. Check the sequence on the manifold.';
            }
            voltage += 1;
            return voltage === voltageOrder.length ? 'Coolant loop stable. Cryo release pressure normal.' : `Coolant relay engaged · ${voltage}/3.`;
        },
        tune() {
            frequency = (frequency + 1) % 5;
            return frequency === 3 ? 'Receiver locked on the specimen’s matching carrier.' : `Receiver at band ${frequency + 1}/5. Match band 4.`;
        },
        align() {
            alignment = (alignment + 1) % 4;
            return alignment === 2 ? 'Orbital rings aligned. Receiving gate is ready.' : `Orbital ring at detent ${alignment + 1}/4. Match detent 3.`;
        },
        release({ power, archive }) {
            if (released) return 'Specimen 07 is free. Follow the lights to the transit vault.';
            if (!power) return 'Restore main reactor power.';
            if (!archive) return 'Read the archive log to authorise the release.';
            if (voltage !== voltageOrder.length) return 'Stabilise the coolant loop in Engineering.';
            if (frequency !== 3) return 'Lock band 4 in Signal Control.';
            if (alignment !== 2) return 'Align the orbital rings in the Observatory.';
            released = true;
            return 'Cryostasis disengaged. Specimen 07 is waking up.';
        },
        arrive() { transit = true; },
        discover(id) { discoveries.add(id); },
        status() {
            return { coolant: voltage === 3, receiver: frequency === 3, alignment: alignment === 2,
                released, transit, discoveries: discoveries.size };
        },
        get frequency() { return frequency; },
        get alignment() { return alignment; },
    };
}
