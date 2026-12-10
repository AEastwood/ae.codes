export function createLabSound() {
    let context;
    function cue(notes) {
        if (context?.state !== 'running') return;
        for (const [delay, pitch, length, strength] of notes) {
            const at = context.currentTime + delay;
            const oscillator = context.createOscillator();
            const envelope = context.createGain();
            oscillator.type = pitch < 100 ? 'sine' : 'triangle';
            oscillator.frequency.setValueAtTime(pitch, at);
            oscillator.frequency.exponentialRampToValueAtTime(pitch * 0.79, at + length);
            envelope.gain.setValueAtTime(0.001, at);
            envelope.gain.exponentialRampToValueAtTime(strength, at + Math.min(0.12, length / 4));
            envelope.gain.exponentialRampToValueAtTime(0.001, at + length);
            oscillator.connect(envelope).connect(context.destination);
            oscillator.start(at);
            oscillator.stop(at + length);
        }
    }
    return {
        enable() {
            try {
                context ??= new AudioContext();
                if (context.state === 'suspended') void context.resume().catch(() => {});
            } catch { /* Audio support is optional. */ }
        },
        release() { cue([[0, 49, 2.1, 0.10], [0.21, 71, 1.7, 0.065], [1.2, 208, 1.6, 0.05], [1.46, 311, 1.25, 0.030]]); },
        transit() { cue([[0, 261, 1.5, 0.04], [0.23, 392, 1.35, 0.035], [0.57, 523, 1.55, 0.025], [0.72, 65, 1.70, 0.06]]); },
        signal() {
            cue([0, 0.21, 0.42, 1.0, 1.21, 1.42].map((delay, index) => [delay, index < 3 ? 87 : 171, 0.13, 0.09]));
        },
        guardianWarn() { cue([[0, 235, 0.27, 0.06], [0.25, 330, 0.26, 0.075]]); },
        guardianBlast() { cue([[0, 55, 0.44, 0.18], [0.025, 155, 0.20, 0.045]]); },
        guardianPulse() { cue([[0, 185, 0.28, 0.13], [0.09, 520, 0.55, 0.06]]); },
        dispose() { if (context && context.state !== 'closed') void context.close().catch(() => {}); },
    };
}
