/*
  Lexi Run: the game on the Xbox. Lexi bounds across the moor at dusk, jumping rocks and the odd
  low-flying grouse; the further she gets the faster it goes. Pure game state, so it can be tested;
  game.js draws it onto the TV.

  Units are the TV's pixels (WIDTH x HEIGHT), y down, with the ground at GROUND.
*/
export const WIDTH = 960;
export const HEIGHT = 540;
export const GROUND = 440;
export const DOG = { x: 150, width: 92, height: 58 };

const GRAVITY = 2600;
const JUMP_SPEED = 980;
const START_SPEED = 380;
const TOP_SPEED = 900;
const ACCELERATION = 9;            // px/s gained per second

export function createRunner(random = Math.random) {
    const state = {
        phase: 'ready',             // ready -> running -> over
        speed: START_SPEED,
        distance: 0,
        y: 0,                       // height of Lexi's feet above the ground
        vy: 0,
        obstacles: [],              // { kind: 'rock' | 'bird', x, width, height, lift }
        nextIn: 1.2,                // seconds until the next obstacle
        best: 0,
        time: 0,
    };

    const score = () => Math.floor(state.distance / 40);

    function spawn() {
        const bird = score() > 25 && random() < 0.25;
        if (bird) {
            state.obstacles.push({ kind: 'bird', x: WIDTH + 40, width: 54, height: 30, lift: 70 + random() * 30 });
        } else {
            const big = random() < 0.35;
            state.obstacles.push({ kind: 'rock', x: WIDTH + 40, width: big ? 74 : 46, height: big ? 52 : 34, lift: 0 });
        }
        // A gap she can always clear, shrinking a little as she speeds up
        state.nextIn = 0.75 + random() * 0.9 * (START_SPEED / state.speed + 0.4);
    }

    function hits(obstacle) {
        // A little forgiving: shrink both boxes
        const dogLeft = DOG.x + 14;
        const dogRight = DOG.x + DOG.width - 12;
        const dogBottom = state.y;
        const dogTop = state.y + DOG.height - 12;
        const left = obstacle.x + 6;
        const right = obstacle.x + obstacle.width - 6;
        const bottom = obstacle.lift;
        const top = obstacle.lift + obstacle.height - 6;
        return dogRight > left && dogLeft < right && dogTop > bottom && dogBottom < top;
    }

    return {
        state,
        score,
        // Jump (also starts a run, and restarts after a crash)
        jump() {
            if (state.phase !== 'running') {
                Object.assign(state, { phase: 'running', speed: START_SPEED, distance: 0, y: 0, vy: 0, obstacles: [], nextIn: 1.2 });
            }
            if (state.y === 0) state.vy = JUMP_SPEED;
        },
        step(dt) {
            state.time += dt;
            if (state.phase !== 'running') return;
            state.speed = Math.min(TOP_SPEED, state.speed + ACCELERATION * dt);
            state.distance += state.speed * dt;

            state.vy -= GRAVITY * dt;
            state.y = Math.max(0, state.y + state.vy * dt);
            if (state.y === 0) state.vy = 0;

            state.nextIn -= dt;
            if (state.nextIn <= 0) spawn();
            for (const obstacle of state.obstacles) obstacle.x -= state.speed * dt * (obstacle.kind === 'bird' ? 1.15 : 1);
            state.obstacles = state.obstacles.filter((obstacle) => obstacle.x + obstacle.width > -20);

            if (state.obstacles.some(hits)) {
                state.phase = 'over';
                state.best = Math.max(state.best, score());
            }
        },
    };
}
