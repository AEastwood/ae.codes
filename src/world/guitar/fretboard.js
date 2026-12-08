import { LEAD } from './rhythm';
import { FRET_COLOURS } from './songs';

const GUIDE_SPACING = 0.32;

function ring(ctx, x, y, radius, colour, active) {
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = active ? colour : '#101117';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = colour;
    ctx.stroke();
}

function gem(ctx, x, y, radius, colour) {
    const h = radius * 0.47;
    ctx.beginPath();
    ctx.moveTo(x - radius, y + h * 0.25);
    ctx.lineTo(x - radius * 0.63, y - h);
    ctx.lineTo(x + radius * 0.63, y - h);
    ctx.lineTo(x + radius, y + h * 0.25);
    ctx.lineTo(x + radius * 0.66, y + h);
    ctx.lineTo(x - radius * 0.66, y + h);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.lineWidth = Math.max(1, radius * 0.08);
    ctx.strokeStyle = '#141218';
    ctx.stroke();
    ctx.fillStyle = '#ffffffb0';
    ctx.fillRect(x - radius * 0.43, y - h * 0.6, radius * 0.86, Math.max(1, h * 0.2));
}

export function drawFretboard(canvas, keys, run, time) {
    const width = keys.offsetWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.round(width * ratio);
    const pixelsHigh = Math.round(height * ratio);
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const line = height - 24;
    const scaleAt = (y) => 0.28 + 0.72 * Math.min(1, y / line);
    const project = (x, y) => width / 2 + (x - width / 2) * scaleAt(y);
    const yAt = (ahead) => line * (1 - ahead / LEAD) ** 2;
    const lanes = [...keys.children].map((key) => ({ x: key.offsetLeft + key.offsetWidth / 2, width: key.offsetWidth }));

    ctx.beginPath();
    ctx.moveTo(project(0, 0), 0);
    ctx.lineTo(project(width, 0), 0);
    ctx.lineTo(width, line);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.lineTo(0, line);
    ctx.closePath();
    const deck = ctx.createLinearGradient(0, 0, 0, height);
    deck.addColorStop(0, '#15152340');
    deck.addColorStop(0.35, '#1f2029eb');
    deck.addColorStop(1, '#0a0b10');
    ctx.fillStyle = deck;
    ctx.fill();
    ctx.strokeStyle = '#847267';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (run) {
        // These guides show motion even between notes. Their position follows the audio clock.
        const phase = ((time % GUIDE_SPACING) + GUIDE_SPACING) % GUIDE_SPACING;
        ctx.strokeStyle = '#ead6bf';
        ctx.lineWidth = 1;
        for (let ahead = GUIDE_SPACING - phase; ahead < LEAD; ahead += GUIDE_SPACING) {
            const y = yAt(ahead);
            ctx.globalAlpha = 0.27 * Math.min(1, y / 58, (line - y) / 38);
            ctx.beginPath();
            ctx.moveTo(project(2, y), y);
            ctx.lineTo(project(width - 2, y), y);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    lanes.forEach(({ x }, index) => {
        const colour = FRET_COLOURS[index];
        const string = ctx.createLinearGradient(0, 0, 0, line);
        string.addColorStop(0, `${colour}0d`);
        string.addColorStop(1, `${colour}74`);
        ctx.beginPath();
        ctx.moveTo(project(x, 0), 0);
        ctx.lineTo(x, line);
        ctx.strokeStyle = string;
        ctx.lineWidth = 1.5;
        ctx.stroke();
    });

    ctx.fillStyle = '#0e0e16';
    ctx.fillRect(1, line - 14, width - 2, 29);
    ctx.fillStyle = '#796b5f';
    ctx.fillRect(1, line - 14, width - 2, 1);
    lanes.forEach(({ x, width: laneWidth }, index) => {
        ring(ctx, x, line, laneWidth * 0.36, FRET_COLOURS[index], false);
    });

    const notes = run?.state.notes ?? [];
    for (const note of notes) {
        const ahead = note.time - time;
        if (ahead > LEAD) break;
        if (ahead < -0.24) continue;
        const lane = lanes[note.key - 1];
        if (!lane) continue;
        const colour = FRET_COLOURS[note.key - 1];
        if (note.result && note.result !== 'miss') {
            const age = Math.max(0, -ahead);
            ctx.globalAlpha = 1 - age / 0.24;
            ring(ctx, lane.x, line, lane.width * 0.36 + age * 28, colour, true);
        } else {
            const y = yAt(ahead);
            ctx.globalAlpha = note.result === 'miss' ? 0.28 : 1;
            gem(ctx, project(lane.x, y), y, lane.width * 0.36 * scaleAt(y), colour);
        }
        ctx.globalAlpha = 1;
    }
}
