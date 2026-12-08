import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { beatTime, COUNT_IN, createRun, grade } from './rhythm';
import { RECORDING_LEAD } from './songs';
import { drawFretboard } from './fretboard';

const CHART_SHAPE = PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    bpm: PropTypes.number.isRequired,
    style: PropTypes.string.isRequired,
    level: PropTypes.string.isRequired,
    notes: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.number)).isRequired,
    recording: PropTypes.string.isRequired,
});

const RESULT_TEXT = { perfect: 'Perfect!', good: 'Good', miss: 'Miss', wrong: 'Wrong note' };
const RESULT_COLOUR = { perfect: 'text-[#f2c94c]', good: 'text-[#5fd3c7]', miss: 'text-[#ff5f6d]', wrong: 'text-[#ff5f6d]' };
const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Expert'];

/*
  One play of a chart: notes falling onto the keys row (keysRef), driven by the recording,
  and the score. When it's over, the results, with the best score passed back through onFinish.
*/
export default function Highway({ chart, cover, difficulties, onDifficulty, startButtonRef, requestAutoplay, keysRef, listen, onPluck, onDrum, onFinish, onBack, best = 0 }) {
    const canvasRef = useRef(null);
    const audioRef = useRef(null);
    const autoplay = useRef(false);
    const [run, setRun] = useState(null);
    const [hud, setHud] = useState({ score: 0, streak: 0, multiplier: 1, crowd: 0.6, last: null, beat: -COUNT_IN, progress: 0 });
    const [result, setResult] = useState(null);
    const [status, setStatus] = useState('ready');
    const offset = beatTime(chart, 0) - RECORDING_LEAD;

    async function start() {
        const audio = audioRef.current;
        autoplay.current = requestAutoplay() || (status === 'error' && autoplay.current);
        setStatus('loading');
        setRun(createRun(chart));
        setHud({ score: 0, streak: 0, multiplier: 1, crowd: 0.6, last: null, beat: -COUNT_IN, progress: 0 });
        try {
            if (status === 'error') audio.load();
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
        if (status === 'playing' && !autoplay.current && audio && !audio.paused && !audio.ended && audio.readyState >= 3) {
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
            const chartTime = audio.ended ? Math.max(time, run.end) : time;
            if (autoplay.current) run.autoplayTo(chartTime, onPluck);
            run.update(chartTime);

            const beat = Math.max(-COUNT_IN, Math.floor(time * chart.bpm / 60) - COUNT_IN);
            if (beat < 0 && beat !== lastCount) {
                onDrum(lastCount === null ? 'accent' : 'click');
                lastCount = beat;
            }

            if (canvasRef.current && keysRef.current) drawFretboard(canvasRef.current, keysRef.current, run, time);

            const { score, streak, crowd, last } = run.state;
            const progress = audio.duration > 0 ? Math.min(100, Math.floor(audio.currentTime / audio.duration * 100)) : 0;
            const next = { score, streak, multiplier: run.multiplier(), crowd, last, beat, progress };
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
                    newBest: !autoplay.current && score > best,
                };
                setResult(summary);
                if (!autoplay.current) onFinish(summary);
                return;
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
        // Start one animation loop when this run's recording begins.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status]);

    useEffect(() => {
        if (status === 'playing') return;
        const drawPreview = () => {
            if (canvasRef.current && keysRef.current) drawFretboard(canvasRef.current, keysRef.current, null, 0);
        };
        drawPreview();
        window.addEventListener('resize', drawPreview);
        return () => window.removeEventListener('resize', drawPreview);
    }, [status, keysRef]);

    if (result) {
        return (
            <div className="pointer-events-auto mb-2 w-full max-w-sm border border-amber-200/25 bg-gradient-to-b from-[#29242b] to-[#101116] p-5 text-center font-mono text-sm text-gray-200 shadow-2xl">
                <p className="text-xs uppercase tracking-widest text-gray-400">{chart.name} · {chart.level}</p>
                <p className="my-2 text-6xl text-[#f2c94c]">{grade(result.accuracy)}</p>
                <p className="text-2xl text-white">{result.score.toLocaleString()}</p>
                {result.newBest && <p className="text-[#5fd3c7]">New best!</p>}
                <p className="mt-3 text-xs text-gray-400">
                    {Math.round(result.accuracy * 100)}% · {result.counts.perfect} perfect · {result.counts.good} good · {result.counts.miss} missed
                </p>
                <p className="text-xs text-gray-400">Longest streak {result.bestStreak}</p>
                <p className="text-xs text-gray-400">Wrong presses {result.wrongPresses}</p>
                <button type="button" className="mt-4 border border-amber-100/60 bg-amber-300 px-4 py-1.5 font-bold text-[#1c1510]" onClick={onBack}>
                    Back to songs
                </button>
            </div>
        );
    }

    return (
        <div className="relative h-[clamp(155px,calc(100dvh-11rem),450px)] w-full">
            <audio ref={audioRef} src={chart.recording} preload="auto" onError={() => setStatus('error')} />
            <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
            {status !== 'playing' && (
                <div className="guitar-paper guitar-rim pointer-events-auto fixed top-[54%] left-1/2 z-10 flex max-h-[min(68dvh,38rem)] w-[min(92vw,54rem)] -translate-x-1/2 -translate-y-1/2 items-start gap-4 overflow-y-auto border-t-8 border-t-[#973e2c] p-4 text-[#261a17] sm:gap-8 sm:p-7">
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-3 sm:gap-5">
                        <p className="font-serif text-2xl leading-tight font-black [overflow-wrap:anywhere] sm:text-4xl">{chart.name}</p>
                        {difficulties.length > 1 ? (
                            <fieldset data-guitar-difficulty disabled={status === 'loading'} className="w-full min-w-0" onKeyDown={(event) => {
                                if (event.key.startsWith('Arrow')) event.stopPropagation();
                            }}>
                                <legend className="mb-1.5 font-mono text-xs font-bold uppercase tracking-widest">Difficulty</legend>
                                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                                    {difficulties.map((level) => (
                                        <label key={level} className="relative min-w-0 cursor-pointer">
                                            <input type="radio" name="guitar-difficulty" value={level} checked={chart.level === level} onChange={() => onDifficulty(level)} className="peer sr-only" />
                                            <span className="flex min-h-11 flex-col justify-center gap-1 border border-[#9c735b] bg-[#eedbb7] px-2 py-1.5 text-xs font-bold peer-checked:border-[#542726] peer-checked:bg-[#713a2e] peer-checked:text-[#fff0d1] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#713a2e] sm:text-sm">
                                                {level}
                                                <span aria-hidden="true" className="flex items-end gap-0.5">
                                                    {DIFFICULTIES.map((name, i) => (
                                                        <span key={name} className={`h-1 w-2 bg-current ${i > DIFFICULTIES.indexOf(level) ? 'opacity-20' : ''}`} />
                                                    ))}
                                                </span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        ) : <p className="font-mono text-sm uppercase sm:text-base">{chart.level}</p>}
                        {status === 'error' && <p role="alert">The recording couldn’t play.</p>}
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                ref={startButtonRef}
                                type="button"
                                disabled={status === 'loading'}
                                className="min-h-11 bg-[#562725] px-4 py-2 font-bold text-[#ffe6bb] hover:bg-[#743b30] sm:px-6 sm:text-lg"
                                onClick={start}
                            >
                                {status === 'loading' ? 'Loading…' : status === 'error' ? 'Try again' : 'Start song'}
                            </button>
                            <button type="button" className="text-sm underline" onClick={onBack}>Back to songs</button>
                        </div>
                    </div>
                    {cover && <img alt="" src={cover} className="aspect-square w-[min(25vw,28dvh)] max-w-60 shrink-0 border-2 border-[#795543] object-cover shadow-md" />}
                </div>
            )}
            {status === 'playing' && <PerformanceHud name={chart.name} hud={hud} />}
            <p className="pointer-events-none absolute inset-x-0 top-24 text-center font-mono text-4xl text-white">
                {status === 'playing' && hud.beat < 0 ? -hud.beat : ''}
            </p>
            {hud.last && (
                <p
                    key={`${hud.last.time}-${hud.last.key}`}
                    className={`pointer-events-none absolute inset-x-0 bottom-20 animate-[guitar-judgement_0.5s_ease-out_forwards] text-center font-mono text-lg font-bold drop-shadow-[0_2px_3px_#000] ${RESULT_COLOUR[hud.last.result]}`}
                >
                    {RESULT_TEXT[hud.last.result]}
                </p>
            )}
        </div>
    );
}

function PerformanceHud({ name, hud }) {
    const crowd = Math.round(hud.crowd * 100);
    const crowdColour = crowd >= 65 ? '#9fca83' : crowd >= 35 ? '#e7b477' : '#df775d';
    return (
        <div className="pointer-events-none absolute inset-x-0 -top-14 grid grid-cols-[1fr_auto] gap-x-1.5 font-mono text-[#ebd5ad] lg:contents">
            <div className="guitar-grille guitar-rim flex items-center justify-between gap-2 px-2 lg:absolute lg:top-[36%] lg:right-full lg:mr-5 lg:block lg:w-40 lg:p-3">
                <div>
                    <p className="hidden text-[10px] font-bold uppercase tracking-widest lg:block">Score</p>
                    <p aria-label="Score" className="text-lg leading-tight font-bold tabular-nums text-amber-50 lg:text-3xl">{hud.score.toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-2 lg:mt-2 lg:justify-between">
                    <p className="whitespace-nowrap text-[10px] tabular-nums lg:text-xs">streak {hud.streak}</p>
                    <p aria-label="Multiplier" className="min-w-7 bg-[#ebbb75] px-1 text-center text-sm font-black text-[#211510] lg:text-lg">×{hud.multiplier}</p>
                </div>
            </div>
            <div className="guitar-grille guitar-rim w-[4.5rem] px-2 py-0.5 lg:absolute lg:top-[44%] lg:left-full lg:ml-5 lg:w-40 lg:p-3">
                <p className="text-[10px] font-bold uppercase tracking-widest lg:text-xs">Crowd</p>
                <div role="meter" aria-label="Crowd" aria-valuemin={0} aria-valuemax={100} aria-valuenow={crowd} className="mt-0.5 h-2 overflow-hidden border border-[#765143] bg-[#161015] lg:mt-2 lg:h-3">
                    <div className="h-full transition-[width] duration-150 motion-reduce:transition-none" style={{ width: `${crowd}%`, backgroundColor: crowdColour }} />
                </div>
            </div>
            <div className="col-span-2 mt-1 border-b border-[#9b6b48] bg-[#231a1c]/95 lg:absolute lg:inset-x-0 lg:-top-8 lg:mt-0">
                <p className="truncate px-1 text-center text-[11px] leading-5 font-semibold">{name}</p>
                <div className="h-0.5 overflow-hidden bg-white/15">
                    <div className="h-full bg-[#ebbb75]" style={{ width: `${hud.progress}%` }} />
                </div>
            </div>
        </div>
    );
}

PerformanceHud.propTypes = {
    name: PropTypes.string.isRequired,
    hud: PropTypes.shape({
        score: PropTypes.number.isRequired,
        streak: PropTypes.number.isRequired,
        multiplier: PropTypes.number.isRequired,
        crowd: PropTypes.number.isRequired,
        progress: PropTypes.number.isRequired,
    }).isRequired,
};

Highway.propTypes = {
    chart: CHART_SHAPE.isRequired,
    cover: PropTypes.string,
    difficulties: PropTypes.arrayOf(PropTypes.string).isRequired,
    onDifficulty: PropTypes.func.isRequired,
    startButtonRef: PropTypes.shape({ current: PropTypes.instanceOf(globalThis.HTMLElement ?? Object) }).isRequired,
    requestAutoplay: PropTypes.func.isRequired,
    keysRef: PropTypes.shape({ current: PropTypes.instanceOf(globalThis.HTMLElement ?? Object) }).isRequired,
    listen: PropTypes.func.isRequired,
    onPluck: PropTypes.func.isRequired,
    onDrum: PropTypes.func.isRequired,
    onFinish: PropTypes.func.isRequired,
    onBack: PropTypes.func.isRequired,
    best: PropTypes.number,
};
