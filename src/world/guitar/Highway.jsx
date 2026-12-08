import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { beatTime, COUNT_IN, createRun, grade, LEAD } from './rhythm';
import { FRET_COLOURS as LANE_COLOURS, RECORDING_LEAD } from './songs';

export const HIGHWAY_HEIGHT = 300;
const CHART_SHAPE = PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    bpm: PropTypes.number.isRequired,
    style: PropTypes.string.isRequired,
    notes: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.number)).isRequired,
    recording: PropTypes.string.isRequired,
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
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, HIGHWAY_HEIGHT);
    const lanes = lanesOf(keys);
    const line = HIGHWAY_HEIGHT - 14;
    const scaleAt = (y) => 0.45 + 0.55 * Math.min(1, y / line);
    const project = (x, y) => width / 2 + (x - width / 2) * scaleAt(y);
    const yAt = (ahead) => line * (1 - ahead / LEAD) ** 2;

    // Lanes fading in from the top
    const fade = ctx.createLinearGradient(0, 0, 0, HIGHWAY_HEIGHT);
    fade.addColorStop(0, 'rgba(13,15,26,0.3)');
    fade.addColorStop(0.25, 'rgba(13,15,26,0.55)');
    fade.addColorStop(1, 'rgba(13,15,26,0.8)');
    lanes.forEach((lane, i) => {
        const left = lane.x - lane.width / 2;
        const right = lane.x + lane.width / 2;
        ctx.beginPath();
        ctx.moveTo(project(left, 0), 0);
        ctx.lineTo(project(right, 0), 0);
        ctx.lineTo(right, line);
        ctx.lineTo(left, line);
        ctx.closePath();
        ctx.fillStyle = fade;
        ctx.fill();
        ctx.strokeStyle = `${LANE_COLOURS[i]}55`;
        ctx.lineWidth = 1;
        ctx.stroke();
    });

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(0, line - 1, width, 2);

    for (const note of run.state.notes) {
        const ahead = note.time - time;
        if (ahead > LEAD) break;
        const lane = lanes[note.key - 1];
        if (!lane) continue;
        const y = yAt(ahead);
        if (note.result && note.result !== 'miss') {
            // A hit bursts on the line and fades
            const age = Math.max(0, -ahead);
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
        const x = project(lane.x, y);
        const scale = scaleAt(y);
        const w = Math.max(2, (lane.width - 8) * scale);
        ctx.beginPath();
        ctx.roundRect(x - w / 2, y - 9 * scale, w, 18 * scale, 5);
        ctx.fill();
        ctx.fillStyle = '#0d0f1a';
        ctx.font = `bold ${12 * scale}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(note.key), x, y + 0.5);
        ctx.globalAlpha = 1;
    }
}

const RESULT_TEXT = { perfect: 'Perfect!', good: 'Good', miss: 'Miss', wrong: 'Wrong note' };
const RESULT_COLOUR = { perfect: 'text-[#f2c94c]', good: 'text-[#5fd3c7]', miss: 'text-[#ff5f6d]', wrong: 'text-[#ff5f6d]' };

/*
  One play of a chart: notes falling onto the keys row (keysRef), driven by the recording,
  and the score. When it's over, the results, with the best score passed back through onFinish.
*/
export default function Highway({ chart, keysRef, listen, onDrum, onFinish, onBack, best = 0 }) {
    const canvasRef = useRef(null);
    const audioRef = useRef(null);
    const [run, setRun] = useState(() => createRun(chart));
    const [hud, setHud] = useState({ score: 0, streak: 0, multiplier: 1, last: null, beat: -COUNT_IN });
    const [result, setResult] = useState(null);
    const [status, setStatus] = useState('ready');
    const offset = beatTime(chart, 0) - RECORDING_LEAD;

    async function start() {
        const audio = audioRef.current;
        setStatus('loading');
        try {
            if (status === 'error') {
                setRun(createRun(chart));
                setHud({ score: 0, streak: 0, multiplier: 1, last: null, beat: -COUNT_IN });
                audio.load();
            }
            await audio.play();
            if (audioRef.current === audio) setStatus('playing');
        } catch {
            if (audioRef.current === audio) setStatus('error');
        }
    }

    useEffect(() => {
        const audio = audioRef.current;
        return () => {
            if (!audio.paused) audio.pause();
        };
    }, []);

    useEffect(() => listen((key) => {
        const audio = audioRef.current;
        if (status === 'playing' && audio && !audio.paused && !audio.ended && audio.readyState >= 3) {
            run.press(key, audio.currentTime + offset);
        }
    }), [listen, offset, run, status]);

    useEffect(() => {
        if (status !== 'playing') return;
        const audio = audioRef.current;
        let lastCount = null;
        let frame = 0;
        let shown = null;
        const tick = () => {
            const time = audio.currentTime + offset;
            run.update(audio.ended ? Math.max(time, run.end) : time);

            const beat = Math.max(-COUNT_IN, Math.floor(time * chart.bpm / 60) - COUNT_IN);
            if (beat < 0 && beat !== lastCount) {
                onDrum(lastCount === null ? 'accent' : 'click');
                lastCount = beat;
            }

            if (canvasRef.current && keysRef.current) draw(canvasRef.current, keysRef.current, run, time);

            const { score, streak, last } = run.state;
            const next = { score, streak, multiplier: run.multiplier(), last, beat };
            if (!shown || Object.keys(next).some((key) => next[key] !== shown[key])) {
                shown = next;
                setHud(next);
            }
            if (audio.ended) {
                const summary = {
                    score,
                    accuracy: run.accuracy(),
                    counts: { ...run.state.counts },
                    wrongPresses: run.state.wrongPresses,
                    bestStreak: run.state.bestStreak,
                    newBest: score > best,
                };
                setResult(summary);
                onFinish(summary);
                return;
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
        // Start one animation loop when this run's recording begins.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status]);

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
                <p className="text-xs text-gray-400">Wrong presses {result.wrongPresses}</p>
                <button type="button" className="mt-4 rounded-full bg-[#5fd3c7] px-4 py-1.5 text-[#0d0f1a]" onClick={onBack}>
                    Back to songs
                </button>
            </div>
        );
    }

    return (
        <div className="relative" style={{ height: HIGHWAY_HEIGHT }}>
            <audio ref={audioRef} src={chart.recording} preload="auto" onError={() => setStatus('error')} />
            <canvas ref={canvasRef} className="block" style={{ height: HIGHWAY_HEIGHT }} aria-hidden="true" />
            {status !== 'playing' && (
                <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-[#0d0f1a]/90 px-4 text-center text-white">
                    <p>{chart.name}</p>
                    {status === 'error' && <p role="alert">The recording couldn’t play.</p>}
                    <button
                        type="button"
                        disabled={status === 'loading'}
                        className="rounded-full bg-[#5fd3c7] px-4 py-1.5 text-[#0d0f1a]"
                        onClick={start}
                    >
                        {status === 'loading' ? 'Loading…' : status === 'error' ? 'Try again' : 'Start song'}
                    </button>
                    <button type="button" className="text-sm text-gray-300 underline" onClick={onBack}>Back to songs</button>
                </div>
            )}
            <div className="pointer-events-none absolute -top-9 left-0 right-0 flex items-center justify-between gap-2 font-mono text-gray-200 sm:-left-40 sm:right-auto sm:top-6 sm:block sm:w-36 sm:text-right">
                <p className="text-2xl text-white">{hud.score.toLocaleString()}</p>
                <p className="text-xs text-gray-400">streak {hud.streak}</p>
                {hud.multiplier > 1 && <p className="text-lg text-[#f2c94c]">×{hud.multiplier}</p>}
            </div>
            <p className="pointer-events-none absolute inset-x-0 top-24 text-center font-mono text-4xl text-white">
                {status === 'playing' && hud.beat < 0 ? -hud.beat : ''}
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
