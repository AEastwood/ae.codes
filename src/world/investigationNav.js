import { distanceToBox } from './movement';

// Four-connected A* at 0.25 m. Sample the live colliders so a swinging door
// blocks the current route, even after the house has been built.
export function findInvestigationPath(start, goal, boxes, bounds, cell = 0.25) {
    const index = (value, min) => Math.round((value - min) / cell);
    const cols = Math.floor((bounds.maxX - bounds.minX) / cell) + 1;
    const rows = Math.floor((bounds.maxZ - bounds.minZ) / cell) + 1;
    const point = (key) => ({ x: bounds.minX + (key % cols) * cell, z: bounds.minZ + Math.floor(key / cols) * cell });
    const keyAt = (p) => Math.max(0, Math.min(cols - 1, index(p.x, bounds.minX)))
        + Math.max(0, Math.min(rows - 1, index(p.z, bounds.minZ))) * cols;
    const first = keyAt(start), end = keyAt(goal);
    const clear = (p) => !boxes.some((box) => distanceToBox(p, box) < 0.20);
    const open = [{ key: first, rank: 0 }];
    const ranking = (key) => Math.abs(key % cols - end % cols) + Math.abs(Math.floor(key / cols) - Math.floor(end / cols));
    const predecessors = new Map();
    const costs = new Map([[first, 0]]);
    const known = new Map();
    const visited = new Set();

    while (open.length) {
        let best = 0;
        for (let i = 1; i < open.length; i += 1) if (open[i].rank < open[best].rank) best = i;
        const { key } = open.splice(best, 1)[0];
        if (visited.has(key)) continue;
        if (key === end) {
            const route = [goal];
            for (let cursor = predecessors.get(key); cursor !== undefined && cursor !== first; cursor = predecessors.get(cursor)) {
                route.push(point(cursor));
            }
            route.reverse();
            const smoothed = [];
            let from = start;
            while (route.length) {
                let last = route.length - 1;
                for (; last > 0; last -= 1) {
                    const to = route[last];
                    const samples = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.13);
                    let pass = true;
                    for (let i = 1; i <= samples && pass; i += 1) {
                        pass = clear({ x: from.x + (to.x - from.x) * i / samples, z: from.z + (to.z - from.z) * i / samples });
                    }
                    if (pass) break;
                }
                from = route[last];
                smoothed.push(from);
                route.splice(0, last + 1);
            }
            return smoothed;
        }
        visited.add(key);
        const x = key % cols, z = Math.floor(key / cols), cost = costs.get(key) + 1;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, nz = z + dz, next = nx + nz * cols;
            if (nx < 0 || nz < 0 || nx >= cols || nz >= rows || visited.has(next) || cost >= (costs.get(next) ?? Infinity)) continue;
            if (!known.has(next)) known.set(next, clear(point(next)));
            if (!known.get(next)) continue;
            costs.set(next, cost);
            predecessors.set(next, key);
            open.push({ key: next, rank: cost + ranking(next) });
        }
    }
    return [];
}
