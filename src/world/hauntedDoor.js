import * as THREE from 'three';

const TROPHY_KEY = 'ae.codes:door-evidence';

export function createKnockSequence() {
    let count = 0;
    return () => {
        count += 1;
        if (count < 3) return 'knock';
        count = 0;
        return 'contract';
    };
}

function drawGhost(ctx) {
    const dress = ctx.createLinearGradient(44, 165, 175, 186);
    dress.addColorStop(0, '#101310');
    dress.addColorStop(0.43, '#363932');
    dress.addColorStop(0.63, '#747365');
    dress.addColorStop(0.84, '#30332e');
    dress.addColorStop(1, '#111511');
    ctx.fillStyle = dress;
    ctx.beginPath();
    ctx.moveTo(83, 104);
    ctx.quadraticCurveTo(59, 108, 51, 139);
    ctx.quadraticCurveTo(48, 176, 31, 224);
    ctx.lineTo(23, 258);
    ctx.lineTo(34, 262);
    ctx.quadraticCurveTo(52, 230, 61, 198);
    ctx.lineTo(73, 158);
    ctx.quadraticCurveTo(75, 199, 64, 223);
    ctx.lineTo(46, 283);
    ctx.quadraticCurveTo(100, 304, 169, 282);
    ctx.lineTo(148, 223);
    ctx.quadraticCurveTo(136, 195, 143, 156);
    ctx.quadraticCurveTo(150, 208, 181, 263);
    ctx.lineTo(192, 256);
    ctx.quadraticCurveTo(173, 203, 165, 144);
    ctx.quadraticCurveTo(157, 111, 130, 106);
    ctx.fill();

    ctx.fillStyle = '#151714';
    ctx.beginPath();
    ctx.moveTo(66, 280);
    ctx.lineTo(105, 285);
    ctx.lineTo(99, 319);
    ctx.lineTo(75, 319);
    ctx.moveTo(110, 282);
    ctx.lineTo(145, 278);
    ctx.lineTo(139, 319);
    ctx.lineTo(116, 319);
    ctx.fill();

    const face = ctx.createRadialGradient(117, 80, 2, 113, 75, 31);
    face.addColorStop(0, '#a79c81');
    face.addColorStop(0.52, '#696151');
    face.addColorStop(1, '#24221d');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.ellipse(111, 75, 27, 39, -0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#24201a';
    ctx.fillRect(112, 72, 10, 3);
    ctx.fillRect(112, 97, 8, 2);

    const hair = ctx.createLinearGradient(68, 40, 147, 84);
    hair.addColorStop(0, '#11120f');
    hair.addColorStop(0.61, '#2f2a22');
    hair.addColorStop(1, '#111310');
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(65, 133);
    ctx.bezierCurveTo(76, 103, 65, 50, 82, 34);
    ctx.bezierCurveTo(108, 9, 144, 25, 145, 63);
    ctx.bezierCurveTo(142, 87, 153, 107, 145, 134);
    ctx.quadraticCurveTo(136, 98, 134, 55);
    ctx.quadraticCurveTo(115, 57, 102, 106);
    ctx.lineTo(89, 144);
    ctx.lineTo(91, 105);
    ctx.lineTo(76, 146);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 1.2;
    for (let i = 0; i < 14; i += 1) {
        const x = 77 + i * 2.2;
        ctx.strokeStyle = i % 3 ? '#8d7c592d' : '#0a100eb0';
        ctx.beginPath();
        ctx.moveTo(106 + i * 1.8, 30 + i * 0.7);
        ctx.bezierCurveTo(x, 53, x + 14, 91, x - 5, 133 - i * 2);
        ctx.stroke();
    }
    ctx.strokeStyle = '#b5ac8950';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(133, 112);
    ctx.quadraticCurveTo(154, 120, 158, 153);
    ctx.moveTo(56, 150);
    ctx.quadraticCurveTo(48, 206, 28, 254);
    ctx.stroke();
}
function texture(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d'));
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
}

function evidenceTexture() {
    return texture(320, 440, (ctx) => {
        ctx.fillStyle = '#d8d5c4';
        ctx.fillRect(0, 0, 320, 440);
        ctx.fillStyle = '#172221';
        ctx.fillRect(12, 12, 296, 416);
        ctx.fillStyle = '#dedecd';
        ctx.font = 'bold 28px monospace';
        ctx.fillText('AFTER THE KNOCK', 28, 52);
        ctx.font = '15px monospace';
        ctx.fillText('FIELD EVIDENCE / CASE 03', 28, 79);
        ctx.fillStyle = '#344544';
        ctx.fillRect(32, 99, 256, 264);
        ctx.fillStyle = '#111a1c';
        ctx.fillRect(83, 109, 154, 254);
        ctx.save();
        ctx.translate(78, 104);
        ctx.scale(0.73, 0.73);
        drawGhost(ctx);
        ctx.restore();
        ctx.fillStyle = '#b8dbc8';
        ctx.fillRect(28, 383, 18, 12);
        ctx.fillRect(51, 383, 18, 12);
        ctx.fillStyle = '#ef9074';
        ctx.fillRect(74, 383, 18, 12);
        ctx.fillText('DOOR MANIFESTATION', 105, 395);
    });
}

export function buildHaunting(mounts, x, z) {
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.57, 0.78), new THREE.MeshBasicMaterial({ map: evidenceTexture() }));
    poster.position.set(x + 0.96, 1.61, z - 0.015);
    poster.rotation.y = Math.PI;
    try { poster.visible = localStorage.getItem(TROPHY_KEY) === '1'; } catch { poster.visible = false; }
    mounts.add(poster);
    return {
        unlock() {
            poster.visible = true;
            try { localStorage.setItem(TROPHY_KEY, '1'); } catch { /* The poster stays up for this visit. */ }
        },
    };
}
export function createHauntingSound() {
    let audio;
    return {
        enable() {
            try {
                audio ??= new AudioContext();
                if (audio.state === 'suspended') void audio.resume().catch(() => {});
            } catch { /* Gameplay also works with silent audio. */ }
        },
        play(kind, spatial) {
            if (audio?.state !== 'running') return;
            const now = audio.currentTime;
            let destination = audio.destination;
            if (spatial) {
                const filter = audio.createBiquadFilter();
                filter.frequency.value = spatial.blocked ? 520 : 9500;
                const pan = audio.createStereoPanner?.();
                const gain = audio.createGain();
                gain.gain.value = 1 / (1 + spatial.distance * 0.27);
                if (pan) {
                    pan.pan.value = spatial.pan;
                    filter.connect(pan).connect(gain);
                } else filter.connect(gain);
                gain.connect(audio.destination);
                destination = filter;
            }
            const noise = { step: [0.10, 140, 0.10], static: [0.34, 1380, 0.038], whisper: [0.58, 780, 0.052] }[kind];
            if (noise) {
                const [duration, frequency, level] = noise;
                const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
                const samples = buffer.getChannelData(0);
                let seed = 13091229;
                for (let i = 0; i < samples.length; i += 1) {
                    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
                    samples[i] = (seed / 2147483648 - 1) * Math.sin(Math.PI * i / samples.length) ** 2;
                }
                const source = audio.createBufferSource();
                source.buffer = buffer;
                const filter = audio.createBiquadFilter();
                filter.type = 'bandpass';
                filter.frequency.value = frequency;
                filter.Q.value = kind === 'whisper' ? 3.4 : 0.8;
                const gain = audio.createGain();
                gain.gain.value = level;
                source.connect(filter).connect(gain).connect(destination);
                source.start(now);
                return;
            }
            if (kind === 'creak') {
                for (const [index, frequency] of [48, 96, 151].entries()) {
                    const tone = audio.createOscillator();
                    const gain = audio.createGain();
                    const lowpass = audio.createBiquadFilter();
                    lowpass.frequency.value = 390;
                    tone.type = 'sawtooth';
                    tone.frequency.setValueCurveAtTime([frequency, frequency * 0.78, frequency * 1.27, frequency * 0.62], now, 2);
                    gain.gain.setValueCurveAtTime([0, 0.027, 0.007, 0.041, 0.013, 0.024, 0], now, 2);
                    tone.connect(lowpass).connect(gain).connect(destination);
                    tone.detune.value = index * 17;
                    tone.start(now);
                    tone.stop(now + 2);
                }
                return;
            }
            const knock = kind === 'knock' || kind === 'heartbeat';
            const snap = kind === 'snap';
            const length = snap ? 0.095 : knock ? 0.18 : kind === 'hunt' ? 1.4 : 0.85;
            for (const frequency of snap ? [285, 640, 1110] : kind === 'heartbeat' ? [39, 61] : knock ? [87, 154, 236] : [43, 46, 98]) {
                const tone = audio.createOscillator();
                const gain = audio.createGain();
                tone.type = snap ? 'square' : knock ? 'triangle' : 'sawtooth';
                tone.frequency.setValueAtTime(frequency, now);
                tone.frequency.exponentialRampToValueAtTime(frequency * (knock ? 0.61 : 1.5), now + length);
                gain.gain.setValueAtTime(0.001, now);
                gain.gain.exponentialRampToValueAtTime(snap ? 0.045 : knock ? 0.13 : 0.027, now + (snap || knock ? 0.008 : 0.19));
                gain.gain.exponentialRampToValueAtTime(0.001, now + length);
                tone.connect(gain).connect(destination);
                tone.start(now);
                tone.stop(now + length);
            }
        },
        dispose() { if (audio && audio.state !== 'closed') void audio.close().catch(() => {}); },
    };
}
