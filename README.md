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
| Q, G | Use the selected tool, or place a deployable tool or the lens camera’s tripod |
| F, V, J | Flashlight, speak, journal |
| F1 | Development build diagnostics |

Submit your identification at the van terminal. You can also swap your three tool slots there and view a feed from a deployed tripod.

To add an entity, add a profile and a unique evidence triple in [GhostTypes.ts](src/world/GhostTypes.ts). Threshold, speed, and eligibility hooks receive the current hunt context. Activity-specific scene behaviours live in `investigation.js`. Run `npm run typecheck` and `npm run test:run` after changing the profile table.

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
