# M2 bounded economy prototype · 0.2.0

This is an engineering implementation of the **proposed** PV-ECON-MVP-01 path. It is not newly approved gameplay canon, a complete economy, or a public deployment. Current Sourcebook and Manual revisions were checked and match `source-revisions.json`.

## Compatibility review

The prototype preserves PV-ECON-01 finite stock and funded demand, Chapter 06 funded contracts and atomic delivery/payment, PV-SIM-26 inventory-backed shipment responsibilities, PV-SIM-ECON-01 unloaded continuity, and PV-ECON-CULT-01 integer iron currency. No minting, taxes, credit, monetary sinks or price-discovery formulas are introduced. NPC agency, governance, crime, investigations and AI authority are not implemented or redefined.

Two synthetic settlements, Test North and Test South, have separate authoritative inventory records. The ledger is a fresh read-only projection of those inventories, global reservations and incoming shipment records. It cannot independently own or refill money/stock. Both testers have explicit synthetic grants for this scenario; Visitor does not.

## What operates

- One pending production batch per settlement workshop reserves two wood and later converts it into two planks. The stored recipe is a test-only 1:1 material-unit conversion. Production completion rechecks the authorizing actor's grant; revocation blocks the job and releases its reservation.
- A purchase contract reserves its entire iron payment when posted. Unfunded or excessive requests fail atomically. Unaccepted offers expire; accepted in-transit contracts retain their agreed payment and delivery terms.
- Dispatch removes actual supplier stock into a unique cargo inventory. The shipment records owner, origin, destination, contract, departure, due time and state. Goods are unavailable at the destination before arrival.
- Trusted server scheduling moves cargo and payment together in one SQLite transaction. Request receipts, contract status and shipment identity prevent repeat delivery and payment, including after restart.
- Aggregate settlement consumption uses only available goods. Missing stock creates persistent unmet-cycle history and a present shortage indicator. No hidden replenishment exists.
- Events process by due time, then a deterministic tie order: production, delivery, offer expiry, consumption. Each advance processes at most 100 economy events. Repeated processing does not duplicate outcomes; bounded catch-up converges to incremental processing. Commands refuse to proceed through an unresolved catch-up backlog.

## Test assumptions, not permanent game rules

All values are in `config/economy-fixture.json`: two-second production, three-second delivery, ten-second consumption cycles, sixty-second offer expiry, fixed 100-iron test price and maximum ten-unit contracts. Initial treasury/stock seed only once in a fresh explicit economy scenario. These rapid real-time timings are harness values, not changes to the approved world calendar.

Wood/plank units are accounting fixtures, not defined item weights or approved recipes. Real cargo weight/volume, route distance, carriers, loading labor, inventory capacity and physical caravan presentation remain unimplemented. A departure/due-time route is only a logistics transaction proof. Do not claim the full physical-shipment design is complete.

## Run independently

```sh
npm run start:economy
```

Open `http://127.0.0.1:8081`. Keys are in `data/economy/access-keys.json`. Choose two tester identities in separate browsers, then select **Settlements**. Start a production batch, post a funded purchase from the other settlement, select that contract and dispatch owned goods.

The database is `data/economy/world.sqlite`, separate from M1's `data/development.sqlite`. Scenario mismatch fails closed. Existing M1 records are not seeded, overwritten or migrated into an economy fixture. The optional economy subrecord has its own schema version; no existing DB table migration is required. Older builds should not operate the new economy scenario.

```sh
npm test
npm run test:economy-sim
npm run test:economy-browser
```

The browser runner accepts `PV_CHROMIUM_PATH` just like the M1 runner. It starts an isolated temporary server and cleans up afterward. Evidence resides in `evidence/economy-browser-results.json`, `economy-simulation.json`, and `economy-mobile.png`.

## Verified versus outstanding

Executed coverage includes funded-budget races, workshop input reservations, duplicate delivery prevention, cargo/payment rollback, offer expiry, accepted terms surviving expiry, permission revocation, restart receipts, resource/currency conservation, no-player shortage progression, bounded catch-up consistency and read-only ledger behavior. Two browser sessions exercise the production/contract/shipment flow and concurrent purchases/dispatches.

The scenario conserves 20,700 total iron units while production and delivery occur; sixty seconds without further supply leaves real shortages. This demonstrates finite flows, not economic balance, population scaling or long-term viability.

Still outstanding: full crafting chains, construction progression, hauling/capacity, autonomous workforce and consent, recurring policy-driven procurement, contract cancellation, interruptions/losses, multiple commodities, larger-market behavior, performance budgets, physical-phone tests and hosting. Production and contract records are retained indefinitely in this tiny prototype; bounded retention is needed before long-running alpha.
