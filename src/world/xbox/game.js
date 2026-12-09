import * as THREE from 'three';
import { drawBird, drawDog, drawMoor, drawRock, roundRect, SANS } from './art';
import { createDashboard } from './dashboard';
import { ARCADE } from './arcade';
import { createNeonSiege, drawSiegeSky } from './neonSiege';
import { loadProgress, saveProgress, unlockFor } from './progress';
import { createRiftRacer, drawRiftSky } from './riftRacer';
import { createRunner, DOG, GROUND, HEIGHT, WIDTH } from './runner';


function drawHud(ctx, runner) {
    const { state } = runner;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, WIDTH - 230, 24, 200, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.font = `700 30px ${SANS}`;
    ctx.fillText(String(runner.score()).padStart(5, '0'), WIDTH - 48, 66);
    ctx.font = `14px ${SANS}`;
    ctx.fillText(`BEST ${state.best}`, WIDTH - 48, 82);
    ctx.textAlign = 'center';
    if (state.phase !== 'running') {
        ctx.fillStyle = 'rgba(10,12,20,0.55)';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.save();
        ctx.shadowBlur = 25;
        ctx.shadowColor = '#ff966e';
        ctx.fillStyle = '#fff0c9';
        ctx.font = `800 56px ${SANS}`;
        ctx.fillText(state.phase === 'over' ? 'Wipeout!' : 'Lexi Run', WIDTH / 2, 220);
        ctx.restore();
        ctx.fillStyle = '#ffffff';
        ctx.font = `24px ${SANS}`;
        ctx.fillText('Space, W or tap to jump  ·  Esc for the dashboard', WIDTH / 2, 280);
        if (state.phase === 'over') ctx.fillText(`Score ${runner.score()}`, WIDTH / 2, 320);
    }
    ctx.textAlign = 'left';
}

const TOAST_SECONDS = 5;

// An original little chime for an unlock: a soft whoosh under two bell notes rising a fifth
let audio = null;
function startAudio() {
    try {
        audio ??= new AudioContext();
        if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch {
        // The arcade remains playable without sound.
    }
}

function arcadeEffect(hit) {
    if (audio?.state !== 'running') return;
    const now = audio.currentTime;
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    oscillator.type = hit ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(hit ? 152 : 350, now);
    oscillator.frequency.exponentialRampToValueAtTime(hit ? 46 : 620, now + 0.16);
    envelope.gain.setValueAtTime(0.095, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    oscillator.connect(envelope).connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.22);
}

function chime() {
    try {
        audio ??= new AudioContext();
        if (audio.state === 'suspended') void audio.resume().catch(() => {});
        const now = audio.currentTime;
        const out = audio.createGain();
        out.gain.value = 0.18;
        out.connect(audio.destination);
        [[659.25, 0], [987.77, 0.14]].forEach(([frequency, delay]) => {
            for (const [ratio, level] of [[1, 1], [2.01, 0.25]]) {
                const tone = audio.createOscillator();
                const envelope = audio.createGain();
                tone.type = 'sine';
                tone.frequency.value = frequency * ratio;
                envelope.gain.setValueAtTime(0, now + delay);
                envelope.gain.linearRampToValueAtTime(level, now + delay + 0.015);
                envelope.gain.exponentialRampToValueAtTime(0.0001, now + delay + 1.1);
                tone.connect(envelope).connect(out);
                tone.start(now + delay);
                tone.stop(now + delay + 1.2);
            }
        });
        const length = Math.floor(audio.sampleRate * 0.5);
        const noise = audio.createBuffer(1, length, audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
        const whoosh = audio.createBufferSource();
        whoosh.buffer = noise;
        const band = audio.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.setValueAtTime(800, now);
        band.frequency.exponentialRampToValueAtTime(4000, now + 0.45);
        const quiet = audio.createGain();
        quiet.gain.value = 0.25;
        whoosh.connect(band).connect(quiet).connect(out);
        whoosh.start(now);
    } catch {
        // No Web Audio: the pop-up alone will do
    }
}

// The unlock pop-up: a dark pill rising from the bottom with a trophy disc, then sliding away
function drawToast(ctx, toast) {
    const t = toast.age;
    const rise = Math.min(1, t / 0.35) * Math.min(1, (TOAST_SECONDS - t) / 0.35);
    const eased = 1 - (1 - Math.max(0, rise)) ** 3;
    const width = 470;
    const x = (WIDTH - width) / 2;
    const y = HEIGHT - 20 - 84 * eased;
    ctx.save();
    ctx.globalAlpha = Math.max(0, rise);
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#1b1d20';
    roundRect(ctx, x, y, width, 72, 36);
    ctx.fill();
    ctx.shadowBlur = 0;
    const disc = ctx.createRadialGradient(x + 36, y + 30, 4, x + 36, y + 36, 30);
    disc.addColorStop(0, '#8be06a');
    disc.addColorStop(1, '#2f8a1a');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(x + 36, y + 36, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `26px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('🏆', x + 36, y + 45);
    ctx.textAlign = 'left';
    ctx.font = `600 16px ${SANS}`;
    ctx.fillStyle = '#cfd3d6';
    ctx.fillText('Achievement unlocked', x + 78, y + 30);
    ctx.font = `700 20px ${SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${toast.points}G - ${toast.name}`, x + 78, y + 55);
    ctx.restore();
}

function drawArcadeCard(ctx, game, session, colour) {
    if (session.state.phase === 'running') return;
    const ready = session.state.phase === 'ready';
    ctx.save();
    ctx.fillStyle = 'rgba(8, 10, 25, 0.71)';
    roundRect(ctx, 112, 149, 736, 247, 17);
    ctx.fill();
    ctx.strokeStyle = colour + '72';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 24;
    ctx.font = `900 62px ${SANS}`;
    const title = ready ? game.name : session.state.finished ? 'Rift cleared' : session.gameOver;
    ctx.fillText(title, WIDTH / 2, 240);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#e9edf7';
    ctx.font = `21px ${SANS}`;
    ctx.fillText(ready ? session.controls : `Score ${session.state.score}`, WIDTH / 2, 293);
    ctx.fillText(`${ready ? 'Space or tap to start' : 'Space or tap to restart'}  ·  Esc for dashboard`, WIDTH / 2, 350);
    ctx.restore();
}

/*
  The TV: the dashboard and the selected arcade game. Takes the controller's buttons
  (left, right, up, down, a, b) while I'm playing; draws onto a canvas texture.
*/
export function createGame() {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const runner = createRunner();
    const games = { siege: createNeonSiege(), rift: createRiftRacer() };
    const held = new Set();
    const dashboard = createDashboard();
    const progress = loadProgress();
    runner.state.best = progress.best;
    const toasts = [];                   // queued unlocks, shown one after another
    let screen = 'dashboard';
    let selected = ARCADE[0];
    let sinceDraw = Infinity;
    let sinceSave = 0;
    let savePending = false;

    function launch() {
        startAudio();
        selected = ARCADE.find(({ id }) => id === dashboard.state.game);
        held.clear();
        screen = 'game';
    }

    // Returns 'exit' when B is pressed on the dashboard's top level: time to get up from the TV
    function press(action, repeat = false) {
        if (screen === 'game') {
            if (action === 'b') {
                saveProgress(progress);
                held.clear();
                screen = 'dashboard';
            } else if (selected.id === 'lexi') {
                if (action === 'a' || action === 'up') runner.jump();
            } else {
                held.add(action);
                const session = games[selected.id];
                if (!repeat && session.state.phase !== 'running' && (action === 'a' || action === 'up')) session.start();
                else if (!repeat) session.input?.(action);
            }
            return null;
        }
        const result = dashboard.input(action);
        if (result === 'play') launch();
        return result === 'exit' ? 'exit' : null;
    }

    return {
        texture,
        press,
        release(action) { held.delete(action); },
        releaseAll() { held.clear(); },
        // A click or tap on the TV at (x, y) in its pixels
        tap(x, y) {
            if (screen === 'game') {
                if (selected.id === 'lexi') runner.jump();
                else {
                    const session = games[selected.id];
                    if (session.state.phase !== 'running') session.start();
                    else session.tap(x);
                }
                return;
            }
            if (dashboard.pointer(x, y) === 'play') launch();
        },
        update(dt, active) {
            const running = active && screen === 'game';
            if (selected.id !== 'lexi' || !running) runner.state.time += dt;
            if (running) {
                const session = games[selected.id];
                if (session) {
                    const health = session.state.shield ?? session.state.hull;
                    const score = session.state.score;
                    session.step(dt, held);
                    if ((session.state.shield ?? session.state.hull) < health) arcadeEffect(true);
                    else if (session.state.score - score >= 100) arcadeEffect(false);
                } else runner.step(dt);
                const score = session?.state.score ?? runner.score();
                const fresh = unlockFor(progress, score, selected.id);
                if (fresh.length) {
                    toasts.push(...fresh.map(([name, , , points]) => ({ name, points, age: 0 })));
                    chime();
                }
                const previousBest = session ? progress.scores?.[selected.id] ?? 0 : progress.best;
                const best = Math.max(previousBest, session ? score : runner.state.best);
                if (session) {
                    progress.scores ??= {};
                    progress.scores[selected.id] = best;
                } else progress.best = best;
                savePending ||= best > previousBest;
                sinceSave += dt;
                if (fresh.length || (savePending && (sinceSave > 2 || (session?.state ?? runner.state).phase === 'over'))) {
                    saveProgress(progress);
                    sinceSave = 0;
                    savePending = false;
                }
            }
            if (toasts.length) {
                toasts[0].age += dt;
                if (toasts[0].age >= TOAST_SECONDS) {
                    toasts.shift();
                    if (toasts.length) chime();
                }
            }
            // Menus only need ~15 fps; the game gets every frame
            sinceDraw += dt;
            if (!ctx || (!running && sinceDraw < 1 / 15)) return;
            sinceDraw = 0;
            if (screen === 'game') {
                const session = games[selected.id];
                if (session) {
                    session.draw(ctx, progress.scores?.[selected.id] ?? 0, runner.state.time);
                    drawArcadeCard(ctx, selected, session, selected.colour);
                } else {
                    drawMoor(ctx, runner.state.distance);
                    if (runner.score() >= 500 && runner.state.phase === 'running') {
                        ctx.strokeStyle = 'rgba(253,217,172,0.35)';
                        for (let index = 0; index < 13; index += 1) {
                            const x = (WIDTH + (index * 89 - runner.state.distance * 1.8) % WIDTH) % WIDTH;
                            const y = index % 2 ? 72 + index * 5 : 432 + index * 6;
                            ctx.beginPath();
                            ctx.moveTo(x, y);
                            ctx.lineTo(x + 36 + index * 2, y);
                            ctx.stroke();
                        }
                    }
                    for (const obstacle of runner.state.obstacles) {
                        if (obstacle.kind === 'rock') drawRock(ctx, obstacle);
                        else drawBird(ctx, obstacle, runner.state.time);
                    }
                    const lift = runner.state.y;
                    ctx.fillStyle = `rgba(38, 24, 35, ${0.5 / (1 + lift / 48)})`;
                    ctx.beginPath();
                    ctx.ellipse(DOG.x + 50, GROUND + 2, 48, 7, 0, 0, Math.PI * 2);
                    ctx.fill();
                    if (runner.state.phase === 'running' && lift < 20) {
                        for (let i = 0; i < 11; i += 1) {
                            const age = ((runner.state.distance / 160 + i * 0.27) % 1);
                            ctx.fillStyle = `rgba(251,190,127,${(1 - age) * 0.36})`;
                            ctx.beginPath();
                            ctx.arc(DOG.x + 38 - age * 91, GROUND - age * (10 + i * 2), 2 + age * 6, 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                    drawDog(ctx, DOG.x, GROUND - lift, runner.state.time, lift > 0);
                    drawHud(ctx, runner);
                }
            } else {
                dashboard.draw(ctx, progress, runner.state.time, (id, surface, time) => {
                    if (id === 'siege') drawSiegeSky(surface, time);
                    else drawRiftSky(surface, time);
                });
            }
            if (toasts.length) drawToast(ctx, toasts[0]);
            texture.needsUpdate = true;
        },
        dispose() {
            saveProgress(progress);
            texture.dispose();
        },
    };
}
