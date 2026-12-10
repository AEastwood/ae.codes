import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import {
    CONTRACT_DIFFICULTIES, GHOST_PROFILES, INVESTIGATION_EVIDENCE, INVESTIGATION_TOOLS,
} from './investigationContract';
import { CONTRACT_MAPS } from './hollowFrequency';

const button = 'rounded-sm border border-[#c7b899]/30 bg-[#201f1b] px-3 py-2 text-sm text-[#f4ead5] hover:border-[#efb66f] hover:text-[#ffd9a3] focus-visible:outline-2 focus-visible:outline-[#efb66f] disabled:cursor-not-allowed disabled:opacity-45';
const primary = `${button} border-[#eab077] bg-[#ad673a] font-semibold text-[#fff8ec] hover:bg-[#be7746] hover:text-white`;
const panel = 'border border-[#c7b899]/30 bg-[#161816]/95 shadow-[0_12px_44px_#0009]';
const evidenceNames = Object.fromEntries(INVESTIGATION_EVIDENCE.map(({ id, label }) => [id, label]));
const phaseNames = { setup: 'Setup', investigation: 'Investigation', warning: 'Hunt imminent', hunt: 'Hunt active' };
const timer = (seconds) => `${Math.floor(Math.max(0, Math.ceil(seconds)) / 60)}:${String(Math.max(0, Math.ceil(seconds)) % 60).padStart(2, '0')}`;

function Dispatch({ begin, leave }) {
    return (
        <section className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-[#101210]/75 p-4">
            <form className={`${panel} w-full max-w-lg space-y-4 p-6`} onSubmit={(event) => {
                event.preventDefault();
                const values = new FormData(event.currentTarget);
                begin({ mapId: values.get('map'), difficulty: values.get('difficulty'), seed: values.get('seed') });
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
                <div className="flex gap-2"><button className={primary}>Deploy</button><button type="button" className={button} onClick={leave}>Return to room</button></div>
            </form>
        </section>
    );
}
Dispatch.propTypes = { begin: PropTypes.func.isRequired, leave: PropTypes.func.isRequired };

function VanTerminal({ snapshot, controls }) {
    const { rooms, bounds, wire } = snapshot.map;
    const width = bounds.maxX - bounds.minX, depth = 6.1 - bounds.minZ;
    const closeButton = useRef(null);
    useEffect(() => { closeButton.current?.focus(); }, []);
    return (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/45 p-3 sm:p-5">
        <section role="dialog" aria-modal="true" aria-labelledby="van-terminal-title"
            className="max-h-full min-h-0 w-full max-w-2xl overflow-y-auto overscroll-contain rounded-md border border-[#778a79] bg-[#161b18] p-4 text-[#d1f0db] shadow-xl sm:p-5">
            <header className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 id="van-terminal-title" className="text-xl">Van terminal</h2><p className="break-words text-sm">{snapshot.mapName} · {snapshot.weather} · Seed {snapshot.seed}</p></div>
                <button ref={closeButton} type="button" className={button} onClick={controls.closeMenus}>Close</button></header>
            <p className="mt-3">Nerve {Math.round(snapshot.sanity)}% · Activity {Math.round(snapshot.activity)}%</p>
            <div className="mt-2 flex h-10 items-end gap-px bg-[#071a18] px-1" aria-label="Recent activity">
                {snapshot.signal.map((value, index) => <span key={index} className="flex-1 bg-[#65ae85]" style={{ height: `${value}%` }} />)}
            </div>
            <div className="relative my-4 h-[clamp(9rem,29dvh,16rem)] border border-[#6b9f88]/50 bg-[#0a201b]" aria-label="Building plan">
                {rooms.map((room) => <div key={room.id} className="absolute grid place-items-center overflow-hidden border border-[#6b9f88]/45 text-center text-[0.64rem]" style={{
                    left: `${(room.minX - bounds.minX) / width * 100}%`, top: `${(6.1 - room.maxZ) / depth * 100}%`,
                    width: `${(room.maxX - room.minX) / width * 100}%`, height: `${(room.maxZ - room.minZ) / depth * 100}%`,
                }}>{room.id === wire ? '◆ ' : ''}{room.name}</div>)}
            </div>
            <div className="mb-4 grid gap-2 sm:grid-cols-3">
                {snapshot.inventory.map((id, index) => <select key={index} aria-label={`Van slot ${index + 1}`} value={id ?? ''}
                    onChange={(event) => controls.assignSlot(index, event.target.value)} className={`${button} min-w-0`}>
                    <option value="">Empty slot</option>
                    {INVESTIGATION_TOOLS.map((tool) => <option key={tool.id} value={tool.id}
                        disabled={tool.id !== id && !snapshot.rack.includes(tool.id)}>{tool.label}</option>)}
                </select>)}
            </div>
            {snapshot.cameraOnline && snapshot.cctv && <img src={snapshot.cctv} alt="Tripod night-vision feed" className="mb-4 w-72 border border-[#6b9f88]/50" />}
            <div className="flex flex-wrap gap-2">
                <select aria-label="Identify entity" value={snapshot.guess ?? ''} onChange={(event) => controls.selectGhost(event.target.value || null)} className={button}>
                    <option value="">Choose entity</option>{GHOST_PROFILES.map((ghost) => <option key={ghost.id} value={ghost.id}>{ghost.label}</option>)}
                </select>
                <button type="button" className={primary} onClick={controls.extract}>Submit and depart</button>
            </div>
        </section>
        </div>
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

    const selected = GHOST_PROFILES.find((profile) => profile.id === guess);
    const journalButton = 'rounded border border-[#816f52] px-3 py-2 text-sm font-medium hover:bg-[#dfd2b6] focus-visible:outline-2 focus-visible:outline-[#315c54] disabled:opacity-45';

    return (
        <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center bg-[#0b1111]/70 p-3 sm:p-5">
            <aside role="dialog" aria-modal="true" aria-labelledby="investigation-journal"
                className="max-h-full min-h-0 w-full max-w-4xl overflow-y-auto overscroll-contain rounded-xl border border-[#82694c] bg-[#3c3329] p-2 text-[#2d322c] shadow-2xl sm:p-3">
                <header className="flex items-center justify-between gap-3 rounded-t-md bg-[#c9b797] px-4 py-3 sm:px-6">
                    <h2 id="investigation-journal" className="font-serif text-2xl font-bold">Field journal</h2>
                    <button type="button" className={journalButton} onClick={close}>Close</button>
                </header>
                <div className="grid divide-y divide-[#c2ab84] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <section aria-labelledby="journal-evidence" className="bg-[#f2e8d3] px-4 py-5 sm:px-6">
                        <h3 id="journal-evidence" className="border-b border-[#a58d68] pb-2 font-serif text-2xl">Evidence</h3>
                        <ul className="mt-3 space-y-1.5">
                            {INVESTIGATION_EVIDENCE.map(({ id, label }) => {
                                const seen = evidence.includes(id);
                                const excluded = !seen && ruledOut.includes(id);
                                return <li key={id}>
                                    <button type="button" disabled={seen} aria-pressed={excluded}
                                        className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-[#315c54] ${seen ? 'bg-[#dbe4cb] text-[#284b3a]' : 'hover:bg-[#e7d9bd]'}`}
                                        onClick={() => setRuledOut((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id])}>
                                        <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center rounded-sm border border-[#84704e] text-xs">{seen ? '✓' : excluded ? '×' : ''}</span>
                                        <span className={excluded ? 'line-through' : ''}>{label}</span>
                                        {seen && <span className="sr-only"> recorded</span>}
                                    </button>
                                </li>;
                            })}
                        </ul>
                        {objectives.length > 0 && <section className="mt-5 border-t border-[#c5af87] pt-3">
                            <h4 className="font-serif text-lg">Optional objectives</h4>
                            <ul className="mt-1 space-y-1 text-sm">
                                {objectives.map(({ id, label, done }) => <li key={id}><span className="mr-2" aria-label={done ? 'Completed' : 'Open'}>{done ? '✓' : '○'}</span>{label}</li>)}
                            </ul>
                        </section>}
                        {snapshot.photos?.length > 0 && <section className="mt-5 border-t border-[#c5af87] pt-3">
                            <h4 className="font-serif text-lg">Photographs</h4>
                            {snapshot.photos.map((photo) => <figure key={photo.id} className="mt-2 text-sm">
                                {photo.preview && <img src={photo.preview} alt={photo.subject} className="rounded" />}
                                <figcaption>{photo.subject} · {'★'.repeat(photo.stars)}</figcaption>
                            </figure>)}
                        </section>}
                    </section>
                    <section className="bg-[#ebdfc4] px-4 py-5 sm:px-6">
                        <fieldset>
                            <legend className="w-full border-b border-[#a58d68] pb-2 font-serif text-2xl">Ghost type</legend>
                            <div className="mt-3 grid grid-cols-2 gap-1.5">
                                {GHOST_PROFILES.map(({ id, label, evidence: profile }) => {
                                    const matches = evidence.every((found) => profile.includes(found))
                                        && (['hard', 'nightmare'].includes(snapshot.difficulty) || ruledOut.every((excluded) => evidence.includes(excluded) || !profile.includes(excluded)));
                                    return <label key={id} className="flex min-w-0 cursor-pointer items-center gap-2 rounded border border-transparent px-2 py-1.5 text-sm hover:bg-[#decead] has-[:checked]:border-[#42675a] has-[:checked]:bg-[#d5dfc8]">
                                        <input type="radio" name="entity-guess" checked={guess === id} onChange={() => controls.selectGhost(id)} className="shrink-0 accent-[#42675a]" />
                                        <span className={matches ? 'break-words' : 'break-words text-[#705e4d] line-through'}>{label}</span>
                                        {!matches && <span className="sr-only"> conflicts with evidence</span>}
                                    </label>;
                                })}
                            </div>
                        </fieldset>
                        {selected && <div className="mt-4 rounded border border-[#c5af87] p-3 text-sm">
                            <h4 className="font-serif text-lg font-bold">{selected.label}</h4>
                            <p className="mt-1">{selected.description}</p>
                            <p className="mt-1.5 text-xs text-[#455a4d]">{selected.evidence.map((id) => evidenceNames[id]).join(' · ')}</p>
                        </div>}
                    </section>
                </div>
                <footer className="flex flex-wrap items-center gap-2 rounded-b-md bg-[#c9b797] px-4 py-3 sm:px-6">
                    <button type="button" className={journalButton} disabled={!atDeparture || locked} onClick={controls.extract}>Submit report</button>
                    {!locked && <button type="button" className={journalButton} onClick={controls.leave}>Abandon contract</button>}
                    {(!atDeparture || locked) && <p className="text-xs">{locked ? 'The exit is locked during a hunt.' : 'Return to the van to submit your report.'}</p>}
                </footer>
            </aside>
        </div>
    );
}

export default function InvestigationPanel({ snapshot, dispatch, touch = false }) {
    const controls = Object.fromEntries([
        'selectTool', 'use', 'interact', 'flashlight', 'selectGhost', 'extract', 'leave', 'supply', 'input', 'look',
        'start', 'restart', 'closeMenus', 'speak', 'debugAction', 'assignSlot', 'drop',
    ].map((action) => [action, (...args) => dispatch(action, ...args)]));
    const [journal, setJournal] = useState(false);
    const drag = useRef(null);
    const inHallway = snapshot?.phase === 'hallway';
    const active = Boolean(snapshot && !inHallway && !snapshot.terminal && !['select', 'capture', 'results'].includes(snapshot.phase));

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
    if (snapshot.terminal) return <VanTerminal snapshot={snapshot} controls={controls} />;

    const { phase, remaining, sanity, evidence, reading, prompt, flashlight, hidden, stamina, supplies, tool } = snapshot;
    const endangered = phase === 'warning' || phase === 'hunt';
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
            {prompt && <button type="button" onClick={controls.interact}
                className={`pointer-events-auto absolute left-1/2 top-[58%] w-max max-w-[85vw] -translate-x-1/2 ${button}`}>
                {touch ? '' : 'E · '}{prompt}
            </button>}

            {endangered && <div className="absolute inset-x-3 top-[26%] text-center sm:top-[20%]">
                <p className="inline-block border border-[#d46659]/70 bg-[#3a1817]/95 px-4 py-2 text-sm leading-relaxed text-[#ffd0bf]">{phase === 'warning' ? 'Find cover. Turn off your light and electronics.' : 'Break line of sight. Use a hiding spot or incense.'}</p>
            </div>}

            <aside aria-label="Equipment and supplies" className={`${panel} absolute left-3 grid w-64 max-w-[calc(100%_-_1.5rem)] gap-2 rounded-sm p-2.5 sm:left-5 ${touch ? 'bottom-[6.2rem]' : 'bottom-3 sm:bottom-5'}`}>
                {(snapshot.warning || reading) && <p role="status" className="text-xs leading-relaxed text-[#d3c3a7]">{snapshot.warning || reading}</p>}
                <div className="pointer-events-auto flex flex-wrap items-center gap-1">
                    <select aria-label="Equipment" value={tool ?? ''} onChange={(event) => controls.selectTool(event.target.value)} className={`${button} w-full py-1.5 text-xs`}>
                        <option value="" disabled>Empty hands</option>
                        {INVESTIGATION_TOOLS.filter(({ id }) => snapshot.inventory?.includes(id)).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                    </select>
                    <button type="button" disabled={!tool} className={`${button} py-1 text-xs`} onClick={controls.use}>{touch ? 'Use' : 'Q · Use'}</button>
                    <button type="button" disabled={!tool} className={`${button} py-1 text-xs`} onClick={controls.drop}>{touch ? 'Place' : 'G · Place'}</button>
                    {controls.flashlight && <button type="button" aria-pressed={flashlight} className={`${button} py-1 text-xs`} onClick={controls.flashlight}>{touch ? 'Light' : 'F · Light'}</button>}
                </div>
                {controls.supply && <div className="pointer-events-auto flex flex-wrap gap-1">
                    {[['incense', 'Incense'], ['wards', 'Ward'], ['tonic', 'Tonic']].map(([id, label]) => (
                        <button type="button" key={id} className={`${button} py-1 text-xs`} disabled={!supplies?.[id]} onClick={() => controls.supply(id)}>{label} ×{supplies?.[id] ?? 0}</button>
                    ))}
                    {snapshot.atRelic && <button type="button" className={`${button} py-1 text-xs`} onClick={() => controls.supply('relic')}>Inspect relic</button>}
                </div>}
                {stamina < 100 && <p className="flex items-center gap-1.5 text-xs text-[#d3c3a7]">Stamina <progress aria-label="Stamina" value={stamina} max={100} className="h-1 w-12 accent-[#a4ab74]" /></p>}
                {snapshot.battery < 100 && <p className="text-xs text-[#d3c3a7]">Light {snapshot.battery}%</p>}
                {!touch && <p className="text-[0.67rem] text-[#d3c3a7]">1–3 to switch · V to speak</p>}
            </aside>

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
            {journal && <Journal snapshot={snapshot} controls={controls} close={() => setJournal(false)} />}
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
