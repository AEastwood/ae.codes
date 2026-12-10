export function createChairRaceSound() {
    let audio, master, mixer, motor, hum, musicStep = -1;
    function tone(frequency, duration, level, type = 'triangle') {
        if (audio?.state !== 'running') return;
        const oscillator = audio.createOscillator(), gain = audio.createGain();
        const now = audio.currentTime;
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, now);
        gain.gain.setValueAtTime(level, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        oscillator.connect(gain).connect(master);
        oscillator.start(now);
        oscillator.stop(now + duration);
    }
    return {
        enable() {
            try {
                if (!audio) {
                    audio = new AudioContext();
                    master = audio.createGain();
                    mixer = audio.createGain();
                    hum = audio.createBiquadFilter();
                    motor = audio.createOscillator();
                    motor.type = 'triangle';
                    hum.type = 'lowpass';
                    hum.frequency.value = 210;
                    motor.connect(hum).connect(mixer).connect(master).connect(audio.destination);
                    master.gain.value = 0.5;
                    mixer.gain.value = 0.0001;
                    motor.start();
                }
                if (audio.state === 'suspended') void audio.resume().catch(() => {});
            } catch { /* The race also runs without sound. */ }
        },
        volume(level) { if (master) master.gain.value = level; },
        update(speed, drift, boost, time, lastLap, playing, rivalSpeed = 0) {
            if (audio?.state !== 'running') return;
            const now = audio.currentTime;
            motor.frequency.setTargetAtTime(28 + speed * 2.2 + drift * 14 + (boost ? 12 : 0) + rivalSpeed * 0.12, now, 0.08);
            mixer.gain.setTargetAtTime(playing ? 0.015 + speed * 0.0015 : 0.0001, now, 0.10);
            const index = Math.floor(time * (lastLap ? 5.5 : 4.45));
            if (!playing || index === musicStep) return;
            musicStep = index;
            const sequence = [110, 0, 164.8, 220, 130.8, 0, 196, 164.8, 146.8, 0, 220, 293.7, 123.5, 146.8, 196, 0];
            if (sequence[index % sequence.length]) tone(sequence[index % sequence.length], 0.19, 0.035);
            if (index % 4 === 0) tone(52, 0.12, 0.07, 'sine');
        },
        pickup() { tone(493.9, 0.10, 0.1); tone(740, 0.26, 0.055); },
        hit() { tone(94, 0.30, 0.13, 'sawtooth'); },
        boost() { tone(263, 0.24, 0.06); tone(391, 0.16, 0.08); },
        dispose() { if (audio && audio.state !== 'closed') void audio.close().catch(() => {}); },
    };
}
