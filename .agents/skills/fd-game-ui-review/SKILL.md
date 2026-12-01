---
name: fd-game-ui-review
description: Review FD Arcane Table React UI for visual hierarchy, tabletop usability, state clarity, responsive layout, accessibility, and rule-faithful presentation. Use after UI implementation, when reviewing screenshots, or before accepting a frontend PR.
---

# FD Game UI Review

## Mission
Review FD as a digital tabletop, not a generic dashboard. Evaluate visual quality and interaction clarity while preserving game rules and Runtime authority.

## Evidence inputs
Prefer live browser page and current implementation, screenshots at approved viewports, approved Arcane Table handoff, rule-to-UI mapping, Runtime audit, component tests, and Playwright results. If only a screenshot is available, mark code and Runtime correctness `UNVERIFIED`.

## Visual review
- Play surface dominates the viewport.
- Player seats, locations, battlefield, hand/workbench, and decision area have clear spatial hierarchy.
- Central battlefield remains readable.
- Seat information remains legible at supported player counts.
- Avoid dashboard-like rows of unrelated cards and excessive floating panels.
- Use approved tokens; do not invent a new palette per component.
- Gold/purple accents are semantic, not decoration everywhere.
- Maintain contrast for normal, disabled, selected, warning, and hidden states.
- Avoid excessive blur/glow/ornament that harms readability or performance.

## Interaction review
Check selected/hovered/focused/disabled/pending states; card inspection and hover escape; target selection/cancel; confirmation/rejection feedback; response owner; loading/reconnect; keyboard focus, Escape and focus restoration; reduced-motion support.

A visual affordance must not imply an action is legal if Runtime says otherwise.

## State semantics
Distinguish in-match / locally defeated / eliminated; battle participant / location resident; card-play / ability permissions; empty / hidden / unprovided / loading; pending / confirmed action; battle pending / resolved / result established.

## Responsive acceptance
Use the currently approved viewport matrix. If none is supplied, use 1280x720, 1440x900, 1920x1080 as review targets, not as assumed guaranteed support. For each viewport capture screenshots, measure actual DOM boxes, check overflow/clipping, inspect long names/resources/statuses/card text, and verify workbench/decision controls remain reachable.

Do not claim a viewport passes without real screenshots or browser measurements.

## Browser/test evidence
Use the project's existing test setup first. Do not install another browser tool or replace Playwright Test without approval. If Playwright CLI is installed and approved, use it only as a supplemental inspection interface.

Label evidence `BROWSER_OBSERVED`, `TEST_PASSED`, `SCREENSHOT_REVIEWED`, `SOURCE_INSPECTED`, or `NOT_VERIFIED`. Record command, environment, browser, viewport, result, and artifacts.

## FD guardrails
- Never infer a battle from co-location alone.
- Never calculate the authoritative winner in UI.
- Never treat local battle defeat as whole-game elimination.
- Do not hide a player who remains a battle participant.
- Keep card-play restriction separate from ability activation.
- Treat `margin` / `militaryResult` / “军功” as unresolved legacy candidates until OQ-01 is approved. Flag use; do not delete or hide it solely because this Skill says so.
- Animations illustrate authoritative transitions; they do not establish them.

## Severity and output
- `P0`: rule correctness, data integrity, remote command safety, hidden-information leak, severe layout failure.
- `P1`: major usability, interaction, responsive, or accessibility issue.
- `P2`: polish and consistency.

Each issue must include evidence, affected component/viewport/state, user impact, exact correction, and regression test. End with `PASS`, `PASS_WITH_BLOCKERS`, `FAIL`, or `NOT_ENOUGH_EVIDENCE`. Do not approve a PR on visual quality alone.

## 规范上下文（P2-04）

开始先读本 worktree 根 AGENTS.md → docs/agent-efficiency/READ-FIRST.md §0/§1/§2 对应路径；在既有任务块使用 docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md。列真实文件、章节/版本、已读与应用，缺失/冲突明确登记；本 Skill 不另立规则权威，不用历史聊天补正式规范。原图/规则/字段/Consumer/验收相互核对，按任务类型展开，不每任务全量读取。

原 fdkb/status/scope 命令须先确认文件/依赖存在；缺失则记录 MISSING 并定向人工定位，不安装、不重建平台，也不将 UNKNOWN 查询补写成已验证。Skill 中对 AGENTS 原 §2/§7 等引用现在对应 fd-development 的“原根 Runtime 协议”同号章节。

UI 专项的 PASS/PASS_WITH_BLOCKERS/FAIL/NOT_ENOUGH_EVIDENCE 只描述视觉/交互检查；最终任务独立审核结论沿用 fd-review 的 PASS/PASS_WITH_FIXES/REJECT/INSUFFICIENT_EVIDENCE。UI 检查不授予卡牌或 Runtime Gate。
