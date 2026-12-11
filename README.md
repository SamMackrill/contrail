# Contrail — *Knot in 3D* (Web Reproduction)

A faithful browser-based reproduction of Malcolm Evans's 1983 ZX Spectrum classic [**Knot in 3D**](https://en.wikipedia.org/wiki/Knot_in_3D) (New Generation Software), architected cleanly in TypeScript with zero runtime dependencies so it can be expanded with new features later.

> **Historical Context (2010 Android Prototype):** This repository originally started in July 2010 as an unfinished Android OpenGL ES prototype (*Contrail*). That historical record has been preserved intact in [`docs/2010-android-prototype/readme.md`](docs/2010-android-prototype/readme.md) and [`docs/2010-android-prototype/readme.html`](docs/2010-android-prototype/readme.html) (as well as Git commit `d82eba9`).

---

## Faithful 1983 *Knot in 3D* Features

- **16 × 16 × 16 Toroidal 3D Cube Matrix (`4,096` cells):** Seamless wrap-around on all three axes (`±X`, `±Y`, `±Z`) — both in physics and in first-person perspective rendering.
- **Authentic ZX Spectrum Solid-Beam Graphics:** Verified directly against the 1983 ZX Spectrum release:
  - White (`#D7D7D7`) void backdrop with the classic centered diagonal **`×`** crosshair.
  - World-axis-shaded solid 3D beams merged seamlessly along corridors (acting as a built-in 3D compass, verified directly from the original 1983 `.SP` and `.Z80` snapshots):
    - **Player trail:** Yellow (`±X`), Green (`±Y`), Cyan (`±Z`).
    - **Chaser trails (up to 4 AI chasers):** Magenta (`±X`), Blue (`±Y`), Red (`±Z`).
  - Authentic bottom trapezoidal cockpit dashboard featuring the three-track **`SCORE` / `DENSITY` / `FAULTS`** gauge bar with quarter tick marks and angled leader lines.
  - Dynamic ZX Spectrum **`BORDER`** flashes (red on fault, cyan on chaser knotted, green on victory).
- **Two Visual Modes:**
  - **Smooth 3D:** 60fps interpolated flight and smooth 90° quaternion/Rodrigues turns.
  - **1983 Spectrum:** Native 256×192 crisp stepped-pixel retro presentation.
- **Faithful Rules & Prompts:**
  - Speed selection (`Slow`, `Medium`, `Fast` — shortcuts `S`/`M`/`F`).
  - **Demonstration Mode** autopilot (`"Demonstration required? y/n"`).
  - **Chaser Knotting Score:** Luring computer-controlled chasers into your trail awards big bonus points (`+100`) to fill the `SCORE` gauge (`"Congratulations!They could KNOT tie you down"`).
  - **Fault Bar (Lives):** Colliding with an occupied cube increments the `FAULTS` bar; filling it ends the run (`"Alas!You have been KNOTted"`).
  - **Interactive 3D Knot Orbit Viewer:** On Victory or Game Over, drag to spin and inspect the 16×16×16 3D knot you and the chasers built.
- **Procedural 1-Bit ZX Spectrum Beeper Audio:** Web Audio square-wave synth for steps, turns, flips, faults, chaser crashes, and victory/game-over melodies (toggleable via `M`).

---

## Controls

| Action | Keys | Touch / Mouse |
| :--- | :--- | :--- |
| **Turn Left / Right** | `←` `→`, `A` `D`, ZX `O` `P`, or `5` `8` | Swipe Left / Right or On-Screen Pad |
| **Turn Up / Down** | `↑` `↓`, `W` `S`, ZX `Q` `Z`, or `7` `6` | Swipe Up / Down or On-Screen Pad |
| **Flip Horizon (180°)** | `Space`, `F`, or ZX `0` | `FLIP` button |
| **Roll Left / Right (90°)** | `J` / `K` | `↺` / `↻` buttons |
| **Pause / Resume** | `H` or `Esc` | `Pause` toolbar button |
| **Mute Audio** | `M` | `Audio` toolbar button |

---

## Running Locally

Requires Node.js 18+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### Testing, Production Build & Publishing

```bash
npm test        # Run Vitest unit tests (3D basis math, toroidal grid, simulation)
npm run build   # Type-check with TypeScript and emit static bundle into dist/
npm run preview # Preview the production build locally
npm run publish # Build and publish dist/ to here.now (uses here-now.json)
```

Live deployment: **https://bronze-savoy-yq5k.here.now/**

---

## Architecture (Built for Future Expansion)

The codebase separates pure simulation, 3D math, rendering, input, and audio so new features (power-ups, WebGL/Three.js renderer, custom arena sizes, multiplayer, replay sharing, or new chaser AI personalities) can be added cleanly without rewriting the core:

```text
contrail/
├── docs/2010-android-prototype/    # Preserved historical documentation of the 2010 Android prototype
├── src/
│   ├── engine/
│   │   ├── math3d.ts               # Gimbal-lock-free orthonormal basis, 90°/180° turns, Rodrigues slerp
│   │   ├── grid.ts                 # Configurable N×N×N toroidal grid (default 16×16×16), occupancy & raycasts
│   │   └── audio.ts                # Procedural ZX Spectrum 1-bit Web Audio synthesizer
│   ├── game/
│   │   ├── types.ts                # Config, Agent, Events, KeyBindings
│   │   ├── ai.ts                   # Pluggable AI chaser steering & Demo Mode autopilot
│   │   └── simulation.ts           # Deterministic headless game loop (zero DOM dependencies)
│   ├── render/
│   │   ├── palette.ts              # Authentic ZX Spectrum 15-color hardware palette
│   │   ├── renderer.ts             # Swappable GameRenderer interface
│   │   ├── spectrumRenderer.ts     # First-person 3D solid-beam renderer + bottom trapezoid HUD
│   │   └── knotOverviewRenderer.ts # Interactive 3D orbit viewer for post-game knot inspection
│   ├── ui/
│   │   └── input.ts                # Keyboard + touch swipe controller
│   ├── styles.css                  # ZX Spectrum monitor bezel, CRT scanlines, responsive layout
│   └── main.ts                     # App lifecycle, attract-mode menu, telemetry & overlays
└── tests/
    ├── math3d.test.ts
    ├── grid.test.ts
    └── simulation.test.ts
```
