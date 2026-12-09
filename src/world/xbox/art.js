import { GROUND, HEIGHT, WIDTH } from './runner';

// The drawings shared by the game and the dashboard
export const SANS = '"Segoe UI", "Trebuchet MS", sans-serif';

export function polygon(ctx, points, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
}

// Lexi side-on, facing right: tan with a dark saddle, big upright ears, legs cycling while she runs
export function drawDog(ctx, x, feetY, time, airborne) {
    const run = airborne ? 0.6 : Math.sin(time * 22);
    const body = feetY - 34;
    ctx.save();
    ctx.lineCap = 'round';
    // legs
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 9;
    const legs = [[x + 22, run], [x + 34, -run], [x + 66, -run], [x + 78, run]];
    for (const [lx, swing] of legs) {
        ctx.beginPath();
        ctx.moveTo(lx, body + 8);
        ctx.lineTo(lx + swing * 10, feetY - 2);
        ctx.stroke();
    }
    // tail
    ctx.strokeStyle = '#c99a5b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(x + 10, body - 4);
    ctx.quadraticCurveTo(x - 14, body - 8 - run * 4, x - 10, body + 14);
    ctx.stroke();
    // body and saddle
    ctx.fillStyle = '#c99a5b';
    ctx.beginPath();
    ctx.ellipse(x + 50, body, 42, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2a1e';
    ctx.beginPath();
    ctx.ellipse(x + 46, body - 8, 30, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // head, snout, ears, eye
    ctx.fillStyle = '#c99a5b';
    ctx.beginPath();
    ctx.ellipse(x + 92, body - 20, 15, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2a1e';
    ctx.beginPath();
    ctx.ellipse(x + 106, body - 15, 11, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 82, body - 28);
    ctx.lineTo(x + 84, body - 52);
    ctx.lineTo(x + 94, body - 31);
    ctx.moveTo(x + 92, body - 31);
    ctx.lineTo(x + 100, body - 54);
    ctx.lineTo(x + 104, body - 28);
    ctx.fill();
    ctx.fillStyle = '#0b0b0b';
    ctx.beginPath();
    ctx.arc(x + 97, body - 23, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

export function drawRock(ctx, obstacle) {
    const { x, width, height } = obstacle;
    ctx.fillStyle = '#4a4f57';
    ctx.beginPath();
    ctx.moveTo(x, GROUND);
    ctx.lineTo(x + width * 0.12, GROUND - height * 0.75);
    ctx.lineTo(x + width * 0.45, GROUND - height);
    ctx.lineTo(x + width * 0.85, GROUND - height * 0.8);
    ctx.lineTo(x + width, GROUND);
    ctx.fill();
    ctx.fillStyle = '#5f8a3a';
    ctx.fillRect(x + width * 0.25, GROUND - height * 0.92, width * 0.35, 5);
}

export function drawBird(ctx, obstacle, time) {
    const y = GROUND - obstacle.lift - obstacle.height / 2;
    const flap = Math.sin(time * 18) * 10;
    ctx.fillStyle = '#5a3a24';
    ctx.beginPath();
    ctx.ellipse(obstacle.x + 27, y, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(obstacle.x + 18, y);
    ctx.lineTo(obstacle.x + 30, y - 16 - flap);
    ctx.lineTo(obstacle.x + 40, y);
    ctx.fill();
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(obstacle.x + 6, y - 6, 6, 4);
}

export function drawMoor(ctx, distance) {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#2b3a6b');
    sky.addColorStop(0.6, '#c0627a');
    sky.addColorStop(1, '#f2b36b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, GROUND);
    const light = ctx.createRadialGradient(720, 300, 27, 720, 300, 245);
    light.addColorStop(0, '#ffe2a8');
    light.addColorStop(0.45, '#ffc37a64');
    light.addColorStop(1, '#ffc37a00');
    ctx.fillStyle = light;
    ctx.fillRect(475, 55, 485, 385);
    ctx.fillStyle = '#fff1c5';
    ctx.beginPath();
    ctx.arc(720, 300, 46, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 11; i += 1) {
        const x = ((i * 173 - distance * 0.07) % 1260 + 1260) % 1260 - 150;
        const y = 89 + i * 17;
        polygon(ctx, [[x, y], [x + 65, y - 8], [x + 195, y - 4], [x + 240, y + 1], [x + 92, y + 5]], '#ffd2a438');
    }
    // Distant peaks and nearer hills scroll at separate speeds.
    [['#895e81', 0.08, 324, 108], ['#674767', 0.15, 352, 77], ['#354544', 0.38, 399, 61]].forEach(([colour, rate, base, swell], layer) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(0, GROUND);
        for (let x = 0; x <= WIDTH; x += 20) {
            const u = (x + distance * rate) / 180;
            const ridge = layer === 0 ? Math.abs(Math.sin(u * 3.2)) * 0.36 : 0;
            ctx.lineTo(x, base - swell * (0.45 + 0.3 * Math.sin(u) + 0.2 * Math.sin(u * 2.3 + 1) + ridge));
        }
        ctx.lineTo(WIDTH, GROUND);
        ctx.fill();
    });
    // the moor itself, with grass tufts passing at full speed
    const ground = ctx.createLinearGradient(0, GROUND, 0, HEIGHT);
    ground.addColorStop(0, '#cb9254');
    ground.addColorStop(0.12, '#975939');
    ground.addColorStop(1, '#432a3a');
    ctx.fillStyle = ground;
    ctx.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);
    for (let i = 0; i < 43; i += 1) {
        const x = ((i * 127 - distance) % WIDTH + WIDTH) % WIDTH;
        const y = GROUND + 8 + (i * 39 % 92);
        polygon(ctx, [[x, y], [x + 8, y - 10], [x + 13, y - 3], [x + 22, y - 8], [x + 29, y]], i % 3 ? '#492d3b85' : '#edaa6666');
    }
}

