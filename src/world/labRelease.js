export function createLabRelease() {
    const voltageOrder = [2, 3, 1, 3, 2];
    let voltage = 0;
    let frequency = 0;
    let phase = 0;
    let alignment = 0;
    let inclination = 0;
    let released = false;
    let transit = false;
    const discoveries = new Set();
    return {
        routePower(value) {
            if (voltage === voltageOrder.length) return 'Coolant loop is already stable.';
            if (value !== voltageOrder[voltage]) {
                voltage = value === voltageOrder[0] ? 1 : 0;
                return 'Coolant routing reset. Check the Engineering service notes.';
            }
            voltage += 1;
            return voltage === voltageOrder.length ? 'Coolant loop stable. Cryo release pressure normal.' : `Coolant relay engaged · ${voltage}/${voltageOrder.length}.`;
        },
        tune() {
            frequency = (frequency + 1) % 5;
            return `Receiver now at band ${frequency + 1}/5, phase ${phase + 1}/4.`;
        },
        shiftPhase() {
            phase = (phase + 1) % 4;
            return `Receiver now at band ${frequency + 1}/5, phase ${phase + 1}/4.`;
        },
        align() {
            alignment = (alignment + 1) % 4;
            return `Orbital detents · outer ${alignment + 1}/4 · inner ${inclination + 1}/4.`;
        },
        tilt() {
            inclination = (inclination + 1) % 4;
            return `Orbital detents · outer ${alignment + 1}/4 · inner ${inclination + 1}/4.`;
        },
        release({ power, archive }) {
            if (released) return 'Specimen 07 is free. Follow the lights to the transit vault.';
            if (!power) return 'Restore main reactor power.';
            if (!archive) return 'Read the archive log to authorise the release.';
            if (voltage !== voltageOrder.length) return 'Stabilise the coolant loop in Engineering.';
            if (frequency !== 3 || phase !== 1) return 'Receiver lock failed. Check the band and phase against the Engineering receiver log.';
            if (alignment !== 2 || inclination !== 3) return 'Gate lock failed. Check both orbital detents against the Signal Control telemetry.';
            released = true;
            return 'Cryostasis disengaged. Specimen 07 is waking up.';
        },
        arrive() { transit = true; },
        discover(id) { discoveries.add(id); },
        status() {
            return { coolant: voltage === voltageOrder.length, receiver: frequency === 3 && phase === 1,
                alignment: alignment === 2 && inclination === 3,
                released, transit, discoveries: discoveries.size };
        },
        get frequency() { return frequency; },
        get alignment() { return alignment; },
        get inclination() { return inclination; },
    };
}
