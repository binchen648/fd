# B-line generated-content regeneration handoff

## Binding

- A Runtime base: `56a4aa2e5cfab268a66ac7f39dd985262005a5d1`
- A Runtime candidate: `6aa6f90fb85829507ed15a99952f60203b890de2`
- Integration branch: `codex/a-runtime-mainline-align-20261128`
- User decision (2026-11-28): keep the A-line file scope; B line regenerates the derived content output.

## Reproduced blocker

`packages/rules/tests/regression/golden-card-content-pipeline.test.ts` fails at the `definitionHash` equality assertion:

- Fresh executable-pack compile: `bfcab33bbcc768fd7829ab84ebdcebdc0d0e6c3e7f6781593ecb848d88414a69`
- Checked-in `data/generated/fd-playtest-v1.content-library.json`: `08813391aca7acc0e9c2845790a3ef725704f35483bca56a73961862081899fb`
- Checked-in file SHA256: `440b6a66c91595553cd0864d5be946d6c728f5248735b60ed7fff1d518dfae96`

The A Runtime compiler now emits 15 printed legacy basic-attack definitions; the executable-card-pack test expects 105 cards and 11 decks. The generated library was intentionally left unchanged under the A task's scope restriction.

## B-line action

On the shared integration candidate that contains A Runtime SHA `6aa6f90f`, regenerate the compiled content through the repository's supported content pipeline. Review every generated output as B-owned derived content; do not hand-edit the embedded hash. Then rerun the Golden pipeline test and the directly affected content validation/tests, recording their receipt against the final shared candidate SHA.

Until that regeneration is complete and the Golden test passes, this A branch is not merge-ready. No A authoring, pack, or generated files were changed in this task.
