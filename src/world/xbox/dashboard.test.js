import { describe, expect, it } from 'vitest';
import { BLADES, createDashboard, gamerscore } from './dashboard';

describe('Xbox dashboard', () => {
    it('opens on Xbox Live and moves between blades and items', () => {
        const dash = createDashboard();
        expect(BLADES[dash.state.open].name).toBe('Xbox Live');
        dash.input('right');
        expect(BLADES[dash.state.open].name).toBe('Games');
        dash.input('down');
        expect(dash.state.item).toBe(1);
        dash.input('up');
        dash.input('up');
        expect(dash.state.item).toBe(BLADES[dash.state.open].items.length - 1);
    });

    it('launches the game from the Games blade', () => {
        const dash = createDashboard();
        dash.input('right');
        expect(dash.input('a')).toBe('play');
        expect(dash.state.game).toBe('lexi');
        dash.input('down');
        expect(dash.input('a')).toBe('play');
        expect(dash.state.game).toBe('siege');
        dash.input('down');
        expect(dash.input('a')).toBe('play');
        expect(dash.state.game).toBe('rift');
    });

    it('opens a panel with A, closes it with B, and B on the top level exits', () => {
        const dash = createDashboard();
        dash.input('a');
        expect(dash.state.view.title).toBe('Messages');
        expect(dash.input('b')).toBeNull();
        expect(dash.state.view).toBeNull();
        expect(dash.input('b')).toBe('exit');
    });

    it('picks blade tabs and menu items by tapping', () => {
        const dash = createDashboard();
        const at = dash.layout();
        dash.pointer(at.tabX(2) + 10, 300);
        expect(BLADES[dash.state.open].name).toBe('Games');
        const games = dash.layout();
        expect(dash.pointer(games.menuX + 50, games.itemY(0) - 5)).toBe('play');
    });

    it('adds up the gamerscore from unlocked achievements', () => {
        expect(gamerscore(new Set())).toBe(0);
        expect(gamerscore(new Set(['First Steps', 'Good Girl']))).toBe(20);
    });
});
