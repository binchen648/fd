# PR #715 field composition follow-up

Standalone branch above the remediation candidate ddef3a89, not PR/main.
The earlier Robin and Cu terminal work was cherry-picked as 7c23f43a; the
new replacements below add no effect names. Preserve original printed rules,
default pack, and other worktrees. Legacy node readers are retained to keep
older authoring and saved content compatible.

| Clause | Composition | Proof/limit |
| --- | --- | --- |
| Robin Poison Bow | automatic all engaged opponents; named status read; apply_defeat_status then apply_player_status | Uses the already documented status field names with new runtime support, not JSON-only against the original baseline; cover protection, duration, bad snapshot recipient and native restore. |
| Cu terminal VP | frozen terminal opponent set/count and winner read; adjust_victory_points | Reuses the VP operation; the frozen set and winner reads were added in the earlier refactor. Current position is not a replacement. Native seven-seat and post-battle move covered. |
| Shuten Banquet round cleanup | round_end + exists_target for the same field card placed this round + move_card(source_card to skill) | No new schema/type. Keeps the original runtime phase guard; early round_end does not move it; normal cleanup clears active/position, returns hidden ownership, retires the local cost aura. Other two banquet effects unchanged. |
| Ryouma Dragon Wrath | draw_cards + owner-only own hand target + store_card_value + move_card + count_cards delta + create_modifier | No new schema/type. In one decision discard any own hand cards; difference in hand Strength count across the actual discard gives the bonus. No other draw or hand move occurs in that discard segment. Neutral cards still discard; cannot choose on behalf of another player; draw/cost, restore, zero selection and expiry covered. The standalone candidate manifest points at the new archive; the default source stays unchanged. |

## Completed continuation

- Cu cumulative cost now uses create_modifier, rule card.manaCost, add, source_card, game lifetime, and the existing physical play-count ledger. No transient store. Only native own face-up on-play executes it after the cost quote was taken. The previous special ledger remains supported for old packs. Restores, independent copies, and second-play payment are verified.
- Edison Galvanic Battery counts active, face-up, public attacks in attack_area under opposing same-battlefield controllers. The new reusable current-cost predicate reads the standard cardManaCost path; this is not printed or previously paid cost. Store the count, adjust_mana, then apply the existing total-power modifier. Mana prevention does not prevent the separate power gain.
- Edison Mass Production uses the original authenticated deployment event and native immediate close hook, plus a deployment-event recipient selector. The card data expresses the three settlement steps as adjust_mana / adjust_victory_points / adjust_mana. A fake event or a deployment outside the workshop does not grant the effects.
- See field-composition-matrix.md for all 45 original named entries and the extra Cu cost clause. It separates verified replacements from existing public contracts and remaining event/identity/lifecycle boundaries. It does not call unaudited alternatives impossible.

Implementation verification is not independent sign-off. Review this
branch relative to ddef3a89, separate from the build/coverage repair diff.

Initial verified slice: 53 files / 225 tests passed; the isolated pack is 65 servants,
7 masters and 20 events, zero blockers. Default pack validate-only is 47/7/20
with zero blockers. Scoped TypeScript and client same-source typecheck pass.

Final candidate check: 54 files / 229 tests passed, including 4 Edison native
session cases. The isolated pack compiles at 65/7/20 with zero blockers.
Unchanged default pack validates at 47/7/20 with zero blockers. Scoped TS
and client TS against this worktree passed. No push or merge.
