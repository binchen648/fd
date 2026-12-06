# FD roster review candidate: 38 servants

Scope: 10 first-batch, 10 second-batch, and 18 completed third-batch candidates. Albion remains replacement-only and is not counted. The two unfinished third-batch owners (Mysterious Heroine X and Shakespeare) and fourth-batch work are not included.

This branch integrates the exact frozen 20-servant candidate baseline, updated to main 9ca0bc9f, with the scoped 18-servant candidate manifest, runtime and targeted tests. The new 18 remain in the separate review pack; this is not a production rollout or a fresh independent review sign-off.

## Reproduce

1. `node node_modules/tsx/dist/cli.mjs scripts/compile-playtest-content-pack.ts --pack batch3-evidence/preflight/medusa-with-seventeen-pilot.json --output batch3-evidence/preflight/out-medusa-with-seventeen-pilot`
2. `node node_modules/vitest/vitest.mjs run --configLoader runner --no-cache --config batch3-evidence/vitest.batch3.config.mts`
3. `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`

The complete review catalog has 7 masters, 65 servant archives and 20 events, including pre-existing entries and replacement-only Albion. The change relative to the original selectable roster is 38 named candidates. Review and CI remain separate from acceptance/merging.
