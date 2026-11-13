# Four-triangle authoritative terrain integration — candidate (2026-11-07)

Source: Pocket_Ventures_Reference_Grade.zip / rendering-only candidate, preserved original Drive master.

## Changes
- `shared/geometry.mjs`: `triangles` now emits the four center-fan faces; `renderTriangles` is a compatibility alias; `surface` uses the same four planar sectors; `triangleSlope` calculates planar gradient; `canMove` checks the fan face gradients.
- `server/earthworks.mjs`: edits validate slopes against the actual four faces; soil accounting remains exact (12 units per changed corner per adjacent cell per mm), including borders; characters' Z values are recalculated through the unified `surface`.
- Rendering, terrain editor, foundation placement, object placement, and click picking now use the same shared geometry API.
- Updated old two-triangle expectations and added height/face, soil boundary, and slope tests.

## Test evidence
`npm test`: 58 passed, 0 failed (executed with available Node runtime, not the declared Node 24).

## Not yet verified
Browser/mobile visual acceptance, runtime server/client integration, performance, gameplay feel, persistence migration against production save data, and deployed build. No deployment or existing Google Drive file replacement. Retain prior candidate for comparison.

## Important scope detail
Four-triangle center-fan is now the authoritative surface for this candidate, not yet an approved permanent Sourcebook rule. Saved terrain still uses integer-mm shared corners; derived centers are not serialized. Existing soil-volume accounting values are preserved by the equivalent fan integral.
