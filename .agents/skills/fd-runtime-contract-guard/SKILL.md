---
name: fd-runtime-contract-guard
description: Audit FD frontend assumptions against real Runtime schemas, projections, WebSocket messages, commands, revisions, and server-side permissions. Use before wiring dynamic game data, implementing commands, changing adapters, or claiming a feature is Runtime-supported.
---

# FD Runtime Contract Guard

## Mission
Keep the frontend aligned with the actual current FD Runtime contract. Prevent fabricated fields, guessed payloads, UI-derived authority, and accidental rule changes.

## Evidence required for every field/command/event
Record exact source file and symbol, producer and consumer, nullability, authoritative/derived/fixture/unknown status, local and remote availability, and revision/idempotency/retry behavior where relevant.

A frontend TypeScript type is not proof the server sends a field. A fixture is not a production contract. A UI label is not proof of a Runtime concept.

## Status vocabulary
- `PRESENT`: verified in producer and consumer path.
- `PARTIAL`: exists, but only some paths or modes support it.
- `MISSING`: verified absent from inspected contract.
- `UNVERIFIED`: evidence insufficient.
- `PROPOSAL_REQUIRED`: Runtime change or contract decision required.
- `FIXTURE_ONLY`: appears only in mocks, tests, or prototype state.
- `DEPRECATED_CANDIDATE`: appears obsolete but removal is not approved.

Do not mark `MISSING` from a string search alone. Inspect producers, serializers, adapters, and tests.

## Audit workflow
1. Record exact approved branch and full HEAD SHA. If not confirmed, report current state and stop before writes.
2. Inspect working tree, untracked files, nested worktrees, and existing user changes. Never clean, reset, stash, checkout, or overwrite.
3. Trace fields end-to-end: Runtime state -> resolver/projection -> serializer/WebSocket -> client transport -> adapter/store -> React component.
4. Trace commands end-to-end: UI control -> action creator -> client command -> revision/idempotency -> server validation -> authoritative result.
5. Compare local and remote flows.
6. Check stale command rejection, duplicate requests, reconnect, projection readiness, and recovery paths where relevant.
7. Only if the task supplies a readable, versioned approval record, compare findings with approved `runtime-audit.md`; identify stale claims.

## Command safety
Never invent `expectedRevision`, idempotency keys, command names, message variants, or permission fields. A client-side revision or mock response is not proof of server-side concurrency protection. A timeout does not prove failure. Never retry a non-idempotent command unless the contract defines safe retry. Mark success only after authoritative server confirmation.

## Data semantics
Keep `KNOWN`, `EMPTY`, `HIDDEN`, `UNPROVIDED`, and `LOADING` distinct. They are data-availability semantics, not interchangeable request lifecycle states. Do not display `HIDDEN` as zero or `UNPROVIDED` as an empty collection. If the project uses different names, map them; do not rename production types merely to match this vocabulary.

## Legacy military system boundary
Treat `margin`, `militaryResult`, and the visible “军功” UI as `DEPRECATED_CANDIDATE` only until OQ-01 audit and cleanup are reviewed and explicitly approved. Do not remove, suppress, rename, or migrate these fields solely because of this Skill. Preserve battle winner, battle spoils, VP scoring, elimination, and player lifecycle as separate concepts.

## Output
Produce contract inventory, end-to-end field/command trace, local-vs-remote matrix, evidence-backed status, gaps/proposals, risks/human decisions, and exact proposed file changes.

## Hard stop
Unless explicitly authorized, this Skill is read-only. Do not modify Runtime/frontend source, schemas, WebSocket messages, dependencies, Git refs, branches, or tests. Finish by separating verified facts, inference, and proposals.

## 规范上下文（P2-04）

开始先读本 worktree 根 AGENTS.md → docs/agent-efficiency/READ-FIRST.md §0/§1/§2 对应路径；在既有任务块使用 docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md。列真实文件、章节/版本、已读与应用，缺失/冲突明确登记；本 Skill 不另立规则权威，不用历史聊天补正式规范。原图/规则/字段/Consumer/验收相互核对，按任务类型展开，不每任务全量读取。

原 fdkb/status/scope 命令须先确认文件/依赖存在；缺失则记录 MISSING 并定向人工定位，不安装、不重建平台，也不将 UNKNOWN 查询补写成已验证。Skill 中对 AGENTS 原 §2/§7 等引用现在对应 fd-development 的“原根 Runtime 协议”同号章节。

runtime-audit.md 与 OQ-01 若无确切路径/批准证据，记缺失依赖，不把本 Skill 当清理或规则迁移授权。
