import { expect, it, vi } from 'vitest';
import { createRecordPlayback } from './recordPlayback';

it('plays tracks in order, skips without losing playback state, and stops at the end', async () => {
    const audio = Object.assign(new EventTarget(), {
        paused: true,
        play: vi.fn(async () => { audio.paused = false; }),
        pause: vi.fn(() => { audio.paused = true; }),
        removeAttribute: vi.fn(),
        load: vi.fn(),
    });
    const report = vi.fn();
    const playback = createRecordPlayback(audio, report);
    playback.load([
        { title: 'First', src: '/01.ogg' },
        { title: 'Second', src: '/02.ogg' },
        { title: 'Third', src: '/03.ogg' },
    ]);
    expect(audio.src).toBe('/01.ogg');
    await playback.play();
    playback.next();
    expect(audio.src).toBe('/02.ogg');
    expect(audio.play).toHaveBeenCalledTimes(2);
    audio.dispatchEvent(new Event('ended'));
    expect(report).toHaveBeenLastCalledWith({ track: 'Third', number: 3, count: 3, error: false });
    audio.pause();
    audio.dispatchEvent(new Event('ended'));
    expect(audio.play).toHaveBeenCalledTimes(3);
    await playback.play();
    expect(audio.src).toBe('/01.ogg');
    audio.pause();
    playback.next();
    expect(audio.src).toBe('/02.ogg');
    expect(audio.paused).toBe(true);
    playback.dispose();
    expect(audio.removeAttribute).toHaveBeenCalledWith('src');
});
