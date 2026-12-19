# Running tests backed by original authoring evidence

Set `FD_SOURCE_ASSET_ROOT` to a directory containing the following **real** inputs.
If unset, the root is this checkout; tests never fall back to the original author's machine.
Keep the original filename spelling, case, Unicode, and bytes.

    chm-extract/                         # original .htm pages
    chm-extract/图包/                     # original PNGs (some digests are checked)
    workspaces/fate-domination-ui-redesign/src/content/generated/legacy-content.json

The seven-master archives reference the legacy JSON as corroborating evidence.
Served client assets and committed authoring archives are always read from the checkout, not this bundle.

- PowerShell: `$env:FD_SOURCE_ASSET_ROOT = 'D:/fd'; npm run test:assets`
- Linux: `FD_SOURCE_ASSET_ROOT=/mnt/fd-evidence npm run test:assets`
- Actions: when authorized to use these files on the repository, supply a non-expired same-repository artifact named
  `fd-source-assets` with the exact root layout above (no extra enclosing directory). Dispatch **Full tests** with its
  `asset_run_id`. A legacy `chm-extract`-only artifact is incomplete and is not silently accepted.
  Without a run ID the root shards run only the non-asset tiers; this does **not** verify the asset tier.
  A requested but missing/incomplete bundle fails rather than skipping assertions.
