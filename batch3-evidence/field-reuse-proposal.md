# FD-B-FIELD-REUSE-02 | B to A proposal

Base: aa20ac07d01ed31ac443dd83af9e5af6d4b63540 (draft PR #715, immutable).
Candidate branch: codex/fd-roster-field-reuse-20261206.
User priority: Sentinel_1ee4a60b092881918ae6f0b975dfab85.
Normative scope: AGENTS, READ-FIRST section 2, AB Collaboration sections 1-4,
ability-fields (2026-11-06 Robin extension, defeat status, target and trigger
contracts), and source-bound card archives below. Original images and
source-bound print records are already pinned by the draft; no card text changes.
Status: user authorized isolated A/B implementation in reply Sentinel_1519cf8cd9208191851a75f757862444; file reservation recorded separately. Not independently reviewed or admitted.

## Reservation record

B-only proposal/evidence: batch3-evidence/field-reuse-proposal.md, batch3-evidence/field-reuse-baseline.mts.
Owner B, task FD-B-FIELD-REUSE-02, base and isolated branch above.
Requested (not reserved): A's packages/rules/src/ability/{loader,interpreter,status,play-alone-defeat-residual}.ts and packages/rules/src/match-session.ts.
Confirm effective concurrency/scope before editing any shared Runtime path.
No main, remote draft, original pack, fourth-batch worktree, or printed-rule edits.

## Priority 1: Robin Hood

Card servant.robin.skill.sc-robin-3; ability sc-robin-3.poison.
Print: during battle, defeat opponents you are engaged with who were already poisoned,
then poison all opponents you are engaged with through the end of next round.
Existing target semantics: automatic all, no player selection. Proposed two player
sets: engaged opponents filtered by has_player_status(poisoned), and all engaged
opponents unfiltered. Existing apply_defeat_status consumes the first set;
documented apply_player_status consumes the second. Keep hidden-name mana waiver
and true-name reveal unchanged. Do not use ordinary status "next_round", which
starts next round and is not immediate. The shared ActiveStatus currently keys on
source controller and location, not recipient; the write and read sides need to
identify the recipient and retain source provenance. Pass normal prevention and
defeat immunity; persist through close/move/restore, expire after next round.
Plan for existing live legacy poison snapshots or explicitly flag migration scope;
do not quietly reset live poison on restore. Do not grant bonus points, damage, or
other automatic effects from the marker itself.

Cases: unpoisoned opponent is poisoned but not defeated during first activation;
already poisoned opponent is defeated before refresh; one protected target and
one immune-to-defeat target distinguish the effects; neutral/outside/retreated
players not affected; same source poisoning two recipients does not overwrite;
source closed, target moved, save/restore, still active next round and expired
thereafter. Other combat/location statuses remain unchanged. Hidden payment unchanged.

## Priority 2: Cu Chulainn

Card servant.cu.skill.sc-cu-3; ability sc-cu-3.gouging-soaring-spear.
Print: at battle-phase end gain 1 VP for each opponent fought; on victory each
of those opponents loses that same quantity. Keep normal VP prevention/clamping.
Existing settlement operations: adjust_victory_points twice (once positive
self, once negative per resolved opponent). Existing terminal helper compares
against the controller's current location, and selector
battle_participants_at_current_battlefield reads live positions. Do not broaden
either existing consumer silently. Read the canonical pending phase-terminal's
unique frozen outcome containing the controller, then expose its opponents,
count and victory to normal selection and branching. Keep the existing stable
event, round/provenance checks and duplicate-event handling. Avoid a new
card-specific effect; prefer a minimal shared reader if approved.

Cases: frozen battle against two gives +2; if victorious both opponents lose
2 subject to prevention and floor; losing controller does not subtract; a
post-battle move does not change either side; a player joining the old location
but absent from the frozen participants receives no loss; solo/no/ambiguous
outcome or wrong-round/fabricated terminal does not pay; ties follow battle
winner list; restore cannot pay twice. Existing crowded-terminal reader must
keep its existing behavior until its own callers are verified.

## Baseline probe (pre-change evidence, not the post-change gate)

Run only against the original aa20ac07 source and candidate archive:
node D:/fd/node_modules/tsx/dist/cli.mjs batch3-evidence/field-reuse-baseline.mts
It proves concrete gaps, not acceptance of the proposed route.

## Implementation verification

- Both candidate archives now compose existing resource/defeat operations, not their old
  special settlement nodes. Old nodes remain readable for untouched earlier packs.
- The candidate bundle can be rebuilt with
  node node_modules/tsx/dist/cli.mjs scripts/compile-playtest-content-pack.ts --pack batch3-evidence/preflight/medusa-with-seventeen-pilot.json --output batch3-evidence/preflight/out-medusa-with-seventeen-pilot
- Candidate regression: batch3-evidence/field-reuse-regression.test.ts (in-memory compile for standalone use).
- Third batch suite:
  node node_modules/vitest/vitest.mjs run --configLoader runner --no-cache --config batch3-evidence/vitest.batch3.config.mts
- Scoped sources and regression TypeScript:
  node node_modules/typescript/bin/tsc -p batch3-evidence/field-reuse-tsconfig.json --pretty false

## Candidate result

- Third-batch suite: 9 files, 33 tests passed, including five new directed tests,
  native seven-seat action/battle/restore for both changed cards, and rejection of
  a missing status recipient in a snapshot.
- Isolated 65-servant pack: 7 masters / 65 servants / 20 events / 0 blockers.
- Default pack validate-only: 7 masters / 47 servants / 20 events / 0 blockers.
- Scoped TypeScript and git diff --check passed. Do not infer formal admission
  or release from these checks; the default pack, remote PR #715 and main are unchanged.
