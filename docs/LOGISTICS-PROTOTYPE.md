# Logistics amendment · 0.3.0

Live Sourcebook and Operations Manual re-read on 4 November 2026; revisions match source-revisions.json. Governing records: PV-SIM-26 inventory-backed logistics, chronology, interruptions and authoritative ownership; PV-ECON-02 meaningful cargo weight/volume; PV-LOGISTICS-01 storage/hauling with capacities OPEN; PV-ECON-MVP-01 proposed finite settlement integration. No authoritative documents were edited and no new game rules approved.

## Implemented boundary

server/logistics.mjs computes shipment weight/volume from server item data and limits simultaneous transport by origin. This is a synthetic transport pool, NOT a physical cart, workforce, inventory-wide capacity system or production logistics policy. Integer grams and millilitres avoid fractional accounting. Paused and moving shipments both occupy the pool; delivered shipments release it. No goods or currency are created by capacity accounting.

config/logistics-fixture.json contains deliberately provisional plank dimensions (4 kg / 20 L) and each origin's aggregate pool (12 kg / 60 L). These are mechanical test values, not approved object dimensions or canonical balance. Pool limits are persisted; shipment load is captured at dispatch. Changing config affects new pools/new loads, not existing committed cargo. Clients cannot override calculated load or capacity. No carriers are spawned, moved or returned. Physical travel and carrier return trips remain future work.

Tester A's separate development-operator role can pause/resume through the settlement page. Tester B and Visitor cannot. These controls represent deliberate harness interruptions, not in-world governance, sanctions, NPC orders or an AI Director. A pause requires current shipment version and a nonempty reason. It preserves cargo inventory, owner, contract, committed payment and capacity. Resume schedules only remaining travel time; it does not deliver immediately or restart a full journey. Duplicate request receipts and version checks prevent replay/concurrent timing changes. Due events resolve before new commands, so a completed delivery cannot be paused retroactively. Multiple interruptions retain their individual reasons and timestamps.

The ledger displays delayed cargo separately from moving incoming cargo, and used/total transport weight/volume. Paused contracts do not expire or pay out. An operator must resume them; automated recovery, cargo loss, salvage, refunds and contract cancellation remain unimplemented.

## Upgrade and recovery

The existing SQLite table schema remains v1. Economy subrecords upgrade transactionally from v1 to v2 at startup, with a world revision/history entry. Existing inventories, contracts, payment reservations, sessions and dedupe receipts are preserved. Existing shipments receive measured load and interruption versions. Legacy cargo above the new capacity is grandfathered: it can finish, but no additional load may exceed capacity while it occupies the pool. Fresh M1 worlds are unaffected. Unsupported economy versions fail closed.

Back up an existing database using tools/backup.mjs before upgrading. Do not open economy v2 using older builds. Restoring the pre-upgrade backup with the older package is the rollback procedure; an in-place downgrade is not implemented. Interrupted shipments and remaining time persist through restart.

## Verification

Automated coverage: independent weight/volume limits; forged client load ignored; shared capacity race over HTTP; paused capacity retained; duplicate and stale controls; unauthorized control; restart beyond original contract expiry; resume timing; payment/resource conservation; capacity release; legacy overcapacity migration; incremental/unloaded consistency. Browser coverage exercises actual operator pause/resume controls across restart and verifies they are hidden from Tester B. Evidence is packaged under evidence/.

Run npm test, npm run test:economy-browser, and npm run test:economy-sim. Start the isolated world with npm run start:economy, then open http://127.0.0.1:8081 and choose Settlements. No external services or AI are needed. Browser tests require Playwright and Chromium as described in README.

Next bounded step: tie a construction contribution to delivered materials, preserving reservation and exactly-once completion. Full terrain hauling, physical carriers, routefinding, workforce consent, losses and autonomous procurement remain separate incomplete systems.
