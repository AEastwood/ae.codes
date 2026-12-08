import { Vector3 } from 'three';
import { DESIGN, START_MENU, TASKBAR } from './windows';

// The two rows on the curved plane give the glass outline and a safe rectangle for the controls.
export function projectMonitor(screen, camera, viewportWidth, viewportHeight) {
    const points = screen.geometry.getAttribute('position');
    const columns = points.count / 2;
    const corner = new Vector3();
    const edge = (first) => Array.from({ length: columns }, (_, column) => {
        corner.fromBufferAttribute(points, first + column).applyMatrix4(screen.matrixWorld).project(camera);
        return { x: (corner.x * 0.5 + 0.5) * viewportWidth, y: (0.5 - corner.y * 0.5) * viewportHeight };
    });
    const topEdge = edge(0);
    const bottomEdge = edge(columns);
    const outline = [...topEdge, ...bottomEdge.slice().reverse()];
    const x = Math.min(...outline.map((point) => point.x));
    const y = Math.min(...topEdge.map((point) => point.y));
    const width = Math.max(...outline.map((point) => point.x)) - x;
    const height = Math.max(...bottomEdge.map((point) => point.y)) - y;
    const contentTop = Math.max(...topEdge.map((point) => point.y));
    const contentHeight = Math.min(...bottomEdge.map((point) => point.y)) - contentTop;
    const polygon = (path) => `polygon(${path.map((point) => `${(point.x - x).toFixed(2)}px ${(point.y - y).toFixed(2)}px`).join(', ')})`;
    const taskbarStart = 1 - TASKBAR / DESIGN.height;
    const taskbarEdge = topEdge.map((point, i) => ({
        x: point.x,
        y: point.y + (bottomEdge[i].y - point.y) * taskbarStart,
    }));
    const flatTaskbar = contentTop + contentHeight * taskbarStart;
    const scaleY = contentHeight / DESIGN.height;
    const taskbarY = (desktopX) => {
        const screenX = x + desktopX * width / DESIGN.width;
        const end = taskbarEdge.findIndex((point) => point.x >= screenX);
        if (end < 1) return taskbarEdge[end === 0 ? 0 : columns - 1].y;
        const from = taskbarEdge[end - 1];
        const to = taskbarEdge[end];
        return from.y + (to.y - from.y) * (screenX - from.x) / (to.x - from.x);
    };
    const transformAt = (at, direction) => {
        const edgeY = taskbarY(at);
        const insideY = taskbarY(at + direction * START_MENU.width);
        const tilt = (insideY - edgeY) / (direction * START_MENU.width * scaleY);
        return `matrix(1, ${tilt}, 0, 1, 0, ${(edgeY - flatTaskbar) / scaleY})`;
    };
    return {
        x, y, width, height, contentInset: contentTop - y, contentHeight,
        clipPath: polygon(outline),
        taskbarClipPath: `polygon(${[...taskbarEdge, ...bottomEdge.slice().reverse()].map((point) =>
            `${(point.x - x) / width * 100}% ${(point.y - y) / height * 100}%`).join(', ')})`,
        taskbarLeft: transformAt(START_MENU.inset, 1),
        taskbarRight: transformAt(DESIGN.width - START_MENU.inset, -1),
    };
}
