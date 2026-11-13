# Source verification and compatibility

Live Operations Manual v2.3, Sourcebook, Pixel Art Atlas and native Pixel Asset Catalog were retrieved November 4, 2026. Exact returned document revision IDs appear in `source-revisions.json`. The historical attachment was not used as the working authority. No authoritative document was edited or backed up.

The Sourcebook master retrieval index was read first. Review covered PV-ENG-01; PV-INFRA-01–02; PV-ARCH-01–03; PV-SIM-04–27 and dependencies; PV-TERR-2026; PV-SPR-2026-10-31-02; PV-SB-31–33; Chapters 04–09, 13 and 15; the November 4 economy, commercial reputation/investigation, merchant institutions and urban-participation records. Scope-relevant rules informed code; future systems were not substituted with invented mechanics.

| Governing record | Implementation / boundary |
|---|---|
| PV-ENG-01, PV-INFRA-01 | Authoritative persistent server; versioned commands; two HTTP clients tested. Two browser clients verified in Chromium. |
| PV-INFRA-02 | Isolated test DBs, separate development DB, environment guard; alpha creation disabled. |
| PV-TERR-2026, geometry record | Global shared corners, 4 m cells, 32-cell chunks, triangle surface query and renderer; explicit four-chunk test. |
| PV-SB-31–33, Chapter 10 | Separate renderer/network/control shell, select-before-action, cancelable placement, camera rotation, pan/zoom and explicit movement confirmation; bounded browser checks pass; full UI requirements remain incomplete. |
| Chapters 05–08 | Scoped ownership grants, finite owned stock, reservations, transaction history and one durable work fixture; complete work/hauling/governance not claimed. |
| PV-ARCH-01–03, PV-SIM-26 | Same work/inventory records in observed/unobserved tests; bounded scheduler, no generative AI. No full regional simulation. |
| PV-ECON-01–02, MVP, SIM-ECON | 0.2.0 implements an isolated proposed two-settlement production/consumption, funded-contract and delayed-cargo prototype. Prices, recipes and timings are test values; physical hauling and full economy remain unimplemented. |
| PV-REP-ECON-01, PV-JUST-01 | No automated guilt/punishment or reputation inference. Gameplay authority and development operations separated. |
| Atlas / Catalog | Concepts are not production sprites; runtime validator rejects concept-only entries. Client art is synthetic placeholder drawing. |

## Amendments and legacy language found

1. **Currency:** The live November 4 record explicitly adds iron below copper: 100 iron = 1 copper = 1/100 silver. The handoff's copper/silver/gold ratios remain correct but omit iron. Code uses all four denominations.
2. The Atlas retains obsolete “Project Prospectus”/JSON working-file language and a sentence describing 2:1 as only conceptual. Current Sourcebook and owner instructions govern: the live Sourcebook is authoritative, native Atlas/Catalog are working references, and 2:1 is accepted. No Atlas edit was made.
3. Historical Sourcebook passages retain “no implementation authorized,” single-player-first alternatives, old calendar uncertainty and former blanket aging deferral. These are not current engineering prohibitions or active design defaults. The owner's present authorization governs execution; newer explicit records govern game requirements. M1 does not implement aging or reinterpret it.
4. Older summary passages conflict with newer lineage/history records. No roster/lore/progression content was generated from those older summaries. Test avatars and named fixture resources are engineering scaffolding only.
5. Stages 1–6 are architecture approvals; Stage 7 and detailed economic MVP remain proposals. Code generation and passing tests do not change their canon status.

No conflict requiring gameplay redesign was found within the implemented M1 subset. Unresolved numbers remain in `config/fixture.json`, rather than silently becoming game-design decisions.
