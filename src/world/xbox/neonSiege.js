import { HEIGHT, WIDTH } from './runner';
import { polygon, SANS } from './art';

const SHIP_Y = 466;
const clamp = (x) => Math.max(32, Math.min(WIDTH - 32, x));

export function drawSiegeSky(ctx, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, '#080923');
    sky.addColorStop(0.7, '#171242');
    sky.addColorStop(1, '#38153a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (const [x, y, radius, colour] of [[198, 289, 310, '#472ca9'], [635, 255, 390, '#b92f85'], [343, 70, 280, '#245ca2']]) {
        const cloud = ctx.createRadialGradient(x, y, 0, x, y, radius);
        cloud.addColorStop(0, colour + '88');
        cloud.addColorStop(1, colour + '00');
        ctx.fillStyle = cloud;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    const planet = ctx.createRadialGradient(677, 127, 6, 720, 175, 113);
    planet.addColorStop(0, '#c28ff3');
    planet.addColorStop(0.53, '#614099');
    planet.addColorStop(1, '#171031');
    ctx.fillStyle = planet;
    ctx.save();
    ctx.shadowBlur = 24;
    ctx.shadowColor = '#9d68ff';
    ctx.beginPath();
    ctx.arc(720, 175, 105, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    for (let ring = 0; ring < 6; ring += 1) {
        ctx.strokeStyle = ring % 2 ? '#b478df83' : '#f2adf27d';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(720, 176, 139 + ring * 6, 26 + ring * 2, -0.31, 0, Math.PI);
        ctx.stroke();
    }
    for (let i = 0; i < 100; i += 1) {
        const size = 1 + i % 3;
        ctx.fillStyle = i % 7 ? '#818cca' : '#aceeff';
        ctx.fillRect((i * 211) % WIDTH, (i * 89 + time * (12 + size * 11)) % HEIGHT, size, size);
    }
}

export function createNeonSiege(random = Math.random) {
    const state = { phase: 'ready', score: 0, wave: 1, shield: 3, time: 0, x: WIDTH / 2 };
    let nextEnemy = 0;
    let nextShot = 0;
    let invulnerable = 0;
    let bossWave = 0;
    let targetX = null;
    let enemies = [];
    let bolts = [];
    let sparks = [];

    function start() {
        Object.assign(state, { phase: 'running', score: 0, wave: 1, shield: 3, time: 0, x: WIDTH / 2 });
        nextEnemy = nextShot = invulnerable = bossWave = 0;
        targetX = null;
        enemies = [];
        bolts = [];
        sparks = [];
    }

    function burst(x, y, colour) {
        for (let i = 0; i < 17; i += 1) {
            const angle = random() * Math.PI * 2;
            const speed = 55 + random() * 220;
            sparks.push({ x, y, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed, life: 0.25 + random() * 0.45, colour });
        }
    }

    function damage() {
        if (invulnerable > 0) return;
        state.shield -= 1;
        invulnerable = 1.1;
        burst(state.x, SHIP_Y, '#62dfff');
        if (!state.shield) state.phase = 'over';
    }

    function step(dt, held) {
        if (state.phase !== 'running') return;
        state.time += dt;
        state.wave = 1 + Math.floor(state.time / 14);
        invulnerable -= dt;
        const move = Number(held.has('right')) - Number(held.has('left'));
        if (move) targetX = null;
        state.x = clamp(state.x + (targetX === null ? move * dt * 440 : Math.max(-dt * 620, Math.min(dt * 620, targetX - state.x))));
        nextShot -= dt;
        if (nextShot <= 0) {
            bolts.push({ x: state.x - 11, y: SHIP_Y - 21, speed: -630 }, { x: state.x + 11, y: SHIP_Y - 21, speed: -630 });
            nextShot = 0.19;
        }
        nextEnemy -= dt;
        if (nextEnemy <= 0) {
            const boss = state.wave % 3 === 0 && bossWave !== state.wave;
            if (boss) bossWave = state.wave;
            enemies.push({ x: boss ? WIDTH / 2 : 55 + random() * (WIDTH - 110), y: -54, boss, hp: boss ? 28 : 1 + Math.floor(state.wave / 4), fire: 0.9 + random() });
            nextEnemy = Math.max(0.25, 0.9 - state.wave * 0.075);
        }
        for (const enemy of enemies) {
            if (enemy.boss && enemy.y > 124) enemy.x += Math.cos(state.time * 1.3) * dt * 160;
            else enemy.y += dt * (enemy.boss ? 58 : 92 + state.wave * 12);
            enemy.fire -= dt;
            if (enemy.fire <= 0 && enemy.y > 20 && enemy.y < SHIP_Y - 40) {
                for (const dx of enemy.boss ? [-90, 0, 90] : [0]) bolts.push({ x: enemy.x, y: enemy.y + 12, speed: 260 + 12 * state.wave, dx });
                enemy.fire = enemy.boss ? 0.53 : 2.2;
            }
            if (Math.abs(enemy.y - SHIP_Y) < 26 && Math.abs(enemy.x - state.x) < 34) damage();
        }
        for (const bolt of bolts) {
            bolt.y += dt * bolt.speed;
            bolt.x += dt * (bolt.dx ?? 0);
            if (bolt.speed < 0) {
                const enemy = enemies.find((other) => other.hp > 0 && Math.abs(other.y - bolt.y) < (other.boss ? 30 : 18) && Math.abs(other.x - bolt.x) < (other.boss ? 65 : 24));
                if (!enemy) continue;
                bolt.spent = true;
                enemy.hp -= 1;
                if (!enemy.hp) {
                    state.score += enemy.boss ? 800 : 100;
                    if (enemy.boss) state.shield = Math.min(3, state.shield + 1);
                    burst(enemy.x, enemy.y, enemy.boss ? '#ffda69' : '#ff6495');
                }
            } else if (Math.abs(bolt.y - SHIP_Y) < 17 && Math.abs(bolt.x - state.x) < 24) {
                bolt.spent = true;
                damage();
            }
        }
        bolts = bolts.filter(({ y, spent }) => !spent && y > -30 && y < HEIGHT + 30);
        enemies = enemies.filter(({ hp, y }) => hp > 0 && y < HEIGHT + 60);
        for (const spark of sparks) {
            spark.x += dt * spark.dx;
            spark.y += dt * spark.dy;
            spark.life -= dt;
        }
        sparks = sparks.filter(({ life }) => life > 0);
    }

    function draw(ctx, best, time) {
        drawSiegeSky(ctx, time);
        ctx.save();
        for (const bolt of bolts) {
            ctx.fillStyle = bolt.speed > 0 ? '#ff678e' : '#80f6ff';
            ctx.shadowColor = ctx.fillStyle;
            ctx.shadowBlur = 12;
            ctx.fillRect(bolt.x - 2, bolt.y, 4, 19);
        }
        ctx.shadowBlur = 0;
        for (const enemy of enemies) {
            ctx.fillStyle = enemy.boss ? '#ffa267' : '#e64c91';
            const span = enemy.boss ? 65 : 24;
            ctx.beginPath();
            ctx.moveTo(enemy.x - span, enemy.y - 13);
            ctx.lineTo(enemy.x + span, enemy.y - 13);
            ctx.lineTo(enemy.x + span * 0.55, enemy.y + 13);
            ctx.lineTo(enemy.x, enemy.y + 6);
            ctx.lineTo(enemy.x - span * 0.55, enemy.y + 13);
            ctx.fill();
            polygon(ctx, [[enemy.x - span, enemy.y - 13], [enemy.x, enemy.y - 20], [enemy.x + span, enemy.y - 13], [enemy.x, enemy.y + 3]], '#532044');
            ctx.fillStyle = '#fff1b0';
            ctx.fillRect(enemy.x - 6, enemy.y - 3, 12, 7);
            if (enemy.boss) ctx.fillRect(enemy.x - 65, enemy.y - 29, 130 * enemy.hp / 28, 4);
        }
        for (const spark of sparks) {
            ctx.globalAlpha = Math.min(1, spark.life * 2);
            ctx.strokeStyle = spark.colour;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(spark.x, spark.y);
            ctx.lineTo(spark.x - spark.dx * 0.07, spark.y - spark.dy * 0.07);
            ctx.stroke();
        }
        ctx.globalAlpha = invulnerable > 0 ? 0.45 + Math.sin(time * 35) * 0.28 : 1;
        ctx.shadowColor = '#57efff';
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#9af8ff';
        ctx.beginPath();
        ctx.moveTo(state.x, SHIP_Y - 29);
        ctx.lineTo(state.x + 30, SHIP_Y + 15);
        ctx.lineTo(state.x, SHIP_Y + 7);
        ctx.lineTo(state.x - 30, SHIP_Y + 15);
        ctx.fill();
        const x = state.x;
        polygon(ctx, [[x - 30, SHIP_Y + 15], [x - 22, SHIP_Y - 6], [x - 10, SHIP_Y + 4], [x - 9, SHIP_Y + 13]], '#347bcc');
        polygon(ctx, [[x + 30, SHIP_Y + 15], [x + 22, SHIP_Y - 6], [x + 10, SHIP_Y + 4], [x + 9, SHIP_Y + 13]], '#347bcc');
        polygon(ctx, [[x, SHIP_Y - 20], [x + 6, SHIP_Y + 2], [x, SHIP_Y + 9], [x - 6, SHIP_Y + 2]], '#224266');
        const thrust = 20 + Math.sin(time * 25) * 7;
        for (const nozzle of [x - 10, x + 10]) {
            polygon(ctx, [[nozzle - 5, SHIP_Y + 11], [nozzle + 5, SHIP_Y + 11], [nozzle, SHIP_Y + 13 + thrust]], '#ffaf73');
        }
        ctx.restore();
        ctx.fillStyle = '#b5f7ff';
        ctx.font = `bold 21px ${SANS}`;
        ctx.fillText(`WAVE ${state.wave}   SHIELDS ${state.shield}`, 30, 43);
        ctx.textAlign = 'right';
        ctx.fillText(`${state.score}   BEST ${best}`, WIDTH - 30, 43);
        ctx.textAlign = 'left';
    }

    return {
        state, start, step, draw,
        tap(x) { targetX = clamp(x); },
        controls: 'A / D or arrows to steer · autofire · tap to move',
        gameOver: 'Ship lost',
    };
}
