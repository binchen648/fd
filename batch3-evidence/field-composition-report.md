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

## Rejected substitutions from the audit

- Cu first NP cumulative cost: store_card_value is readable only when the
  instance is active on board, and the state is cleared/reset on close or a
  new play. Existing card.manaCost aura checks scope and source liveness.
  The required amount remains attached to the same physical copy for the
  entire game, including when the next payment is quoted in hand/skill.
  Preserve its current ledger and play provenance until an equivalent
  persistent, copy-specific writer and reader pair is available. This is
  a separate card from the terminal VP step.
- Edison Galvanic Battery: existing count_cards can count public board
  cards, but the audit's proposed composition did not establish a selector
  that joins live same-battlefield opposing attacks to current mana cost
  (not printed cost or mana actually paid). Do not use a count including
  covered, inactive, out-of-field, zero-current-cost cards or the source's
  own cards. Mana and total-power steps are individually reusable after
  the correct set is read.
- Edison Mass Production: schedule_at_phase is not a per-deployment trigger.
  Cannot replace actual opponent workshop entry + recipient provenance or
  the immediate close after mana drops below two with one scheduled effect.
  Keep the current route until those inputs and lifecycle are available to
  safe reusable fields.

Implementation verification is not independent sign-off. Review this
branch relative to ddef3a89, separate from the build/coverage repair diff.

Verification: 53 files / 225 tests passed; the isolated pack is 65 servants,
7 masters and 20 events, zero blockers. Default pack validate-only is 47/7/20
with zero blockers. Scoped TypeScript and client same-source typecheck pass.
