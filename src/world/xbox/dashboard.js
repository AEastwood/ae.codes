import { WALLPAPER_URL } from '../desktop/windows';
import gamerpicUrl from '../../assets/xbox-gamerpic.png';
import { drawDog, drawMoor, roundRect, SANS } from './art';
import { DOG, GROUND, HEIGHT, WIDTH } from './runner';
import { ACHIEVEMENTS, ARCADE } from './arcade';

export const GAMERTAG = 'doowtsae';

const panel = (title, lines) => ({ kind: 'panel', title, lines });

/*
  The blades: one open at a time, the rest as tabs either side. Each menu item either starts the game or
  opens a panel inside the blade.
*/
export const BLADES = [
    {
        name: 'Marketplace', colour: '#f08a24', items: [
            ['Game Demos', panel('Game Demos', ['The three arcade games are installed on the Games blade.'])],
            ['Themes', panel('Themes', ['Current theme: Moorland at Dusk'])],
            ['Gamer Pictures', { kind: 'gamerpic', title: 'Gamer Pictures' }],
            ['Redeem Code', panel('Redeem Code', ['Codes can\'t be redeemed offline.'])],
        ],
    },
    {
        name: 'Xbox Live', colour: '#5dbb2f', card: true, items: [
            ['Messages', panel('Messages', ['From ae.codes:', '"Thanks for stopping by the room!"'])],
            ['Friends', panel('Friends', ['Lexi  ·  Online  ·  Napping on the moor', 'Everyone else  ·  Offline'])],
            ['Recent Players', panel('Recent Players', ['The arcade games are single player.'])],
            ['Gamer Profile', { kind: 'profile', title: 'Gamer Profile' }],
        ],
    },
    {
        name: 'Games', colour: '#3a9a3a', items: [
            ...ARCADE.map((game) => [`Play ${game.name}`, { kind: 'play', game }]),
            ['Achievements', { kind: 'achievements', title: 'Achievements' }],
            ['High Scores', { kind: 'scores', title: 'High Scores' }],
        ],
    },
    {
        name: 'Media', colour: '#2f7fd1', items: [
            ['Pictures', { kind: 'picture', title: 'Pictures' }],
            ['Music', panel('Music', ['Feel Good Inc. is on the computer:', 'use the music player at the desk.'])],
            ['Videos', panel('Videos', ['No videos found.'])],
        ],
    },
    {
        name: 'System', colour: '#9aa3ab', items: [
            ['Console Settings', panel('Console Settings', ['Display: 1080p', 'Console name: The Bedroom'])],
            ['Family Settings', panel('Family Settings', ['Off'])],
            ['Memory', panel('Memory', ['Three arcade games installed'])],
            ['Network Settings', panel('Network Settings', ['Connected to the room\'s Wi-Fi'])],
        ],
    },
];

const TAB = 38;
const TOP = 24;
const BOTTOM = HEIGHT - 24;
const BEND = 10;

function bladeShift(y) {
    const t = (y - TOP) / (BOTTOM - TOP);
    return 4 * BEND * t * (1 - t);
}

function bladePath(ctx, left, right) {
    const mid = (TOP + BOTTOM) / 2;
    ctx.beginPath();
    ctx.moveTo(left, TOP);
    ctx.lineTo(right, TOP);
    ctx.quadraticCurveTo(right + 2 * BEND, mid, right, BOTTOM);
    ctx.lineTo(left, BOTTOM);
    ctx.quadraticCurveTo(left + 2 * BEND, mid, left, TOP);
    ctx.closePath();
}

// Where each blade's tab or open panel sits on screen
function layout(open) {
    const right = WIDTH - 20 - TAB * (BLADES.length - open - 1);
    const left = 26 + open * TAB;
    return {
        left,
        right,
        tabX: (i) => (i < open ? 26 + i * TAB : right + (i - open - 1) * TAB),
        itemY: (i) => (BLADES[open].card ? 250 : 130) + i * 42,   // below the gamer card when there is one
        menuX: left + 28,
    };
}

export function createDashboard() {
    const state = { open: 1, item: 0, view: null, game: 'lexi', achievementPage: 0 };
    let shown = null;
    let openedAt = 0;
    const picture = typeof Image === 'undefined' ? null : new Image();
    if (picture) picture.src = WALLPAPER_URL;
    const gamerpic = typeof Image === 'undefined' ? null : new Image();
    if (gamerpic) gamerpic.src = gamerpicUrl;

    const blade = () => BLADES[state.open];

    // Returns 'play' to start the game, 'exit' to leave the TV, or nothing
    function input(action) {
        if (state.view) {
            if (state.view.kind === 'achievements' && (action === 'left' || action === 'right')) {
                state.achievementPage = (state.achievementPage + (action === 'right' ? 1 : ARCADE.length - 1)) % ARCADE.length;
                shown = null;
            }
            if (action === 'b' || action === 'a') state.view = null;
            return null;
        }
        const count = blade().items.length;
        if (action === 'left' && state.open > 0) Object.assign(state, { open: state.open - 1, item: 0 });
        if (action === 'right' && state.open < BLADES.length - 1) Object.assign(state, { open: state.open + 1, item: 0 });
        if (action === 'up') state.item = (state.item + count - 1) % count;
        if (action === 'down') state.item = (state.item + 1) % count;
        if (action === 'b') return 'exit';
        if (action === 'a') {
            const target = blade().items[state.item][1];
            if (target.kind === 'play') {
                state.game = target.game.id;
                return 'play';
            }
            state.view = target;
        }
        return null;
    }

    // A click or tap on the TV, in screen pixels
    function pointer(x, y) {
        const at = layout(state.open);
        if (state.view?.kind === 'achievements' && y >= 106 && y < 145) {
            const tab = Math.floor((x - at.menuX - 16) / 150);
            if (tab >= 0 && tab < ARCADE.length) {
                state.achievementPage = tab;
                shown = null;
                return null;
            }
        }
        if (state.view) return input('b');
        for (let i = 0; i < BLADES.length; i += 1) {
            const tabLeft = at.tabX(i) + bladeShift(y);
            if (i !== state.open && x >= tabLeft && x < tabLeft + TAB && y > TOP && y < BOTTOM) {
                Object.assign(state, { open: i, item: 0 });
                return null;
            }
        }
        const items = blade().items;
        for (let i = 0; i < items.length; i += 1) {
            if (x > at.menuX && x < at.menuX + 380 && y > at.itemY(i) - 26 && y < at.itemY(i) + 10) {
                state.item = i;
                return input('a');
            }
        }
        return null;
    }

    function drawCard(ctx, x, y, progress) {
        const surface = ctx.createLinearGradient(x, y, x, y + 120);
        surface.addColorStop(0, '#405056');
        surface.addColorStop(1, '#222e33');
        ctx.fillStyle = surface;
        roundRect(ctx, x, y, 380, 120, 10);
        ctx.fill();
        ctx.strokeStyle = '#617174';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Gamer picture: Lexi
        ctx.save();
        roundRect(ctx, x + 12, y + 12, 96, 96, 6);
        ctx.clip();
        ctx.fillStyle = '#263439';
        ctx.fillRect(x + 12, y + 12, 96, 96);
        if (gamerpic?.complete && gamerpic.naturalWidth) ctx.drawImage(gamerpic, x + 12, y + 12, 96, 96);
        ctx.restore();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 26px ${SANS}`;
        ctx.fillText(GAMERTAG, x + 124, y + 40);
        ctx.font = `600 18px ${SANS}`;
        ctx.fillText(`Ⓖ ${gamerscore(progress.unlocked)}`, x + 124, y + 68);
        ctx.fillStyle = '#ffd34d';
        ctx.fillText('★★★★★', x + 230, y + 68);
        ctx.fillStyle = '#e6f5df';
        ctx.font = `16px ${SANS}`;
        ctx.fillText('Zone: Recreation', x + 124, y + 94);
        ctx.fillText('Online', x + 124, y + 112);
    }

    function drawView(ctx, at, progress, age) {
        const { best, unlocked } = progress;
        const { view } = state;
        const x = at.menuX;
        ctx.fillStyle = 'rgba(12,22,26,0.64)';
        roundRect(ctx, x, 100, at.right - x - 28, 330, 10);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        if (view.kind === 'picture') {
            if (picture?.complete && picture.naturalWidth) ctx.drawImage(picture, x + 16, 112, 488, 305);
            ctx.font = `600 18px ${SANS}`;
            ctx.fillText('Lexi on the moor', x + 524, 140);
            return;
        }
        if (view.kind === 'gamerpic') {
            drawCard(ctx, x + 16, 116, progress);
            return;
        }
        if (view.kind === 'profile') {
            drawCard(ctx, x + 16, 116, progress);
            ctx.font = `18px ${SANS}`;
            ctx.fillText(`Lexi Run best: ${best}`, x + 32, 280);
            ctx.fillText(`Achievements: ${ACHIEVEMENTS.filter(([name]) => unlocked.has(name)).length} of ${ACHIEVEMENTS.length}`, x + 32, 310);
            return;
        }
        if (view.kind === 'achievements') {
            const game = ARCADE[state.achievementPage];
            ARCADE.forEach(({ name, colour }, index) => {
                ctx.fillStyle = index === state.achievementPage ? colour : '#b5c0c0';
                ctx.font = `bold 17px ${SANS}`;
                ctx.fillText(name, x + 24 + 150 * index, 133);
            });
            ACHIEVEMENTS.filter((entry) => entry[4] === game.id).forEach(([name, how, , points], i) => {
                const got = unlocked.has(name);
                const enter = Math.min(1, Math.max(0, (age - i * 0.08) / 0.35));
                const ease = 1 - (1 - enter) ** 3;
                const y = 167 + i * 50;
                ctx.save();
                ctx.translate((1 - ease) * 80, 0);
                ctx.globalAlpha = (got ? 1 : 0.5) * ease;
                ctx.fillStyle = got ? '#ffd34d' : '#ffffff';
                ctx.font = `700 20px ${SANS}`;
                ctx.fillText(`${got ? '🏆' : '🔒'} ${name}`, x + 24, y);
                ctx.fillStyle = '#ffffff';
                ctx.font = `16px ${SANS}`;
                ctx.fillText(`${how}  ·  ${points}G`, x + 56, y + 24);
                ctx.restore();
            });
            return;
        }
        if (view.kind === 'scores') {
            ctx.font = `bold 24px ${SANS}`;
            ctx.fillText(view.title, x + 24, 144);
            ARCADE.forEach(({ id, name, colour }, index) => {
                ctx.fillStyle = colour;
                ctx.fillText(`${name}  ·  ${id === 'lexi' ? best : progress.scores?.[id] ?? 0}`, x + 24, 195 + index * 42);
            });
            return;
        }
        ctx.font = `700 24px ${SANS}`;
        ctx.fillText(view.title, x + 24, 144);
        ctx.font = `19px ${SANS}`;
        view.lines.forEach((line, i) => ctx.fillText(line, x + 24, 190 + i * 32));
    }

    // progress: { best, unlocked: Set of achievement names }
    function draw(ctx, progress, time, drawArcade) {
        const back = ctx.createLinearGradient(0, 0, 0, HEIGHT);
        back.addColorStop(0, '#aab5b6');
        back.addColorStop(0.12, '#e9eded');
        back.addColorStop(0.82, '#7c8a8e');
        back.addColorStop(1, '#444f55');
        ctx.fillStyle = back;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        const at = layout(state.open);

        // The side blades are metallic, with the colour of each section on its leading edge.
        BLADES.forEach(({ name, colour }, i) => {
            if (i === state.open) return;
            const x = at.tabX(i);
            const shade = ctx.createLinearGradient(x, 0, x + TAB + BEND, 0);
            shade.addColorStop(0, '#f7faf9');
            shade.addColorStop(0.45, '#cbd3d4');
            shade.addColorStop(0.78, '#8e9a9e');
            shade.addColorStop(1, '#4e6066');
            bladePath(ctx, x, x + TAB);
            ctx.fillStyle = shade;
            ctx.fill();
            bladePath(ctx, x + 3, x + 8);
            ctx.fillStyle = colour;
            ctx.fill();
            ctx.save();
            ctx.translate(x + TAB / 2 + BEND + 2, HEIGHT / 2);
            ctx.rotate(-Math.PI / 2);
            ctx.textAlign = 'center';
            ctx.fillStyle = '#152127';
            ctx.font = `700 17px ${SANS}`;
            ctx.fillText(name, 0, 0);
            ctx.restore();
        });

        // The open blade
        const { name, colour, items, card } = blade();
        ctx.save();
        bladePath(ctx, at.left, at.right);
        ctx.clip();
        const face = ctx.createLinearGradient(at.left, TOP, at.right, BOTTOM);
        face.addColorStop(0, '#475659');
        face.addColorStop(0.42, '#27373d');
        face.addColorStop(1, '#142127');
        ctx.fillStyle = face;
        ctx.fillRect(at.left, TOP, at.right - at.left + BEND, BOTTOM - TOP);

        // A broad arc gives the centre panel depth without competing with the menu.
        ctx.beginPath();
        ctx.moveTo(at.left, 378);
        ctx.bezierCurveTo(at.left + 180, 396, at.right - 180, 140, at.right + BEND, 200);
        ctx.strokeStyle = 'rgba(214,236,235,0.09)';
        ctx.lineWidth = 54;
        ctx.stroke();
        ctx.fillStyle = 'rgba(12,21,25,0.58)';
        ctx.fillRect(at.left, BOTTOM - 52, at.right - at.left + BEND, 52);
        ctx.fillStyle = colour;
        ctx.fillRect(at.menuX, 88, at.right - at.menuX - 24, 2);
        ctx.restore();
        bladePath(ctx, at.left, at.right);
        ctx.strokeStyle = '#d0dadd';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 30px ${SANS}`;
        ctx.fillText(state.view?.title ?? name, at.menuX, 78);
        ctx.textAlign = 'right';
        ctx.font = `600 18px ${SANS}`;
        ctx.fillText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), at.right - 24, 74);
        ctx.textAlign = 'left';

        if (state.view) {
            // How long this panel has been open, for its entrance
            if (state.view !== shown) {
                shown = state.view;
                openedAt = time;
            }
            drawView(ctx, at, progress, time - openedAt);
        } else {
            if (card) drawCard(ctx, at.menuX, 100, progress);
            items.forEach(([label], i) => {
                const y = at.itemY(i);
                if (i === state.item) {
                    const bar = ctx.createLinearGradient(0, y - 26, 0, y + 10);
                    bar.addColorStop(0, '#f5f9f6');
                    bar.addColorStop(0.5, '#dce4e2');
                    bar.addColorStop(1, '#adbdbc');
                    ctx.fillStyle = bar;
                    roundRect(ctx, at.menuX, y - 26, 380, 36, 6);
                    ctx.fill();
                    ctx.fillStyle = colour;
                    roundRect(ctx, at.menuX + 4, y - 22, 5, 28, 2);
                    ctx.fill();
                    ctx.fillStyle = '#182428';
                } else {
                    ctx.fillStyle = '#e0ebeb';
                }
                ctx.font = `600 21px ${SANS}`;
                ctx.fillText(label, at.menuX + 16, y);
            });
            const featured = items[state.item][1].game ?? ARCADE[0];
            const px = at.menuX + 410;
            const pw = at.right - px - 26;
            if (pw > 120) {
                ctx.save();
                roundRect(ctx, px, 100, pw, 300, 8);
                ctx.clip();
                const k = 300 / HEIGHT;
                ctx.translate(px + (pw - WIDTH * k) / 2, 100);
                ctx.scale(k, k);
                if (featured.id === 'lexi' || !drawArcade) {
                    drawMoor(ctx, time * 120);
                    drawDog(ctx, DOG.x + 160, GROUND, time, false);
                } else drawArcade(featured.id, ctx, time);
                ctx.restore();
                ctx.strokeStyle = 'rgba(255,255,255,0.85)';
                ctx.lineWidth = 3;
                roundRect(ctx, px, 100, pw, 300, 8);
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.font = `700 22px ${SANS}`;
                ctx.fillText(featured.name, px + 4, 430);
            }
        }

        button(ctx, at.menuX + 14, BOTTOM - 28, 'A', '#4caf27', 'Select');
        button(ctx, at.menuX + 134, BOTTOM - 28, 'B', '#d6322b', 'Back');
    }

    return { state, input, pointer, draw, layout: () => layout(state.open) };
}

export const gamerscore = (unlocked) => ACHIEVEMENTS.reduce((total, [name, , , points]) => total + (unlocked.has(name) ? points : 0), 0);

function button(ctx, x, y, letter, colour, label) {
    const ball = ctx.createRadialGradient(x - 4, y - 5, 2, x, y, 13);
    ball.addColorStop(0, '#ffffff');
    ball.addColorStop(0.35, colour);
    ball.addColorStop(1, colour);
    ctx.fillStyle = ball;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 15px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(letter, x, y + 5);
    ctx.textAlign = 'left';
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText(label, x + 22, y + 6);
}
