# Engineering decisions — November 4, 2026

These are implementation decisions under the owner's execution authorization, not amendments to game canon.

## ADR-001 · Modular Node.js monolith

Use ECMAScript modules on Node 24 rather than introduce a transpiler during the first proof. Browser and server share renderer-independent geometry. Runtime contracts include protocol version and explicit validation. No runtime package installation is required. TypeScript remains a sensible future improvement; runtime validation is still required regardless of static types.

SQLite provides atomic persistence via `BEGIN IMMEDIATE`, WAL and full synchronous commits. A single JSON world record is intentionally a **small-world M1 adapter**, not a scalable MMO schema. All requests serialize at that record. Replace it with granular tables/transaction repositories before larger worlds; do not add competing region inventory owners. Persistent command receipts live in separate uniquely keyed rows and are committed in the same transaction as world changes. Receipt retention, cleanup and request-rate limits remain unimplemented.

Reference consulted: https://nodejs.org/api/sqlite.html . The actual API used (`DatabaseSync`) was verified in Node 24.22.1. Future Node releases can change this experimental/built-in API; runtime version is pinned for reproducibility.

## ADR-002 · HTTP reference transport and replaceable Canvas

Use versioned HTTP JSON commands and periodic authoritative snapshots. This prioritizes visible, testable behavior over premature transport optimization. It is multiplayer from the first connection; clients do not persist or author gameplay state. Session credentials in browser session storage are not world saves. Normal reconnect retries an uncertain command using its original request identity including after a reload through a tester-bound session-storage outbox (0.1.1).

Full snapshot polling at 250 ms is a fixture setting, not an approved long-term network rate. Interest management, deltas, WebSocket transport, interpolation and prediction remain alternatives. Canvas placeholder drawing has no external library dependency; PixiJS can replace the rendering adapter. Native scale, art, control sizes, camera ranges and reach values are test assumptions.

## ADR-003 · Exact geometry and materials

World coordinates are meters; heights store integer millimeters. Cells are 4 m and chunk boundaries occur every 32 cells. Each global corner has one identity. Tiles use NW–SE triangulation; rendering and surface height query use that same split. Soil is measured in integer units of one-third litre so triangle integration is exact for integer-mm changes. An interior 100 mm corner edit moves 1.6 m³ (4,800 units). This storage unit is an engineering choice, not a settled in-game dirt item or carrying-capacity formula.

Terrain developer commands require affected-tile permissions, bounds, slope, protected-site checks and real soil transfer. They are **not** the completed autonomous earthwork job system. Foundation work is a small reservation fixture: two units of wood are transferred to project stock after explicit authorization. It does not purport to implement approved tools, durability, hauling or the construction stages.

## ADR-004 · Fail-closed local environment and operator separation

Only development/test modes are enabled; mode is persisted and checked. Isolated fixtures receive synthetic bounded stock once when a fresh database is created. Authentication uses generated per-tester keys and random persistent bearer sessions stored as hashes on the server. This is not internet-ready account security. Roles for game permissions are independent of the local operator permission to run tests.

No alpha, hosting, payments, deployment, GitHub remote or integration with another project exists. GitHub returned zero accessible repositories. The project Drive folder contained design/art/archive material but no implementation workspace in its inspected root; an isolated workspace was created. No claim is made about disconnected or inaccessible repositories/infrastructure.

## ADR-005 · Preserve economy and agency boundaries

Amounts use integer base units; money uses iron, following the newer live Sourcebook. Reservations reduce spendable stock. Shared work and scheduled resolution use the same authoritative records. Regional summaries, factions and reputation are not alternative inventory authorities. No unlimited buyer, replenishment, minting, tax, credit, price or reward formula has been implemented.

Offline work is opt-in per synthetic work order. Full founder autonomy, stasis, NPC consent/goals, employment and account creation are not implemented; fixture avatars are not a completed founder lifecycle. No AI module participates in transactions, work, investigation or punishment.
