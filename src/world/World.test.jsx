import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { useMemo, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MusicPlayerContext } from '../context/MusicPlayerContextObject';

const webgl = vi.hoisted(() => ({ available: true }));
const engine = vi.hoisted(() => ({ options: null, instance: null }));

vi.mock('./webgl', () => ({ hasWebGL: () => webgl.available }));

vi.mock('./engine', () => ({
    createWorld: vi.fn(async (options) => {
        engine.options = options;
        engine.instance = { interact: vi.fn(), leave: vi.fn(), dispose: vi.fn(), setGuitarStyle: vi.fn(), drum: vi.fn() };
        options.onMode('explore');
        return engine.instance;
    }),
}));

vi.mock('../components/KaraokeLine', () => ({ default: ({ line }) => line.text }));

const { default: World } = await import('./World');

// eslint-disable-next-line react/prop-types
function FakeMusic({ children }) {
    const [isPlaying, setIsPlaying] = useState(false);
    const value = useMemo(() => ({
        currentTime: 0,
        duration: 255,
        getPlaybackTime: () => 0,
        isPlaying,
        progress: 0,
        seekByProgress: () => {},
        togglePlayPause: () => setIsPlaying((playing) => !playing),
    }), [isPlaying]);
    return <MusicPlayerContext.Provider value={value}>{children}</MusicPlayerContext.Provider>;
}

const renderWorld = () => render(<World />, { wrapper: FakeMusic });

async function sitAtDesk() {
    renderWorld();
    await screen.findByText(/WASD/);
    act(() => engine.options.onScreenRect({ x: 100, y: 50, width: 640, height: 400 }));
    act(() => engine.options.onMode('desk'));
}

describe('World', () => {
    beforeEach(() => {
        webgl.available = true;
        engine.options = null;
        engine.instance = null;
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    });

    it('falls back to a plain page with my links when there is no WebGL', () => {
        webgl.available = false;
        renderWorld();
        expect(screen.getByRole('heading', { name: 'Adam Eastwood' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/aeastwood');
    });

    it('starts the engine on its own canvas, shows the controls once ready, and cleans up', async () => {
        const { container, unmount } = renderWorld();
        await screen.findByText(/WASD/);
        expect(container.querySelector('canvas')).toBe(engine.options.canvas);
        unmount();
        expect(engine.instance.dispose).toHaveBeenCalled();
    });

    it('positions the desk prompt and uses the computer when it is clicked', async () => {
        renderWorld();
        await screen.findByText(/WASD/);
        const prompt = screen.getByRole('button', { name: /use computer/i });
        act(() => engine.options.onPrompt({ visible: true, x: 120, y: 80 }));
        expect(prompt.style.transform).toContain('translate(120px, 80px)');
        fireEvent.click(prompt);
        expect(engine.instance.interact).toHaveBeenCalled();
    });

    it('lays the desktop over the monitor glass, and Esc leaves', async () => {
        await sitAtDesk();
        const start = screen.getByRole('button', { name: 'Start' });
        const layer = start.closest('[style*="scale"]');
        expect(layer.style.left).toBe('100px');
        expect(layer.style.transform).toBe('scale(0.5)');
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(engine.instance.leave).toHaveBeenCalled();
    });

    it('shares what the desktop shows with the engine', async () => {
        await sitAtDesk();
        fireEvent.doubleClick(screen.getByRole('button', { name: 'Music' }));
        await waitFor(() => expect(engine.options.getDesktop().windows.map((window) => window.app)).toEqual(['music']));
        expect(engine.options.getDesktop().music).toMatchObject({ playing: false, title: 'Feel Good Inc.' });
    });

    it('plays Feel Good Inc. from the music player', async () => {
        await sitAtDesk();
        fireEvent.doubleClick(screen.getByRole('button', { name: 'Music' }));
        const player = screen.getByRole('dialog', { name: 'Music' });
        fireEvent.click(within(player).getByRole('button', { name: 'Play' }));
        expect(within(player).getByRole('button', { name: 'Pause' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Pause music' })).toBeInTheDocument();
    });

    it('judges a guitar hit against the recording position and stops playback on exit', async () => {
        const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
        const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
        const animation = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
        const objectUrl = 'blob:http://localhost/recording';
        const revoke = vi.fn();
        vi.stubGlobal('URL', class extends URL {
            static createObjectURL() { return objectUrl; }
            static revokeObjectURL = revoke;
        });
        try {
            const { container } = renderWorld();
            await screen.findByText(/WASD/);
            act(() => engine.options.onMode('guitar'));
            const bytes = readFileSync('public/audio/guitar/highway-to-hell.sng');
            vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
                ok: true,
                arrayBuffer: async () => Uint8Array.from(bytes).buffer,
            });
            fireEvent.click(screen.getByRole('button', { name: /Highway to Hell/ }));
            await screen.findByRole('button', { name: 'Start song' });
            const audio = container.querySelector(`audio[src="${objectUrl}"]`);
            expect(audio).toBeInTheDocument();
            Object.defineProperties(audio, {
                paused: { get: () => false },
                readyState: { get: () => 4 },
                ended: { get: () => false },
                currentTime: { value: 4.005 },
            });
            animation.mockClear();
            await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start song' })));
            expect(play).toHaveBeenCalledOnce();
            act(() => {
                for (const key of [2, 3]) engine.options.onGuitar({ style: 'notes', key, time: -100 });
            });
            act(() => animation.mock.calls[0][0](0));
            expect(screen.getByText('Perfect!')).toBeInTheDocument();
            act(() => engine.options.onGuitar({ style: 'notes', key: 1, time: -100 }));
            act(() => animation.mock.lastCall[0](0));
            expect(screen.getByText('Wrong note')).toBeInTheDocument();
            expect(screen.getByText('streak 0')).toBeInTheDocument();
            act(() => engine.options.onMode('explore'));
            expect(pause).toHaveBeenCalledOnce();
            expect(revoke).toHaveBeenCalledWith(objectUrl);
        } finally {
            play.mockRestore();
            pause.mockRestore();
            animation.mockRestore();
            vi.unstubAllGlobals();
        }
    });

    it('runs the terminal, and `open github` takes the browser there', async () => {
        await sitAtDesk();
        fireEvent.doubleClick(screen.getByRole('button', { name: 'Terminal' }));
        const field = screen.getByLabelText('Terminal input');
        fireEvent.change(field, { target: { value: 'whoami' } });
        fireEvent.keyDown(field, { key: 'Enter' });
        expect(screen.getByText('adam')).toBeInTheDocument();

        vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}));
        fireEvent.change(field, { target: { value: 'open github' } });
        fireEvent.keyDown(field, { key: 'Enter' });
        const browser = await screen.findByRole('dialog', { name: 'Browser' });
        expect(within(browser).getByLabelText('Address')).toHaveValue('https://github.com/aeastwood');
    });

    it('browses to a social from the bookmarks and back again', async () => {
        await sitAtDesk();
        fireEvent.doubleClick(screen.getByRole('button', { name: 'Browser' }));
        const browser = screen.getByRole('dialog', { name: 'Browser' });
        fireEvent.click(within(browser).getByRole('button', { name: 'LinkedIn' }));
        expect(within(browser).getByText('@adeastwood')).toBeInTheDocument();
        expect(within(browser).getByRole('link', { name: /open linkedin/i })).toHaveAttribute('href', 'https://www.linkedin.com/in/adeastwood/');
        fireEvent.click(within(browser).getByRole('button', { name: 'Back' }));
        expect(within(browser).getByText('ae.codes')).toBeInTheDocument();
    });
});
