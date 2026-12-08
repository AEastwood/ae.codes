/*
  Play-along on the guitar: notes come down nine lanes, one over each key, and you press the key as each
  note reaches the line. Pure timing and scoring, so it can be tested; GuitarPanel draws it.

  A chart is { id, name, bpm, style, notes: [[beat, key], ...] } with beats counted from 0. Charts can be
  written as text, a bar (four beats) to a line:

      name Warm Up
      bpm 90
      style chords
      3 - 3 -  4 - 4 -
      1 1 2 2 x2

  The slots on a line split the bar evenly (4 = quarter notes, 8 = eighths, 16 = sixteenths), a digit is
  the key to press and - is a rest. "x2" at the end plays the line twice; | also ends a bar.
*/
export const LEAD = 2.0;            // seconds a note takes to fall to the line
export const COUNT_IN = 4;          // beats before the first bar
export const WINDOWS = { perfect: 0.06, good: 0.13 };
const POINTS = { perfect: 100, good: 50 };
const BEATS_PER_BAR = 4;

export function parseChart(text, defaults = {}) {
    const chart = { name: 'Untitled', bpm: 100, style: 'notes', notes: [], ...defaults };
    let beat = 0;
    for (const raw of text.split('\n')) {
        const line = raw.replace(/#.*/, '').trim();
        if (!line) continue;
        const setting = /^(name|bpm|style)\s+(.+)$/.exec(line);
        if (setting) {
            chart[setting[1]] = setting[1] === 'bpm' ? Number(setting[2]) : setting[2].trim();
            continue;
        }
        const repeat = /\s+x(\d+)$/.exec(line);
        const body = repeat ? line.slice(0, repeat.index) : line;
        for (let time = 0; time < (repeat ? Number(repeat[1]) : 1); time += 1) {
            for (const bar of body.split('|').map((part) => part.trim()).filter(Boolean)) {
                const slots = bar.split(/\s+/);
                slots.forEach((slot, i) => {
                    if (/^[1-9]$/.test(slot)) chart.notes.push([beat + (i * BEATS_PER_BAR) / slots.length, Number(slot)]);
                    else if (slot !== '-') throw new Error(`Not a key or a rest: "${slot}"`);
                });
                beat += BEATS_PER_BAR;
            }
        }
    }
    if (!(chart.bpm > 0)) throw new Error('A chart needs a bpm above 0');
    return chart;
}

// Seconds from the start of a run (count-in included) to a beat
export const beatTime = (chart, beat) => ((beat + COUNT_IN) * 60) / chart.bpm;

export function chartLength(chart) {
    const last = chart.notes.reduce((end, [beat]) => Math.max(end, beat), 0);
    return beatTime(chart, Math.ceil((last + 1) / BEATS_PER_BAR) * BEATS_PER_BAR);
}

/*
  One go at a chart. Times are the run's own seconds (0 = start of the count-in); the panel feeds them in.
*/
export function createRun(chart) {
    const notes = chart.notes
        .map(([beat, key]) => ({ beat, key, time: beatTime(chart, beat), result: null, pressed: null }))
        .sort((a, b) => a.time - b.time);
    const groups = new Map();
    for (const note of notes) {
        if (!groups.has(note.time)) groups.set(note.time, []);
        groups.get(note.time).push(note);
    }
    const orderedGroups = [...groups.values()];
    let nextGroup = 0;
    const state = {
        notes,
        score: 0,
        streak: 0,
        bestStreak: 0,
        wrongPresses: 0,
        crowd: 0.6,
        counts: { perfect: 0, good: 0, miss: 0 },
        last: null,          // { result, key, time } of the latest hit or miss, for the panel to show
        finished: false,
    };
    const end = chartLength(chart);

    const multiplier = () => Math.min(4, 1 + Math.floor(state.streak / 10));

    function settle(group, missed, key, time) {
        const result = missed ? 'miss' : group.some((note) => note.pressed === 'good') ? 'good' : 'perfect';
        for (const note of group) {
            note.result = missed ? 'miss' : note.pressed;
            state.counts[note.result] += 1;
        }
        if (missed) {
            state.streak = 0;
            state.crowd = Math.max(0, state.crowd - 0.12);
        } else {
            state.streak += 1;
            state.crowd = Math.min(1, state.crowd + 0.035);
            state.bestStreak = Math.max(state.bestStreak, state.streak);
            state.score += group.reduce((points, note) => points + POINTS[note.result], 0) * multiplier();
        }
        state.last = { result, key, time };
    }

    function advance(time) {
        while (nextGroup < orderedGroups.length) {
            const group = orderedGroups[nextGroup];
            if (time - group[0].time <= WINDOWS.good) break;
            if (!group[0].result) settle(group, true, group[0].key, time);
            nextGroup += 1;
        }
        if (time >= end) state.finished = true;
        return state;
    }

    return {
        state,
        multiplier,
        // A key pressed at `time`: the closest waiting note in its lane, if it's close enough
        press(key, time) {
            advance(time);
            if (state.finished) return null;
            let best = null;
            for (const note of notes) {
                if (note.result || note.pressed || note.key !== key) continue;
                const off = Math.abs(note.time - time);
                if (off <= WINDOWS.good && (!best || off < Math.abs(best.time - time))) best = note;
            }
            if (!best) {
                if (time >= beatTime(chart, 0) - WINDOWS.good) {
                    state.streak = 0;
                    state.wrongPresses += 1;
                    state.crowd = Math.max(0, state.crowd - 0.1);
                    state.last = { result: 'wrong', key, time };
                }
                return null;
            }
            best.pressed = Math.abs(best.time - time) <= WINDOWS.perfect ? 'perfect' : 'good';
            const group = groups.get(best.time);
            if (group.some((note) => !note.pressed)) return null;
            settle(group, false, key, time);
            return state.last.result;
        },
        // Moves the run on to `time`: notes gone past the line unplayed are missed
        update: advance,
        autoplayTo(time, pluck) {
            while (nextGroup < orderedGroups.length) {
                const group = orderedGroups[nextGroup];
                const { time: due, key } = group[0];
                if (due > time) break;
                if (!group[0].result) {
                    for (const note of group) {
                        note.pressed = 'perfect';
                        if (time - due <= WINDOWS.good) pluck(note.key);
                    }
                    settle(group, false, key, due);
                }
                nextGroup += 1;
            }
        },
        end,
        // Share of the notes played, 0..1
        accuracy: () => (notes.length ? (state.counts.perfect + state.counts.good) / notes.length : 0),
    };
}

// How a run went, as a letter
export function grade(accuracy) {
    if (accuracy >= 0.97) return 'S';
    if (accuracy >= 0.9) return 'A';
    if (accuracy >= 0.75) return 'B';
    if (accuracy >= 0.5) return 'C';
    return 'D';
}
