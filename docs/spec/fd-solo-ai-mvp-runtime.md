# FD solo AI runtime MVP

The local solo mode in the peripheral lobby uses the same MatchRoom instance for the draft and V3. It fills vacant seats with AI and does not require a WebSocket server. The real human retains their own projection only. Network rooms retain synchronous stepping; AI added manually or through bulk fill starts on the heuristic policy at Standard difficulty.

- `@fd/rules/ai`: synchronous deterministic policy and the optional `StrategicIntentProvider` contract. No network dependencies or LLM credentials. Strategy input is a cloned player projection and bounded memory derived from published visual events. The authoritative state is not handed to policy code.
- Local mode calls `MatchRoom.stepSoloAi(hostClientId)`. It performs one AI decision or step of phase administration. The timer stops for a human, a host choice or a finished game. Speed settings 1x and 2x change the delay only, while skip uses event-loop yields, not a second simulation engine.
- The lobby host can edit each bot's difficulty and archetype independently. Solo bots inherit the room's creation difficulty; remote bots start at Standard. Automatic personality follows the servant class. Local edits call MatchRoom directly; online edits send `client:set_ai_seat_config` and use the server's room projection. Other players get a read-only summary. The command is rejected for non-hosts, human seats, and after the lobby.
- Signed opening and toggle logs preserve stock policy settings. Replay and restore reuse the established validators. The solo host may explicitly opt to skip AI-owned/unowned host directives; human-owned choices still stop for the human.
- D5: this base deliberately rejects the old develop-branch `declare_battle_participation` command. The pure participation assessment may influence legal scoring but does not recreate or bypass that command or its host adjudication.
- Standard and Advanced can match a published same-field peer's power with a face-up Presence Concealment source and a legal ordinary attack pair. They re-plan after each staging command and use the actual optional response window. Public defeat immunity disqualifies the tactic; unpublished power does not trigger exact matching. This is short-range play planning, not a guarantee of later combat power or a new settlement rule.
- Standard and Advanced compare offered deploy, movement, and hold routes using visible event VP, active seats, public power, resources and the canonical tie/round-end resolver on forecast scores. Before R8 the route trades mana against likely point gain; R8-R10 prioritize survival; R11 prioritizes the Grail including the unique Miyama tie-break. These are three bounded forecasts, not actual settlement or access to hidden cards. Recompute from a new projection after each step. Standard modes only: temporary/extra presences and unsupported locations fall back to the existing scoring path.
- Official event pools are selected via the existing MatchRoom API. AI forecasts never replace authoritative rule execution; the Drake endgame guard only suppresses an impossible offer when every valid destination is closed.

Verify via the root AI strategy tests, `packages/rules/src/__tests__/solo-ai-match-session.test.ts`, the existing resistance-promotion acceptance tests, and the local Chromium smoke `playwright-solo.config.ts`. The room continuity suite supports four opt-in eleven-round fixtures: `FD_SOLO_AI_ROOM_FULL_MATCH=1` (default), `FD_SOLO_AI_MIDSUMMER_FULL_MATCH=1`, `FD_SOLO_AI_WITCH_FULL_MATCH=1`, and `FD_SOLO_AI_MOON_FULL_MATCH=1`. Run them in `packages/rules/src/__tests__/solo-ai-room-continuity.test.ts`. All four use seed 73 and the same roster with a scripted human and six native AI seats. The browser smoke covers the real entry, draft and controls, not a human clicking eleven rounds.


### Battle economy (standard/advanced)

- Standard map only: rank ordinary two-slot continuations with public location rewards, simple public card-level situation/event modifiers and the controlling seat's own quotes. Re-evaluate from the next legal offer after each command. Specialty or unsupported batches retain existing evaluators; Presence Concealment has priority.
- Normal power/victory command seals are evaluated after ordinary play. Compare zero to at most three available seals in the estimate, execute one, and include already-purchased conditional VP when deciding whether to spend again. Public cutoff/Grail estimates are not guaranteed settlement.
- For the ordinary Riding mount-summon family, offer a no-cost ability before buying a seal when known cheap hand options improve the position. Then pick at most three from the actual private candidate set, including the option to pick zero. Other append abilities retain existing evaluators.
- Opponents' unfinished power starts with already committed face-up attacks and terrain, then adds a public-resource range. The elimination/Grail forecast also includes public Recon rewards and the other battlefield's projected gains and Miyama tie-break, so a seat at the current cutoff does not mistake that snapshot for the final ranking. Do not project hidden event locations, color or payouts, nor infer special event, master or reaction effects. The interpreter retains all legality and the authoritative battle result.


### Master resource choices (standard/advanced)

- Only currently offered, identified actions are considered: Waver's fixed 1-mana draw, Irisviel's all-hand conversion, Kayneth's free separate-deck draw, and the ordinary +4 mana seal. All other abilities retain their prior evaluation. No card text, reserve, threshold, or timing rules are changed.
- Thin hands favor Waver's draw; an already useful hand and the 8-mana skill gate favor saving. Irisviel converts only a small low-power hand when a known stronger skill can plausibly justify opening that gate. Kayneth takes free supply when short, or before an otherwise weak two-card batch against a settled, reachable opponent; the AI sees remaining count only and reselects from the actual draw.
- Before the normal batch, when movement is complete and no card is staged, only the supported resource offers may compete with normal play. A mana seal must improve the predicted battle share or cutoff/Grail result of the entire ordinary batch, not merely unlock a stronger card. An already-winning pair should keep its seal. Re-read the actual legal offers afterward rather than simulating authority. Once regular play is done, keep the seal instead of simply converting it to banked mana.
- The evaluator only reads the controlling seat's known attack quotes and hand/deck counts; it never predicts a specific card or treats a forecast as a new permission.


#### Ordinary battle seal reserve

In rounds 1–7, standard/advanced AI keeps at least one seal in reserve and only spends to improve its estimated battle result, not just to stack the conditional +2 reward. From round 8, spending the last seal additionally requires improving a projected cutoff or Grail result. Favor the smallest worthwhile sequence within the current Session optional-action allowance; after each legal activation, replan. The allowance is internal to AI, not a new client or rules contract. Manual players may still use all legal seal activations.


#### AI input fidelity

The Session supplies an internal own-card face map based on the seat-filtered hand and skill projection, using the canonical printed attributes when the projection has no temporary or explicit override. Color-aware forecasts and Riding's free-hand preview consume this map. The room/client DTO does not carry this map. The optional agent pilot names its own cards and distinguishes face-up and face-down costs and contribution.

Public play memory summarizes at most the last 40 visual stream entries into public per-seat play counts before the UI strips visibility markers. Private events and non-play events never contribute, and raw events are not added to policy input. This is short recent-turn memory, not a new persisted history; the existing restore boundary does not restore the visual buffer.


#### Cross-phase route evaluation

For each offered standard-map destination or hold, compare a bounded set of one/two-card hand portfolios by power and achievable spending. The forecast includes movement/terrain bid, publicly visible color effects and prizes, the opportunity cost of mana, and at most the reserve-safe, action-budget-safe number of ordinary battle seals. Use the same seal budget, mana price and rival-power bands again when staging the actual legal cards or spending a seal. A higher upside does not by itself justify an already unnecessary added seal.

For an opponent with no published total, stress the route with public hand size, mana and remaining ordinary-seal headroom. Use an already published total as observed; do not turn private response cards or unaudited combat abilities into executable forecasts. This is a conservative estimate, not a claim of exact opponent reactions, specific future card legality, or guaranteed VP. Execute only the currently authorized move or play; replan from the next projected position.


#### Paid battle responses

Standard/advanced evaluates the base Moon Spirit Liquid 2-mana response and Carmilla's 3-VP Bloodbath against public same-field standings and publicly known rewards. Count sole/shared wins separately, and for rounds 8–11 prefer a viable cutoff or Grail outcome over wasting the resource. Bloodbath simulates recovering eligibility from the actual offered defeat window, not changing ordinary losses. Preserve mana on an unchanged result and VP when recovery cannot pay back the cost or improve the late objective. A result already settled cannot be changed. Alternative Moon Spirit Liquid cards, uncertain/unrevealed reward contexts and unsupported fields or reactions retain the previous evaluator; no private hand, rule dispatch, or combat settlement is simulated.


#### Ruler seal choices

Standard/advanced ranks only the deciding seat's already-authorized native bindings and their legal choices. An issuer can move a direct threat away, lock an unspent movement route, or reserve the seal when nothing useful is open. Ordinary designation compares whole ordered least-bound pairs; the reverse Bishamonten grant instead prefers a less threatening recipient among the engine's eligible losers. Do not assume the bound player uses a normal seal in reverse, that they accept free play, or that their eventual win is guaranteed. The free-play decision stays with its recipient, who can keep the card when its published power won't affect the local result. Quotes are rebuilt from native pending decisions after each command, including after restoring a signed session; no new client fields, persisted intent or opponent-card visibility.


#### Bot draft pairing

In the existing lobby draft, Standard and Advanced bots compare each legal master/servant pair dealt to their own seat (at most 4×5). The estimate uses the static compiled starter composition, base starting skills, affordable attacks, color density, known draw/cost/skill-zone support and the configured personality. A card's explicit below-threshold exception is distinct from mana cost; a card's separate minimum-mana condition is not removed by a skill-zone exception. Excluded/ascension cards do not contribute. This is an explainable opening preference, not matchup simulation or a strength leaderboard. No opponent candidate, hidden deck order or future event is an input.

Draft dealing, candidate disjointness, secrecy, human selections, human timeout fallback and restore format do not change. Exact ties use the existing seed-derived offer order; Novice preserves first-pick behavior. The generated session uses the saved locked pair without reranking.

### Class-score planning
- An active, controller-owned Territory Creation effect projected from the legal Session view adds its printed +2 VP and +1 mana to a native Workshop deployment forecast only. No credit on normal movement, holding, a face-down source, or an unplayed copy. The engine still determines the actual reward and mana cap. The card costs 0; 16 − 2 × round is power, and the native 8-mana skill gate is separate.
- Standard/Advanced two-slot plans compare Independent Action's +3 legal optional scoring action and potential -5 on loss alongside power and mana, using public pressure bands. If the face-up card is already played and the engine offers +3, claiming it does not create the already-exposed defeat penalty. Native order, visibility and action budget remain authoritative.
- Local scope: standard route / supported ordinary two-slot lines; no claims about all variant skills or full-match win rate.

- In the Workshop or Recon, supported ordinary two-slot plans prefer the legal face-up Independent Action and avoid spending mana or strong hand cards on unused battle power. Before normal movement, the route forecast also compares +3 with current own play diagnostics and the post-move 8-blue check. Recon can yield the normal 2 at settlement plus the separate 3 action VP. Neither point award nor a destination is synthesized, and no advance-phase commitment is assumed.
### Initiative and exposed investment
- During normal action priority the policy receives only the identities of the active seats later in the canonical order. It combines that order with public location, published power, hand count, mana and seals. This is a bounded estimate, not a hidden-hand forecast or a guarantee against special responses.
- If dangerous later seats remain on the field, the policy weights their strong reply more, and discounts mana/seat seal investments that win only optimistic scenarios. Route choice, ordinary attacks and battle seals use the same pressure model. Survival and the Grail remain explicit higher-value goals where the predicted outcome changes.
- For otherwise equivalent ordinary plays with native order available, preserve stronger hand cards rather than adding unnecessary power. A completed earlier seat's published power is the baseline, not an invented later ordinary action.
### Bounded one-human / six-bot continuity gate
Run `$env:FD_SOLO_AI_CONTINUITY='1'; node node_modules/vitest/vitest.mjs run packages/rules/src/__tests__/solo-ai-room-continuity.test.ts --maxWorkers=1` on the solo candidate when validating the room/session seam. This opt-in gate does not add to ordinary CI wait time. Three fixed seeds drive two contiguous rounds through MatchRoom manual stepping. The human seat is a scripted fixture, issuing actual human commands through the room after the native AI stop. Round 2 signs and restores at a real human gate; the restored legal offers, projected cards and AI pause must match before resuming. This is not a full 11-round game, a browser human playtest, or a comparison of strategic strength.