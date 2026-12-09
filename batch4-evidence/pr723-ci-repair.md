# PR #723 merge-CI repair

CI input: head de85402a, PR merge commit 3507dc34. Their Git trees both resolve to 450a0d9b. Main ce4e3ca0 is unchanged; the fifth-batch worktree is excluded.

- Production content stays at 7 masters / 80 servants / 20 events, 0 compile blockers. Art: 63 original PNG mappings (including 15 portraits and three authored extra faces), verified against the locally extracted card guide. Two recorded SHA256 strings had an extra hex digit; only the affected source references were corrected. The art regression compares exact file hashes and checks all selectable servants through real session projections.
- Curse Guard: the old fix was in the pilot copy only. The copy run by CI now uses the same pinned, legal movement fixture; the companion case preserves Barghest's genuine movement restriction.
- Stable roster/ledger expectations: keep seven unique seats, explicit 80-character compiler contract, 79 selectable entries, full art coverage, and the frozen 111/944 historical accounting. The production registry now supplies 13 additional accepted identities.
- Shuten: opening deck-size facts belong to durable AbilityRuntime, only when the actual Shuten source exists in the match. This fixes restores after round-local mode state has been rebuilt without relaxing signed restore or weakening validation. Two related restore readers are now side-effect free.
- Existing loss penalties still require canonical battle results; the old synthetic tests now supply that rule boundary, with the independent real Session path retained. Invalid commands reject before the normal continuation path; only a validated payment cancellation can leave no command to dispatch.
- Browser saves use a versioned lossless local-storage encoding while old plain saves remain readable. Serialized/signed snapshot bytes and server replay schema are unchanged. Quota failure no longer claims a successful save.

The change is scoped to the existing draft PR branch. It does not merge or deploy anything. GitHub's full CI remains the release gate.
