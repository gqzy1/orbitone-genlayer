# Orbitone

[Play the instrument](https://gqzy1.github.io/orbitone-genlayer/) · [Open a borderline score](https://gqzy1.github.io/orbitone-genlayer/?owner=0x21b3025E1c71EE8481471AE597438d1e1940083a&id=Drift03) · [Studionet contract](https://explorer-studio.genlayer.com/address/0x24d7d63d6600D9C33B93D0412dA6f596381B2Ba4)

When a planetarium calls two orbits a 3:2 duet, how far can they drift before that description becomes misleading? Orbitone gives educators and sound artists a playable catalog and a way to publish exactly which periods, tolerance and uncertainty bounds support a listening example.

![The orbital instrument](instrument.jpg)

## Play by ear

Select the system name to move among TRAPPIST-1, Kepler-11, Kepler-80 and TOI-178. The local [catalog](catalog.json) covers 25 planets. Tap two worlds or use the INNER and OUTER selectors. Drag across the tracks to strum them and sideways to rotate the display. The star and the play disc both start or pause the duet.

The inner voice strikes every 1.4 seconds at normal speed. The outer interval scales by the outer-to-inner orbital period ratio. Pitch follows inverse period with octave adjustments at the edges of the audible instrument range. **CATALOG** switches to **IDEAL**, substituting the suggested fraction or the recorded target. The suggestion searches numerators up to 32 and denominators up to 8. The schematic completes one visual revolution per eight beats of each voice. Positions, radii and initial phases are illustrative. Reduced motion suppresses orbital movement.

## Publish a check

1. Turn to **Check ratio**. Enter a reduced fraction greater than one with numerator at most 32. Set the relative tolerance between 0.01% and 5%. Use a fresh, public alphanumeric ID of 1–32 characters.
2. Link an injected EIP-1193 wallet or create a temporary signer. Stable Studionet uses chain 61999 and https://studio.genlayer.com/api. Gas price must be zero. Consensus deposits require test GEN. A new temporary signer requests one free test GEN when empty. Its key lives in memory only. Record the address and ID before leaving.
3. **Lock ratio** freezes the claim under the sender and ID. The score enters LOCKED. Anyone can then choose **Resolve with NASA**. The second transaction reads the catalog. A successful resolution is permanent. Locking shows which conditions preceded this lookup, without proving the composer had never seen the public data.
4. **Record vault** reopens saved transactions and public scores. A pending transaction can be checked again without submitting a duplicate. The app checks finality, execution, majority agreement, sender and contract, then reads latest-final state. Share a score URL or export JSON. Loading a resolved pair uses its recorded periods and target, even if the catalog changes. Reset via the lower-left source control.

## What the validators agree on

The [contract](contract.py) constructs a fixed-host [NASA Exoplanet Archive TAP query](https://exoplanetarchive.ipac.caltech.edu/docs/TAP/usingTAP.html). It reads PSCompPars fields pl_name, pl_orbper, pl_orbpererr1 and pl_orbpererr2. See the [column definitions](https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html). Each validator independently fetches the table and reconstructs the two named rows. Agreement covers both ordered triples of low, center and high period in units of 10⁻¹¹ day. Object formatting, row order and unrelated planets cannot decide the vote.

For positive, ordered intervals I and O, the period-ratio envelope is [O.low / I.high, O.high / I.low]. The target band is p/q multiplied by 1 ± bps/10,000. Integer cross-products avoid rounding. Full containment gives INSIDE, strict disjointness gives OUTSIDE, and partial overlap or ambiguous period order gives UNCERTAIN.

| Score | Target and tolerance | Observation |
|---|---|---|
| [Lyra01](state-pass.json) | TRAPPIST-1 d/e · 3:2 ±1.00% | INSIDE |
| [Lyra02](state-miss.json) | Same pair · 3:2 ±0.20% | OUTSIDE |
| [Drift03](state-drift.json) | Kepler-11 d/e · 7:5 ±0.76% | UNCERTAIN |

Drift03 is especially useful for teaching. Its center is about 0.7598% away from the target, yet its upper bound crosses the tolerance limit. [Inspect the browser view](browser.png).

## Reproduction

Use Node 24, npm and Python 3.12. Run `npm ci` and `npm run dev`. The production command `npm run build` targets /orbitone-genlayer/. The gh-pages branch serves the resulting static files.

- `python3 test.py` runs offline using a NASA [fixture](TRAPPIST-1.json), scripted validator reads, permission and lifecycle checks, exact boundary cases and 5,000 independent rational comparisons.
- `node verify.mjs` uses genlayer-js 2.2.1 to check the deployed bytes, seven live receipts, their call bindings and three finalized states. [Network manifest](network.json) covers deployment and the two Lyra records. [Browser transactions](browser.json) cover both Drift03 writes with an in-memory account. The receipt files contain SDK responses. Majority agreement does not imply unanimous participation.
- [Example calls](example.json) use SELF as a placeholder for the original composer's wallet. The live hashes and expanded arguments are in the network manifest.

## Interpretation and limits

A near-integer period ratio alone cannot establish dynamical resonance. The interval is a conservative calculation over the reported errors, without a joint confidence model. Results reference one shared external catalog. Validators agree on the values observed, not the accuracy of the underlying research. Data revisions, unavailable rows, incomplete error fields or unsupported numeric precision may block resolution. An unresolved score stays locked and may be retried. Direct callers must choose existing planet letters in correct order. The contract restricts host and letter syntax but does not check membership at lock time. A malformed pair can remain unusable.

The interface labels its bundled examples as saved snapshots when RPC access fails. Listening alone does not submit a transaction. Browser signing was exercised with the temporary account. Individual extension behavior may vary. The generated sky artwork and procedural worlds are artistic interpretations. Font licenses are included in public.
