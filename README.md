# ae.codes

My personal portfolio website built with React featuring some fun easter eggs.

## Getting Started

Requires Node.js 24+ (see `.nvmrc`).

1. `npm install`
2. `npm run dev`
3. `npm run build`

## Hollow Frequency

Knock on the room door three times, enter when it opens, and walk to the end of the hallway. Choose Marsh Cottage, Larkspur Duplex, or St. Ida’s Annex, pick a difficulty and three tools, and deploy. Enter the same seed, location, and difficulty to replay a contract setup.

| Control | Action |
| --- | --- |
| WASD, mouse | Move and look. Click the scene to capture the mouse, or drag to look. |
| Shift, Ctrl or C | Sprint, crouch |
| E | Open doors, use switches, hide, recover a bone, or access the van terminal. With the mouse captured, you can also drag a nearby door. |
| 1–3 or mouse wheel | Change tool |
| Q, G | Use the selected tool with Q. Press G to place it at your feet, or return it to the rack by the van terminal. |
| F, V, J | Flashlight, speak, journal |
| F1 | Development build diagnostics |

Pick up tools from the van’s side wall with E. You can carry three and leave the rest on the rack or place them around the house. Use E to retrieve equipment and check any reading it collected. Submit your identification at the van terminal, where you can also swap your gear and view the tripod camera.

To add an entity, add a profile and a unique evidence triple in [GhostTypes.ts](src/world/GhostTypes.ts). Threshold, speed, and eligibility hooks receive the current hunt context. Activity-specific scene behaviours live in `investigation.js`. Run `npm run typecheck` and `npm run test:run` after changing the profile table.

## Skidline Rally

Sit in the office chair, drive onto the circular rug, and press **Space** to open the trapdoor. Choose a single race, a four-race Grand Prix cup, or a time trial. Choose a rider, chair, caster set, and class. The best time trial for each course and class saves a replay ghost locally.

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Accelerate / brake | W / S | RT / LT |
| Steer | A / D | Left stick or D-pad |
| Hop, drift, or glide | Space | RB |
| Use the item | E | LB |
| Launch trick | F | Right stick click |
| Overdrive | X | Y / Triangle |
| Rear view / pause | Q / P | View / Menu |
| Recover | R | Left stick click |

Press and hold accelerate as the countdown reaches **2** for a launch boost. Match the direction of a corner during a drift, then release to spend the charge. The gold scrap pickups refill Overdrive.

Add a course in [skidlineTracks.json](src/world/skidlineTracks.json). Each course defines the closed spline as `[x, y, z]` control points, one road half-width, and a horizontal scale. Ramp positions and the `narrows`, `ice`, `rough`, `wind`, and `drop` intervals are fractions of lap distance. Use `theme` to choose the scenery set and add the course index to a cup in `chairCircuits.js`. Run `npm run test:run -- src/world/skidline.test.js` to check the course.

## License

This project is licensed under the MIT License - see below for details:

MIT License

Copyright (c) 2024 Adam Eastwood

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
