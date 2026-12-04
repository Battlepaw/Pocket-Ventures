# Executed feasibility evidence

This evidence belongs to the additive Godot terrain/Blender candidate based on
JavaScript commit `59100cc840845abc79388ac038d6f2adad9983ae`.

| Verification | Result |
| --- | --- |
| Existing JavaScript suite | 59 tests passed |
| Blender reopen/re-export | Both GLBs byte-identical; 6 checks passed |
| Godot geometry and physics | 3,057 assertions; 726 height samples and 726 real physics rays |
| Terrain streaming | 138 assertions; adds cancellation of staged resources and independent per-frame build counting |
| Godot GLB import | 21 checks passed |
| Independent Godot HTTP processes | 31 checks passed; two testers plus a visitor permission probe |
| Actual rendered client | 76 checks passed; adds disconnected login, density scaling, safe-area and scrolling checks |
| Android package | Signed ARM64 debug APK; package, signature, ZIP and native ELF 16 KB alignment inspected; device execution NOT TESTED |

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
rendered test samples 545 frames with no missing chunk in the camera footprint
and no camera waiting in the 81-step continuous prefetch traversal. Distant jumps
to unloaded chunks deliberately hold the old view until coverage is ready.

`visual/streaming-preview.mp4` records the actual running X11 framebuffer during
that passing test. `video-report.json` records the codec, dimensions and duration.
It is a software desktop demonstration; optional recording adds CPU load.
The updated recording is 43.2 seconds. `android-login-layout.png` shows a native
390 × 844 disconnected layout; `android-density-layout.png` shows a 1080 × 2340
desktop window using 360 × 780 logical units and simulated insets. Neither is
an Android device capture.

The current streaming run keeps at most two worker jobs and four active terrain
bodies, with up to four additional inactive replacements. It discards resources
superseded during staging or loading, checks actual collision removal and a
changed dirt material on revisit, and independently observes at most one resource
build per frame. The authority retains world state; unloading does not reset it.

Earlier graphical runs exposed fixed landscape scaling and shared SubViewport
worlds. Responsive native-window sizing and isolated 3D viewports corrected those
issues. This amendment's first graphical run incorrectly expected a loading wait
for an already resident destination; the test was corrected to request an actually
unloaded chunk. This pass also replaces a fixed movement deadline with a bounded
wait for the actual border crossing on the slow software renderer. The retained
report passes the functional endpoint. Earlier commits retain the prior evidence.

Recorded environment: Godot 4.7.2, Blender 4.3.2, Node 24.22.3, Compatibility/OpenGL
on Mesa llvmpipe. Optional Draco compression is unavailable and disabled. The
desktop driver also reports unsupported V-Sync; no mobile performance result or
stable frame-time budget is claimed.

`performance/comparison.json` contains three matched runs per version, alternating
order on the same software renderer. Each runs 16 shared-corner edits after warmup,
without recording. Table values are medians of each run's corresponding statistic:

| Measurement | Before | After |
| --- | ---: | ---: |
| Worst frame per run | 158.6 ms | 93.6 ms |
| p95 frame interval per run | 142.0 ms | 71.5 ms |
| Peak scene publication per run | 97.7 ms | 0.56 ms |
| Median visible edit latency per run | 134.5 ms | 211.0 ms |

The frame spike falls by about 41% on that statistic, while visible edits arrive
about 76 ms later. Resource preparation remains on the main thread. One after-run
maximum exceeded its paired baseline; neither variant meets a reliable 16.7 ms
budget. Native functional-scenario timings include screenshots, window changes,
two client viewports and recording; use the matched runs for the comparison.

`android/build-report.json` records the APK hash, source-file hashes, inspected
package/API/ABI, signature and alignment results. It lists zero connected ADB
devices. The APK is built for ARM64, API 24 minimum and API 36 target. The first
export exposed the ETC2/ASTC requirement; enabling it and providing a temporary
engineering launcher badge removed the export errors. Build-Tools/Platform 36
match this engine's target. These are build results, not launch or mobile timing.

Gate A, bounded Gate C/E integration and client-side Gate B streaming mechanics
are demonstrated. Gate B smoothness at representative scale, Android/device
performance, network interest/delta updates, production readiness, capacity and
owner art approval remain unverified. No deployment or authoritative document
edit was performed. See `godot/README.md` for commands, provenance and scope.
