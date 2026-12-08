import * as THREE from 'three';
import { drawBird, drawDog, drawMoor, drawRock, roundRect, SANS } from './art';
import { createDashboard } from './dashboard';
import { loadProgress, saveProgress, unlockFor } from './progress';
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
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 56px ${SANS}`;
        ctx.fillText(state.phase === 'over' ? 'Wipeout!' : 'Lexi Run', WIDTH / 2, 220);
        ctx.font = `24px ${SANS}`;
        ctx.fillText('Space, W or tap to jump  ·  Esc for the dashboard', WIDTH / 2, 280);
        if (state.phase === 'over') ctx.fillText(`Score ${runner.score()}`, WIDTH / 2, 320);
    }
    ctx.textAlign = 'left';
}

const TOAST_SECONDS = 5;

// An original little chime for an unlock: a soft whoosh under two bell notes rising a fifth
let audio = null;
function chime() {
    try {
        audio ??= new AudioContext();
        if (audio.state === 'suspended') audio.resume();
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

/*
  The TV: the dashboard, and Lexi Run when it's launched from there. Takes the controller's buttons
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
    const dashboard = createDashboard();
    const progress = loadProgress();
    runner.state.best = progress.best;
    const toasts = [];                   // queued unlocks, shown one after another
    let screen = 'dashboard';
    let sinceDraw = Infinity;

    // Returns 'exit' when B is pressed on the dashboard's top level: time to get up from the TV
    function press(action) {
        if (screen === 'game') {
            if (action === 'b') screen = 'dashboard';
            else if (action === 'a' || action === 'up') runner.jump();
            return null;
        }
        const result = dashboard.input(action);
        if (result === 'play') screen = 'game';
        return result === 'exit' ? 'exit' : null;
    }

    return {
        texture,
        press,
        // A click or tap on the TV at (x, y) in its pixels
        tap(x, y) {
            if (screen === 'game') {
                runner.jump();
                return;
            }
            if (dashboard.pointer(x, y) === 'play') screen = 'game';
        },
        update(dt, active) {
            const running = active && screen === 'game';
            if (running) {
                runner.step(dt);
                const fresh = unlockFor(progress, runner.score());
                if (fresh.length) {
                    toasts.push(...fresh.map(([name, , , points]) => ({ name, points, age: 0 })));
                    chime();
                }
                if (fresh.length || runner.state.best > progress.best) {
                    progress.best = Math.max(progress.best, runner.state.best);
                    saveProgress(progress);
                }
            } else {
                runner.state.time += dt;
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
                drawMoor(ctx, runner.state.distance);
                for (const obstacle of runner.state.obstacles) {
                    if (obstacle.kind === 'rock') drawRock(ctx, obstacle);
                    else drawBird(ctx, obstacle, runner.state.time);
                }
                drawDog(ctx, DOG.x, GROUND - runner.state.y, runner.state.time, runner.state.y > 0);
                drawHud(ctx, runner);
            } else {
                dashboard.draw(ctx, progress, runner.state.time);
            }
            if (toasts.length) drawToast(ctx, toasts[0]);
            texture.needsUpdate = true;
        },
        dispose() {
            texture.dispose();
        },
    };
}
