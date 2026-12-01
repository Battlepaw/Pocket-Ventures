# Executed feasibility evidence

This evidence belongs to the additive Godot terrain/Blender candidate based on
JavaScript commit `59100cc840845abc79388ac038d6f2adad9983ae`.

| Verification | Result |
| --- | --- |
| Existing JavaScript suite | 59 tests passed |
| Blender reopen/re-export | Both GLBs byte-identical; 6 checks passed |
| Godot geometry and physics | 3,054 assertions; 726 height samples and 726 real physics rays |
| Godot GLB import | 21 checks passed |
| Independent Godot HTTP processes | 31 checks passed; two testers plus a visitor permission probe |
| Native rendered client | 37 checks passed; separate client scenes, edits, movement, camera and portrait layout |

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

Earlier graphical runs exposed fixed landscape scaling and shared SubViewport
worlds. Responsive native-window sizing and isolated 3D viewports corrected those
issues; the retained visual report is the passing rerun. The camera, buttons and
continuous movement were also inspected through the native application UI.

Recorded environment: Godot 4.7.2, Blender 4.3.2, Node 24.22.3, Compatibility/OpenGL
on Mesa llvmpipe. Optional Draco compression is unavailable and disabled. The
desktop driver also reports unsupported V-Sync; no mobile performance result or
stable frame-time budget is claimed.

Gate A and a bounded Gate C/E integration are demonstrated by these tests.
Streaming, Android/device performance, production readiness, capacity and owner
art approval remain unverified. No deployment or authoritative document edit was
performed. See `godot/README.md` for commands, provenance and scope.
