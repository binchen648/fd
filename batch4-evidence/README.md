# Batch 4 review fixtures

The 15 promoted archives are listed in the default playtest pack. The pilot files and scoped tests are retained here for comparison with the original authoring. Generated pilot packs and machine logs are not checked in.

From the repository root, run:

```sh
npm ci
npm run content:compile
node batch4-evidence/compile-pilots.mjs
npx vitest run --config batch4-evidence/vitest.batch4.config.mts --testTimeout=20000
```

Source evidence records the original card and overview filenames. Source art is distinct from the published asset manifest; this review branch does not deploy the roster or claim independent approval.
