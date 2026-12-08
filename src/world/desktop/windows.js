/*
  The PC's apps and its window manager. Pure, so the desktop (React) and the monitor texture (canvas)
  share one layout. Coordinates are in the desktop's design pixels: DESIGN.width x DESIGN.height.
*/

export const DESIGN = { width: 1280, height: 800 };
// Lexi on the moors: 1600x1000 AVIF (16:10 like the monitor), ~74 kB
export const WALLPAPER_URL = `${import.meta.env.BASE_URL}desktop/wallpaper.avif`;
export const TASKBAR = 46;
export const TITLE_BAR = 34;

// Desktop icon column: top-left of each icon, so the canvas copy lines up with the real one
export const ICON = { x: 22, y: 22, width: 84, height: 96, gap: 8 };
export const iconPosition = (index) => ({ x: ICON.x, y: ICON.y + index * (ICON.height + ICON.gap) });

export const APPS = {
    terminal: { title: 'Terminal', glyph: '>_', tile: '#0f2422', ink: '#5fd3c7', rect: { x: 150, y: 60, w: 720, h: 450 } },
    browser: { title: 'Browser', glyph: 'www', tile: '#2c6f68', ink: '#e2dccb', rect: { x: 190, y: 36, w: 920, h: 640 } },
    music: { title: 'Music', glyph: '♫', tile: '#ff6fae', ink: '#1b1f22', rect: { x: 800, y: 70, w: 400, h: 600 } },
    about: { title: 'About me', glyph: 'i', tile: '#f2c94c', ink: '#1b1f22', rect: { x: 330, y: 110, w: 520, h: 430 } },
};
export const APP_ORDER = ['terminal', 'browser', 'music', 'about'];

export const initialWindows = { windows: [], nextZ: 1 };

const clampMove = (window, x, y) => ({
    x: Math.min(Math.max(x, 120 - window.w), DESIGN.width - 120),
    y: Math.min(Math.max(y, 0), DESIGN.height - TASKBAR - TITLE_BAR),
});

export function windowsReducer(state, action) {
    const update = (app, change) => state.windows.map((window) => (window.app === app ? { ...window, ...change } : window));
    switch (action.type) {
        case 'open': {
            const existing = state.windows.find((window) => window.app === action.app);
            const props = action.props ?? existing?.props ?? {};
            if (existing) {
                return { windows: update(action.app, { z: state.nextZ, minimized: false, props }), nextZ: state.nextZ + 1 };
            }
            const opened = {
                app: action.app,
                ...APPS[action.app].rect,
                z: state.nextZ,
                minimized: false,
                maximized: Boolean(action.maximized),
                props,
            };
            return { windows: [...state.windows, opened], nextZ: state.nextZ + 1 };
        }
        case 'close':
            return { ...state, windows: state.windows.filter((window) => window.app !== action.app) };
        case 'focus':
            if (topWindow(state)?.app === action.app) return state;
            return { windows: update(action.app, { z: state.nextZ, minimized: false }), nextZ: state.nextZ + 1 };
        case 'minimize':
            return { ...state, windows: update(action.app, { minimized: true }) };
        case 'toggleMaximize': {
            const window = state.windows.find((entry) => entry.app === action.app);
            return window ? { ...state, windows: update(action.app, { maximized: !window.maximized }) } : state;
        }
        case 'move': {
            const window = state.windows.find((entry) => entry.app === action.app);
            return window ? { ...state, windows: update(action.app, clampMove(window, action.x, action.y)) } : state;
        }
        default:
            return state;
    }
}

// The window in front (ignoring minimised ones), or null
export function topWindow(state) {
    return state.windows
        .filter((window) => !window.minimized)
        .reduce((top, window) => (!top || window.z > top.z ? window : top), null);
}

// Where a window actually sits on screen, accounting for maximised
export function frameOf(window) {
    if (window.maximized) return { x: 0, y: 0, w: DESIGN.width, h: DESIGN.height - TASKBAR };
    return { x: window.x, y: window.y, w: window.w, h: window.h };
}
