# A-OBERON-FIRST-ACTIVATION-X-20261130

Base ad6d4357b597e097aebe179580870a03599abd14. Frozen B face/gap93aebec1fd2f3822a9db1d449bf6ca68b5dd1e7c. User ruling20261130:global roundnumber; normal first reveal atR8 =>X8. Existing firstactivation/permanent text retained: an earlier realactivation wins. No servanttenure counter implemented.

## Root cause and implementation

Original native effect only captured round on true-name reveal; ordinary faceup play atR2 left ledgerundefined (red.log exact failure). Existing card.storedValue reader did not support this native permanent initializer. Compiler rejected a missing explicit store effect.

One shared helper identifies the existing native effect (no card-name specialcase); existing firstActivationRoundByCard remains permanent perphysicalcard ledger. Actual activation writers capture before emitted events/power reads:ordinary batch,legacy sourceplay,faceup movement/placement,legacy/Typed activatebydefinition/attachment,Typed faceup movement,temporary copy creation,combatflip/reveals,other source-join writers. Ordinary close/reopen does not clearX; physical temporary dissolution deletes only destroyedcopy ledger. Source power and nativeVP use samevalue. No new external field or secondengine.

Reuse existing AST `{formula:{formulaRef:'card.storedValue',id:'first_activation_round'},printedExpression:'X'}` only on a card carrying the native initializer. Native reader consults permanent ledger even when closed; undefinedvalue failsclosed without query mutation. Arbitrary explicit store writes cannot overwrite that native key. Generic on-play storedvalues/copydefaults untouched. Restore rejects an active nativeXsource with missing ledger; existing range/producer checks remain. Alreadyactive fieldnativeXsource is eligible for its later true-name event, othercards retain oldzonerules.

## Evidence

red.log:5fail, including ordinary active card with undefinedmap vs expected2; strictloader rejected unresolved storedAST. green-restored.log9/9; green-complete had11pass1copyfixturefail because prior-round source was not a proven currentround play; original was then actually closed/replayed before copying, copy-final.log1pass/11notselected.

gate-b-final.log9files194/194 exit0; no fullgame/CI. Files:newnativeX12,existingOBE,combatfaceupactivation,copycapability,copyXruling,stored-copyintegration,resolutiondataflow,productionresolutionbridge,executablecompiler. build.log tsc-b rules0. projection-final.log1pass/11notselected addsowner+other readonlyviews after final fullset; no source change. Independent fixedsource review pending.

## Fixtures and efficiency disclosure

Contractfixtures use current production abilities plus B-verified cost3/printedX for S2,5/10 for S1; actual source files/generated library are NOT changed. S1's currently-shipped abilities contain NO declaration_reveal despite printed true-name marker; tests explicitly add `fixture.oberon-x.reveal`, and a namedcopyfixture, to test native dispatch through real Session commands. This is NOT evidence that production S1 actually reveals correctly; B must supply missing mapping.

Fixed fixture mistakes retained in logs: transactional command replacement made old player/card object references stale; ordinary skills lack general facedown permission, so facedownboundary is prepared explicitly before calling actual flipconsumer; manual next-round setup initially retained previous-round attackPlayFacts and correctlyfailed restore, traceidentified validator1337 and original sourcewas restored byte-for-byte after diagnostic. Fixture clears only genuine round-scoped facts. No restore bypass/assertion reduction; final normal restore validated complete replay.

Implementation initially omitted fieldzone in existing true-name dispatch; extended only for active nativeXformula sources. Source change is direct samefamily consumer closure, not reimplementation of unrelated servants. Temporary lifecyclefile was added via sameOwner scopeaddendum before edit because copied nativevalue would otherwise orphan its entry.

## Boundaries and B handoff requirements

A candidate only; no B authoring/generated/sandbox/main edit or push. B must use exact supported AST, review/lift blocked_runtime only after fullcontentbinding, strictly recompile and regenerate paired outputs. Check S1 missing true-name declaration and the literal source attribute迅捷 vs existing Runtime agility vocabulary rather than treating numericXtests as attributeacceptance. Revalidate old production snapshots against migrated packidentity; no silent oldattack/defaultvalue inference. Source image/formula/abilityapproval belongs toB. No automatic cardadmission,coveragecredit orPromotion.

## Independent review correction and final source verification

Initial source510da6c6 review:REJECT B1. Reviewer proved numeric native effect wrapped in a supported branch produced undefinedcapture and NaNVP. Preserved disclosed failure; not accepted on the strength of12passingcases. Added strict executable-position recursive scan (effects/creates,branchthen/else,create/increase-costthen;ignoremetadata), shared restore producer check and earlyreject of undeclarednativeexecution. Nested native AST/direct numeric legacy branches now execute finiteVP through actual Sessiondeclarationfixtures andrestore. Nativefree reopen additionally refreshes playedRound/currentactivationpaidMana0 while retaining permanentX.

Final changed-source gate:gate-b-sealed.log9files198/198 exit0,33.90s. Newfamily16cases plus existingrelated182. build-final.log tsc-b rules0. No broaderCI/game. Source after these fixes awaits independent re-review; source510da6c6 is explicitly superseded, not PASS.

## Final independent acceptance

Finalreviewedsource b688c02cee13f3ef20dc57584521a55a730d3a5b:PASS,GateB. Independently16/16,related198/198,build0,ReceiptValidator0/errors[]/VALID_WITH_UNVERIFIED. B1andN1closed. Newsource unchanged afterreview;finaldelivery commit metadataonly. A-TO-B.json describes exactexistingAST andremainingproductionlimitations. Worktree willsealclean;noRemotePush/mainmerge.

Actual production sourcefiles:packages/rules/src/ability/first-activation-value.ts,loader.ts,interpreter.ts,extended-effects.ts,resolution-dataflow.ts,temporary-attacks.ts;packages/rules/src/match-session.ts. Newtest:packages/rules/tests/regression/runtime-oberon-first-activation-x.test.ts. Otherchanges are declared task/reservation/receipt/evidencemetadata. NoBcontent orapps files changed.
