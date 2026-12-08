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
        engine.instance = { interact: vi.fn(), leave: vi.fn(), dispose: vi.fn(), setGuitarStyle: vi.fn(), drum: vi.fn(), pluck: vi.fn(), blinkTwice: vi.fn() };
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
    act(() => engine.options.onScreenRect({
        x: 100, y: 50, width: 1024, height: 290, contentInset: 10, contentHeight: 270,
        clipPath: 'polygon(0px 0px, 512px 10px, 1024px 0px, 1024px 290px, 512px 280px, 0px 290px)',
        taskbarClipPath: 'polygon(0% 93%, 50% 89%, 100% 93%, 100% 100%, 50% 97%, 0% 100%)',
        taskbarLeft: 'matrix(1, -0.04, 0, 1, 0, 20)',
        taskbarRight: 'matrix(1, 0.04, 0, 1, 0, 20)',
    }));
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
        expect(layer.parentElement.style.left).toBe('100px');
        expect(layer.parentElement.style.clipPath).toContain('512px 10px');
        expect(layer.style.top).toBe('10px');
        expect(layer.style.transform).toBe('scale(0.5, 0.46875)');
        const taskbar = start.closest('footer');
        expect(taskbar.previousElementSibling.style.clipPath).toContain('50% 89%');
        fireEvent.doubleClick(screen.getByRole('button', { name: 'Music' }));
        expect(screen.getByRole('dialog', { name: 'Music' }).parentElement).toHaveClass('z-10');
        expect(taskbar.previousElementSibling).toHaveClass('z-20');
        fireEvent.click(start);
        expect(screen.getAllByRole('button', { name: 'Start' })).toHaveLength(1);
        expect(start).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('⏏ Leave desk').closest('[data-start]').style.transform).toBe(start.parentElement.style.transform);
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

    it.each(['manual', 'autoplay'])('plays the selected guitar chart in %s mode', async (mode) => {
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
            const difficulty = within(screen.getByRole('group', { name: 'Difficulty' }));
            expect(difficulty.getByRole('radio', { name: 'Hard' })).toBeChecked();
            expect(difficulty.getAllByRole('radio').map((option) => option.value)).toEqual(['Hard', 'Expert']);
            fireEvent.click(difficulty.getByRole('radio', { name: 'Expert' }));
            const audio = container.querySelector(`audio[src="${objectUrl}"]`);
            expect(audio).toBeInTheDocument();
            let ended = false;
            Object.defineProperties(audio, {
                paused: { get: () => false },
                readyState: { get: () => 4 },
                ended: { get: () => ended },
                currentTime: { value: 4.005 },
            });
            animation.mockClear();
            if (mode === 'autoplay') {
                for (const key of ['ArrowUp', 'ArrowDown', 'ArrowUp']) fireEvent.keyDown(window, { key });
                expect(play).not.toHaveBeenCalled();
                expect(engine.instance.blinkTwice).not.toHaveBeenCalled();
                await act(async () => fireEvent.keyDown(window, { key: 'ArrowDown' }));
                expect(play).not.toHaveBeenCalled();
                expect(engine.instance.blinkTwice).toHaveBeenCalledOnce();
                await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start song' })));
                expect(play).toHaveBeenCalledOnce();
                act(() => animation.mock.calls[0][0](0));
                expect(screen.getByText('Perfect!')).toBeInTheDocument();
                expect(engine.instance.pluck.mock.calls).toEqual([[2], [3], [5]]);
                expect(screen.queryByText(/autoplay/i)).toBeNull();
                ended = true;
                act(() => animation.mock.lastCall[0](0));
                expect(screen.getByText(/100% · 1049 perfect · 0 good · 0 missed/)).toBeInTheDocument();
                expect(screen.queryByText('New best!')).toBeNull();
                return;
            }
            await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start song' })));
            expect(play).toHaveBeenCalledOnce();
            act(() => {
                for (const key of [2, 3]) engine.options.onGuitar({ style: 'notes', key, time: -100 });
            });
            act(() => animation.mock.calls[0][0](0));
            expect(screen.queryByText('Perfect!')).toBeNull();
            act(() => engine.options.onGuitar({ style: 'notes', key: 5, time: -100 }));
            act(() => animation.mock.lastCall[0](0));
            expect(screen.getByText('Perfect!')).toBeInTheDocument();
            act(() => engine.options.onGuitar({ style: 'notes', key: 1, time: -100 }));
            act(() => animation.mock.lastCall[0](0));
            expect(screen.getByText('Wrong note')).toBeInTheDocument();
            expect(screen.getByText('streak 0')).toBeInTheDocument();
            expect(screen.getByRole('meter', { name: 'Crowd' })).toHaveAttribute('aria-valuenow', '54');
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
