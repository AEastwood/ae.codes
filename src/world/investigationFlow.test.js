import { afterEach, describe, expect, it } from 'vitest';
import { Matrix4 } from 'three';
import { CONTRACT_MAPS, readCareer } from './hollowFrequency';
import { CONTRACT_DIFFICULTIES, INVESTIGATION_TOOLS } from './investigationContract';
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
                    game.start({ mapId: map.id, difficulty: difficulty.id, seed: 'smoke test' });
                    expect(report).toMatchObject({ mapName: map.name, seed: 'smoke test', difficulty: difficulty.id, atExit: true });
                    game.interact();
                    expect(report.terminal).toBe(true);
                    expect(report.inventory).toEqual([null, null, null]);
                    expect(report.rack).toEqual(INVESTIGATION_TOOLS.map(({ id }) => id));
                    game.assignSlot(0, 'uv');
                    game.assignSlot(1, 'camera');
                    game.assignSlot(2, 'logbook');
                    game.assignSlot(1, 'uv');
                    expect(report.inventory).toEqual(['uv', 'camera', 'logbook']);
                    game.assignSlot(0, 'thermometer');
                    expect(report.tool).toBe('thermometer');
                    game.closeMenus();
                    walk('forward', 2);
                    expect(report.prompt).toBe('Open front door');
                    game.interact();
                    walk('forward', 2.4);
                    expect(report).toMatchObject({ roomName: 'Hallway', atExit: false });
                    game.selectTool('logbook');
                    game.drop();
                    expect(report.inventory).toEqual(['thermometer', 'camera', null]);
                    expect(report.prompt).toBe('Pick up Notebook');
                    game.interact();
                    expect(report.inventory).toEqual(['thermometer', 'camera', 'logbook']);
                    walk('back', 4.4);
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
            const pose = new Matrix4();
            let pictures = 0;
            house.root.traverse((mesh) => {
                if (!mesh.isInstancedMesh || mesh.material.color.getHexString() !== '41312a') return;
                for (let i = 0; i < mesh.count; i += 1) {
                    mesh.getMatrixAt(i, pose);
                    const [, , depth] = pose.elements.slice(8, 11);
                    const [x, , z] = pose.elements.slice(12, 15);
                    const row = house.doors.filter((door) => Math.sign(door.x) === Math.sign(x));
                    expect(row.every((door) => Math.abs(door.z - z) >= 0.62 + depth / 2)).toBe(true);
                    pictures += 1;
                }
            });
            expect(pictures).toBeGreaterThan(0);
            rooms.forEach((room) => { room.door.ensureOpen(); room.door.update(2); });
            house.frontDoor.act();
            house.update(2);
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

it('closes and locks the physical front door for a hunt, then allows it to reopen', () => {
    const house = buildInvestigationHouse();
    const foyer = { x: 0, z: 5.3 };
    const path = () => findInvestigationPath(house.spawn, foyer, house.colliders, house.bounds);
    expect(house.frontDoor.label).toBe('Open front door');
    expect(path()).toEqual([]);
    house.frontDoor.act();
    house.update(1);
    expect(path().at(-1)).toEqual(foyer);
    house.lockEntrance(true);
    house.frontDoor.act();
    house.frontDoor.drag(1);
    house.update(1);
    expect(house.frontDoor.label).toBe('Front door locked');
    expect(path()).toEqual([]);
    house.lockEntrance(false);
    house.frontDoor.act();
    house.update(1);
    expect(path().at(-1)).toEqual(foyer);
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
