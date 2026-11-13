# Current amendment · Reference grading
In the local terrain survey, select Grade from reference elevation. Choose an in-area reference corner, a world axis, and rise or fall along that axis. Targets form a plane through the surveyed reference elevation. Preview and confirm use the same validated shared-corner plan as dig, fill and leveling. The test grade rises or falls one 100 mm work increment per 4 m cell. This bounded axis-aligned 2.5% rate is an engineering calibration setting; arbitrary slopes and diagonal reference planes remain open. Reversing selection order does not reverse world-axis direction. Grades reuse existing geometry and overlay art. Run npm test and node tools/terrain-browser.mjs per the browser setup below. Open questions include tool/material services, automated approach and haul limits. No new art dependencies.

# Current amendment · Terrain survey and earthwork orders
Node 24: npm start, open http://127.0.0.1:8080, sign in using the generated key, then Inspect crate → World inspector → Open terrain editor. The editor reads the same authoritative terrain as the world client. Tap opposite corner points or use numeric coordinates, select dig/fill or level to a reference corner, preview, then confirm. Clear preview abandons an uncommitted edit. Stop my remaining work cancels the active order while keeping completed increments. The prior founder field trial remains available with npm run start:founder.
Based on PV-TERR-2026 T01–03, W01–04 and V01–04, PV-ENG-01 shared geometry, PV-SB-22 and PV-SB-31. The local survey uses canonical triangles and shared corner elevations, including adjacent chunks. Targets are fixed at confirmation. A dashed proposed mesh, exact soil cut/fill and affected tile count are derived from the same geometry. Fill draws from actual available soil at each commit; cuts credit material. Overlapping active corner plans are rejected. World revisions guard stale previews; later permission, obstruction, reach, slope and stock checks can block further work without reversing valid progress. Jobs persist and restart, require explicit consent to continue when absent, and run one increment per eligible schedule interval. Blocked orders retain a reason and can be re-planned after remediation. Test bounds: at most 3×3 corners within reach, fixed 100 mm increments and two-second intervals. These are editable engineering fixture limits. The supplied development soil inventory stands in for storage; no hauling capacity, durability, stamina, tool selection, automatic approach, sloped grade targets or complete vegetation simulation is claimed. Multiple corners update incrementally; intermediate states are visible.
Verification: npm test; PV_CHROMIUM_PATH set if needed, then node tools/terrain-browser.mjs. See evidence/terrain and evidence/test-results.json. No new game-world sprite families; editor dots, line overlays and selection markers are UI. Next engine task: support sloped reference grades on the same validated job boundary and test grade transitions at protected edges; movement/tool/material services can plug in later. No crafting tree dependencies.

# Current amendment · Founder handcart field trial
Run npm run start:founder with Node 24. Open http://127.0.0.1:8082. Keys are generated in data/founder/access-keys.json, separate from prior development worlds. The trial has a separate browser entry point and authoritative scenario command boundary. Testers Alice and Bob each choose a name, one test background, depot/site start and an explicit work-while-absent policy. Founder profiles, cargo, work orders, journal cursor and cart position survive restart. Crop of history: last 200 global events, up to 12 recent visible entries. The journal covers the shared fixture. Acknowledgment marks the current retained feed as read. No production event privacy or long-term history archive yet.
Walk the eight-metre lane in either direction. The handcart starts supplied at the depot with two plank spaces. Take its handle, inspect the depot, craft from finite wood, load one plank at a time, walk to the site, unload, then build. Stock stays in the cart when parked. A second tester can use the parked public fixture cart. The presence timeout is two seconds; the scheduler parks unattended carts. Stasis pauses pending work after presence expires. Authorized assigned work may complete through an outage. An in-flight craft is an immediate test conversion. Numeric capacities, one/two-unit batch, lane, starting backgrounds, shared access and two policy choices are test settings. They do not finalize the technology tree, starting kits, cart security or autonomy presets.
Design trace: PV-CHAR-03A and PV-CHAR-05/06; PV-SURV-01, PV-LOGISTICS-01; PV-SB-22/31; PV-SIM-26. This uses a supplied cart so the technology required to make it can evolve independently. Cart and founder occupy point positions on a bounded straight lane; full cart footprint, turning, slopes, handle offsets and distinct push/pull animations are future work. The trial draws a simple isometric lane diagram, separate from the full world canvas. Next step: integrate the contextual item/cart interaction into the free-movement world renderer with swept cart clearance and blocked-path tests. Full trait allocation, appearance, relationships, equipment selection, founder stasis presentation, autonomous workforce, physical-phone validation and public hosting remain open.
Test evidence: npm test (48 passed), node tools/founder-browser.mjs (two browser sessions and server restart). Use the existing Playwright setup and optional PV_CHROMIUM_PATH. See evidence/founder for the observed result and screenshot. Older test evidence identifies its own scope. No release number bump.

# Current amendment · Delivered foundation
The economy test world now connects the funded delivery fixture to the existing construction scheduler and foundation renderer. Fresh scenario grants allow Alice and Bob to commit South's stock only at the configured test site. Previous economy databases keep their existing permissions and remain usable; the new action requires a fresh fixture or explicitly assigned funding grant. Never reset an existing world to enable the test. Two planks, the site, and completion time are engineering fixtures. This abstracts stock access at the site; carrying goods from a remote depot, worker pathfinding, tools, labor costs and later building stages remain open.
Run npm test (44 passed), node tools/chat-scenario.mjs examples/chat/delivered-foundation.json (15 expectations), or node tools/construction-browser.mjs with the Chromium setup in the README. Browser test follows the actual ledger and world inspector. Focused evidence is in evidence/construction. The enabled inspector button uses the existing foundation placeholder. No additional art requirement. The next suggested mechanical slice is retrieving reserved material from a distinct depot and hauling it to the site with permissions and interruption recovery.
Earlier handoff follows.

# Current amendment · 0.3.0

43 automated tests, 15 world-browser checks and 9 economy-browser checks passed for v0.3.0; see current evidence for executed results. Logistics now has configurable pooled weight/volume limits and operator-only durable pause/resume. See LOGISTICS-PROTOTYPE.md for precise boundaries and migration. Physical vehicles, workforce and terrain hauling are not implemented. Next bounded step: construction contribution using delivered materials.

The following v0.2 handoff is retained as historical context; this amendment supersedes its claim that all weight/volume and interruptions are unimplemented.

# Continuation handoff · 0.2.0 · November 4, 2026

**M1 automated foundation gates passed. Physical-phone acceptance remains outstanding. A bounded M2 economy scenario is now implemented; see M2-PROTOTYPE.md.** No deployment, infrastructure provisioning, sourcebook edit or paid service occurred.

## 0.2.0 amendment

Adds a separate economy scenario with two settlements, real-stock production, funded purchase contracts, owned cargo inventories, delayed atomic settlement and aggregate consumption. Live Sourcebook and Manual revisions still match. M1 request recovery now obtains its snapshot after replay, avoiding re-enabling controls with a stale object revision.

Seven additional two-browser economy checks and an accelerated scenario are recorded separately. Prices, recipes and timings are fixtures, not approved game rules. No deployment or new paid infrastructure.

## Prior 0.1.1 amendment

The live Sourcebook and Operations Manual revision IDs were rechecked and match the prior source trace. The existing code was amended, not rebuilt. Review found an uncertain-command recovery problem: the in-memory pending command had no identity binding and disappeared on reload. Version 0.1.1 persists a tester-bound outbox, prevents overwriting it, preserves it on server failures, and refuses replay under a different tester.

A temporary packaged Chromium runtime overcame the earlier download blocker. Two real headless browser contexts connected to the same authoritative server. The browser test's movement assertion was corrected to allow the client's documented 0.1 m stopping tolerance; the observed position was 128.89998775 m rather than an exact 128.9 m threshold. This was a test precision issue, not a changed movement rule. Portrait inspector/camera overlap found in screenshots was corrected.

## Evidence and M1 status

- 35 rule/integration tests: `evidence/test-results.json` and `.txt`.
- 15 browser checks: `evidence/browser-results.json`.
- Portrait, landscape and unobstructed world screenshots are in `evidence/` and were visually inspected.
- Two authenticated browsers observe shared changes; concurrent stock access has one winner; duplicate replay returns the stored receipt.
- Browser disconnect/reconnect and server restart preserve authoritative state and sessions.
- A committed command whose response is lost survives page reload and is not committed twice.
- Placement previews/cancellation do not mutate the server; explicit confirmation persists quadrant placement.
- Touch movement reaches a nearby location through server-validated continuous steps; unauthorized Visitor rotation is visibly rejected.
- Camera changes and pan-release gestures do not alter gameplay state; no page errors or horizontal viewport overflow occurred.
- Existing four-chunk geometry/material accounting, permission, reservation, crash, rollback and backup tests still pass.

These results establish a bounded automated multiplayer foundation, not the full MMORPG, completed alpha interface, production security, or real-phone acceptance. Browser runtime: Chromium 153.0.8010.0; Playwright 1.62.1. No physical Android device was available.

## Remaining limits and known technical work

- Runtime schema is one small world JSON record inside SQLite, with separate sessions/receipts. It serializes commands correctly but is not an MMO storage layout. Read privacy, interest management, granular persistence, bounded receipt retention, stable delta streams and network/load budgets are future work.
- No production identity, session expiry/rate limiting, multi-host coordination, TLS, public deployment or persistent alpha. All fixture state is visible to testers; no private production inventories should enter it.
- Snapshot polling is provisional. Pending commands now persist in tab session storage with their tester identity; lost responses and reload/retry were tested. Cross-tester replay is refused. Cross-device recovery and session expiration remain future work.
- Movement is continuous and server-limited with wall/slope rejection, but tap-to-route currently stops at obstacles: automatic routing, joystick profiles, stationary-facing UI and full accessibility/tutorial settings are unfinished.
- Camera pan/zoom/quarter-turn controls exist. Gesture twist, complete HUD customization, follower selection, adaptive interior cutaways, full world streaming and edge-of-map presentation remain unfinished.
- World avatars are synthetic fixtures; presence, offline stasis display and founder creation are not a completed lifecycle. No companions/NPC agency implementation is claimed.
- Terrain edits are developer actions; no full dig/haul/tool/durability system. Construction fixture lacks real recipes, worker navigation, stages and capacity rules. Reservation cancellation and expiry are not implemented.
- Asset exporter validates bounded local PNG metadata/provenance, not alpha quality, PNG decoding/CRC, every required variant, seamless joins, animation, art approval or phone readability. Existing concept assets stay excluded.
- Schema v1 bootstrap and future-version rejection exist; no v1→v2 migration/rollback has yet been required or demonstrated. Backup restores existing v1 state.
- Dashboard can run the fixed isolated suite with the local Tester A operator identity. Browser test execution remains CLI-only. Full deployment/recovery administration is unfinished.
- M2 finite production/consumption, funded contracts and shipment accounting now exist in an isolated fixture. Full chains, worker agency, weight/volume, carrier movement, interruptions, procurement policies, pricing and balance remain incomplete.

## Next concrete sequence

1. Review the packaged mobile screenshots and complete physical Android playtesting when an accessible development environment is authorized. No hosting is currently configured; the owner remains phone-first.
2. Resolve the remaining movement routing, joystick, founder-presence and interface limitations as bounded amendments. Do not claim the whole approved UI is implemented.
3. Keep alpha disabled. Any hosted development environment needs explicit deployment authorization and a cost/storage decision before provisioning.
4. Extend M2 only through bounded, source-compatible tests: hauling/capacity and interruptions, construction contributions tied to real supplies, then low-population procurement policies. The current two-settlement fixture establishes transaction correctness, not balanced autonomous civilization.

Preserve authoritative Sourcebook statuses and the existing modular foundation. Re-read current affected sources before new gameplay implementation.
