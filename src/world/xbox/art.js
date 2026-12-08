import { GROUND, HEIGHT, WIDTH } from './runner';

// The drawings shared by the game and the dashboard
export const SANS = '"Segoe UI", "Trebuchet MS", sans-serif';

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
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath();
    ctx.arc(720, 300, 46, 0, Math.PI * 2);
    ctx.fill();
    // two bands of hills sliding at different speeds
    [['#6b4f6e', 0.15, 330, 60], ['#4b5a3a', 0.4, 380, 40]].forEach(([colour, rate, base, swell]) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(0, GROUND);
        for (let x = 0; x <= WIDTH; x += 20) {
            const u = (x + distance * rate) / 180;
            ctx.lineTo(x, base - swell * (0.5 + 0.3 * Math.sin(u) + 0.2 * Math.sin(u * 2.3 + 1)));
        }
        ctx.lineTo(WIDTH, GROUND);
        ctx.fill();
    });
    // the moor itself, with grass tufts passing at full speed
    ctx.fillStyle = '#b8893f';
    ctx.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);
    ctx.fillStyle = '#8f6a2e';
    for (let i = 0; i < 14; i += 1) {
        const x = ((i * 97 - distance) % WIDTH + WIDTH) % WIDTH;
        ctx.fillRect(x, GROUND + 18 + (i % 3) * 22, 26, 4);
    }
}

