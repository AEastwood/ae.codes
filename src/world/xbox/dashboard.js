import { WALLPAPER_URL } from '../desktop/windows';
import { drawDog, drawMoor, roundRect, SANS } from './art';
import { DOG, GROUND, HEIGHT, WIDTH } from './runner';

export const GAMERTAG = 'doowtsae';

// Lexi Run achievements: [name, how, score needed, points], unlocked the moment a run passes the score
const achievement = (name, need, points) => [name, `Score ${need} in one run of Lexi Run`, need, points];
export const ACHIEVEMENTS = [
    achievement('First Steps', 250, 5),
    achievement('Good Girl', 750, 15),
    achievement('Moor Runner', 1500, 30),
    achievement('Grouse Dodger', 3000, 50),
    achievement('Legend of the Moor', 5000, 100),
];

const panel = (title, lines) => ({ kind: 'panel', title, lines });

/*
  The blades: one open at a time, the rest as tabs either side. Each menu item either starts the game or
  opens a panel inside the blade.
*/
export const BLADES = [
    {
        name: 'Marketplace', colour: '#f08a24', items: [
            ['Game Demos', panel('Game Demos', ['Nothing to download: the room is offline.', 'Lexi Run is already installed.'])],
            ['Themes', panel('Themes', ['Current theme: Moorland at Dusk'])],
            ['Gamer Pictures', panel('Gamer Pictures', ['Your gamer picture: Lexi'])],
            ['Redeem Code', panel('Redeem Code', ['Codes can\'t be redeemed offline.'])],
        ],
    },
    {
        name: 'Xbox Live', colour: '#5dbb2f', card: true, items: [
            ['Messages', panel('Messages', ['From ae.codes:', '"Thanks for stopping by the room!"'])],
            ['Friends', panel('Friends', ['Lexi  ·  Online  ·  Napping on the moor', 'Everyone else  ·  Offline'])],
            ['Recent Players', panel('Recent Players', ['Nobody yet: Lexi Run is single player.'])],
            ['Gamer Profile', { kind: 'profile', title: 'Gamer Profile' }],
        ],
    },
    {
        name: 'Games', colour: '#3a9a3a', items: [
            ['Play Lexi Run', { kind: 'play' }],
            ['Achievements', { kind: 'achievements', title: 'Achievements' }],
            ['Games Played', panel('Games Played', ['Lexi Run'])],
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
            ['Memory', panel('Memory', ['Hard drive: plenty of room for one game'])],
            ['Network Settings', panel('Network Settings', ['Connected to the room\'s Wi-Fi'])],
        ],
    },
];

const TAB = 34;
const TOP = 30;
const BOTTOM = HEIGHT - 30;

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
    const state = { open: 1, item: 0, view: null };
    let shown = null;
    let openedAt = 0;
    const picture = typeof Image === 'undefined' ? null : new Image();
    if (picture) picture.src = WALLPAPER_URL;

    const blade = () => BLADES[state.open];

    // Returns 'play' to start the game, 'exit' to leave the TV, or nothing
    function input(action) {
        if (state.view) {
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
            if (target.kind === 'play') return 'play';
            state.view = target;
        }
        return null;
    }

    // A click or tap on the TV, in screen pixels
    function pointer(x, y) {
        if (state.view) return input('b');
        const at = layout(state.open);
        for (let i = 0; i < BLADES.length; i += 1) {
            if (i !== state.open && x >= at.tabX(i) && x < at.tabX(i) + TAB && y > TOP) {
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
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        roundRect(ctx, x, y, 380, 120, 10);
        ctx.fill();
        // Gamer picture: Lexi
        ctx.save();
        roundRect(ctx, x + 12, y + 12, 96, 96, 6);
        ctx.clip();
        const sky = ctx.createLinearGradient(0, y + 12, 0, y + 108);
        sky.addColorStop(0, '#9fd3ff');
        sky.addColorStop(1, '#c9a25a');
        ctx.fillStyle = sky;
        ctx.fillRect(x + 12, y + 12, 96, 96);
        ctx.translate(x + 14, y + 98);
        ctx.scale(0.74, 0.74);
        drawDog(ctx, -10, 0, 0, false);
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
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        roundRect(ctx, x, 100, at.right - x - 28, 330, 10);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        if (view.kind === 'picture') {
            if (picture?.complete && picture.naturalWidth) ctx.drawImage(picture, x + 16, 112, 488, 305);
            ctx.font = `600 18px ${SANS}`;
            ctx.fillText('Lexi on the moor', x + 524, 140);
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
            // Each row slides in from the right and fades up, a beat after the one above
            ACHIEVEMENTS.forEach(([name, how, , points], i) => {
                const got = unlocked.has(name);
                const enter = Math.min(1, Math.max(0, (age - i * 0.08) / 0.35));
                const ease = 1 - (1 - enter) ** 3;
                const y = 136 + i * 58;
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
        ctx.font = `700 24px ${SANS}`;
        ctx.fillText(view.title, x + 24, 144);
        ctx.font = `19px ${SANS}`;
        view.lines.forEach((line, i) => ctx.fillText(line, x + 24, 190 + i * 32));
    }

    // progress: { best, unlocked: Set of achievement names }
    function draw(ctx, progress, time) {
        const back = ctx.createRadialGradient(WIDTH * 0.35, HEIGHT * 0.4, 40, WIDTH * 0.35, HEIGHT * 0.4, WIDTH * 0.8);
        back.addColorStop(0, '#ffffff');
        back.addColorStop(1, '#c9ced2');
        ctx.fillStyle = back;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        const at = layout(state.open);

        // Closed blades as tabs, name running up the edge
        BLADES.forEach(({ name, colour }, i) => {
            if (i === state.open) return;
            const x = at.tabX(i);
            const shade = ctx.createLinearGradient(x, 0, x + TAB, 0);
            shade.addColorStop(0, 'rgba(255,255,255,0.15)');
            shade.addColorStop(1, 'rgba(0,0,0,0.25)');
            ctx.fillStyle = colour;
            ctx.fillRect(x, TOP + 10, TAB, BOTTOM - TOP - 20);
            ctx.fillStyle = shade;
            ctx.fillRect(x, TOP + 10, TAB, BOTTOM - TOP - 20);
            ctx.save();
            ctx.translate(x + TAB / 2 + 6, BOTTOM - 30);
            ctx.rotate(-Math.PI / 2);
            ctx.fillStyle = '#ffffff';
            ctx.font = `600 17px ${SANS}`;
            ctx.fillText(name, 0, 0);
            ctx.restore();
        });

        // The open blade
        const { name, colour, items, card } = blade();
        const width = at.right - at.left;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 18;
        ctx.fillStyle = colour;
        ctx.fillRect(at.left, TOP, width, BOTTOM - TOP);
        ctx.restore();
        const sheen = ctx.createLinearGradient(0, TOP, 0, BOTTOM);
        sheen.addColorStop(0, 'rgba(255,255,255,0.45)');
        sheen.addColorStop(0.18, 'rgba(255,255,255,0.08)');
        sheen.addColorStop(1, 'rgba(0,0,0,0.25)');
        ctx.fillStyle = sheen;
        ctx.fillRect(at.left, TOP, width, BOTTOM - TOP);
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
            const pulse = 0.75 + 0.25 * Math.sin(time * 4);
            items.forEach(([label], i) => {
                const y = at.itemY(i);
                if (i === state.item) {
                    const bar = ctx.createLinearGradient(at.menuX, 0, at.menuX + 380, 0);
                    bar.addColorStop(0, `rgba(255,255,255,${pulse})`);
                    bar.addColorStop(1, 'rgba(255,255,255,0.55)');
                    ctx.fillStyle = bar;
                    roundRect(ctx, at.menuX, y - 26, 380, 36, 6);
                    ctx.fill();
                    ctx.fillStyle = '#1f3a12';
                } else {
                    ctx.fillStyle = '#ffffff';
                }
                ctx.font = `600 21px ${SANS}`;
                ctx.fillText(label, at.menuX + 16, y);
            });
            // Lexi Run art beside the menu
            const px = at.menuX + 410;
            const pw = at.right - px - 26;
            if (pw > 120) {
                ctx.save();
                roundRect(ctx, px, 100, pw, 300, 8);
                ctx.clip();
                const k = 300 / HEIGHT;
                ctx.translate(px + (pw - WIDTH * k) / 2, 100);
                ctx.scale(k, k);
                drawMoor(ctx, time * 120);
                drawDog(ctx, DOG.x + 160, GROUND, time, false);
                ctx.restore();
                ctx.strokeStyle = 'rgba(255,255,255,0.85)';
                ctx.lineWidth = 3;
                roundRect(ctx, px, 100, pw, 300, 8);
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.font = `700 22px ${SANS}`;
                ctx.fillText('Lexi Run', px + 4, 430);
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
