# Executed feasibility evidence

This evidence belongs to the additive Godot terrain/Blender candidate based on
JavaScript commit `59100cc840845abc79388ac038d6f2adad9983ae`.

| Verification | Result |
| --- | --- |
| Existing JavaScript suite | 59 tests passed |
| Blender reopen/re-export | Both GLBs byte-identical; 6 checks passed |
| Godot geometry and physics | 3,057 assertions; 726 height samples and 726 real physics rays |
| Terrain streaming | 125 assertions; load/unload, collision, offscreen updates, stale jobs and repeated visits |
| Godot GLB import | 21 checks passed |
| Independent Godot HTTP processes | 31 checks passed; two testers plus a visitor permission probe |
| Actual rendered client | 58 checks passed; remote edit/revisit, streamed camera traversal, authoritative walking across a chunk border, camera and portrait layout |

The geometric comparison tolerates at most 0.1 mm. The executed maximum ray-height
error was about 0.0049 mm. This is a sampled comparison for these fixtures, not a
general proof of numerical equivalence over every possible world.

The network run includes competing requests for one resource, a cross-chunk
100 mm edit with an exact 4,800-unit soil charge, stale/protected/unauthorized
rejections, a lost successful response followed by a new Godot process, malformed
gateway-receipt recovery, retained
requests during an outage, server restart and session/state recovery.

`visual/terrain-before.png` and `visual/terrain-after.png` are captures of the
actual Godot renderer connected to an isolated server. `visual/view-0.png` through
`view-3.png` show the quarter turns. `visual/portrait.png` is an actual 390 × 844
desktop window capture; it is not physical Android acceptance.

The December 4 amendment additionally captures `visual/streaming-away.png`,
`streaming-distant.png`, `streaming-return.png` and `streaming-east.png`. Resident
terrain drops from four chunks to one away from the central join, then returns
with another authenticated tester's 100 mm edit and matching collision. The
rendered test samples 527 frames with no missing chunk in the camera footprint
and no camera waiting in the 81-step continuous prefetch traversal. Distant jumps
to unloaded chunks deliberately hold the old view until coverage is ready.

`visual/streaming-preview.mp4` records the actual running X11 framebuffer during
that passing test. `video-report.json` records the codec, dimensions and duration.
It is a software desktop demonstration; optional recording adds CPU load.

The 125-check physics streaming run completed 33 real worker jobs, rejected two
stale jobs and unloaded 23 chunk bodies. Peak jobs stayed at two and peak residency
at four in this fixture. It also verifies a changed dirt material after returning
to an unloaded chunk. Terrain generation and persistence remain owned by the
server; client unloading does not unload or reset simulation state.

Earlier graphical runs exposed fixed landscape scaling and shared SubViewport
worlds. Responsive native-window sizing and isolated 3D viewports corrected those
issues. This amendment's first graphical run incorrectly expected a loading wait
for an already resident destination; the test was corrected to request an actually
unloaded chunk. The retained report is the passing rerun. The earlier candidate
at `0de200dfc43d63d1bb2b07a17ee3de18e922367b` retains the original evidence.

Recorded environment: Godot 4.7.2, Blender 4.3.2, Node 24.22.3, Compatibility/OpenGL
on Mesa llvmpipe. Optional Draco compression is unavailable and disabled. The
desktop driver also reports unsupported V-Sync; no mobile performance result or
stable frame-time budget is claimed.

The retained graphical run reports about 29.2 ms median, 49.8 ms p95 and 103.8 ms
maximum frame interval, with a 37.4 ms maximum main-thread terrain publication.
This misses a 16.7 ms frame budget. These timings include two client viewports,
software OpenGL and recording, and cannot be extrapolated to physical Android.
Background array preparation alone does not remove mesh/collision publication
cost; frame-time profiling and optimization remain necessary.

Gate A, bounded Gate C/E integration and client-side Gate B streaming mechanics
are demonstrated. Gate B smoothness at representative scale, Android/device
performance, network interest/delta updates, production readiness, capacity and
owner art approval remain unverified. No deployment or authoritative document
edit was performed. See `godot/README.md` for commands, provenance and scope.
