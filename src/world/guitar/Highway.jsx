import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { COUNT_IN, createRun, grade, LEAD } from './rhythm';

export const HIGHWAY_HEIGHT = 300;
const LANE_COLOURS = ['#ff5f6d', '#ff9f43', '#f2c94c', '#7bd389', '#5fd3c7', '#4aa8ff', '#8f7bff', '#d07bff', '#ff6fae'];
const CHART_SHAPE = PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    bpm: PropTypes.number.isRequired,
    style: PropTypes.string.isRequired,
    notes: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.number)).isRequired,
});

// The keys row's lanes, as centre and width in its own pixels
function lanesOf(keys) {
    return [...keys.children].map((key) => ({ x: key.offsetLeft + key.offsetWidth / 2, width: key.offsetWidth }));
}

function draw(canvas, keys, run, time) {
    const width = keys.offsetWidth;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(HIGHWAY_HEIGHT * ratio);
        canvas.style.width = `${width}px`;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, HIGHWAY_HEIGHT);
    const lanes = lanesOf(keys);
    const line = HIGHWAY_HEIGHT - 14;

    // Lanes fading in from the top
    const fade = ctx.createLinearGradient(0, 0, 0, HIGHWAY_HEIGHT);
    fade.addColorStop(0, 'rgba(13,15,26,0)');
    fade.addColorStop(0.25, 'rgba(13,15,26,0.55)');
    fade.addColorStop(1, 'rgba(13,15,26,0.8)');
    lanes.forEach((lane, i) => {
        ctx.fillStyle = fade;
        ctx.fillRect(lane.x - lane.width / 2, 0, lane.width, HIGHWAY_HEIGHT);
        ctx.fillStyle = `${LANE_COLOURS[i]}22`;
        ctx.fillRect(lane.x - 1, 0, 2, line);
    });
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(0, line - 1, width, 2);

    for (const note of run.state.notes) {
        const ahead = note.time - time;
        if (ahead > LEAD) break;
        const lane = lanes[note.key - 1];
        if (!lane) continue;
        const y = line - (ahead / LEAD) * line;
        if (note.result && note.result !== 'miss') {
            // A hit bursts on the line and fades
            const age = -ahead;
            if (age > 0.25) continue;
            ctx.globalAlpha = 1 - age / 0.25;
            ctx.strokeStyle = LANE_COLOURS[note.key - 1];
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(lane.x, line, 14 + age * 80, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
            continue;
        }
        if (y > HIGHWAY_HEIGHT + 20) continue;
        ctx.globalAlpha = note.result === 'miss' ? 0.3 : 1;
        ctx.fillStyle = LANE_COLOURS[note.key - 1];
        const w = lane.width - 8;
        ctx.beginPath();
        ctx.roundRect(lane.x - w / 2, y - 9, w, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#0d0f1a';
        ctx.font = 'bold 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(note.key), lane.x, y + 0.5);
        ctx.globalAlpha = 1;
    }
}

const RESULT_TEXT = { perfect: 'Perfect!', good: 'Good', miss: 'Miss' };
const RESULT_COLOUR = { perfect: 'text-[#f2c94c]', good: 'text-[#5fd3c7]', miss: 'text-[#ff5f6d]' };

/*
  One play of a chart: notes falling onto the keys row (keysRef), a backing beat from the engine's kit,
  and the score. When it's over, the results, with the best score passed back through onFinish.
*/
export default function Highway({ chart, keysRef, listen, onDrum, onFinish, onBack, best = 0 }) {
    const canvasRef = useRef(null);
    const [run] = useState(() => createRun(chart));
    const [hud, setHud] = useState({ score: 0, streak: 0, multiplier: 1, last: null, beat: -COUNT_IN });
    const [result, setResult] = useState(null);

    // Presses come from the engine, on the same clock (performance.now, in seconds)
    const startRef = useRef(null);
    useEffect(() => listen((key, time) => {
        if (startRef.current != null) run.press(key, time - startRef.current);
    }), [listen, run]);

    useEffect(() => {
        startRef.current = performance.now() / 1000 + 0.4;
        const eighth = 30 / chart.bpm;
        let lastEighth = -Infinity;
        let frame = 0;
        let shown = null;
        let done = false;
        const tick = () => {
            frame = requestAnimationFrame(tick);
            const time = performance.now() / 1000 - startRef.current;
            run.update(time);

            // Backing: clicks to count in, then a straight rock beat until the end
            const now = Math.floor(time / eighth);
            if (now > lastEighth && time >= 0) {
                lastEighth = now;
                const beat = now / 2 - COUNT_IN;
                if (beat < 0) {
                    if (now % 2 === 0) onDrum(beat === -COUNT_IN ? 'accent' : 'click');
                } else if (time < run.end) {
                    const inBar = now % 8;
                    onDrum('hat');
                    if (inBar === 0 || inBar === 4 || inBar === 5) onDrum('kick');
                    if (inBar === 2 || inBar === 6) onDrum('snare');
                }
            }

            if (canvasRef.current && keysRef.current) draw(canvasRef.current, keysRef.current, run, time);

            const { score, streak, last } = run.state;
            const next = { score, streak, multiplier: run.multiplier(), last, beat: Math.max(-COUNT_IN, Math.floor(time / (eighth * 2)) - COUNT_IN) };
            if (!shown || Object.keys(next).some((key) => next[key] !== shown[key])) {
                shown = next;
                setHud(next);
            }
            if (run.state.finished && time > run.end + 0.6 && !done) {
                done = true;
                const summary = {
                    score,
                    accuracy: run.accuracy(),
                    counts: { ...run.state.counts },
                    bestStreak: run.state.bestStreak,
                    newBest: score > best,
                };
                setResult(summary);
                onFinish(summary);
            }
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
        // One run per mount
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (result) {
        return (
            <div className="pointer-events-auto mb-2 w-72 rounded-2xl border border-white/10 bg-[#0d0f1a]/90 p-5 text-center font-mono text-sm text-gray-200 shadow-lg">
                <p className="text-xs uppercase tracking-widest text-gray-400">{chart.name}</p>
                <p className="my-2 text-6xl text-[#f2c94c]">{grade(result.accuracy)}</p>
                <p className="text-2xl text-white">{result.score.toLocaleString()}</p>
                {result.newBest && <p className="text-[#5fd3c7]">New best!</p>}
                <p className="mt-3 text-xs text-gray-400">
                    {Math.round(result.accuracy * 100)}% · {result.counts.perfect} perfect · {result.counts.good} good · {result.counts.miss} missed
                </p>
                <p className="text-xs text-gray-400">Longest streak {result.bestStreak}</p>
                <button type="button" className="mt-4 rounded-full bg-[#5fd3c7] px-4 py-1.5 text-[#0d0f1a]" onClick={onBack}>
                    Back to songs
                </button>
            </div>
        );
    }

    return (
        <div className="relative" style={{ height: HIGHWAY_HEIGHT }}>
            <canvas ref={canvasRef} className="block" style={{ height: HIGHWAY_HEIGHT }} aria-hidden="true" />
            <div className="pointer-events-none absolute -left-40 top-6 w-36 text-right font-mono text-gray-200">
                <p className="text-2xl text-white">{hud.score.toLocaleString()}</p>
                <p className="text-xs text-gray-400">streak {hud.streak}</p>
                {hud.multiplier > 1 && <p className="text-lg text-[#f2c94c]">×{hud.multiplier}</p>}
            </div>
            <p className="pointer-events-none absolute inset-x-0 top-24 text-center font-mono text-4xl text-white">
                {hud.beat < 0 ? -hud.beat : ''}
            </p>
            {hud.last && (
                <p
                    key={`${hud.last.time}-${hud.last.key}`}
                    className={`pointer-events-none absolute inset-x-0 bottom-10 animate-[guitar-judgement_0.5s_ease-out_forwards] text-center font-mono text-lg ${RESULT_COLOUR[hud.last.result]}`}
                >
                    {RESULT_TEXT[hud.last.result]}
                </p>
            )}
        </div>
    );
}

Highway.propTypes = {
    chart: CHART_SHAPE.isRequired,
    keysRef: PropTypes.shape({ current: PropTypes.instanceOf(globalThis.HTMLElement ?? Object) }).isRequired,
    listen: PropTypes.func.isRequired,
    onDrum: PropTypes.func.isRequired,
    onFinish: PropTypes.func.isRequired,
    onBack: PropTypes.func.isRequired,
    best: PropTypes.number,
};
