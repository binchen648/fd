---
name: fd-project-handoff
description: Resume or audit the FD tabletop-game project by verifying its rules, content pack, implementation, and Git state before making changes.
metadata:
  short-description: Verify FD project context before work
---

# FD Project Handoff

Use this skill when the request concerns continuing, auditing, handing over, or orienting within the local FD project. Do not use it for unrelated projects merely because they contain card data.

## Objective

Establish a verified current-state baseline before proposing or making FD changes. Treat repository files and Git state as the source of truth; previous chat summaries are only navigation hints.

## Read-first workflow

Before editing, inspect the workspace root and Git status. Preserve all existing changes as user or collaborator work.

Read the files directly relevant to the request. For a broad handoff, begin with:

- `docs/rules/FD-Game-Rules-Final.md`
- `docs/spec/rules-spec-v0.md`
- `docs/spec/fd-playtest-v1-content-index.md`
- `packages/content/README.md`
- `apps/client/PRODUCT.md` and `apps/client/DESIGN.md` when the task involves the interface
- the relevant package README, source, tests, manifests, and generated evidence report

Prefer current source and tests over generated `dist/` output. Identify contradictions as: documented rule, current content data, current implementation, and observed verification result. Do not choose a winner without evidence.

## Normative orientation

Start at this worktree AGENTS.md and docs/agent-efficiency/READ-FIRST.md; record actual versions/sections in Normative Context. Gameplay claims must be checked against current rulebook, target printed evidence and traceable approved rulings. Old Skill prose is not a decision record. Original detailed assertions are preserved as historical excerpts in docs/agent-efficiency/engineering-spec-access-01/ENGINEERING-DOCS-AUDIT.md rather than rules embedded in this Skill.

Back end is authoritative for state and commands. Seven-player product support does not require full-match tests for ordinary work. Follow existing Gate/T1-T4 and explicit full-game authorization.
## Content conventions

- Preserve evidence paths, image indexes, and review status for imported content.
- Historical playtest metadata may use `FULL`, `PARTIAL`, and `HOST_ADJUDICATED` capability states.
- A card with no printed mana or power is not invalid: model it as a passive or phase effect, reveal it only when its effect requires it, and do not fabricate numerical values.
- Treat generated playtest JSON as a build artifact. Update source pack files and compile/validate through the project workflow; do not manually patch generated files unless the user explicitly asks.

## Report before broad changes

For a broad request, report concisely before editing:

1. Current Git state and relevant files inspected.
2. Verified completed work.
3. Rules/data/code discrepancies or failing checks.
4. The smallest safe next step.

Ask the user only where the decision changes rule semantics, project scope, or external side effects. Otherwise make a clearly labeled reasonable assumption and proceed.
