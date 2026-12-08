import { parseChart } from './rhythm';

/*
  The songs that come with the guitar: originals written for it (plus one tune old enough to be anyone's).
  The chart format is described in rhythm.js. Keys in notes style: 1 G, 2 A, 3 B, 4 C, 5 D, 6 E, 7 F, 8 G, 9 A.
*/
const CHARTS = [
    ['warm-up', 'Easy', `
name Warm Up
bpm 90
style chords
3 - 3 -
4 - 4 -
1 - 1 -
2 - 2 -  x2
3 3 - 3 4 4 - 4
1 1 - 1 2 - 2 -  x2
3 - - -
`],
    ['ode-to-joy', 'Easy', `
name Ode to Joy
bpm 100
style notes
6 6 7 8
8 7 6 5
4 4 5 6
6 - - 5 5 - - -
6 6 7 8
8 7 6 5
4 4 5 6
5 - - 4 4 - - -
`],
    ['static-bloom', 'Medium', `
# Nu-metal: a brooding lead line, a chugging verse, a chorus that opens up
name Static Bloom
bpm 100
style notes
9 - 6 - 8 - 6 -
9 - 6 - 5 - 4 -  x2
2 2 - 2 2 - 4 2
2 2 - 2 5 - 4 -  x2
6 - 6 5 4 - 2 -
8 - 8 6 5 - 4 -
6 - 6 5 4 - 2 -
5 - 4 - 2 - - -
2 2 - 2 2 - 4 2
2 2 - 2 5 - 4 -
2 - - -
`],
    ['iron-lung-parade', 'Hard', `
# Groove metal: choppy palm-muted sixteenths and dead stops
name Iron Lung Parade
bpm 116
style notes
2 2 - 2 - 2 4 - 2 2 - 2 3 - 2 -
2 2 - 2 - 2 5 - 4 - 3 - 2 - - -  x2
2 - - 2 - - 2 -
6 5 4 3 2 - - -  x2
1 - - 1 - - 1 -
1 - 2 - 1 - - -  x2
2 2 - 2 - 2 4 - 2 2 - 2 3 - 2 -
2 2 - 2 - 2 5 - 4 - 3 - 2 - - -
2 - - -
`],
    ['bone-choir', 'Expert', `
# Heavy and frantic: tremolo bursts on the low string and a galloping chorus
name Bone Choir
bpm 112
style notes
1 1 1 1 2 - 1 1 1 1 3 - 2 - - -
1 1 1 1 2 - 1 1 4 - 3 - 2 - 1 -  x2
2 - 2 2 2 - 2 2 4 - 4 4 3 - 2 -
5 - 5 5 4 - 4 4 3 - 2 - 1 - - -  x2
9 8 6 5 6 5 4 3 4 3 2 1 2 - - -
1 1 1 1 2 - 1 1 1 1 3 - 2 - - -
1 1 1 1 2 - 1 1 4 - 3 - 2 - 1 -
1 - - -
`],
];

export const SONGS_LIST = CHARTS.map(([id, level, text]) => ({ ...parseChart(text, { id }), level }));
