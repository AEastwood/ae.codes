import { expect, it, vi } from 'vitest';

it('paints the wallpaper under a saved desktop, even if the photo loads after leaving', async () => {
    let photo;
    vi.stubGlobal('Image', class {
        naturalWidth = 1600;
        naturalHeight = 1000;

        constructor() { photo = this; }
    });
    const gradient = { addColorStop: vi.fn() };
    const ctx = {
        setTransform: vi.fn(),
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
        fillRect: vi.fn(),
        drawImage: vi.fn(),
    };
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    try {
        const { createDesktopScreen } = await import('./desktopScreen');
        const screen = createDesktopScreen();
        const saved = document.createElement('canvas');
        screen.show(saved);
        expect(ctx.drawImage.mock.calls.map(([image]) => image)).toEqual([saved]);
        photo.onload();
        screen.update(300);
        expect(ctx.drawImage.mock.calls.map(([image]) => image)).toEqual([saved, photo, saved]);
        screen.dispose();
    } finally {
        getContext.mockRestore();
        vi.unstubAllGlobals();
    }
});
