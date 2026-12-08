import { Mesh, PerspectiveCamera, PlaneGeometry } from 'three';
import { expect, it } from 'vitest';
import { projectMonitor } from './monitorProjection';

it('projects the curved glass while keeping controls within the centre height', () => {
    const geometry = new PlaneGeometry(2, 0.6, 2, 1);
    const points = geometry.getAttribute('position');
    for (let i = 0; i < points.count; i += 1) points.setZ(i, Math.abs(points.getX(i)) * 0.18);
    const monitor = new Mesh(geometry);
    monitor.updateMatrixWorld();
    const camera = new PerspectiveCamera(42, 16 / 9, 0.1, 20);
    camera.position.z = 3;
    camera.updateMatrixWorld();

    const glass = projectMonitor(monitor, camera, 1280, 720);
    expect(glass.contentInset).toBeGreaterThan(0);
    expect(glass.contentHeight + 2 * glass.contentInset).toBeCloseTo(glass.height);
    expect(glass.clipPath).toMatch(/^polygon\(0\.00px 0\.00px,/);
    expect(glass.clipPath).toContain(`${(glass.width / 2).toFixed(2)}px ${glass.contentInset.toFixed(2)}px`);
    expect(glass.taskbarClipPath).not.toBe(glass.clipPath);
    const matrix = (value) => value.slice(7, -1).split(', ').map(Number);
    const left = matrix(glass.taskbarLeft);
    const right = matrix(glass.taskbarRight);
    expect(left[1]).toBeLessThan(0);
    expect(right[1]).toBeCloseTo(-left[1]);
    expect(left[5]).toBeGreaterThan(0);
});
