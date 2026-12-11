# Space Racer · Earthbound

Fly through the asteroid field and reach Earth with at least one of three lives. Only laser kills add to the score. Student number 32466.

[GitHub repository](https://github.com/IsmetKaan1/CS405Project) · [Implementation report](report.pdf)

## Run

From the directory containing `index.html`, run this command and open [the game](http://127.0.0.1:8405/) in current Chrome or Edge. The project uses the local Week 09 Three.js r187 build with WebGPURenderer and TSL. All game assets are included.

```sh
python3 -m http.server 8405 --bind 127.0.0.1
```

| Input | Action |
|---|---|
| Enter or the on-screen button | Launch, resume from pause or play again after a win or loss |
| A / D or left / right arrows | Steer left or right. The ship banks toward the input and levels out on release. Try the bank on the start screen before launch. |
| Up / down arrows | Climb or descend. The nose pitches gently with vertical movement. |
| W / S | Increase / decrease forward speed between 24 and 48 m/s |
| Space (hold) | Fire one laser bolt every 0.19 seconds |
| F | Raise or lower both wings. Also works before launch |
| C | Switch between chase and cockpit views |
| P | Pause or resume |
| G | Enter God Mode while playing or paused. Press again to fly back to the previous view and state |
| Mouse drag, WASD, Q / E, Shift | In God Mode, look, move, descend / ascend and move faster |
| R | Restart with a new asteroid layout after the same three opening rocks |

The HUD shows lives, score and distance to the arrival sphere. Earth has a radius of 800 m. Arrival is at 1200 m from its centre, so a straight run from the start covers 3600 m. Contact removes the asteroid and costs one life without scoring. The ship blinks for two seconds while it is immune.

## Graphics techniques

| Requirement | File and function | What to show |
|---|---|---|
| T1 · UV colour maps | [ship.js](src/ship.js) `makeShip`, [asteroids.js](src/asteroids.js) `makeAsteroids` | Panel lines and painted stripes follow the ship. Rock colours follow the tumbling surfaces. Colour textures are sRGB. |
| T2 · Spherical mapping | [world.js](src/world.js) `sphUV`, `wrapped`, `createWorld` | Earth rotates under fixed lighting. Continents stay attached to the globe. Local position determines longitude and latitude. Continuous gradients select the mip level across the longitude seam. |
| T3 · Sky | [world.js](src/world.js) `createWorld`, [main.js](src/main.js) `frame` | Stars surround both cameras. Move in God Mode and watch nearby rocks move against the distant sky. |
| T4 · Bump mapping | [asteroids.js](src/asteroids.js) `makeAsteroids` | Inspect a sunlit rock at close range. The linear height map supplies crater relief without extra small triangles. |
| T5 · Mipmaps | [world.js](src/world.js) `wrapped`, [asteroids.js](src/asteroids.js) `makeAsteroids` | Compare Earth and rocks from near and far. The image textures use Three.js's default mip generation and trilinear minification filter. |
| T6 · Emissive map | [ship.js](src/ship.js) `makeShip` | Both engine outlets show a bright ring even on an unlit side. A separate emissive texture controls the pattern. |
| S1 · Animated scene graph | [ship.js](src/ship.js) `makeShip`, `poseShip` | Press F. Follow the chain from hull to hinge to wing to engine to nozzle. Only the hinge needs the folding angle. |
| S2 · Cubic Bézier cameras | [cameras.js](src/cameras.js) `cubic`, `controls`, `intro`, `follow`, `switchView`, `sample` | Launch for the two-segment fly-in, steer in chase view, then press C during a manoeuvre. Both eye and look-at use curves. The cockpit view follows the ship rigidly after the transition. |
| S3 · Lighting | [world.js](src/world.js) `createWorld` | The directional star light and PBR materials produce a day/night boundary on Earth and shade the ship and rocks. |
| S4 · God mode | [main.js](src/main.js) `frame`, [cameras.js](src/cameras.js) `enterFree`, `free`, `startReturn` | Press G during a shot. The bolt freezes while the camera moves. Press G again to return to the saved view before the game resumes. |
| Instancing | [asteroids.js](src/asteroids.js) `place`, `reset`, `update` | One InstancedMesh draws 189 rocks with different scales, rotations and tints. All tumble and some drift horizontally or vertically. |
| Render-to-texture | [radar.js](src/radar.js) `makeRadar`, `draw` | An orthographic camera renders into a 256 × 256 texture displayed on a HUD plane. Blue dots are above the ship and purple dots below. A dot turns amber when the height difference is within the asteroid's bounding radius. |
| Particle effects | [particles.js](src/particles.js) `explosion`, `update`, `faceCamera` | Watch the blue exhaust leave the moving nozzles. Shoot a rock for a short orange burst at the impact object's position. |

## Three short demo checks

- **Hierarchy.** The starboard hinge sits 0.39 m from the hull centre. The engine is positioned relative to the wing. Press F to raise the hinge through 36 degrees. The engine rises, its distance to the hinge stays constant, and the exhaust starts at the new world position of the nozzle.
- **Cameras.** In the intro, the control handles on either side of the shared point have equal direction and length and both segments have equal duration. In chase view, the derivative of the current segment supplies the initial velocity of the next. For duration T, the first handle is P0 + velocity × T / 3. View-switch control points travel with the ship.
- **Hit detection.** [ship.js](src/ship.js) attaches 13 small spheres to the hull, wings and engines. In [combat.js](src/combat.js), `shipTouches` and `segmentRock` transform movement segments into asteroid coordinates. A local sphere of radius 0.93 approximates the uneven surface. The ship test adds each part's radius divided by the smallest asteroid scale. The laser test selects the nearest intersection on the bolt's path. Very close grazes can differ from the visible outline.

## Screenshots

These frames come from the same uninterrupted run as the submitted video. [Laser hit](screenshots/laser-hit.png) · [Raised wings](screenshots/raised-wings.png) · [Approach](screenshots/approach.png) · [Collision](screenshots/collision.png) · [Earth from the cockpit](screenshots/earth-lighting.png)

## Sources and assets

| Asset or implementation | Source and terms |
|---|---|
| `vendor/three.core.js`, `three.webgpu.js`, `three.tsl.js` | Unmodified copies from `Week09-2/race/vendor`. Three.js r187, © 2010–2026 three.js authors. The [MIT licence and notice](vendor/LICENSE-three.txt) are included. |
| `assets/worldmap.jpg` | NASA, Blue Marble, from `Week09-2/race/textures/worldmap.jpg`. The course README identifies it as public domain. [NASA image reuse guidance](https://science.nasa.gov/earth/faq/). Two columns were trimmed from each side and the result resized to 1280 × 640 to remove a dark seam. |
| `assets/stars.png` | Generated for this project using the Week 09 `rng` and `speckle` functions in `race/lib.js`. Reuse for this assignment is permitted by section 4 of the project brief. |
| `assets/panels.png`, `assets/nozzle.png` | Generated for this project from drawn shapes and a radial intensity function. No external images or third-party asset licence. |
| `assets/rock-color.png`, `assets/rock-height.png` | Generated for this project from the same seeded noise and crater field. No external images or third-party asset licence. |
| Ship, asteroids, bolts, particles and radar | Geometry is built in code from Three.js primitives. The particle mask uses a canvas gradient adapted from Week 09 `paint.blob`. Course reuse is permitted for this assignment. |
| Screenshots and gameplay video | Captured from this project running in Chrome. They show the assets credited above. No external footage or audio. |

The import map and renderer setup follow `race/index.html` and `race/steps/step01.js`. Earth mapping, seam filtering and the sky dome adapt `step05.js`. The HUD render target follows `step08.js` and `step10.js`. In `race/lib.js`, `makeCar` supplies the tub dimensions and parent/child joint pattern, `buildScenery` demonstrates instance transforms and colours, and `run` and `CameraRig.updateFree` supply the timing, key-state and free-camera patterns. Flight rules, cubic camera motion, collisions and particle simulation are implemented in the project.

## AI assistance

I used OpenAI Codex to adapt the Week 09 examples, write most of the game code, generate textures with scripts, explain the graphics and debug gameplay. I chose the game design and techniques, tested the game manually and approved the final version. I kept the resulting implementation and textures. Codex also ran regression tests, prepared this README and the report, and automated keyboard input and screen capture for the gameplay video.
