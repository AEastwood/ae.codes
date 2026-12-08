import { RECORDING_LEAD } from './songs';

// SNG v1 section layout and masking are defined by mdsitton/SngFileFormat.
export function readSongPackage(buffer, { level, bpm }) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const text = new TextDecoder();
    let offset = 0;

    function take(length) {
        const end = offset + length;
        if (length < 0 || !Number.isSafeInteger(end) || end > bytes.length) {
            throw new Error('Truncated SNG package');
        }
        const result = bytes.subarray(offset, end);
        offset = end;
        return result;
    }

    function readSize() {
        return Number(view.getBigUint64(take(8).byteOffset, true));
    }

    if (text.decode(take(6)) !== 'SNGPKG' || view.getUint32(take(4).byteOffset, true) !== 1) {
        throw new Error('Unsupported SNG package');
    }
    const mask = take(16);
    take(readSize()); // Metadata is used by Clone Hero. The room has its own song list.
    const indexLength = readSize();
    const indexEnd = offset + indexLength;
    const count = readSize();
    const files = new Map();
    for (let i = 0; i < count; i += 1) {
        const name = text.decode(take(take(1)[0]));
        const length = readSize();
        const position = readSize();
        if (offset > indexEnd) throw new Error('Invalid SNG file index');
        files.set(name, { length, position });
    }
    if (offset !== indexEnd) throw new Error('Invalid SNG file index');
    const dataLength = readSize();
    const dataStart = offset;
    take(dataLength);

    function extract(name) {
        const entry = files.get(name);
        if (!entry || entry.position < dataStart || entry.position + entry.length > dataStart + dataLength) {
            throw new Error(`Invalid SNG entry: ${name}`);
        }
        const data = bytes.slice(entry.position, entry.position + entry.length);
        for (let i = 0; i < data.length; i += 1) data[i] ^= mask[i % 16] ^ (i & 255);
        return data;
    }

    const chart = text.decode(extract('notes.chart'));
    const resolution = Number(/^\s*Resolution\s*=\s*(\d+)/m.exec(chart)?.[1]);
    if (!resolution) throw new Error('Missing chart resolution');
    // The packaged charts use one tempo and include the audio's silent count-in in their timestamps.
    const charts = {};
    for (const difficulty of ['Easy', 'Medium', 'Hard', 'Expert']) {
        const section = new RegExp(`\\[${difficulty}Single\\]\\s*\\{([^}]*)\\}`).exec(chart)?.[1] ?? '';
        const notes = [...section.matchAll(/^\s*(\d+)\s*=\s*N\s+([0-4])\s+\d+\s*$/gm)]
            .map(([, tick, lane]) => [Number(tick) / resolution - RECORDING_LEAD * bpm / 60, Number(lane) + 1]);
        if (notes.length) charts[difficulty] = notes;
    }
    // Some packages repeat the same chart under several difficulty names.
    const preferredChart = JSON.stringify(charts[level]);
    const seen = new Set();
    const playable = Object.fromEntries(Object.entries(charts).filter(([difficulty, notes]) => {
        const signature = JSON.stringify(notes);
        if (difficulty !== level && (signature === preferredChart || seen.has(signature))) return false;
        seen.add(signature);
        return true;
    }));
    const difficulties = Object.keys(playable);
    if (!difficulties.length) throw new Error('Missing five-lane chart');

    return {
        charts: playable,
        level: playable[level] ? level : difficulties[0],
        audio: new Blob([extract('song.mp3')], { type: 'audio/mpeg' }),
        artwork: files.has('album.jpg') ? new Blob([extract('album.jpg')], { type: 'image/jpeg' }) : null,
    };
}
