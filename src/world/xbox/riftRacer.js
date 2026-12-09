import { WIDTH, HEIGHT } from './runner';
import { polygon, SANS } from './art';

const HORIZON = 203;
const CAR_Y = 466;
const FINISH = 2500;
const clampLane = (lane) => Math.max(-1, Math.min(1, lane));
const roadX = (lane, depth, curve) => WIDTH / 2 + curve * (1 - depth) ** 2 + lane * (18 + depth * 179);
const roadY = (depth) => HORIZON + depth * (HEIGHT - HORIZON);

export function drawRiftSky(ctx, time, distance = time * 45) {
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 100);
    sky.addColorStop(0, '#120e3b');
    sky.addColorStop(1, '#fa5980');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const aura = ctx.createRadialGradient(720, 130, 30, 720, 130, 183);
    aura.addColorStop(0, '#ffb388aa');
    aura.addColorStop(1, '#ff885600');
    ctx.fillStyle = aura;
    ctx.fillRect(530, 0, 380, 320);
    const sun = ctx.createLinearGradient(0, 64, 0, 196);
    sun.addColorStop(0, '#fff5b5');
    sun.addColorStop(1, '#ff766e');
    ctx.fillStyle = sun;
    ctx.save();
    ctx.beginPath();
    ctx.arc(720, 130, 66, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillRect(650, 64, 140, 74);
    for (let y = 141; y < 197; y += 8) ctx.fillRect(650, y, 140, 5);
    ctx.restore();
    ctx.fillStyle = '#30224f';
    ctx.beginPath();
    ctx.moveTo(0, HORIZON);
    for (let i = 0; i < 22; i += 1) ctx.lineTo(i * 48, HORIZON - (i * i * 91 % 96));
    ctx.lineTo(WIDTH, HORIZON + 16);
    ctx.lineTo(0, HORIZON + 16);
    ctx.fill();
    for (let i = 0; i < 33; i += 1) {
        const x = i * 30;
        const height = 9 + (i * i * 17 % 42);
        ctx.fillStyle = i % 2 ? '#221c47' : '#181733';
        ctx.fillRect(x, HORIZON - height, 10 + i % 4 * 4, height);
        ctx.fillStyle = i % 3 ? '#a286db91' : '#ffad79b0';
        for (let y = HORIZON - height + 6; y < HORIZON - 4; y += 7) ctx.fillRect(x + 3, y, 3, 2);
    }

    const curve = Math.sin(distance * 0.007) * 145;
    for (let y = HORIZON; y < HEIGHT; y += 3) {
        const depth = (y - HORIZON) / (HEIGHT - HORIZON);
        const stripe = (Math.floor(120 / Math.max(depth, 0.015) + distance / 4) % 13) < 6;
        ctx.fillStyle = stripe ? '#211737' : '#2d1b46';
        ctx.fillRect(0, y, WIDTH, 3);
        const left = roadX(-1.53, depth, curve);
        const right = roadX(1.53, depth, curve);
        ctx.fillStyle = stripe ? '#211f37' : '#282740';
        ctx.fillRect(left, y, right - left, 3);
        ctx.fillStyle = stripe ? '#fb80ae' : '#4cf1ec';
        ctx.fillRect(left, y, 2 + depth * 7, 3);
        ctx.fillRect(right - 2 - depth * 7, y, 2 + depth * 7, 3);
        if (stripe) {
            ctx.fillStyle = '#c7c5e4';
            for (const marker of [-0.5, 0.5]) ctx.fillRect(roadX(marker, depth, curve), y, 1 + depth * 3, 3);
        }
    }
    for (let i = 0; i < 14; i += 1) {
        const depth = ((i + distance / 40) % 14) / 14;
        const y = roadY(depth);
        for (const side of [-1, 1]) {
            const x = roadX(side * 1.8, depth, curve);
            const height = depth * 76 + 4;
            ctx.fillStyle = '#302243';
            ctx.fillRect(x - 2 - depth * 2, y - height, 4 + depth * 4, height);
            ctx.fillStyle = side === -1 ? '#ff76ac' : '#6df8ff';
            ctx.fillRect(x - depth * 7, y - height, 3 + depth * 14, 2 + depth * 4);
        }
    }
    return curve;
}

export function createRiftRacer(random = Math.random) {
    const state = { phase: 'ready', distance: 0, score: 0, lane: 0, hull: 3, charge: 1, speed: 0, boost: false, finished: false };
    let position = 0;
    let gates = [];
    let nextGate = 0;
    let impact = 0;
    let touchBoost = 0;

    function start() {
        Object.assign(state, { phase: 'running', distance: 0, score: 0, lane: 0, hull: 3, charge: 1, speed: 66, boost: false, finished: false });
        position = nextGate = impact = touchBoost = 0;
        gates = [];
    }

    function input(action) {
        if (action === 'left') state.lane = clampLane(state.lane - 1);
        if (action === 'right') state.lane = clampLane(state.lane + 1);
    }

    function step(dt, held) {
        if (state.phase !== 'running') return;
        touchBoost = Math.max(0, touchBoost - dt);
        state.boost = (held.has('a') || held.has('up') || touchBoost > 0) && state.charge > 0.035;
        state.charge = Math.max(0, Math.min(1, state.charge + dt * (state.boost ? -0.43 : 0.094)));
        state.speed += ((state.boost ? 117 : 67 + state.distance / 200) - state.speed) * Math.min(1, dt * 4);
        position += (state.lane - position) * Math.min(1, dt * 13);
        state.distance += dt * state.speed;
        state.score = Math.floor(state.distance + state.charge * 50);
        impact = Math.max(0, impact - dt);
        nextGate -= state.speed * dt;
        if (nextGate <= 0) {
            const lane = Math.floor(random() * 3) - 1;
            const type = random() < 0.38 ? 'energy' : 'barrier';
            gates.push({ lane, type, depth: 0, checked: false });
            if (type === 'barrier' && state.distance > 850 && random() < 0.46) {
                gates.push({ lane: lane === 1 ? 0 : lane + 1, type, depth: 0, checked: false });
            }
            nextGate = Math.max(41, 75 - state.distance / 80);
        }
        const carDepth = (CAR_Y - HORIZON) / (HEIGHT - HORIZON);
        for (const gate of gates) {
            gate.depth += dt * state.speed / 235;
            if (gate.checked || gate.depth < carDepth) continue;
            gate.checked = true;
            if (Math.abs(gate.lane - position) >= 0.46) continue;
            if (gate.type === 'energy') state.charge = Math.min(1, state.charge + 0.34);
            else if (impact <= 0) {
                state.hull -= 1;
                state.speed *= 0.43;
                impact = 0.8;
            }
        }
        gates = gates.filter(({ depth }) => depth < 1.15);
        if (state.distance >= FINISH) {
            state.finished = true;
            state.score += 500 + state.hull * 75;
            state.phase = 'over';
        } else if (!state.hull) state.phase = 'over';
    }

    function draw(ctx, best, time) {
        const curve = drawRiftSky(ctx, time, state.distance);
        for (const { lane, type, depth } of gates.toSorted((a, b) => a.depth - b.depth)) {
            const x = roadX(lane, depth, curve);
            const y = roadY(depth);
            const size = 5 + depth * 65;
            ctx.save();
            ctx.translate(x, y - size * 0.3);
            ctx.fillStyle = type === 'barrier' ? '#ff658b' : '#6bffdc';
            ctx.shadowBlur = 10;
            ctx.shadowColor = ctx.fillStyle;
            if (type === 'energy') ctx.rotate(Math.PI / 4);
            ctx.fillRect(-size / 2, -size * 0.42, size, size * 0.65);
            ctx.fillStyle = '#33294c';
            ctx.fillRect(-size * 0.29, -size * 0.25, size * 0.58, size * 0.27);
            ctx.restore();
        }
        if (state.boost) {
            ctx.strokeStyle = '#ffaa7f';
            for (let i = 0; i < 26; i += 1) {
                const depth = ((i * 13 + time * 150) % 100) / 100;
                const x = WIDTH / 2 + (i % 2 ? 1 : -1) * (75 + depth * (150 + i * 11));
                const y = HORIZON + depth * HEIGHT * 0.64;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(WIDTH / 2 + (x - WIDTH / 2) * 1.11, y + 18);
                ctx.stroke();
            }
        }
        const x = roadX(position, (CAR_Y - HORIZON) / (HEIGHT - HORIZON), curve);
        ctx.fillStyle = '#141727';
        ctx.fillRect(x - 53, CAR_Y + 5, 106, 23);
        ctx.fillStyle = impact > 0 && Math.sin(time * 50) > 0 ? '#ff764f' : '#5af0ec';
        ctx.beginPath();
        ctx.moveTo(x - 55, CAR_Y + 13);
        ctx.lineTo(x - 25, CAR_Y - 29);
        ctx.lineTo(x + 25, CAR_Y - 29);
        ctx.lineTo(x + 55, CAR_Y + 13);
        ctx.fill();
        polygon(ctx, [[x - 22, CAR_Y - 23], [x + 22, CAR_Y - 23], [x + 31, CAR_Y - 6], [x - 31, CAR_Y - 6]], '#343b71');
        polygon(ctx, [[x - 52, CAR_Y + 12], [x + 52, CAR_Y + 12], [x + 45, CAR_Y + 24], [x - 45, CAR_Y + 24]], '#223654');
        ctx.save();
        ctx.shadowBlur = state.boost ? 23 : 12;
        ctx.shadowColor = state.boost ? '#ffd36a' : '#ff557b';
        ctx.fillStyle = ctx.shadowColor;
        for (const side of [-1, 1]) {
            const exhaust = x + side * 34;
            ctx.fillRect(exhaust - 13, CAR_Y + 9, 26, 5);
            if (state.boost) polygon(ctx, [[exhaust - 9, CAR_Y + 17], [exhaust + 9, CAR_Y + 17], [exhaust, CAR_Y + 52 + Math.sin(time * 38) * 9]], '#ffb871');
        }
        ctx.restore();
        ctx.fillStyle = '#fff2d1';
        ctx.font = `bold 21px ${SANS}`;
        ctx.fillText(`HULL ${state.hull}   BOOST ${Math.round(state.charge * 100)}%`, 30, 43);
        ctx.textAlign = 'right';
        ctx.fillText(`${state.score}   BEST ${best}`, WIDTH - 30, 43);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#17152a';
        ctx.fillRect(30, 59, 212, 7);
        ctx.fillStyle = '#ffbb6b';
        ctx.fillRect(30, 59, 212 * Math.min(1, state.distance / FINISH), 7);
    }

    return {
        state, start, input, step, draw,
        tap(x) {
            if (x < WIDTH * 0.38) input('left');
            else if (x > WIDTH * 0.62) input('right');
            else touchBoost = 0.65;
        },
        controls: 'A / D or arrows to change lane · Space to boost',
        gameOver: 'Rift wreck',
    };
}
