import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { CHAIR_CUPS, CIRCUITS, RACE_LAPS } from './chairCircuits';
import { CASTER_SETS, CHAIR_BUILDS, CHAIR_CLASSES, SKIDLINE_GRID, cupPoints } from './skidlineRules';

const formatTime = (time) => {
    const hundredths = Math.floor(time * 100);
    const seconds = String(Math.floor(hundredths / 100) % 60).padStart(2, '0');
    return `${Math.floor(hundredths / 6000)}:${seconds}.${String(hundredths % 100).padStart(2, '0')}`;
};
const button = 'rounded-lg border border-white/30 bg-[#181a30]/95 px-4 py-2 text-sm text-white hover:bg-[#323756] focus-visible:outline-2 focus-visible:outline-[#73f3df]';

function Minimap({ route, markers }) {
    const canvas = useRef(null);
    useEffect(() => {
        const ctx = canvas.current.getContext('2d');
        if (!ctx || !route.length) return;
        const minX = Math.min(...route.map(([x]) => x)), maxX = Math.max(...route.map(([x]) => x));
        const minZ = Math.min(...route.map(([, z]) => z)), maxZ = Math.max(...route.map(([, z]) => z));
        const scale = 94 / Math.max(maxX - minX, maxZ - minZ);
        const point = (x, z) => [56 + (x - (minX + maxX) / 2) * scale, 56 + (z - (minZ + maxZ) / 2) * scale];
        ctx.clearRect(0, 0, 112, 112);
        ctx.beginPath();
        route.forEach(([x, z], i) => { if (i === 0) ctx.moveTo(...point(x, z)); else ctx.lineTo(...point(x, z)); });
        ctx.closePath();
        ctx.strokeStyle = '#8492aa';
        ctx.lineWidth = 3;
        ctx.stroke();
        for (const [index, [x, z, color]] of markers.entries()) {
            ctx.beginPath();
            ctx.arc(...point(x, z), index ? 2.5 : 4, 0, 2 * Math.PI);
            ctx.fillStyle = color;
            ctx.fill();
        }
    }, [route, markers]);
    return <canvas ref={canvas} width="112" height="112" aria-label="Course minimap" className="absolute bottom-5 right-5 w-24 rounded-lg border border-white/25 bg-[#101326]/90 sm:w-28" />;
}
Minimap.propTypes = { route: PropTypes.array.isRequired, markers: PropTypes.array.isRequired };

export default function ChairRacePanel({ race, touch, startRace, chooseCircuit, leave, input, setVolume }) {
    const [circuit, setCircuit] = useState(0);
    const [mode, setMode] = useState('race');
    const [league, setLeague] = useState('standard');
    const [chair, setChair] = useState('task');
    const [driver, setDriver] = useState(0);
    const [casters, setCasters] = useState('stock');
    const [seed, setSeed] = useState('');
    const [cup, setCup] = useState(null);
    const [round, setRound] = useState(0);
    const [points, setPoints] = useState({});
    const [volume, updateVolume] = useState(0.5);

    function start(index) {
        setCircuit(index);
        startRace(index, { mode, league, chair, casters, seed, driver });
        setVolume?.(volume);
    }

    function tally() {
        const next = { ...points };
        race.result.standings.forEach(({ name }, index) => { next[name] = (next[name] ?? 0) + cupPoints(index + 1); });
        return next;
    }

    function nextCourse() {
        setPoints(tally());
        setRound(round + 1);
        start(cup.circuits[round + 1]);
    }

    function tap(action) {
        input(action, true);
        input(action, false);
    }

    function control(action, text) {
        return (
            <button
                type="button"
                className={`${button} min-w-16 touch-none select-none py-4 active:bg-[#316968]`}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    input(action, true);
                }}
                onLostPointerCapture={() => input(action, false)}
                onPointerUp={() => input(action, false)}
                onPointerCancel={() => input(action, false)}
            >
                {text}
            </button>
        );
    }

    if (!race) return (
        <section aria-label="Office chair racing" className="absolute inset-0 z-30 overflow-auto bg-[#121627] p-5 text-white sm:p-10">
            <div className="mx-auto flex min-h-full max-w-4xl flex-col justify-center">
                <h1 className="mb-2 text-4xl font-bold tracking-tight sm:text-6xl">Skidline Rally</h1>
                <p className="mb-6 text-sm text-slate-300 sm:text-base">Office Chair Racing</p>
                <div className="mb-5 grid max-w-4xl grid-cols-2 gap-2 sm:grid-cols-5">
                    <select aria-label="Race mode" className={button} value={mode} onChange={(event) => setMode(event.target.value)}>
                        <option value="race">Single race</option><option value="cup">Grand Prix</option><option value="trial">Time trial</option>
                    </select>
                    <select aria-label="Speed class" className={button} value={league} onChange={(event) => setLeague(event.target.value)}>
                        {CHAIR_CLASSES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                    </select>
                    <select aria-label="Racing chair" className={button} value={chair} onChange={(event) => setChair(event.target.value)}>
                        {CHAIR_BUILDS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                    </select>
                    <select aria-label="Rider" className={button} value={driver} onChange={(event) => setDriver(Number(event.target.value))}>
                        {SKIDLINE_GRID.map(([name], index) => <option key={name} value={index}>{name}</option>)}
                    </select>
                    <select aria-label="Casters" className={button} value={casters} onChange={(event) => setCasters(event.target.value)}>
                        {CASTER_SETS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                    </select>
                    <input aria-label="Race seed" className={button} maxLength={50} placeholder="Optional seed" value={seed} onChange={(event) => setSeed(event.target.value)} />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                    {mode === 'cup' ? CHAIR_CUPS.map((entry) => (
                        <button type="button" key={entry.name} className={button} onClick={() => {
                            setCup(entry); setRound(0); setPoints({}); start(entry.circuits[0]);
                        }}>{entry.name}</button>
                    )) : CIRCUITS.map(({ name, description, trim, terrain }, index) => (
                        <button
                            type="button"
                            key={name}
                            onClick={() => { setCup(null); start(index); }}
                            className="rounded-xl border-2 px-4 py-6 text-left text-lg font-bold hover:brightness-125 focus-visible:outline-3 focus-visible:outline-white"
                            style={{ borderColor: trim, background: terrain }}
                        >
                            {name}
                            <span className="mt-2 block text-sm font-normal text-slate-100">{description}</span>
                        </button>
                    ))}
                </div>
                <p className="mt-6 text-sm text-slate-300">{touch ? 'Use the on-screen controls to race. Hold Glide in the air.' : 'WASD to drive · Space to drift or glide · E for items · F for tricks · X for Overdrive · P to pause'}</p>
                <p className="mb-6 mt-2 text-sm text-slate-300">{mode === 'trial' ? 'Three Coffee Boosts. Your fastest run becomes a replay ghost.' : 'Collect office supplies from floating boxes. Follow a rival closely to get a slipstream boost.'}</p>
                <div><button type="button" onClick={leave} className={button}>Return to room</button></div>
            </div>
        </section>
    );

    return (
        <section aria-label="Office chair racing" className="pointer-events-none absolute inset-0 z-30 font-mono text-white">
            <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2 sm:inset-x-6 sm:top-5">
                <div className="rounded-lg border border-white/25 bg-[#101326]/90 p-3">
                    <div className="text-xl font-bold sm:text-3xl">{race.mode === 'trial' ? 'Time trial' : <>{race.position}<span className="text-sm text-slate-300"> / {race.entrants}</span></>}</div>
                    <p className="text-xs">Lap {race.lap} / {RACE_LAPS}</p>
                </div>
                <div className="rounded-lg border border-white/25 bg-[#101326]/90 p-3 text-xs sm:text-sm">
                    <p>{formatTime(race.time)}</p>
                    {race.best !== null && <p className="text-[#73f3df]">Best {formatTime(race.best)}</p>}
                    {race.split !== null && <p>Last lap {formatTime(race.split)}</p>}
                </div>
                <button type="button" onClick={() => tap('pause')} className={`pointer-events-auto ${button}`}>Pause{!touch && ' (P)'}</button>
            </div>
            {race.countdown !== null && (
                <p className="absolute left-1/2 top-[28%] -translate-x-1/2 text-6xl font-black text-[#ffdb84] drop-shadow-lg sm:text-9xl">{race.countdown}</p>
            )}
            {race.intro && <p className="absolute bottom-12 left-1/2 -translate-x-1/2 rounded-lg bg-[#101326]/90 px-5 py-3 text-center text-lg font-bold">{race.name}</p>}
            {race.finalLap && !race.result && <p className="absolute left-1/2 top-[27%] -translate-x-1/2 text-4xl font-black text-[#ffdb84]">FINAL LAP</p>}
            {race.static && !race.result && <div className="absolute inset-0 bg-[#b9cbff]/10 backdrop-blur-[2px]" aria-hidden="true" />}
            {!touch && !race.intro && !race.static && <Minimap route={race.overview} markers={race.markers} />}
            {race.debug && <div className="absolute bottom-4 left-4 rounded bg-black/80 p-2 text-xs">t {race.debug.t} · gate {race.debug.gate} · {race.debug.drawCalls} draw calls</div>}
            {race.warning && !race.result && (
                <p className="absolute left-1/2 top-20 -translate-x-1/2 rounded bg-[#301d2d] px-4 py-2 text-sm text-[#ffe1a0]">{race.warning}</p>
            )}
            {!race.result && !race.intro && (
                <div className={`absolute left-1/2 -translate-x-1/2 rounded-lg border border-white/20 bg-[#101326]/90 p-3 text-center text-xs ${touch ? 'bottom-24' : 'bottom-5'}`}>
                    <p>{race.speed} km/h · {race.item ? (touch ? race.item : `E · ${race.item}`) : 'No pickup'}</p>
                    <p className="mt-1 text-[#73f3df]">{race.scrap === 10 ? 'X · Overdrive ready' : `Scrap ${race.scrap} / 10`}{race.shield ? ' · Shielded' : ''}</p>
                    {race.airborne && <p className="mt-1 text-[#73f3df]">{race.gliding ? 'Gliding' : touch ? 'Hold Glide to fly' : 'Hold Space to glide'}</p>}
                    {race.drift > 0 && (
                        <progress aria-label="Drift boost charge" className="mt-2 h-2 w-28 accent-[#73f3df]" max="1" value={race.drift} />
                    )}
                </div>
            )}
            {race.paused && !race.result && <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center bg-[#101326]/80">
                <div className="grid gap-3 rounded-xl border border-white/25 bg-[#181a30] p-5">
                    <h2 className="text-xl font-bold">Paused</h2>
                    <label className="grid gap-1 text-sm">Volume<input type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => {
                        const level = Number(event.target.value); updateVolume(level); setVolume?.(level);
                    }} /></label>
                    <button type="button" className={button} onClick={() => tap('pause')}>Resume</button>
                    <button type="button" className={button} onClick={leave}>Return to room</button>
                </div>
            </div>}
            {touch && !race.result && !race.intro && (
                <div className="pointer-events-auto absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2">
                    <div className="flex gap-2">{control('left', 'Left')}{control('right', 'Right')}{control('recover', 'Reset')}</div>
                    <div className="flex flex-wrap gap-2">{control('brake', 'Brake')}{control('drift', race.airborne ? 'Glide' : 'Drift')}{control('item', 'Item')}{control('accelerate', 'Go')}{race.scrap === 10 && control('overdrive', 'Overdrive')}</div>
                </div>
            )}
            {race.result && (
                <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-[#101326]/65 p-4">
                    <div className="max-h-[90vh] overflow-auto rounded-2xl border border-[#73f3df]/60 bg-[#181a30] p-6 text-center sm:p-9">
                        <h2 className="mb-2 text-3xl font-bold">{race.mode === 'trial' ? 'Time recorded' : race.result.position === 1 ? 'First place!' : `Finished ${race.result.position} / ${race.entrants}`}</h2>
                        <p className="mb-6 text-[#73f3df]">{formatTime(race.result.time)}</p>
                        <div className="flex flex-wrap justify-center gap-2">
                            {cup && round + 1 < cup.circuits.length && <button type="button" className={button} onClick={nextCourse}>Next circuit · {round + 2} / {cup.circuits.length}</button>}
                            <button type="button" className={button} onClick={() => start(circuit)}>Race again</button>
                            <button type="button" className={button} onClick={chooseCircuit}>Change circuit</button>
                            <button type="button" className={button} onClick={leave}>Return to room</button>
                        </div>
                        {race.mode !== 'trial' && <ol className="mt-5 space-y-1 text-left text-sm">
                            {(cup && round === cup.circuits.length - 1 ? Object.entries(tally()).sort((a, b) => b[1] - a[1])
                                .map(([name, total]) => ({ name, label: `${total} pts` }))
                                : race.result.standings.map(({ name, time }) => ({ name, label: formatTime(time) }))).map(({ name, label }, index) => (
                                <li key={name} className="flex justify-between gap-4"><span>{index + 1}. {name}</span><span>{label}</span></li>
                            ))}
                        </ol>}
                    </div>
                </div>
            )}
        </section>
    );
}

ChairRacePanel.propTypes = {
    race: PropTypes.shape({
        position: PropTypes.number.isRequired, entrants: PropTypes.number.isRequired, lap: PropTypes.number.isRequired,
        speed: PropTypes.number.isRequired, time: PropTypes.number.isRequired, best: PropTypes.number,
        item: PropTypes.string, drift: PropTypes.number.isRequired, countdown: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        warning: PropTypes.string,
        airborne: PropTypes.bool.isRequired, gliding: PropTypes.bool.isRequired,
        intro: PropTypes.bool.isRequired,
        name: PropTypes.string, mode: PropTypes.string, paused: PropTypes.bool, split: PropTypes.number,
        finalLap: PropTypes.bool, scrap: PropTypes.number, shield: PropTypes.bool, static: PropTypes.bool,
        overview: PropTypes.array, markers: PropTypes.array,
        debug: PropTypes.shape({ t: PropTypes.string, gate: PropTypes.string, drawCalls: PropTypes.number }),
        result: PropTypes.shape({ position: PropTypes.number.isRequired, time: PropTypes.number.isRequired, standings: PropTypes.array.isRequired }),
    }),
    touch: PropTypes.bool.isRequired,
    startRace: PropTypes.func.isRequired,
    chooseCircuit: PropTypes.func.isRequired,
    leave: PropTypes.func.isRequired,
    input: PropTypes.func.isRequired,
    setVolume: PropTypes.func,
};
