export const TRACK = { title: 'Feel Good Inc.', artist: 'Gorillaz' };

export function formatTime(seconds) {
    const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// The line being sung at `time`, or null between lines
export function lineAt(timeline, time) {
    let current = null;
    for (const line of timeline) {
        if (line.time > time) break;
        current = line;
    }
    if (!current) return null;
    const end = current.end ?? (current.words.at(-1)?.start ?? current.time) + 1.5;
    return time <= end + 0.6 ? current : null;
}
