import EXTRA_CIRCUITS from './skidlineTracks.json';

export const CIRCUITS = [
    {
        name: 'The Night Shift', description: 'Stadium sweepers and an infield chicane',
        terrain: '#253c33', fog: '#4e5270', trim: '#ff6a56', light: '#7cf4db', width: 9.2,
        points: [
            [0,0,87],[45,0,87],[86,1,86],[116,3,76],[142,7,53],[153,11,22],
            [151,12,-9],[137,9,-36],[108,5,-55],[75,2,-55],[52,0,-40],[30,0,-22],
            [6,0,-28],[-16,0,-55],[-43,0,-78],[-76,0,-79],[-104,1,-64],[-124,2,-41],
            [-137,3,-12],[-151,2,16],[-151,1,46],[-134,0,72],[-102,0,87],[-52,0,87],
        ],
        scale: 1.55, ramps: [0.065, 0.31, 0.70], narrows: [[0.45, 0.56, 0.69], [0.76, 0.84, 0.8]],
    },
    {
        name: 'Paper Jam Parkway', description: 'Cargo lanes, canal bridges and an offset launch',
        terrain: '#544936', fog: '#988273', trim: '#ffbc68', light: '#fff0a8', width: 8.8,
        points: [
            [0,0,102],[49,0,102],[90,1,92],[114,4,67],[123,5,33],[123,4,3],
            [113,2,-24],[92,0,-34],[66,0,-31],[44,0,-44],[35,0,-72],[13,1,-96],
            [-17,3,-106],[-56,3,-106],[-88,1,-94],[-98,0,-68],[-102,0,-42],[-124,0,-25],
            [-148,0,-8],[-157,0,18],[-145,0,41],[-119,1,50],[-96,3,66],[-80,4,92],[-52,1,102],
        ],
        scale: 1.54, ramps: [0.092, 0.37, 0.76], narrows: [[0.29, 0.38, 0.68], [0.67, 0.79, 0.75]],
    },
    {
        name: 'Server Room Sprint', description: 'A flyover and a downhill double bend',
        terrain: '#202944', fog: '#334c78', trim: '#ae79ff', light: '#63e2ff', width: 9.4,
        points: [
            [0,0,96],[46,0,96],[82,2,89],[113,6,70],[130,11,42],[134,16,13],[123,21,-12],
            [99,25,-31],[67,25,-40],[30,24,-31],[0,22,-9],[-31,22,10],[-62,23,-2],[-78,20,-28],
            [-66,14,-57],[-39,8,-75],[-3,3,-80],[36,0,-77],[61,0,-63],[69,0,-42],[57,0,-20],
            [33,0,-10],[4,0,-15],[-24,0,-25],[-56,0,-26],[-88,0,-15],[-122,0,6],[-139,0,33],
            [-122,0,66],[-91,0,86],[-51,0,96],
        ],
        scale: 1.28, ramps: [0.066, 0.34, 0.61, 0.82], narrows: [[0.23, 0.35, 0.73], [0.75, 0.88, 0.68]],
    },
    ...EXTRA_CIRCUITS,
];

export const CHAIR_CUPS = [
    { name: 'First Shift Cup', circuits: [0, 1, 3, 4] },
    { name: 'Overtime Cup', circuits: [2, 6, 7, 5] },
];

export function inTrackZone(circuit, zone, progress) {
    const fraction = ((progress % 1) + 1) % 1;
    return circuit[zone]?.some(([start, end]) => fraction >= start && fraction <= end) ?? false;
}

export const RACE_LAPS = 3;
export const RACE_INTRO_SECONDS = 3;

export function scaledCircuitPoints(circuit) {
    return circuit.points.map(([x, y, z]) => [x * circuit.scale, y, z * circuit.scale]);
}

export function raceWidthAt(circuit, progress) {
    const u = ((progress % 1) + 1) % 1;
    for (const [start, end, width] of circuit.narrows) {
        if (u < start || u > end) continue;
        const t = Math.min(1, (u - start) / 0.016, (end - u) / 0.016);
        return circuit.width * (1 - (1 - width) * t * t * (3 - 2 * t));
    }
    return circuit.width;
}
