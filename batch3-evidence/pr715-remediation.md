# PR #715 remediation handoff

Original reviewed candidate: aa20ac07d01ed31ac443dd83af9e5af6d4b63540.
Scope: build compatibility and coverage evidence only; no card-rule rewrite,
default pack change, merge, or independent acceptance.

## B1 - client build

- Kept the existing ES2020 client target and unused checks. Replaced unsupported
  runtime methods with equivalent ES2020 operations and removed unused imports.
  The two content-loader replaceAll calls were inherited from 9ca0bc9f.
- Verified with the same-worktree packages, locked TypeScript 5.9.3 and client
  Vite 5.4.21: npm run build --workspace @fd/client succeeds.
- A clean checkout should install lockfile deps, then
  node node_modules/typescript/bin/tsc -b packages/contracts packages/content
  before building the client, since the content package exports dist.

## B2 - Sitonai

No rule changes. freeze-draw retains the negated source_reversed predicate in
the compiled pack. The test sitonai-fimbul.test.ts exercises the unreversed and
reversed paths, next-round expiry and validated restore on the exact PR pack.

## F1 - third-batch evidence

Run from a dependency-installed checkout: node batch3-evidence/run-pr715-regression.mjs
This rebuilds the 65-servant candidate only, then runs the regression. It does
not overwrite data/generated. pr715-migrated-tests.json tracks 42 historic test
files and their fixture dependencies. Added seven native-session cases in
pr715-native-gaps.test.ts for Tristan, Iskandar and Vlad. See test names and
assertions, not just the package-opening count.

| Third-batch servant | Main settlement evidence (test prefix / file) |
| --- | --- |
| Arthur Prototype | arthur: reveal lock, resistance, source removal/growth |
| Atalanta | atalanta: copy eligibility and stale choices, ownership, loss penalty |
| Boudica | boudica and riding: immunity, wheel, oath choice/restore and terminal |
| Chiron | chiron: opening-order bonus and loss, combat join, exchange/restore |
| Cu Chulainn | cu: physical source cost growth, terminal payouts and frozen list |
| Enkidu | enkidu: Chains lifetime, ordinary partner and bonus order, stack, movement |
| Gilgamesh | gil: Babylon payment and private restore, attribute defeat, terrain and penalty |
| Iskandar | iskandar and pr715-native-gaps: event replacement/restore, regular pair draw, mount, army |
| Medusa | medusa and riding: real special history, terrain/relocation, restore |
| Mordred | mordred: helm/private steps, resistance and authoritative paid-X refund |
| Nero | nero: paid preparation order, two-stage discard/play and restore |
| Okita | okita: printed skills, delayed draws and Weak Constitution substitution/replay |
| Robin Hood | robin: poison and staged movement/terrain/VP, restore |
| Artoria | saber: resistance, hidden cost, paid bloom and R11 victory receipt |
| Shuten | shuten: remote placement and return, deck amount and delirium |
| Sitonai | sitonai: regular pair/join, opposite resource branches and expiry/restore |
| Tristan | tristan and pr715-native-gaps: pack/restore, matched vs fallback and actual discard binding |
| Vlad | vlad and pr715-native-gaps: victory deployment, movement and first payable attack |

The table maps evidence for all 18; it is not a claim that every printed
edge or source has been independently accepted. Some migrated suites use
narrow authoring fixtures; their proof is scoped to the asserted behavior.
Review any remaining edges separately (e.g. optional Vlad second play with
terrain, or Iskandar event shortage semantics; existing shortage test proves
atomic rejection, not a new rules adjudication). The 20 earlier servants remain
on the original #715 baseline; audit those against their original evidence,
not a file-prefix count. Do not bundle proposed field refactors (N1) into this
remediation. The separate Robin/Cu reuse commit 6bf7587c is not included.

## Verified run

- Client production build: TypeScript and Vite 5.4.21 passed (bundle-size warning only).
- Third-batch review runner: 51 files / 218 tests passed on the 65-servant pack,
  including seven new native gap tests. Pack compiler: 7 masters / 65 servants /
  20 events / 0 blockers.
- Additional selected earlier-roster and Tristan regression: 9 files / 33 tests
  passed (Batch 2 roster, Carmilla, Melusine, Hijikata, Skadi, Sasaki, Tezcat,
  Morgan, and Tristan pending-power suite).
- Root TYPE command passed; unchanged default pack validates with 7 masters /
  47 servants / 20 events / 0 blockers.
- Developer verification only. Keep the existing REJECT until the independent
  reviewer reruns the proposed candidate and issues a new verdict.
