import * as THREE from 'three';
import { APP_ORDER, APPS, DESIGN, ICON, iconPosition, TASKBAR, TASKBAR_COLOUR, TITLE_BAR, WALLPAPER_URL } from './windows';

const SCALE = 1.25;                    // canvas pixels per design pixel
const WIDTH = DESIGN.width * SCALE;
const HEIGHT = DESIGN.height * SCALE;
const MONO = 'Consolas, "Cascadia Mono", Menlo, monospace';
const SANS = '"Segoe UI", "Trebuchet MS", sans-serif';
const TONES = { muted: '#6e9a93', accent: '#5fd3c7', error: '#ff8a8a', link: '#f2c94c' };

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
}

function tile(ctx, app, x, y, size) {
    const { glyph, tile: colour, ink } = APPS[app];
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, x, y + 2, size, size, size * 0.27);
    ctx.fill();
    ctx.fillStyle = colour;
    roundRect(ctx, x, y, size, size, size * 0.27);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = `700 ${size * (glyph.length > 2 ? 0.3 : 0.42)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, x + size / 2, y + size / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

// Loaded once; the gradient stands in until it arrives
const photo = typeof Image === 'undefined' ? null : new Image();
let photoReady = false;
if (photo) {
    photo.onload = () => { photoReady = true; };
    photo.src = WALLPAPER_URL;
}

function wallpaper(ctx) {
    if (photoReady) {
        const cover = Math.max(DESIGN.width / photo.naturalWidth, DESIGN.height / photo.naturalHeight);
        const width = photo.naturalWidth * cover;
        const height = photo.naturalHeight * cover;
        ctx.drawImage(photo, (DESIGN.width - width) / 2, (DESIGN.height - height) / 2, width, height);
        return;
    }
    const base = ctx.createLinearGradient(0, 0, DESIGN.width, DESIGN.height);
    base.addColorStop(0, '#0f2a2e');
    base.addColorStop(0.7, '#2a1f4d');
    base.addColorStop(1, '#3a2550');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
    const glow = ctx.createRadialGradient(DESIGN.width * 0.78, DESIGN.height * 0.22, 0, DESIGN.width * 0.78, DESIGN.height * 0.22, DESIGN.width * 0.38);
    glow.addColorStop(0, 'rgba(255,111,174,0.35)');
    glow.addColorStop(1, 'rgba(255,111,174,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
}

function body(ctx, win, snapshot) {
    const x = win.x;
    const y = win.y + TITLE_BAR;
    const w = win.w;
    const h = win.h - TITLE_BAR;
    if (win.app === 'terminal') {
        ctx.fillStyle = '#061210';
        ctx.fillRect(x, y, w, h);
        ctx.font = `14px ${MONO}`;
        const rows = Math.floor((h - 24) / 20);
        (snapshot.terminal ?? []).slice(-rows).forEach((line, i) => {
            ctx.fillStyle = TONES[line.tone] ?? '#c9efe7';
            ctx.fillText(line.text.slice(0, Math.floor((w - 32) / 7.7)), x + 16, y + 26 + i * 20);
        });
    } else if (win.app === 'browser') {
        ctx.fillStyle = '#1b2524';
        ctx.fillRect(x, y, w, 64);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        roundRect(ctx, x + 100, y + 8, w - 116, 26, 13);
        ctx.fill();
        ctx.fillStyle = '#e2dccb';
        ctx.font = `13px ${MONO}`;
        ctx.fillText(snapshot.browser?.url ?? 'ae.codes', x + 116, y + 26);
        const page = ctx.createLinearGradient(0, y + 64, 0, y + h);
        const dark = snapshot.browser?.kind !== 'offline' && snapshot.browser?.kind !== 'mail';
        page.addColorStop(0, dark ? '#0f2a2e' : '#f4f1e8');
        page.addColorStop(1, dark ? '#2a1f4d' : '#e8e2d2');
        ctx.fillStyle = page;
        ctx.fillRect(x, y + 64, w, h - 64);
        ctx.fillStyle = dark ? '#e2dccb' : '#1b1f22';
        ctx.font = `34px ${SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText(snapshot.browser?.title ?? 'ae.codes', x + w / 2, y + 64 + (h - 64) / 2);
        ctx.textAlign = 'left';
    } else if (win.app === 'music') {
        const bg = ctx.createLinearGradient(0, y, 0, y + h);
        bg.addColorStop(0, '#2a1f4d');
        bg.addColorStop(1, '#0d0f1a');
        ctx.fillStyle = bg;
        ctx.fillRect(x, y, w, h);
        const art = Math.min(w - 48, 256);
        const art0 = ctx.createLinearGradient(x, y, x + w, y + art);
        art0.addColorStop(0, '#368d82');
        art0.addColorStop(1, '#ff6fae');
        ctx.fillStyle = art0;
        roundRect(ctx, x + (w - art) / 2, y + 24, art, art, 12);
        ctx.fill();
        ctx.fillStyle = '#f3f4f6';
        ctx.font = `24px ${SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText(snapshot.music?.title ?? '', x + w / 2, y + art + 64);
        ctx.textAlign = 'left';
        const bar = y + art + 110;
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(x + 24, bar, w - 48, 4);
        ctx.fillStyle = '#5fd3c7';
        ctx.fillRect(x + 24, bar, ((w - 48) * (snapshot.music?.progress ?? 0)) / 100, 4);
    } else {
        ctx.fillStyle = '#f4f1e8';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#1b1f22';
        ctx.font = `30px ${SANS}`;
        ctx.fillText('Adam Eastwood', x + 24, y + 60);
        ctx.fillStyle = 'rgba(27,31,34,0.35)';
        for (let i = 0; i < 6; i += 1) ctx.fillRect(x + 24, y + 90 + i * 22, (w - 48) * (i % 3 === 2 ? 0.6 : 0.95), 8);
    }
}

function windowFrame(ctx, win, snapshot) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#101716';
    roundRect(ctx, win.x, win.y, win.w, win.h, 8);
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, win.x, win.y, win.w, win.h, 8);
    ctx.clip();
    ctx.fillStyle = win.focused ? '#183330' : '#141d1c';
    ctx.fillRect(win.x, win.y, win.w, TITLE_BAR);
    tile(ctx, win.app, win.x + 8, win.y + 7, 20);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = `13px ${MONO}`;
    ctx.fillText(win.title, win.x + 36, win.y + 22);
    ctx.fillText('–   □   ×', win.x + win.w - 84, win.y + 22);
    body(ctx, win, snapshot);
    ctx.restore();
}

function taskbar(ctx, snapshot, now) {
    const y = DESIGN.height - TASKBAR;
    ctx.fillStyle = TASKBAR_COLOUR;
    ctx.fillRect(0, y, DESIGN.width, TASKBAR);
    ctx.fillStyle = '#5fd3c7';
    roundRect(ctx, 8, y + 5, 42, 36, 6);
    ctx.fill();
    ctx.fillStyle = '#0d0f1a';
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText('ae', 20, y + 28);
    (snapshot?.open ?? []).forEach((app, i) => {
        const x = 58 + i * 120;
        tile(ctx, app, x + 8, y + 11, 24);
        ctx.fillStyle = '#e5e7eb';
        ctx.font = `12px ${SANS}`;
        ctx.fillText(APPS[app].title, x + 40, y + 28);
    });
    ctx.fillStyle = '#e5e7eb';
    ctx.font = `12px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), DESIGN.width - 12, y + 28);
    if (snapshot?.music?.playing || snapshot?.music?.progress > 0) {
        ctx.fillStyle = '#ff6fae';
        ctx.fillText(`${snapshot.music.playing ? '❚❚' : '▶'}  ${snapshot.music.title}`, DESIGN.width - 80, y + 28);
    }
    ctx.textAlign = 'left';
}

/*
  The desktop as the monitor shows it from across the room: same layout as the real one (which takes
  over when I sit down), redrawn only when what it shows changes.
*/
export function createDesktopScreen() {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    let signature = null;
    let checkedAt = -Infinity;
    let frozen = null;                     // a picture of the real desktop, taken as I left it
    let frozenWithPhoto = false;

    function finishPaint() {
        // Faint scanlines so it still reads as a screen in the room
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        for (let y = 0; y < HEIGHT; y += 4) ctx.fillRect(0, y, WIDTH, 2);
        texture.needsUpdate = true;
    }

    function paintFrozen() {
        // The captured desktop contains the controls and windows over a transparent background.
        ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
        wallpaper(ctx);
        ctx.drawImage(frozen, 0, 0, DESIGN.width, DESIGN.height);
        frozenWithPhoto = photoReady;
        finishPaint();
    }

    function paint(snapshot, now) {
        ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
        wallpaper(ctx);
        APP_ORDER.forEach((app, index) => {
            const at = iconPosition(index);
            tile(ctx, app, at.x + (ICON.width - 48) / 2, at.y + 8, 48);
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.85)';
            ctx.shadowBlur = 3;
            ctx.shadowOffsetY = 1;
            ctx.fillStyle = '#ffffff';
            ctx.font = `12px ${SANS}`;
            ctx.textAlign = 'center';
            ctx.fillText(APPS[app].title, at.x + ICON.width / 2, at.y + 76);
            ctx.restore();
        });
        for (const win of snapshot?.windows ?? []) windowFrame(ctx, win, snapshot);
        taskbar(ctx, snapshot, now);
        finishPaint();
    }

    return {
        texture,
        update(timeMs, snapshot) {
            if (frozen) {
                if (frozenWithPhoto !== photoReady) paintFrozen();
                return;
            }
            if (timeMs - checkedAt < 250) return;
            checkedAt = timeMs;
            const now = new Date();
            const next = JSON.stringify(snapshot ?? null) + now.getMinutes() + photoReady;
            if (next === signature) return;
            signature = next;
            paint(snapshot, now);
        },
        // Show exactly what the desktop looked like (an image or canvas of it), or null to go back to drawing it
        show(image) {
            frozen = image;
            signature = null;
            if (frozen) paintFrozen();
        },
        dispose() {
            texture.dispose();
        },
    };
}
