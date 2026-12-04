# Pocket Ventures Godot feasibility candidate

This is the authorized, bounded terrain and Blender integration trial. It adds a
replaceable Godot client to the existing Node authority; the JavaScript client,
server rules, save schema and default start command are preserved. This candidate
does not select a permanent engine or promote four-triangle terrain to game canon.

## What is implemented

- A 64 × 64 cell finite test world, generated deterministically with gentle terrain
  and a flat calibration area. Terrain cells are 4 m square; each chunk contains
  32 × 32 cells. Camera interest now loads and unloads terrain meshes/colliders:
  an interior view keeps one chunk, and the central join requires all four.
- Integer-mm shared corners and four derived center-fan faces per cell, matching
  the current JavaScript candidate. Rendering and concave static collision use
  identical vertex arrays. A border edit marks every adjoining chunk dirty;
  resident pairs rebuild together and unloaded chunks use the latest state on return.
- At most two background workers prepare private vertex/normal/color arrays from
  immutable snapshots. Rendering resources and collision bodies are published on
  the main thread. All affected resident chunks change in one batch; newer edits
  invalidate older jobs. Unloading frees both the mesh and its physics body.
- Camera bounds account for the viewport, quarter turn, zoom and current elevation
  range. A 12 m prefetch margin surrounds the view. A jump to unloaded terrain
  retains the previous view until coverage is ready. Edits received while away
  remain in the authority snapshot and are applied when those chunks return.
- The client authenticates, reads snapshots and sends versioned commands through
  the existing HTTP interface. Gameplay state, permissions, soil, movement and
  persistence remain authoritative on the Node server.
- A disk-backed outbox preserves the exact command and tester identity through an
  uncertain response and process reload. Server failures retain the request;
  definitive receipts clear it. World snapshots never overwrite a newer revision.
- Quarter-turn orthographic camera, measured 2:1 ground projection, zoom, follow,
  responsive portrait/landscape controls, nearest-sampled reduced-resolution 3D,
  shared-corner edit buttons, shared crate rotation and continuous movement.
- Imported Blender building and tree fixtures with real ground origins, named
  modules, attachment points, meter-scale dimensions and export metadata.

The synthetic building sits on a level footprint and its closed walls are also
registered as server barriers. Tree placement obstructs earthworks in this trial;
full tree collision/clearance and construction gameplay are not implemented here.
Asset IDs begin `test.blender.*`. These are **unapproved engineering assets**;
the current Atlas, Catalog and Missing Sprite Log were not changed.

## Run locally

Tested: Node **24.22.3**, Godot **4.7.2 standard**, Blender **4.3.2** on Linux.
Other engine versions and operating systems have not been validated.

From the repository root:

```sh
npm run start:godot-trial
```

The server binds to loopback on port 8094 and creates a separate world under
`data/godot-trial/`. It prints the local session file path without printing keys.
This directory is ignored by git and is never included in candidate packaging.
Set `PV_GODOT_PORT` to change the local port. Existing data is reopened, not reset.

In two other terminals:

```sh
godot --path godot --audio-driver Dummy -- --actor=alice
godot --path godot --audio-driver Dummy -- --actor=bob
```

The clients automatically read the local session file. Alternatively use
`--config=/absolute/path/local-session.json`. Without that file the client shows
the server/tester/key form. The standard browser client is still available at
the same local server URL and can be used for comparison. No public review URL
or Android build is supplied by these commands.

Use WASD/arrows or hold the Walk buttons. The current directional controls are
world-axis inputs rotated with quarter turns, not a completed navigation scheme.
The two terrain buttons change shared corner (32,32) in provisional 100 mm steps.
Every edit is validated by the existing server. Camera controls are local to each
client. **Inspect next chunk** visits the four chunk centers without moving the
character; **Follow / overview** returns to following or manual inspection. The
survey highlights the four adjacent cells. The footer reports actual residency,
pending workers and the main-thread publication time, not a mobile benchmark.

## Blender source and repeatable export

`assets_source/blender/pv_trial.blend` is the compressed editable master. Its
calibration references include a 4 m cell and a 1.75 m human; calibration-only
objects are excluded from exports. Every asset has one named ground anchor.
Building floor/wall/door/roof parts remain named meshes in the GLB.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python tools/blender/build_trial.py

godot --headless --path godot --editor --import --quit
```

The builder uses plain Principled materials, flat geometry, meter units and applied
mesh scales. It exports GLB with Blender's normal Y-up conversion and records
bounds, anchors, byte counts and SHA-256 in `godot/assets/trial/manifest.json`.
Blender (x,y,z) maps to Godot (x,z,-y); there is no manual asset scale correction.
Roof overhangs are render bounds, separate from the 4 × 4 m placement footprint.
Tree size, wall height, materials and model details are fixture choices, not new
approved production dimensions or species designs.

To export an edited master instead of rebuilding the procedural fixture:

```sh
blender --background assets_source/blender/pv_trial.blend \
  --python-exit-code 1 --python tools/blender/build_trial.py -- --reexport
```

The installed Blender package reports that optional Draco compression is absent.
Compression is explicitly disabled; uncompressed GLB export and import pass.

## Verification

```sh
npm test
npm run test:godot
```

The Godot suite uses temporary isolated databases and random local tester keys.
It reopens the saved Blender master and checks byte-identical re-exports, imports
GLBs, compares Godot against vectors generated by the existing JavaScript
authority, and raycasts actual Godot physics surfaces. Two independent Godot
processes exercise concurrent commands, persistence and outbox recovery through a
local fault-injection proxy. The proxy and test inbox files are test-only and are
never public endpoints. No third-party runtime dependency or AI service is used.
The streaming suite additionally traverses borders, checks actual collision
removal, revisits offscreen edits/materials, overtakes in-flight work with a new
revision, and repeats distant visits while checking bounded residency.

For the graphical test, use a terminal with a graphical DISPLAY:

```sh
node tools/godot/render.mjs
```

On Linux without a desktop, an installed Xvfb can provide a virtual display:

```sh
node tools/godot/virtual-display.mjs
# Set PV_XVFB_BIN if Xvfb is outside PATH.
# Optional actual-window recording also requires ffmpeg and ffprobe:
PV_RECORD_VIDEO=1 node tools/godot/virtual-display.mjs
```

This runs the actual OpenGL renderer, not Godot's headless dummy renderer. It
uses a temporary authenticated display and removes its authorization file on exit.
The wrapper keeps the display, server, clients and optional recorder in one
process tree, which also works in this executor's per-command network namespace.

It starts another isolated server, runs the actual client, checks two complete
client scenes with separate 3D worlds, tests camera projection, remote edits while
away, returning collision, camera prefetch and walking across a chunk border,
and captures both orientations. `evidence/godot/test-report.json` and
`evidence/godot/visual/visual-report.json` contain separate executed results.
The current desktop uses **Mesa llvmpipe software rendering**. Screenshot quality
and observed desktop timings cannot establish Android performance.

## Remaining gates and limits

- This demonstrates client terrain residency in a four-chunk fixture. Server
  region interest filtering and granular/delta network updates are not implemented.
  The existing server sends full-world snapshots and stores one JSON world record
  in SQLite. Entities/assets are not streamed by this amendment. No MMO capacity
  or bounded whole-world memory claim follows from these tests.
- Publication still creates mesh and collision resources on the main thread.
  Recorded desktop frame times exceed a 16.7 ms frame budget. No missing coverage
  in the sampled traversal does not establish consistently smooth frame pacing,
  especially on Android. Gate B's performance acceptance remains open.
- No Android SDK/export templates, APK, physical-phone performance test, browser
  export, hosting change or deployment was part of this trial.
- The art demonstrates origin/scale/export/placement. Its visual style and quality
  still require owner review against the approved lightweight pixel-art direction.
- These are developer terrain controls, not founder earthwork tool/haul/stamina
  gameplay. Full construction stages, placement UI, terrain routing, interiors,
  animation and touch gesture arbitration remain unfinished.
- No Godot editor workbench, AI endpoint, GitHub credentials or engine-source
  modifications were added. Optional developer tooling remains a later scope.
- Existing development access is synthetic identity. Do not expose this fixture
  or its keys as a production authentication system.

This December 4 amendment extends the earlier candidate at
`0de200dfc43d63d1bb2b07a17ee3de18e922367b`; that commit retains the first resident-chunk
implementation and its evidence. The next work is Android export/device testing
and frame-time profiling, then backend interest/delta updates and capacity work.
Hosting and authoritative documentation edits retain their separate authorization
requirements. Main and the existing JavaScript comparison client remain unchanged.
