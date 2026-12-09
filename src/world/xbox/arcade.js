export const ARCADE = [
    { id: 'lexi', name: 'Lexi Run', colour: '#a9e779' },
    { id: 'siege', name: 'Neon Siege', colour: '#63e8ff' },
    { id: 'rift', name: 'Rift Racer', colour: '#ffba61' },
];

const achievement = (game, name, need, points) => [name, `Score ${need} in one run of ${game.name}`, need, points, game.id];

export const ACHIEVEMENTS = [
    achievement(ARCADE[0], 'First Steps', 250, 5),
    achievement(ARCADE[0], 'Good Girl', 750, 15),
    achievement(ARCADE[0], 'Moor Runner', 1500, 30),
    achievement(ARCADE[0], 'Grouse Dodger', 3000, 50),
    achievement(ARCADE[0], 'Legend of the Moor', 5000, 100),
    achievement(ARCADE[1], 'First Contact', 100, 10),
    achievement(ARCADE[1], 'Shield Breaker', 500, 20),
    achievement(ARCADE[1], 'Starfall', 1200, 40),
    achievement(ARCADE[1], 'Fleetbreaker', 2500, 80),
    achievement(ARCADE[2], 'Clean Launch', 300, 10),
    achievement(ARCADE[2], 'Overdrive', 900, 20),
    achievement(ARCADE[2], 'Rift Pilot', 1700, 40),
    achievement(ARCADE[2], 'Beyond the Finish', 2600, 80),
];
