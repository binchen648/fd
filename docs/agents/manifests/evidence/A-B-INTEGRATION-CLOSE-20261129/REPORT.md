# A/B integration closure

- Branch: `codex/a-b-integration-close-20261129`
- Base: `ebbcbacb689e1f5a025236671d77466980b4a221`
- Tested candidate: `5204d3813e3f09204d83e1cba07fb8ddc6049be0`
- Includes A Runtime `6aa6f90f` and B generated candidate `4f2f73ab`.
- Only implementation delta from B delivery: two exact CLI servant-count expectations updated from 7 to 11, matching production pack. No Runtime, pack, authoring or generated output edits in this closure task.

## Evidence

Original two failures: inherited `docs/agents/manifests/evidence/B-GENERATED-CONTENT-ALIGN-20261129/focused-final.log`.

CLI command: `node node_modules/vitest/vitest.mjs run scripts/tests/compile-playtest-content-pack.test.ts --maxWorkers 2 --no-color`; exit 0, 4/4 pass. See `cli-final.log`. Typecheck not repeated because only test expectations changed. No full CI or full-match test executed.

Independent reviewer `/root/b_generated_closure_review` independently read both B generated diff and this CLI diff. On B delivery: Golden 2/2 pass, Receipt Validator exit 0, generated SHA256 `8b0f4f7b6c000f373a4cea47afc6c1bc02727b87c2ae3b9783521e27749b09a3`. Original 89 definitions unchanged; 16 definitions added; 11 deck basic-attack references changed from `basic.*` to `card.card*` (these reference changes are part of the generated delivery, not merely new definitions).

On CLI candidate: reviewer ran `node node_modules/vitest/vitest.mjs run scripts/tests/compile-playtest-content-pack.test.ts -t 'real tsx CLI' --maxWorkers 2 --no-color`, exit 0, 1 pass / 3 filtered skips. These independent results are transcribed from reviewer output; no reviewer log file is fabricated.

## Remaining gate

The original UNKNOWN lookup has been diagnosed: the tool derives ROOT from its own location (D:/fd), scans only that root's manifests, and reads receipts from docs/agent-efficiency/receipts rather than this delivery's docs/agents/manifests/receipts. Task-local reconstruction using the exact existing generator now returns EXACT for all three tasks. Run build-review-context.mjs from this worktree to reproduce. context-provenance.json records exact original/copied bytes. No global index was overwritten. The node_modules junction resolves the cache into the original A worktree's node_modules directory. For CLI querying use node --preserve-symlinks-main, or import the original findKnowledge export with explicit root.

Independent reviewer /root/b_generated_closure_review rebuilt the snapshot, checked all 31 provenance hashes and self-queried contexts. The reviewer issued PASS for B generated output and CLI correction, scoped to those two deliverables. B has no task manifest, so its Reservation was inspected directly. A manifest field names baseCommit/latestCandidateCommit/reservedFiles are not the indexer's baseSha/candidateSha/allowedFiles; missing indexed fields remain UNKNOWN, and source documents must still be read directly. Original A Runtime non-conflict audit coverage remains pending; this limited PASS does not grant overall Runtime acceptance.

Receipt Validator: exit 0, `VALID_WITH_UNVERIFIED`, errors empty. This validates evidence structure, not production admission or independent PASS.

Integrated independent review subsequently returned PASS for e498b203. See FINAL-REVIEW.md and docs/reviews/phase3/P3-A-B-RUNTIME-INTEGRATION-20261129-review.json. The reviewer checked the remaining non-conflict production scope through two 22-path module reviews; original code and generated evidence remain unchanged. UNKNOWN is no longer a review blocker.

PR https://github.com/binchen648/fd/pull/703 publishes the integration. Independent review publication: https://github.com/binchen648/fd/pull/703#issuecomment-7250647317. Attestation commit 4247bf69; synchronization commit e3386b9a. Protected-main build/test/policy gates remain separate and pending. No main merge is claimed by this report.

## Required client-build compatibility follow-up

Remote policy passed at 7847a6c3, but client build rejected unused Runtime bindings and ES2022 APIs under the client's existing ES2020/noUnusedLocals configuration. Original failure is retained in remote-build-failure.log. Same-owner A scope transfer reserves interpreter.ts and match-session.ts for this necessary integration follow-up.

Final source candidate edbb9fe4 removes unused imports/bindings while preserving validation calls, replaces final-element Array.at with indexed access, and uses the existing hasOwnProperty.call idiom. No tsconfig relaxation. A brief local follow-up restored the definition validation call explicitly before the final checks; this is recorded rather than treating the earlier source's check as final evidence.

Authoritative final checks: 4 direct files / 14 tests pass; affected contracts/content/rules typecheck exits 0; client production build exits 0. Shared node_modules initially redirected workspace imports to the original A worktree; that build is excluded. The junction was moved intact under ignored node_modules/.prior-dependencies-link and separate dependencies installed in this worktree. Final checks used the correct local source. The updated Receipt binds these logs and the new source candidate.

## Required test-gate fixture follow-up

Remote build and policy passed at 242582ab; root test CI completed with 2613 pass / 23 fail / 1 skip across 301 files. Full failure evidence is preserved in remote-test-failure-242582ab.log. The eight failing test files were reserved before adaptation.

Candidate b937ecc9 changes only fixtures and exact expectations: printed basic attack IDs and printed power 7/5 for q5/q4; removal of the deleted militaryDelta property; real deployment and settlement continuation in the Time Alter bounded driver; real deploy command for MatchRoom serialization/ownership; explicit end of remaining advance decisions after deployment; and registering the matching trusted result event before the canonical Olga loss event. Existing gameplay, rollback, composition, resource and provenance assertions remain. No production source or content changed in this follow-up.

Final direct results: Ereshkigal single case 1 pass / 29 name-filtered skips; deck/round-start 6 pass; Euryale production 8 pass; Time Alter/MatchRoom 21 pass; round transition/Olga 25 pass. Total 61 pass / 29 filtered skips. The Time Alter driver required one follow-up beyond initial opening setup: deployment and battle settlement were also explicit decisions, and settlement can traverse round_end before yielding. Original failed local attempts remain archived. It now stops at the actual round-two decision instead of using runFullMatch.

## Required full-case performance gate

Remote CI at 42dca2c0 closed the original 23 assertion failures but timed out four full-match cases: 2632 passed / 4 failed / 1 skipped. Exact main 56a4aa2e had passed the same CI. Failure evidence is remote-test-timeouts-42dca2c0.log.

Bounded one-round profiling (at most 100 decisions; no eleven-round run) identified repeated physical-card lookup, reveal-state queries before ruling out irrelevant source definitions, and cloning/legal-query work even with no mana-grant source. Two small performance increments at 904f8d3c and final 97d4b503 remove this irrelevant work without caching, pack sharing, rule changes, timeout changes or relaxed assertions. Query-only skipping of inactive derived grants preserves the granted ability's existing active-source requirement; command and special-window paths retain defaults. A deterministic lookup regression was recorded red before repair. Single-shot timings are diagnostic, not a statistical benchmark; same-profile-mode before/after logs are provided. The baseline completed 59 decisions and the integration 60, so baseline timings are indicative only.

User explicitly authorized only the four existing seven-player eleven-round timeout cases at their original 10/30-second limits. First authorized run at 904f8d3c passed 1/4; final run at 97d4b503 passed 4/4: 7.901s, 25.635s, 26.224s, 26.620s, plus 32 name-filtered skips. Six direct capability files passed 81/81; affected typecheck and client production build exit 0. Original reviewer hit its usage limit; replacement independent reviewer /root/performance_final_review read the actual delta and independently passed Sigurd/Jeanne/Tesla 26/26, reviewed all performance semantics, then closed metadata finding F1 and issued PASS. Final Receipt binds candidate 97d4b503, 85 passes and 32 filtered cases; protected-main CI remains pending on the final head.

## Node20 final closure (2026-11-29)

The e64be4bf remote run still timed out the same four cases (2633 pass, 4 fail, 1 skip). Prior local passing timings used host Node24, whereas CI uses Node20.20.2; those local timings did not establish the CI runtime budget. This environment mismatch caused a repeated performance iteration and is retained as rework, not concealed as completed work.

Pinned Node20 CPU-worker profiling led to candidate ed2a9c5d: one native AbilityPlayerView calculation per client projection, with independent window DTO copies; trigger collection reuses its already-known physical card/definition and skips unrelated event types before special guards. No persistence, checkpoint signing, transaction clone, timeout or gameplay rules changed. Independent Runtime code review is PASS; final fixture/metadata review is pending.

All four expressly authorized cases pass on Node20.20.2 with original limits: 9.349s, 25.575s, 27.232s, 24.058s. Additional direct results: 94 capability tests; one projection regression (included with the default full case); 19 server tests; 65 client tests; contracts/content/rules and client typechecks, and client production build exit0. Total 183 pass / 31 name-filtered / 0 fail. These Windows results do not replace Linux protected-main CI.

Fresh workspace dependencies also exposed two direct client-test fixtures still asserting retired basic IDs/index powers. Candidate30cfa5e64d1fe19d4027ce9349d1c0a5e6fd9e22 corrects only those tests to approved printed IDs, independent exact power/cost expectations, and the existing paid-card placeholder policy. Client production source and B content are unchanged; 65/65 pass. Existing failures remain in node20-client-consumers.log and node20-client-contract-final.log. Runtime/full-case/server evidence is reused because source, fixtures and dependencies for those checks are unchanged from ed2a9c5d.

Remaining gate: final independent fixture/metadata closure, Receipt validation and protected-main CI, followed by an ordinary protected PR merge. No additional servant authoring or admissions are claimed by this Runtime alignment.
