---
name: fd-rules-to-ui
description: Translate FD's authoritative rulebook and explicitly approved rulings into frontend-visible states, player permissions, interaction flows, and acceptance scenarios. Use before designing or implementing any game-specific UI, card action, battle display, phase indicator, elimination state, or result panel.
---

# FD Rules to UI

## Mission
Translate actual FD rules into precise frontend behavior without inventing or changing rules. You are a frontend agent, not the game-rules authority.

## Source priority
1. Current FD rulebook, citing chapter/page/section or exact passage.
2. Explicitly confirmed user rulings in the approved decision record.
3. Current approved Runtime contract and projection schema (what the app actually exposes).
4. Approved frontend PRD/design handoff.
5. Existing code/tests as evidence of implementation, not proof of correctness.
6. Prototype fixtures as visual examples only, never authoritative rules.

If sources conflict, report both references. Do not silently reconcile them.

## 旧 Skill 语义摘录（逐项核对，不作为当前裁定证据）
- Local battle defeat is not whole-game elimination.
- A defeated player remains a participant in that current battle.
- The defeated player's power continues contributing to the battle total; abilities, continuous effects, and events may still change it when rules allow.
- After battle defeat, the player may not play additional cards for the remainder of the current turn, but may still activate abilities the rules permit.
- The winner is the participant with the highest total power among players not ruled defeated.
- A power margin/difference does not create an additional effect by itself.
- The battle winner receives the battle spoils/result as FD rules define.
- Do not infer a battle merely because multiple entities are resident at the same location.

以上旧摘录保留以便追溯；当前任务逐条取得规则章节和用户确认出处。无出处、与正文/卡图冲突时记 CONFLICT/UNVERIFIED，不能将旧 confirmed 字样当已批准。These excerpts do not establish API fields. Never invent message shapes.

## Workflow
For every rule-dependent UI behavior, record:
- rule ID and rulebook citation;
- concise source-backed meaning;
- timing, exceptions, and target;
- relevant approved user ruling;
- visible UI state;
- allowed and forbidden actions;
- Runtime data source;
- positive and negative acceptance scenarios.

Distinguish:
- in-match player / locally defeated / eliminated;
- battle participant / physical location resident;
- battle pending / resolved / result established;
- action unavailable / temporarily unavailable / not legal;
- hidden / empty / unprovided / loading;
- card-play permission / ability-activation permission.

## Frontend boundaries
The UI may present authoritative state and show pending feedback. It must not decide battle winners, elimination, battle creation, legal actions, costs, timing, priority, or effect resolution. Animation completion is not proof that an action succeeded.

## Evidence labels
Use `RULEBOOK_VERIFIED`, `USER_RULING_CONFIRMED`, `RUNTIME_SUPPORTED`, `RUNTIME_GAP`, `UNVERIFIED`, and `CONFLICT`. Never label a claim verified without evidence.

## Stop condition
If the rulebook or approved decision record is unavailable, mark dependent behavior `UNVERIFIED` and stop before implementing it. Do not edit production code unless the exact scope is explicitly authorized.

## 规范上下文（P2-04）

开始先读本 worktree 根 AGENTS.md → docs/agent-efficiency/READ-FIRST.md §0/§1/§2 对应路径；在既有任务块使用 docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md。列真实文件、章节/版本、已读与应用，缺失/冲突明确登记；本 Skill 不另立规则权威，不用历史聊天补正式规范。原图/规则/字段/Consumer/验收相互核对，按任务类型展开，不每任务全量读取。

原 fdkb/status/scope 命令须先确认文件/依赖存在；缺失则记录 MISSING 并定向人工定位，不安装、不重建平台，也不将 UNKNOWN 查询补写成已验证。Skill 中对 AGENTS 原 §2/§7 等引用现在对应 fd-development 的“原根 Runtime 协议”同号章节。
