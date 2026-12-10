import { afterEach, describe, expect, it } from 'vitest';
import { CONTRACT_MAPS, readCareer } from './hollowFrequency';
import { CONTRACT_DIFFICULTIES } from './investigationContract';
import { createInvestigation } from './investigation';
import { buildInvestigationHouse } from './investigationHouse';
import { findInvestigationPath } from './investigationNav';

afterEach(() => localStorage.clear());

describe('Hollow Frequency contracts', () => {
    for (const map of CONTRACT_MAPS) {
        for (const difficulty of CONTRACT_DIFFICULTIES) {
            it(`enters and extracts from ${map.name} on ${difficulty.label}`, () => {
                let report;
                const game = createInvestigation({ onChange(value) { report = value; }, onLeave() {}, sound: { play() {} } });
                const walk = (action, seconds) => {
                    game.input(action, true);
                    for (let i = 0; i < seconds * 20; i += 1) game.step(0.05);
                    game.input(action, false);
                };
                try {
                    game.start({ mapId: map.id, difficulty: difficulty.id, seed: 'smoke test', loadout: ['uv', 'camera', 'logbook'] });
                    expect(report).toMatchObject({ mapName: map.name, seed: 'smoke test', difficulty: difficulty.id, atExit: true });
                    game.interact();
                    expect(report.terminal).toBe(true);
                    game.assignSlot(0, 'thermometer');
                    expect(report.tool).toBe('thermometer');
                    game.closeMenus();
                    walk('forward', 4);
                    expect(report).toMatchObject({ roomName: 'Hallway', atExit: false });
                    walk('back', 4);
                    game.extract();
                    expect(report).toMatchObject({ phase: 'results', result: { survived: true } });
                    expect(readCareer(localStorage).contracts).toBe(1);
                } finally {
                    game.dispose();
                }
            });
        }
        it(`has a walkable route from staging to every room in ${map.name}`, () => {
            const house = buildInvestigationHouse({ map });
            const rooms = house.rooms.filter((room) => room.door);
            expect(rooms).toHaveLength(map.rooms);
            rooms.forEach((room) => { room.door.ensureOpen(); room.door.update(2); });
            for (const room of rooms) {
                const route = findInvestigationPath(house.spawn, room.center, house.colliders, house.bounds);
                expect(route.at(-1), room.name).toEqual(room.center);
            }
            if (map.id === 'larkspur') {
                expect(house.elevation(-21)).toBeCloseTo(1.55);
                expect(house.elevation(-27)).toBeCloseTo(3.1);
            }
        });
    }
});

it('routes around a blocker without crossing its interior', () => {
    const bounds = { minX: -3, minZ: -3, maxX: 3, maxZ: 3 };
    const barrier = { minX: -0.2, maxX: 0.2, minZ: -1, maxZ: 1 };
    const start = { x: -2, z: 0 }, end = { x: 2, z: 0 };
    expect(findInvestigationPath(start, end, [], bounds)).toEqual([end]);
    const route = findInvestigationPath(start, end, [barrier], bounds);
    expect(route.at(-1)).toEqual(end);
    expect(route.some((point) => Math.abs(point.z) > 1)).toBe(true);
});
