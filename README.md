# Pocket Ventures engine · 0.3.0

The additive [Godot terrain and Blender feasibility candidate](godot/README.md)
has its own client, isolated fixture and verification commands. The JavaScript
prototype below remains the comparison baseline; no migration or deployment is
implied by the candidate.

A local multiplayer-first engineering foundation. **M1 automated foundation checks pass, including two browser sessions. Physical-phone validation remains unperformed.** No public deployment, paid service or authoritative document was changed. This is not a finished game.

## Terrain survey

In the foundation development world choose Inspect crate → World inspector → Open terrain editor. Preview and confirm area earthworks with real shared soil accounting. See docs/HANDOFF.md for limits.

## Founder field trial

Run npm run start:founder and open http://127.0.0.1:8082. See docs/HANDOFF.md for the creation, cart and construction sequence.

## Run the development world

Requires **Node.js 24.x**, tested with **24.22.1**. There are no third-party runtime dependencies and no AI service dependency.

```sh
cd pocket-ventures-engine
npm start
```

Open **http://127.0.0.1:8080** in two separate browser profiles. Choose Tester A in one and Tester B in the other. Use their generated keys from `data/access-keys.json`. The server creates this local file on first start; never publish it. The same tester can reconnect without receiving new inventory. This is synthetic test identity, not production account registration or the full founder-creation flow.

Select the crate or press **Inspect crate**. Rotate it and watch the other client. Both may attempt to take its single wood unit; only one succeeds. The inspector also exposes bounded developer terrain actions and a reservation-backed foundation fixture. Test resources, construction cost, reach and timing are explicitly provisional.

Stop with Ctrl+C. Start again: committed world state and sessions persist in `data/development.sqlite`. The server binds to loopback deliberately. **This package does not provide a hosted URL, remote shared server, or phone-accessible deployment.** Public hosting and LAN exposure remain separately controlled work.


## M2 economy scenario

A separate two-settlement prototype now supports inventory-backed production, funded contracts, actual cargo inventories, delayed delivery/payment and aggregate consumption. Recipes, prices and rates remain configurable test proposals.

```sh
npm run start:economy
```

Open **http://127.0.0.1:8081**, use `data/economy/access-keys.json`, then choose **Settlements**. This creates a separate fresh scenario and does not add resources to your M1 world. See `docs/M2-PROTOTYPE.md` for details and limitations. Run `npm run test:economy-sim` or `npm run test:economy-browser` for independent verification.

See `docs/LOGISTICS-PROTOTYPE.md` for the v0.3 capacity and interruption amendment, upgrade behavior and remaining limits. Tester A can pause/resume shipments from the settlement page; paused cargo retains its goods, funds and transport allocation.

## Independent tools

```sh
npm test                          # isolated rule, HTTP, crash and backup tests
npm run diagnostics               # write readable + JSON test evidence
node tools/simulation.mjs          # bounded unloaded-work scenario
npm run build                     # tests, checksums, source ZIP
node tools/backup.mjs data/development.sqlite NEW-backup.sqlite
node tools/assets.mjs INPUT-manifest.json OUTPUT-manifest.json
```

The in-browser **Diagnostics** dashboard displays server and test reports. Tester A has a separate development-operator right to run the fixed isolated test suite; Tester B and Visitor do not. It cannot accept shell commands or choose a database path. The server operation was exercised over HTTP; full dashboard usability remains a separate acceptance task.

Build packaging requires Python 3 in addition to Node. Tests use temporary directories and do not write the development world. Alpha/production mode is explicitly disabled. The development database is marked with its environment and cannot be opened as a test database or vice versa.

## Browser validation

The packaged browser run passed with Playwright 1.62.1 and Chromium 153.0.8010.0. It exercised two independent mobile-sized contexts, concurrent stock requests, shared rotation, disconnect/restart, lost-response recovery across a page reload, placement preview/cancel/confirm, touch movement, unauthorized interaction and gesture safety. Screenshots were inspected; this is not physical Android or iOS testing.

The normal Playwright CDN installation initially failed. A temporary `@sparticuz/chromium@153.0.0` package supplied a working browser binary, with its Brotli payload extracted locally. This is a test-environment dependency, not part of the shipped server/client.

On a machine with working Playwright downloads:

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
npm run test:browser
```

For an existing compatible Chromium binary:

```sh
PV_CHROMIUM_PATH=/absolute/path/to/chromium npm run test:browser
```

The script starts its own isolated server. Evidence is written to `evidence/browser-results.json` and mobile screenshots. No public deployment is performed.

## Modules

- `server/store.mjs`: SQLite WAL, schema v1 bootstrap migration, transactional state, persistent hashed sessions and idempotency receipts.
- `server/commands.mjs`: versioned commands, permissions, stock transfers, movement, object placement and terrain accounting.
- `server/authority.mjs`: scoped grants, available stock, reservations and transfers.
- `server/simulation.mjs`: bounded work scheduling and approved calendar conversion.
- `shared/geometry.mjs`: canonical meters, shared corner heights, triangle surfaces, collision, quadrants and projection.
- `shared/currency.mjs`: exact iron/copper/silver/gold denomination conversions.
- `client/`: replaceable Canvas renderer, camera/input shell, networking, settings and diagnostics UI.
- `config/fixture.json`: explicitly synthetic tuning values; not approved gameplay formulas.
- `tools/`: independent test reporting, simulation, asset validation, backup and packaging.
- `tests/`: mechanical evidence; see `evidence/test-results.json` for the actual run.

Read `docs/HANDOFF.md` before continuing development. Do not treat implementation fixtures as new game canon.

## Render test deployment

The four-triangle candidate can run as a Node 24 web service: build `npm ci`, start `npm start`.
Render's `RENDER_EXTERNAL_URL` enables external binding and an exact HTTPS origin check.
Set `PV_ACCESS_KEYS_JSON` as a secret environment variable containing `alice`, `bob`, and
`visitor` access keys (each at least 16 characters). Keys must never be committed.
`/healthz` is a public readiness endpoint; world state still requires authentication.
Optional overrides: `PV_HOST`, `PV_PUBLIC_ORIGIN`, `PV_DB`, and `PORT`.
The free service uses ephemeral SQLite storage: progress can reset on restart or deploy.
This is a protected technical preview, not a persistent production world.
