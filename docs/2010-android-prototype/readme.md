# Contrail

> An unfinished 2010 Android OpenGL ES 3D game prototype inspired by the 1983 ZX Spectrum classic [*Knot in 3D*](https://en.wikipedia.org/wiki/Knot_in_3D).

| Property | Value |
| :--- | :--- |
| **Project Name** | Contrail (`com.mackrill.contrail`) |
| **Inspiration** | [*Knot in 3D*](https://en.wikipedia.org/wiki/Knot_in_3D) (ZX Spectrum, 1983 — Malcolm Evans / New Generation Software) |
| **Last Commit** | `d82eba9` (*"First"*) — 17 July 2010 |
| **Target Platform** | Android 1.5 – 2.1 (`minSdkVersion="3"`, `target=android-7`), OpenGL ES 1.0 / 1.1 |
| **Build System** | Legacy Eclipse ADT (`.project`, `.classpath`, `default.properties`) |
| **Current Stage** | **Stage 0 — 3D Engine Bootstrap** (NeHe Lesson 10 template imported; game logic not yet started) |

---

## Executive Summary: Where You Got To

This repository captures the **very beginning** of *Contrail*—the point where the Android project shell and a working 3D first-person OpenGL ES renderer were set up, right before custom gameplay development began.

Specifically, what is in the repo today is:

1. **A configured Android Eclipse ADT project** named `Contrail` under the package `com.mackrill.contrail`, targeting fullscreen OpenGL ES rendering on early Android devices (Android 1.5–2.1).
2. **A working 3D OpenGL ES 1.0/1.1 first-person walkthrough demo**, adapted from **Savas Ziplies's (INsanityDesign) Android port of [NeHe OpenGL Lesson 10](http://nehe.gamedev.net) (*"Loading And Moving Through A 3D World"*)** with its Java package refactored to `com.mackrill.contrail`.
3. **All original NeHe Lesson 10 demo assets still in place** — including the 36-triangle hallway/room mesh (`assets/world.txt`), the 256×256 mud portrait texture (`res/drawable/mud.bmp`), the NeHe Android icon (`res/drawable/icon.png`), and even the template app title `"NeHe Android Lesson 10"` in `res/values/strings.xml`.

**No *Knot in 3D* / *Contrail* gameplay mechanics have been written yet.** There is no 3D grid, no continuous forward flight, no 3-axis orientation, no trails/contrails, no collision detection, and no AI chasers. What *does* exist is a clean, self-contained baseline demonstrating how to set up a `GLSurfaceView`, load geometry into native `FloatBuffer`s, bind mipmapped textures, and move a first-person camera via D-pad and touchscreen input.

---

## Inspiration: *Knot in 3D* (ZX Spectrum, 1983)

[*Knot in 3D*](https://en.wikipedia.org/wiki/Knot_in_3D) was written by **Malcolm Evans** (also known for *3D Monster Maze* and *Trashman*) and published by **New Generation Software** in 1983 for the Sinclair ZX Spectrum.

Often described as a true **3D first-person *Tron* Light Cycles** (or 3D *Snake*), its defining mechanics are:

- **16 × 16 × 16 3D Grid Space:** Play takes place inside a cubic 3D volume that wraps around along all three axes (leaving one face re-enters on the opposite side).
- **Constant Forward Motion & Trails:** You fly continuously forward from a first-person cockpit view, leaving a solid 3D trail—a *contrail*—behind you.
- **Full 3D Orientation:** Unlike ground-based 3D games, you operate with three degrees of freedom across all six cardinal directions (`±X`, `±Y`, `±Z`), banking/turning 90° and using a signature **"flip"** maneuver to reverse perspective and escape tight knots.
- **AI Chasers:** Computer-controlled opponents fly through the same space leaving differently colored trails, steadily turning the void into a dense 3D knot that you must navigate without crashing.

The project name **Contrail** directly captures that core mechanic of painting persistent 3D trails through open space.

---

## Repository Inventory

```text
contrail/
├── .classpath                                # Eclipse ADT classpath (src/, gen/, Android framework)
├── .project                                  # Eclipse project definition ("Contrail")
├── AndroidManifest.xml                       # Fullscreen launcher Activity (.Run), minSdkVersion 3
├── default.properties                        # ADT build target: android-7 (Android 2.1 Eclair)
├── assets/
│   └── world.txt                             # 36-triangle (18-quad) NeHe Lesson 10 demo room
├── res/
│   ├── drawable/
│   │   ├── icon.png                          # 48x48 NeHe-over-Android launcher icon
│   │   └── mud.bmp                           # 256x256 24-bit BMP texture (NeHe Lesson 10 portrait)
│   └── values/
│       └── strings.xml                       # App strings (still "NeHe Android Lesson 10")
└── src/com/mackrill/contrail/
    ├── Run.java                              # Android Activity hosting Lesson10 GLSurfaceView (49 lines)
    ├── Lesson10.java                         # GLSurfaceView + Renderer + filter/blend toggles (199 lines)
    └── World.java                            # Mesh loader, texture/mipmap setup, camera, input (481 lines)
```

> **Historical note:** The remote repository also contains a `wiki` branch migrated automatically from **Google Code** on 2 July 2015, containing a single placeholder page (`ProjectHome.md` with the text `Testing`).

---

## Architecture & Code Walkthrough

```text
┌─────────────────────┐
│      Run.java       │  Android Activity (Theme.NoTitleBar.Fullscreen)
│  onCreate / Resume  │  Hosts Lesson10 as content view & forwards lifecycle
└──────────┬──────────┘
           │ creates & manages
           ▼
┌─────────────────────┐
│    Lesson10.java    │  GLSurfaceView + GLSurfaceView.Renderer
│  onSurfaceCreated() │  Sets GL state, 45° perspective, depth/blend toggle
│  onDrawFrame()      │  Handles DPAD_CENTER (filter) & bottom-left tap (blend)
└──────────┬──────────┘
           │ delegates draw(), key & touch events
           ▼
┌─────────────────────┐      reads      ┌──────────────────────┐
│     World.java      │────────────────▶│   assets/world.txt   │ (36 triangles)
│  loadWorld()        │                 └──────────────────────┘
│  loadGLTexture()    │      reads      ┌──────────────────────┐
│  draw()             │────────────────▶│ res/drawable/mud.bmp │ (256x256 BMP)
│  onKey / onTouch    │                 └──────────────────────┘
└─────────────────────┘
```

### 1. `Run.java` (49 lines)
- Entry-point `Activity` configured in `AndroidManifest.xml` with `android:theme="@android:style/Theme.NoTitleBar.Fullscreen"`.
- Instantiates `Lesson10` and sets it as the activity's content view.
- Forwards `onResume()` and `onPause()` to `Lesson10` so the OpenGL rendering thread pauses cleanly when backgrounded.

### 2. `Lesson10.java` (199 lines)
- Extends `GLSurfaceView` and implements `GLSurfaceView.Renderer`.
- Requests focus and enables touch-mode focus, creates `World`, and registers `World` as both `OnKeyListener` and `OnTouchListener`.
- **`onSurfaceCreated`:** Configures OpenGL ES 1.0 state—disables dithering, enables `GL_TEXTURE_2D` and `GL_SMOOTH` shading, clears to black, sets `GL_LEQUAL` depth testing, configures additive translucency (`GL_SRC_ALPHA`, `GL_ONE`), enables nicest perspective correction, then calls `world.loadWorld("world.txt")` and `world.loadGLTexture(gl, context)`.
- **`onSurfaceChanged`:** Updates the viewport and configures a 45° vertical FOV perspective projection (`near = 0.1`, `far = 100.0`).
- **`onDrawFrame`:** Clears color and depth buffers, resets the modelview matrix, switches between opaque depth-tested mode (`blend = false`) and translucent additive mode (`blend = true`, depth test off), and calls `world.draw(gl, filter)`.
- **View-level controls:**
  - `onKeyUp`: `KEYCODE_DPAD_CENTER` cycles `filter` through `0 → 1 → 2 → 0`.
  - `onTouchEvent`: Tapping the bottom-left 10% strip (`y > 90% height`, `x < 50% width`) toggles `blend`.

### 3. `World.java` (481 lines)
- **Geometry data model:** Inner classes `Vertex (x, y, z, u, v)`, `Triangle (Vertex[3])`, and `Sector (numtriangles, Triangle[])`.
- **World loading (`loadWorld`):** Reads `assets/world.txt`, ignoring blank lines and `//` comments, reads `NUMPOLLIES`, parses 3 vertices per triangle, and flattens everything into native-byte-order direct `FloatBuffer`s (`vertexBuffer` and `textureBuffer`).
- **Texturing & mipmaps (`loadGLTexture`, `buildMipmap`):** Decodes `R.drawable.mud` and creates three GL texture objects:
  - `textures[0]` — Nearest-neighbor (`GL_NEAREST`)
  - `textures[1]` — Bilinear (`GL_LINEAR`)
  - `textures[2]` — Mipmapped (`GL_LINEAR_MIPMAP_NEAREST`), using hardware `GL_GENERATE_MIPMAP` when `gl instanceof GL11`, or a custom software bitmap-halving loop (`buildMipmap`) on OpenGL ES 1.0.
- **First-person camera (`draw`):** Binds the active texture filter, applies camera transforms in order:
  1. `glRotatef(lookupdown, 1, 0, 0)` (pitch)
  2. `glRotatef(360.0f - yrot, 0, 1, 0)` (yaw)
  3. `glTranslatef(-xpos, -walkbias - 0.25f, -zpos)` (world translation + walking head-bob)
  
  Then renders all 36 triangles in a single `glDrawArrays(GL_TRIANGLES, 0, vertices.length / 3)` call.

---

## Current Controls & Demo Map

### Implemented Controls

| Input | Action | Handled In |
| :--- | :--- | :--- |
| **D-Pad Up / Down** | Walk forward / backward (`0.05` units/event on XZ plane) with sinusoidal head-bob (`walkbias`) | `World.onKeyDown` |
| **D-Pad Left / Right** | Turn camera yaw left / right (`±1.0°`/event) | `World.onKeyDown` |
| **D-Pad Center** | Cycle texture filtering: Nearest → Linear → Mipmapped | `Lesson10.onKeyUp` |
| **Touch Drag** | Free-look pitch (`lookupdown`) and yaw (`heading`) scaled by `0.2` | `World.onTouch` |
| **Tap Bottom-Left 10%** | Toggle translucent additive blending (disables depth testing) | `Lesson10.onTouchEvent` |

### The Loaded 3D Environment (`assets/world.txt`)

`assets/world.txt` defines **36 triangles (18 quads)** forming a single flat room (`y = 0.0` floor to `y = 1.0` ceiling) from `-3.0` to `+3.0` on X and Z, containing an inner `4 × 4` chamber (`±2.0`) with four `1.0`-unit-wide open hallways extending outward along each cardinal axis:

```text
                  z = -3.0
                 ┌────────┐
                 │ Upper  │  x = -0.5 .. +0.5
        ┌────────┘        └────────┐  z = -2.0 (A1, A2)
        │                          │
  ┌─────┘                          └─────┐  z = -0.5
  │ Left        Inner Room         Right │
  │ Hall      (4×4, y: 0..1)        Hall │  (Start at 0, 0.25, 0)
  └─────┐                          ┌─────┘  z = +0.5
        │                          │
        └────────┐        ┌────────┘  z = +2.0 (B1, B2)
                 │ Lower  │
                 └────────┘
                  z = +3.0
  x = -3.0  x = -2.0   x = +2.0  x = +3.0
```

There are no end caps on the four hallways, and no collision bounds—walking past `±3.0` (or through any wall) simply moves out into the black void.

---

## Known Quirks & Technical Debt in the Existing Code

1. **Ground-locked 2D movement only:** Although touch drag changes `lookupdown` (pitch), movement only updates `xpos` and `zpos` using `heading`. You cannot fly upward or downward along the Y axis.
2. **Event-driven movement (no game loop / delta-time):** Position updates occur directly inside `onKeyDown` instead of a frame-rate-independent simulation tick in `onDrawFrame`.
3. **Unclamped touch look & jump on first touch:** `lookupdown` is never clamped (allowing upside-down flipping), and `oldX`/`oldY` only sync on `ACTION_DOWN` before the first `ACTION_MOVE`.
4. **Key listener swallows all `ACTION_DOWN` keys:** `World.onKeyDown` unconditionally returns `true` for every key code—including Android hardware Back and Volume keys—blocking normal system key handling.
5. **No null-safety on failed world load:** If `loadWorld` catches an exception, `vertices` and `vertexBuffer` remain `null`, which will throw a `NullPointerException` on the first `draw()` call.
6. **Inverted inline comments in `Lesson10.java`:** Lines 115–116 disable blending and enable depth testing, while the comments next to them say the opposite (inherited from the original NeHe port).
7. **Legacy toolchain & branding:** `res/values/strings.xml` still names the app `"NeHe Android Lesson 10"`, `res/drawable/icon.png` is the NeHe icon, and the Eclipse ADT project files (`android-7`) predate Gradle and Android Studio.

---

## Feature Gap Analysis: Current State vs. *Knot in 3D*

| System | *Knot in 3D* / Contrail Target | Current Repo Status |
| :--- | :--- | :--- |
| **3D Viewport & OpenGL Loop** | Fullscreen 3D perspective renderer | **Done** (`Run.java`, `Lesson10.java`) |
| **Input Wiring** | Responsive mobile flight controls (swipes / virtual pad / flip) | **Partial** (D-pad walk & touch free-look only) |
| **3D Arena / World** | 16×16×16 toroidal (wrap-around) 3D grid with spatial cues | **Not started** (static 36-triangle NeHe room) |
| **6-Direction 3D Flight** | Continuous forward motion along `±X, ±Y, ±Z` with 90° turns & 180° flip | **Not started** (XZ walking with head-bob) |
| **Orientation Math** | Gimbal-lock-free orthonormal basis vectors or quaternions | **Not started** (Euler yaw + pitch) |
| **Contrail System** | Dynamic 3D trail mesh/segments generated behind every mover | **Not started** |
| **Occupancy & Collision** | 3D cell occupancy grid (`[16][16][16]`) & crash detection | **Not started** |
| **AI Chasers** | Autonomous opponents leaving colored trails & steering | **Not started** |
| **Game Loop, HUD & Audio** | Score, lives, speed, radar/orientation HUD, retro sound FX | **Not started** |
| **App Branding & Modern Build** | *Contrail* icon/name, Gradle build (or modern target) | **Not started** (Eclipse ADT / `android-7`) |

---

## Suggested Roadmap to Finish *Contrail*

If you ever decide to pick *Contrail* back up, here is a clean path from this commit to a playable game:

1. **Modernize the project setup (or port the concept)**
   - Migrate from Eclipse ADT (`android-7`) to Gradle / modern Android SDK (or re-implement in OpenGL ES 3.0, Godot, Unity, or WebGL/Three.js if you want instant browser playability).
   - Update `strings.xml` (`app_name` → `Contrail`) and replace the placeholder NeHe icon and mud texture.
2. **Replace the FPS camera with a 3D flight rig**
   - Store player orientation as orthonormal `forward`, `up`, and `right` integer/unit vectors (or a quaternion) so pitching straight up/down never hits Euler gimbal lock.
   - Drive constant forward motion from frame `deltaTime` inside the render/update loop, interpolating smoothly between grid cells and 90° turns.
3. **Build the 16×16×16 toroidal grid & contrail renderer**
   - Represent the arena as a `16 × 16 × 16` occupancy array with modulo wrap-around (`(coord + 16) % 16`).
   - Replace `world.txt` with a procedural wireframe/neon grid boundary plus dynamically appended trail tubes/boxes (colored per player/chaser).
   - Render wrapped ghost copies (or repeat nearby cells across boundaries) so approaching an edge seamlessly shows the far side of the cube.
4. **Add collision detection & the "flip" maneuver**
   - Check the next grid cell on each step; colliding with any occupied cell triggers a crash/life loss.
   - Implement mobile-friendly controls: directional swipes for 90° yaw/pitch turns, plus a dedicated tap/button for *Knot in 3D*'s signature flip/reverse and speed boost.
5. **Add AI chasers, HUD, and audio**
   - Spawn 1+ AI chasers with simple lookahead heuristics (avoid occupied cells, occasionally steer toward the player's vector).
   - Overlay score, lives, speed, and a minimal 3D orientation compass/HUD, plus crisp ZX Spectrum–inspired synth audio cues.

---

## Credits & Attribution

- **Original Concept:** *Knot in 3D* by Malcolm Evans / New Generation Software (1983, ZX Spectrum).
- **Starter Template in This Repo:** Android port of NeHe OpenGL Lesson 10 by Savas Ziplies (`nea` / INsanityDesign, `insanitydesign.com`), based on Jeff Molofee's NeHe OpenGL tutorials (`nehe.gamedev.net`).
- **Project Author:** Sam Mackrill (`com.mackrill.contrail`).
