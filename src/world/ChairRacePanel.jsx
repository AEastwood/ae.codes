import PropTypes from 'prop-types';
import { useState } from 'react';
import { CIRCUITS, RACE_LAPS } from './chairCircuits';

const formatTime = (time) => {
    const hundredths = Math.floor(time * 100);
    const seconds = String(Math.floor(hundredths / 100) % 60).padStart(2, '0');
    return `${Math.floor(hundredths / 6000)}:${seconds}.${String(hundredths % 100).padStart(2, '0')}`;
};
const button = 'rounded-lg border border-white/30 bg-[#181a30]/95 px-4 py-2 text-sm text-white hover:bg-[#323756] focus-visible:outline-2 focus-visible:outline-[#73f3df]';

export default function ChairRacePanel({ race, touch, startRace, chooseCircuit, leave, input }) {
    const [circuit, setCircuit] = useState(0);

    function start(index) {
        setCircuit(index);
        startRace(index);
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
                <h1 className="mb-3 text-4xl font-bold tracking-tight sm:text-6xl">Office Chair Racing</h1>
                <p className="mb-8 max-w-xl text-sm text-slate-300 sm:text-base">Three laps against the door ghost and Specimen 07.</p>
                <div className="grid gap-3 sm:grid-cols-3">
                    {CIRCUITS.map(({ name, description, trim, terrain }, index) => (
                        <button
                            type="button"
                            key={name}
                            onClick={() => start(index)}
                            className="rounded-xl border-2 px-4 py-6 text-left text-lg font-bold hover:brightness-125 focus-visible:outline-3 focus-visible:outline-white"
                            style={{ borderColor: trim, background: terrain }}
                        >
                            {name}
                            <span className="mt-2 block text-sm font-normal text-slate-100">{description}</span>
                        </button>
                    ))}
                </div>
                <p className="mt-6 text-sm text-slate-300">{touch ? 'Use the on-screen controls to race. Hold Glide in the air.' : 'W to accelerate · S to brake or reverse · A / D to steer · Space to drift or glide · R to recover'}</p>
                <p className="mb-6 mt-2 text-sm text-slate-300">Drive through a floating box, then {touch ? 'tap Item' : 'press E'} to use the pickup. Tuck in behind a rival for a slipstream boost.</p>
                <div><button type="button" onClick={leave} className={button}>Return to room</button></div>
            </div>
        </section>
    );

    return (
        <section aria-label="Office chair racing" className="pointer-events-none absolute inset-0 z-30 font-mono text-white">
            <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2 sm:inset-x-6 sm:top-5">
                <div className="rounded-lg border border-white/25 bg-[#101326]/90 p-3">
                    <div className="text-xl font-bold sm:text-3xl">{race.position}<span className="text-sm text-slate-300"> / {race.entrants}</span></div>
                    <p className="text-xs">Lap {race.lap} / {RACE_LAPS}</p>
                </div>
                <div className="rounded-lg border border-white/25 bg-[#101326]/90 p-3 text-xs sm:text-sm">
                    <p>{formatTime(race.time)}</p>
                    {race.best !== null && <p className="text-[#73f3df]">Best {formatTime(race.best)}</p>}
                </div>
                <button type="button" onClick={leave} className={`pointer-events-auto ${button}`}>Exit{!touch && ' (Esc)'}</button>
            </div>
            {race.countdown !== null && (
                <p className="absolute left-1/2 top-[28%] -translate-x-1/2 text-6xl font-black text-[#ffdb84] drop-shadow-lg sm:text-9xl">{race.countdown}</p>
            )}
            {race.intro && <p className="absolute bottom-12 left-1/2 -translate-x-1/2 rounded-lg bg-[#101326]/90 px-5 py-3 text-center text-lg font-bold">{CIRCUITS[circuit].name}</p>}
            {race.warning && !race.result && (
                <p className="absolute left-1/2 top-20 -translate-x-1/2 rounded bg-[#301d2d] px-4 py-2 text-sm text-[#ffe1a0]">{race.warning}</p>
            )}
            {!race.result && !race.intro && (
                <div className={`absolute left-1/2 -translate-x-1/2 rounded-lg border border-white/20 bg-[#101326]/90 p-3 text-center text-xs ${touch ? 'bottom-24' : 'bottom-5'}`}>
                    <p>{race.speed} km/h · {race.item ? (touch ? race.item : `E · ${race.item}`) : 'No pickup'}</p>
                    {race.airborne && <p className="mt-1 text-[#73f3df]">{race.gliding ? 'Gliding' : touch ? 'Hold Glide to fly' : 'Hold Space to glide'}</p>}
                    {race.drift > 0 && (
                        <progress aria-label="Drift boost charge" className="mt-2 h-2 w-28 accent-[#73f3df]" max="1" value={race.drift} />
                    )}
                </div>
            )}
            {touch && !race.result && !race.intro && (
                <div className="pointer-events-auto absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2">
                    <div className="flex gap-2">{control('left', 'Left')}{control('right', 'Right')}{control('recover', 'Reset')}</div>
                    <div className="flex gap-2">{control('brake', 'Brake')}{control('drift', race.airborne ? 'Glide' : 'Drift')}{control('item', 'Item')}{control('accelerate', 'Go')}</div>
                </div>
            )}
            {race.result && (
                <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-[#101326]/65 p-4">
                    <div className="rounded-2xl border border-[#73f3df]/60 bg-[#181a30] p-6 text-center sm:p-9">
                        <h2 className="mb-2 text-3xl font-bold">{race.result.position === 1 ? 'First place!' : `Finished ${race.result.position} / ${race.entrants}`}</h2>
                        <p className="mb-6 text-[#73f3df]">{formatTime(race.result.time)}</p>
                        <div className="flex flex-wrap justify-center gap-2">
                            <button type="button" className={button} onClick={() => start(circuit)}>Race again</button>
                            <button type="button" className={button} onClick={chooseCircuit}>Change circuit</button>
                            <button type="button" className={button} onClick={leave}>Return to room</button>
                        </div>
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
        result: PropTypes.shape({ position: PropTypes.number.isRequired, time: PropTypes.number.isRequired }),
    }),
    touch: PropTypes.bool.isRequired,
    startRace: PropTypes.func.isRequired,
    chooseCircuit: PropTypes.func.isRequired,
    leave: PropTypes.func.isRequired,
    input: PropTypes.func.isRequired,
};
