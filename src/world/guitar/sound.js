/*
  The guitar's voice: plucked strings made with Karplus-Strong. A burst of noise the length of one period
  goes round a delay line, averaged a little each time, so it settles into a decaying, darkening note
  that sounds like a string. No samples to download.
*/
const RING_SECONDS = 3.2;           // how long a low string rings (to -60 dB); higher ones die sooner
const MAX_VOICES = 14;

// One plucked note as raw samples, -1..1
export function pluckSamples(frequency, sampleRate, { seconds = RING_SECONDS, random = Math.random, brightness = 0.55 } = {}) {
    const period = Math.max(2, Math.round(sampleRate / frequency));
    const length = Math.round(sampleRate * seconds);
    const out = new Float32Array(length);
    // Pluck: noise, smoothed so it's a pick rather than a hiss
    const ring = new Float32Array(period);
    let previous = 0;
    for (let i = 0; i < period; i += 1) {
        previous += (random() * 2 - 1 - previous) * brightness;
        ring[i] = previous;
    }
    // Lose 60 dB over the ring time, a little faster the higher the note
    const ringFor = seconds * Math.min(1, (196 / frequency) ** 0.35);
    const decay = 0.001 ** (1 / (ringFor * frequency));
    let index = 0;
    let peak = 0;
    for (let i = 0; i < length; i += 1) {
        const next = (index + 1) % period;
        out[i] = ring[index];
        ring[index] = decay * 0.5 * (ring[index] + ring[next]);
        index = next;
        peak = Math.max(peak, Math.abs(out[i]));
    }
    // Even out the level, and fade the very end so it never clicks off
    const gain = peak > 0 ? 0.9 / peak : 0;
    const fade = Math.min(length, Math.round(sampleRate * 0.05));
    for (let i = 0; i < length; i += 1) {
        out[i] *= gain * Math.min(1, (length - 1 - i) / fade);
    }
    return out;
}

export function createGuitarSound() {
    let context = null;
    let output = null;
    const buffers = new Map();
    const voices = [];

    function ready() {
        if (context) return context;
        const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!AudioContext) return null;
        context = new AudioContext();
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.ratio.value = 4;
        output = context.createGain();
        output.gain.value = 0.55;
        output.connect(compressor).connect(context.destination);
        return context;
    }

    function bufferFor(frequency) {
        const key = Math.round(frequency * 100);
        if (!buffers.has(key)) {
            const samples = pluckSamples(frequency, context.sampleRate);
            const buffer = context.createBuffer(1, samples.length, context.sampleRate);
            buffer.copyToChannel(samples, 0);
            buffers.set(key, buffer);
        }
        return buffers.get(key);
    }

    let noise = null;
    const noiseBuffer = () => {
        if (!noise) {
            noise = context.createBuffer(1, context.sampleRate * 0.4, context.sampleRate);
            const data = noise.getChannelData(0);
            for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
        }
        return noise;
    };

    // A decaying burst through a gain, from `at`
    function envelope(at, level, seconds) {
        const gain = context.createGain();
        gain.gain.setValueAtTime(level, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
        gain.connect(output);
        return gain;
    }

    function hiss(at, seconds, filterType, frequency, level) {
        const source = context.createBufferSource();
        source.buffer = noiseBuffer();
        const filter = context.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = frequency;
        source.connect(filter).connect(envelope(at, level, seconds));
        source.start(at);
        source.stop(at + seconds);
    }

    function tone(at, from, to, seconds, level, type = 'sine') {
        const oscillator = context.createOscillator();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(from, at);
        oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
        oscillator.connect(envelope(at, level, seconds));
        oscillator.start(at);
        oscillator.stop(at + seconds);
    }

    // The backing kit, and the count-in's click
    const DRUMS = {
        kick: (at) => tone(at, 130, 42, 0.32, 1.1),
        snare: (at) => {
            hiss(at, 0.18, 'bandpass', 1900, 0.55);
            tone(at, 230, 160, 0.1, 0.35, 'triangle');
        },
        hat: (at) => hiss(at, 0.045, 'highpass', 7500, 0.22),
        click: (at) => tone(at, 1800, 1700, 0.04, 0.25, 'square'),
        accent: (at) => tone(at, 2400, 2300, 0.05, 0.3, 'square'),
    };

    // Quickly quiet a voice still ringing, like a hand on the strings
    function damp(voice, at) {
        voice.gain.gain.cancelScheduledValues(at);
        voice.gain.gain.setTargetAtTime(0, at, 0.04);
        voice.source.stop(at + 0.3);
    }

    return {
        /*
          Play one note or a chord. A chord is strummed low string to high (or high to low on an up-stroke),
          and stops what was ringing before, as a new strum would.
        */
        play(frequencies, { up = false } = {}) {
            const audio = ready();
            if (!audio) return;
            if (audio.state === 'suspended') audio.resume();
            const now = audio.currentTime + 0.005;
            const chord = frequencies.length > 1;
            if (chord) voices.splice(0).forEach((voice) => damp(voice, now));
            const order = up ? [...frequencies].reverse() : frequencies;
            order.forEach((frequency, i) => {
                const source = audio.createBufferSource();
                source.buffer = bufferFor(frequency);
                const gain = audio.createGain();
                gain.gain.value = (chord ? 0.5 : 0.85) * (up ? 0.8 : 1);
                source.connect(gain).connect(output);
                const at = now + i * (up ? 0.009 : 0.014);
                source.start(at);
                const voice = { source, gain };
                voices.push(voice);
                source.onended = () => {
                    const index = voices.indexOf(voice);
                    if (index >= 0) voices.splice(index, 1);
                };
            });
            while (voices.length > MAX_VOICES) damp(voices.shift(), now);
        },
        // One hit of the backing kit (kick, snare, hat) or the count-in (click, accent), now
        drum(kind) {
            const audio = ready();
            if (!audio || !DRUMS[kind]) return;
            if (audio.state === 'suspended') audio.resume();
            DRUMS[kind](audio.currentTime + 0.005);
        },
        dispose() {
            voices.length = 0;
            context?.close();
            context = null;
        },
    };
}
