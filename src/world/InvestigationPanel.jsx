import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import {
    CONTRACT_DIFFICULTIES, GHOST_PROFILES, INVESTIGATION_EVIDENCE, INVESTIGATION_TOOLS,
} from './investigationContract';
import { CONTRACT_MAPS } from './hollowFrequency';

const button = 'rounded-sm border border-[#c7b899]/30 bg-[#201f1b] px-3 py-2 text-sm text-[#f4ead5] hover:border-[#efb66f] hover:text-[#ffd9a3] focus-visible:outline-2 focus-visible:outline-[#efb66f] disabled:cursor-not-allowed disabled:opacity-45';
const primary = `${button} border-[#eab077] bg-[#ad673a] font-semibold text-[#fff8ec] hover:bg-[#be7746] hover:text-white`;
const panel = 'border border-[#c7b899]/30 bg-[#161816]/95 shadow-[0_12px_44px_#0009]';
const equipment = Object.fromEntries(INVESTIGATION_TOOLS.map((tool) => [tool.id, tool]));
const evidenceNames = Object.fromEntries(INVESTIGATION_EVIDENCE.map(({ id, label }) => [id, label]));
const phaseNames = { setup: 'Setup', investigation: 'Investigation', warning: 'Hunt imminent', hunt: 'Hunt active' };
const timer = (seconds) => `${Math.floor(Math.max(0, Math.ceil(seconds)) / 60)}:${String(Math.max(0, Math.ceil(seconds)) % 60).padStart(2, '0')}`;

function Dispatch({ begin, leave }) {
    return (
        <section className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-[#101210]/75 p-4">
            <form className={`${panel} w-full max-w-lg space-y-4 p-6`} onSubmit={(event) => {
                event.preventDefault();
                const values = new FormData(event.currentTarget);
                begin({ mapId: values.get('map'), difficulty: values.get('difficulty'), seed: values.get('seed'),
                    loadout: [0, 1, 2].map((index) => values.get(`slot${index}`)) });
            }}>
                <h1 className="font-serif text-4xl text-[#f8ecd4]">Hollow Frequency</h1>
                <label className="grid gap-1 text-sm text-[#e2d6bf]">Location
                    <select name="map" className={button}>{CONTRACT_MAPS.map((map) => <option key={map.id} value={map.id}>{map.name} · {map.rooms} rooms</option>)}</select>
                </label>
                <label className="grid gap-1 text-sm text-[#e2d6bf]">Difficulty
                    <select name="difficulty" className={button} defaultValue="standard">{CONTRACT_DIFFICULTIES.map((level) => <option key={level.id} value={level.id}>{level.label}</option>)}</select>
                </label>
                <label className="grid gap-1 text-sm text-[#e2d6bf]">Seed
                    <input name="seed" maxLength={60} className={button} placeholder="Generated if blank" />
                </label>
                <fieldset className="grid gap-2 sm:grid-cols-3">
                    <legend className="mb-1 text-sm text-[#e2d6bf]">Loadout</legend>
                    {[0, 1, 2].map((index) => <select key={index} name={`slot${index}`} aria-label={`Slot ${index + 1}`}
                        defaultValue={INVESTIGATION_TOOLS[index].id} className={`${button} min-w-0`}>
                        {INVESTIGATION_TOOLS.map((tool) => <option key={tool.id} value={tool.id}>{tool.label}</option>)}
                    </select>)}
                </fieldset>
                <div className="flex gap-2"><button className={primary}>Deploy</button><button type="button" className={button} onClick={leave}>Return to room</button></div>
            </form>
        </section>
    );
}
Dispatch.propTypes = { begin: PropTypes.func.isRequired, leave: PropTypes.func.isRequired };

function VanTerminal({ snapshot, controls }) {
    const { rooms, bounds, wire } = snapshot.map;
    const width = bounds.maxX - bounds.minX, depth = 6.1 - bounds.minZ;
    return (
        <aside className={`${panel} pointer-events-auto absolute inset-3 z-20 mx-auto max-h-full max-w-2xl overflow-y-auto p-5 text-[#d1f0db]`}>
            <header className="flex justify-between gap-3"><div><h2 className="text-xl">Van terminal</h2><p className="text-sm">{snapshot.mapName} · {snapshot.weather} · Seed {snapshot.seed}</p></div>
                <button type="button" className={button} onClick={controls.closeMenus}>Close</button></header>
            <p className="mt-3">Nerve {Math.round(snapshot.sanity)}% · Activity {Math.round(snapshot.activity)}%</p>
            <div className="mt-2 flex h-10 items-end gap-px bg-[#071a18] px-1" aria-label="Recent activity">
                {snapshot.signal.map((value, index) => <span key={index} className="flex-1 bg-[#65ae85]" style={{ height: `${value}%` }} />)}
            </div>
            <div className="relative my-4 h-64 border border-[#6b9f88]/50 bg-[#0a201b]" aria-label="Building plan">
                {rooms.map((room) => <div key={room.id} className="absolute grid place-items-center overflow-hidden border border-[#6b9f88]/45 text-center text-[0.64rem]" style={{
                    left: `${(room.minX - bounds.minX) / width * 100}%`, top: `${(6.1 - room.maxZ) / depth * 100}%`,
                    width: `${(room.maxX - room.minX) / width * 100}%`, height: `${(room.maxZ - room.minZ) / depth * 100}%`,
                }}>{room.id === wire ? '◆ ' : ''}{room.name}</div>)}
            </div>
            <div className="mb-4 grid gap-2 sm:grid-cols-3">
                {snapshot.inventory.map((id, index) => <select key={index} aria-label={`Van slot ${index + 1}`} value={id}
                    onChange={(event) => controls.assignSlot(index, event.target.value)} className={`${button} min-w-0`}>
                    {INVESTIGATION_TOOLS.map((tool) => <option key={tool.id} value={tool.id}>{tool.label}</option>)}
                </select>)}
            </div>
            {snapshot.cameraOnline && snapshot.cctv && <img src={snapshot.cctv} alt="Tripod night-vision feed" className="mb-4 w-72 border border-[#6b9f88]/50" />}
            <div className="flex flex-wrap gap-2">
                <select aria-label="Identify entity" value={snapshot.guess ?? ''} onChange={(event) => controls.selectGhost(event.target.value || null)} className={button}>
                    <option value="">Choose entity</option>{GHOST_PROFILES.map((ghost) => <option key={ghost.id} value={ghost.id}>{ghost.label}</option>)}
                </select>
                <button type="button" className={primary} onClick={controls.extract}>Submit and depart</button>
            </div>
        </aside>
    );
}
VanTerminal.propTypes = { snapshot: PropTypes.object.isRequired, controls: PropTypes.object.isRequired };

function Results({ snapshot, controls }) {
    const { result, evidence, objectives } = snapshot;
    if (!result) return null;
    const guessed = GHOST_PROFILES.find(({ id }) => id === snapshot.guess);
    const actual = GHOST_PROFILES.find(({ id }) => id === result.ghostId);

    return (
        <section aria-labelledby="investigation-result" className="pointer-events-auto absolute inset-0 grid place-items-center overflow-y-auto bg-[#101210]/75 p-4">
            <div className={`${panel} my-auto w-full max-w-xl border-t-4 border-t-[#c58550] p-5 sm:p-8`}>
                <h2 id="investigation-result" className="font-serif text-4xl font-bold text-[#f8ecd4]">Contract report</h2>
                <p className="mt-2 font-medium text-[#ebc397]">{result.correct ? 'Entity identified' : result.survived ? 'Identification missed' : 'The entity found you'}</p>
                <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm text-[#dfd2b9]">
                    <dt className="font-semibold text-[#f8ecd4]">Entity</dt><dd>{result.ghostLabel}</dd>
                    {result.ghostRoom && <><dt className="font-semibold text-[#f8ecd4]">Source room</dt><dd>{result.ghostRoom}</dd></>}
                    <dt className="font-semibold text-[#f8ecd4]">Your report</dt><dd>{guessed?.label ?? 'No identification'}</dd>
                    <dt className="font-semibold text-[#f8ecd4]">Status</dt><dd>{result.survived ? 'Extracted' : 'Lost during investigation'}</dd>
                    <dt className="font-semibold text-[#f8ecd4]">Evidence</dt><dd>{result.evidenceCount ?? evidence.length} recorded</dd>
                    <dt className="font-semibold text-[#f8ecd4]">Objectives</dt><dd>{result.objectiveCount ?? objectives.filter(({ done }) => done).length} / {objectives.length}</dd>
                    <dt className="font-semibold text-[#f8ecd4]">Reward</dt><dd>{result.reward} credits</dd>
                    {snapshot.career && <><dt className="font-semibold">Career</dt><dd>{snapshot.career.credits} credits · {snapshot.career.xp} XP</dd></>}
                    <dt className="font-semibold">Seed</dt><dd>{snapshot.seed}</dd>
                </dl>
                {actual && (
                    <div className="mt-5 border-t border-[#c7b899]/25 pt-4 text-sm leading-relaxed text-[#dfd2b9]">
                        <p>{actual.description}</p>
                        <p className="mt-2 text-xs text-[#ebc397]">{actual.evidence.map((id) => evidenceNames[id]).join(' · ')}</p>
                    </div>
                )}
                <div className="mt-6 flex flex-wrap gap-2">
                    <button type="button" onClick={controls.restart} className={primary}>New contract</button>
                    <button type="button" onClick={controls.leave} className={button}>Return to room</button>
                </div>
            </div>
        </section>
    );
}

function Journal({ snapshot, controls, close }) {
    const { evidence, objectives, guess, atExit, canExtract, phase } = snapshot;
    const atDeparture = Boolean(canExtract ?? atExit);
    const locked = phase === 'warning' || phase === 'hunt';
    const [ruledOut, setRuledOut] = useState([]);

    return (
        <aside aria-labelledby="investigation-journal" className={`${panel} pointer-events-auto absolute inset-x-3 top-16 z-20 max-h-[calc(100%_-_5.5rem)] overflow-y-auto border-l-4 border-l-[#c58550] p-4 sm:inset-x-auto sm:right-5 sm:top-20 sm:w-[29rem] sm:max-h-[calc(100%_-_6.5rem)] sm:p-5`}>
            <div className="flex items-center justify-between gap-2">
                <h2 id="investigation-journal" className="font-serif text-2xl font-bold text-[#f8ecd4]">Field journal</h2>
                <button type="button" className={button} onClick={close}>Close</button>
            </div>
            <h3 className="mt-4 text-sm font-semibold text-[#ebc397]">Evidence</h3>
            <ul className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                {INVESTIGATION_EVIDENCE.map(({ id, label }) => {
                    const seen = evidence.includes(id);
                    const excluded = !seen && ruledOut.includes(id);
                    return <li key={id}><button type="button" disabled={seen} aria-pressed={excluded}
                        className={`w-full rounded-sm border px-2 py-1.5 text-left ${seen ? 'border-[#a4ab74]/55 bg-[#35422e]' : 'border-[#c7b899]/15'} ${excluded ? 'line-through' : ''}`}
                        onClick={() => setRuledOut((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id])}>{seen ? '✓ ' : ''}{label}</button></li>;
                })}
            </ul>
            <fieldset className="mt-4 space-y-1.5">
                <legend className="mb-2 text-sm font-semibold text-[#ebc397]">Entity identification</legend>
                {GHOST_PROFILES.map(({ id, label, description, evidence: profile }) => {
                    const matches = evidence.every((found) => profile.includes(found))
                        && (['hard', 'nightmare'].includes(snapshot.difficulty) || ruledOut.every((excluded) => evidence.includes(excluded) || !profile.includes(excluded)));
                    return (
                        <label key={id} className="flex cursor-pointer items-start gap-2 rounded-sm border border-[#c7b899]/20 bg-[#262720] px-2.5 py-2 has-[:checked]:border-[#eab077]">
                            <input type="radio" name="entity-guess" checked={guess === id} onChange={() => controls.selectGhost(id)} className="mt-0.5 accent-[#efb66f]" />
                            <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap justify-between gap-x-2 text-xs"><strong>{label}</strong>{!matches && <span className="text-[#e8a19e]">Evidence conflict</span>}</span>
                                <span className="mt-1 block text-xs text-[#d3c3a7]">{description}</span>
                                <span className="mt-1 block text-[0.67rem] leading-4 text-[#ebc397]">{profile.map((name) => evidenceNames[name]).join(' · ')}</span>
                            </span>
                        </label>
                    );
                })}
            </fieldset>
            {objectives.length > 0 && (
                <div className="mt-4 border-t border-[#c7b899]/20 pt-3">
                    <h3 className="text-sm font-semibold text-[#ebc397]">Optional objectives</h3>
                    <ul className="mt-2 space-y-1 text-xs text-[#d3c3a7]">
                        {objectives.map(({ id, label, done }) => <li key={id}><span className="mr-2" aria-label={done ? 'Completed' : 'Open'}>{done ? '✓' : '○'}</span>{label}</li>)}
                    </ul>
                </div>
            )}
            {snapshot.photos?.length > 0 && <section className="mt-4 text-sm"><h3>Photographs</h3>
                {snapshot.photos.map((photo) => <figure key={photo.id} className="mt-2">
                    {photo.preview && <img src={photo.preview} alt={photo.subject} />}
                    <figcaption>{photo.subject} · {'★'.repeat(photo.stars)}</figcaption>
                </figure>)}</section>}
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[#c7b899]/20 pt-3">
                <button type="button" className={primary} disabled={!atDeparture || locked} onClick={controls.extract}>Submit report</button>
                {!locked && <button type="button" className={button} onClick={controls.leave}>Abandon contract</button>}
                {(!atDeparture || locked) && <p className="basis-full text-xs text-[#d3c3a7]">{locked ? 'The exit is locked during a hunt.' : 'Return to the entrance to submit your report.'}</p>}
            </div>
        </aside>
    );
}

export default function InvestigationPanel({ snapshot, dispatch, touch = false }) {
    const controls = Object.fromEntries([
        'selectTool', 'use', 'interact', 'flashlight', 'selectGhost', 'extract', 'leave', 'supply', 'input', 'look',
        'start', 'restart', 'closeMenus', 'speak', 'debugAction', 'assignSlot',
    ].map((action) => [action, (...args) => dispatch(action, ...args)]));
    const [journal, setJournal] = useState(false);
    const drag = useRef(null);
    const inHallway = snapshot?.phase === 'hallway';
    const active = Boolean(snapshot && !inHallway && !['select', 'capture', 'results'].includes(snapshot.phase));

    useEffect(() => {
        if (!active) return undefined;
        const handleKey = (event) => {
            if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.target?.closest?.('input, textarea, select, [contenteditable]')) return;
            if (event.code === 'KeyJ') {
                event.preventDefault();
                setJournal((open) => !open);
            } else if (event.code === 'Escape') setJournal(false);
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [active]);

    if (!snapshot) return null;
    if (snapshot.phase === 'select') return <Dispatch begin={controls.start} leave={controls.leave} />;
    if (snapshot.phase === 'capture') return null;
    if (snapshot.phase === 'results') return <Results snapshot={snapshot} controls={controls} />;

    const { phase, remaining, sanity, evidence, reading, prompt, flashlight, hidden, stamina, supplies, tool } = snapshot;
    const endangered = phase === 'warning' || phase === 'hunt';
    const toolName = equipment[tool]?.label ?? 'Equipment';
    const atExit = Boolean(snapshot.canExtract ?? snapshot.atExit);
    const location = snapshot.roomName ?? 'Entrance';

    function touchMovement(action, symbol, label) {
        return (
            <button
                type="button"
                aria-label={label}
                className={`${button} h-10 w-12 touch-none py-1 text-base active:bg-[#875a3a]`}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                    controls.input(action, true);
                }}
                onLostPointerCapture={() => controls.input(action, false)}
                onPointerUp={() => controls.input(action, false)}
                onPointerCancel={() => controls.input(action, false)}
            >{symbol}</button>
        );
    }

    return (
        <section aria-label="Ghost investigation" className="pointer-events-none absolute inset-0 z-30 text-[#f8ecd4]">
            {touch && controls.look && <div
                aria-hidden="true"
                className="pointer-events-auto absolute inset-0 touch-none"
                onPointerDown={(event) => {
                    if (drag.current) return;
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
                }}
                onPointerMove={(event) => {
                    const previous = drag.current;
                    if (!previous || previous.id !== event.pointerId) return;
                    controls.look(event.clientX - previous.x, event.clientY - previous.y);
                    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
                }}
                onLostPointerCapture={(event) => { if (drag.current?.id === event.pointerId) drag.current = null; }}
                onPointerUp={(event) => { if (drag.current?.id === event.pointerId) drag.current = null; }}
                onPointerCancel={(event) => { if (drag.current?.id === event.pointerId) drag.current = null; }}
            />}
            {inHallway ? <>
                <button type="button" className={`pointer-events-auto absolute right-4 top-4 ${button}`} onClick={controls.leave}>Return to room</button>
                <p className="absolute inset-x-4 bottom-28 text-center text-sm text-[#b9d6c9]">{touch ? 'Follow the hallway' : 'WASD to walk · Drag to look'}</p>
            </> : <>
            <header className="absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2 sm:inset-x-5 sm:top-5">
                <div className={`${panel} rounded-sm border-l-4 px-3 py-2 ${endangered ? 'border-l-[#d46659]' : 'border-l-[#c58550]'}`}>
                    <p className={`text-sm font-semibold ${endangered ? 'text-[#ffb7aa]' : 'text-[#f8ecd4]'}`}>{phaseNames[phase] ?? phase}{remaining > 0 ? ` · ${timer(remaining)}` : ''}</p>
                    <p className="mt-0.5 text-xs text-[#d3c3a7]">{location}{hidden ? ' · Hidden' : ''}</p>
                </div>
                <button type="button" aria-expanded={journal} className={`pointer-events-auto ${button}`} onClick={() => setJournal((open) => !open)}>Journal{!touch && ' [J]'} <span className="text-[#ebc397]">{evidence.length}</span></button>
            </header>

            <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/75" aria-hidden="true" />
            <div className={`absolute left-1/2 w-max max-w-[92vw] -translate-x-1/2 text-center ${touch ? 'bottom-44' : 'bottom-36'}`}>
                <p role="status" className={`${panel} rounded-sm px-3 py-2 text-xs leading-relaxed`}><strong className="mr-2 text-[#ebc397]">{toolName}</strong>{snapshot.warning || reading || 'Ready'}</p>
                {prompt && <button type="button" onClick={controls.interact} className={`pointer-events-auto ${button} mt-2`}>{touch ? '' : 'E · '}{prompt}</button>}
            </div>

            <div className={`${panel} absolute bottom-3 left-3 rounded-sm px-3 py-2 font-mono text-[0.67rem] sm:bottom-5 sm:left-5 sm:text-xs ${touch ? 'top-[4.8rem] bottom-auto' : ''}`}>
                {stamina < 100 && <p className="mt-1 flex items-center gap-1.5 text-[#d3c3a7]">Stamina <progress aria-label="Stamina" value={stamina} max={100} className="h-1 w-12 accent-[#a4ab74]" /></p>}
                {snapshot.battery < 100 && <p>Light {snapshot.battery}%</p>}
            </div>

            {endangered && <div className="absolute inset-x-3 top-[26%] text-center sm:top-[20%]">
                <p className="inline-block border border-[#d46659]/70 bg-[#3a1817]/95 px-4 py-2 text-sm leading-relaxed text-[#ffd0bf]">{phase === 'warning' ? 'Find cover. Turn off your light and electronics.' : 'Break line of sight. Use a hiding spot or incense.'}</p>
            </div>}

            <div className={`absolute left-1/2 flex max-w-[95vw] -translate-x-1/2 flex-col items-center gap-2 ${touch ? 'bottom-[6.2rem]' : 'bottom-5'}`}>
                <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1">
                    { (
                        <select aria-label="Equipment" value={tool ?? INVESTIGATION_TOOLS[0].id} onChange={(event) => controls.selectTool(event.target.value)} className={`${button} max-w-[10rem]`}>
                            {INVESTIGATION_TOOLS.filter(({ id }) => snapshot.inventory?.includes(id)).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                        </select>
                    )}
                    <button type="button" className={`${button} py-1 text-xs`} onClick={controls.use}>{touch ? 'Use' : 'Q · Use'}</button>
                    {controls.flashlight && <button type="button" aria-pressed={flashlight} className={`${button} py-1 text-xs`} onClick={controls.flashlight}>{touch ? 'Light' : 'F · Light'}</button>}
                </div>
                {controls.supply && <div className="pointer-events-auto flex flex-wrap justify-center gap-1">
                    {[['incense', 'Incense'], ['wards', 'Ward'], ['tonic', 'Tonic']].map(([id, label]) => (
                        <button type="button" key={id} className={`${button} py-1 text-xs`} disabled={!supplies?.[id]} onClick={() => controls.supply(id)}>{label} ×{supplies?.[id] ?? 0}</button>
                    ))}
                    {snapshot.atRelic && <button type="button" className={`${button} py-1 text-xs`} onClick={() => controls.supply('relic')}>Inspect relic</button>}
                </div>}
                {!touch && <p className="bg-[#161816]/80 px-2 py-1 text-center text-[0.67rem] leading-4 text-[#d3c3a7]">WASD to move · Shift to sprint · 1–3 to switch · V to speak{atExit && !endangered ? ' · E for terminal' : ''}</p>}
            </div>

            </>}
            {touch && controls.input && (
                <div className="pointer-events-auto absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                    <div className="grid grid-cols-3 justify-items-center gap-0.5">
                        <span />{touchMovement('forward', '↑', 'Move forward')}<span />
                        {touchMovement('left', '←', 'Move left')}{touchMovement('back', '↓', 'Move back')}{touchMovement('right', '→', 'Move right')}
                    </div>
                    {!inHallway && touchMovement('sprint', 'Run', 'Sprint')}
                </div>
            )}

            {active && <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 15vmin ${endangered ? 4 : 1}vmin rgba(38, 13, 10, ${Math.max(endangered ? 0.35 : 0, (68 - sanity) / 100)})` }} />}
            {journal && !snapshot.terminal && <Journal snapshot={snapshot} controls={controls} close={() => setJournal(false)} />}
            {snapshot.terminal && <VanTerminal snapshot={snapshot} controls={controls} />}
            {snapshot.voiceMenu && <aside className={`${panel} pointer-events-auto absolute left-1/2 top-1/3 z-20 grid -translate-x-1/2 gap-2 p-4`}>
                <h2>Speak</h2>
                {['Where are you?', 'Give us a sign', 'How old are you?'].map((phrase) => <button type="button" key={phrase} className={button} onClick={() => controls.speak(phrase)}>{phrase}</button>)}
                <button type="button" className={button} onClick={controls.closeMenus}>Cancel</button>
            </aside>}
            {snapshot.debug && <aside className={`${panel} pointer-events-auto absolute left-3 top-24 z-20 p-3 text-xs`}>
                <p>{snapshot.debug.type} · {snapshot.debug.source} · {snapshot.debug.path} waypoints</p>
                <p>Seed {snapshot.seed} · {snapshot.debug.calls} draw calls</p>
                {['hunt', 'nerve', 'entity', 'freeze'].map((action) => <button type="button" key={action} className={button} onClick={() => controls.debugAction(action)}>{action}</button>)}
            </aside>}
        </section>
    );
}

const controlsType = PropTypes.shape({
    leave: PropTypes.func.isRequired, restart: PropTypes.func.isRequired, selectTool: PropTypes.func.isRequired,
    use: PropTypes.func.isRequired, interact: PropTypes.func.isRequired, flashlight: PropTypes.func,
    selectGhost: PropTypes.func.isRequired, extract: PropTypes.func.isRequired, supply: PropTypes.func,
    input: PropTypes.func, look: PropTypes.func,
});
const snapshotType = PropTypes.shape({
    battery: PropTypes.number, terminal: PropTypes.bool, voiceMenu: PropTypes.bool,
    seed: PropTypes.string, difficulty: PropTypes.string,
    career: PropTypes.shape({ credits: PropTypes.number, xp: PropTypes.number }),
    inventory: PropTypes.arrayOf(PropTypes.string),
    photos: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.number, subject: PropTypes.string, stars: PropTypes.number, preview: PropTypes.string })),
    debug: PropTypes.shape({ type: PropTypes.string, source: PropTypes.string, path: PropTypes.number, calls: PropTypes.number }),
    phase: PropTypes.string.isRequired, remaining: PropTypes.number, sanity: PropTypes.number,
    activity: PropTypes.number, evidence: PropTypes.arrayOf(PropTypes.string).isRequired,
    reading: PropTypes.string, warning: PropTypes.string, prompt: PropTypes.string, tool: PropTypes.string,
    flashlight: PropTypes.bool, hidden: PropTypes.bool, stamina: PropTypes.number,
    roomName: PropTypes.string,
    canExtract: PropTypes.bool, atExit: PropTypes.bool, atRelic: PropTypes.bool,
    guess: PropTypes.string, objectives: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, label: PropTypes.string, done: PropTypes.bool })).isRequired,
    supplies: PropTypes.shape({ incense: PropTypes.number, wards: PropTypes.number, tonic: PropTypes.number }),
    result: PropTypes.shape({ ghostId: PropTypes.string, ghostLabel: PropTypes.string, ghostRoom: PropTypes.string, correct: PropTypes.bool, survived: PropTypes.bool,
        reward: PropTypes.number, objectiveCount: PropTypes.number, evidenceCount: PropTypes.number }),
});

Results.propTypes = { controls: controlsType.isRequired, snapshot: snapshotType.isRequired };
Journal.propTypes = { controls: controlsType.isRequired, snapshot: snapshotType.isRequired, close: PropTypes.func.isRequired };
InvestigationPanel.propTypes = { dispatch: PropTypes.func.isRequired, snapshot: snapshotType, touch: PropTypes.bool };
