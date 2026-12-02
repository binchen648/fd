---
name: fd-review
description: Use for independent read-only review of an FD change, to take Reviewer Context yourself, read the real diff, re-run the decisive checks, and return PASS, PASS_WITH_FIXES, REJECT, or INSUFFICIENT_EVIDENCE with numbered findings.
metadata:
  short-description: Independent read-only review
---

# FD Review

审核 Skill。**只读**，且**不继承开发方结论**。

## 何时用

- 开发方提交改动与证据后。
- 需要判断“改得对、改得全、没改坏”。

不用于：替开发方改代码（发现问题交回实现方）。

## 步骤

1. **自取上下文**：`node tools/fdkb.mjs find <taskId> --context=reviewer`。查不到就写 `INSUFFICIENT_EVIDENCE`，不要靠聊天记录补。
2. **自读真实 diff**：`git diff` / `git diff --no-index`，含未跟踪文件。以字节和哈希为准，不以作者叙述为准。
3. **核对范围**：改动是否全在声明范围内；有没有顺手改的无关文件；有没有删测试或降断言。
4. **复算关键证据**：受 `AGENTS.md` §7 约束，同一 SHA 的同一测试集合已有有效证据时，只复算关键子集与退出码，不要求整集重跑；旧 SHA 的结果不能证明新 SHA。
5. **查语义**：规则语义、遗漏 Consumer、新增执行路径、状态副作用、原子性/幂等/回滚、恢复合同。
6. **给结论**：`PASS` / `PASS_WITH_FIXES` / `REJECT` / `INSUFFICIENT_EVIDENCE`，附编号 findings 与逐条处置建议。

## 判定线

- 阻塞项（B*）：会导致错误行为、越权、伪证据、无法回滚。
- 一般项（F*/N*）：表述、证据缺口、可读性、可维护性。
- 只有全部阻塞项闭合，且一般项已登记处置，才写 `PASS`。

## 复用

- `code-review`：Standards 与 Spec 双轴并行审阅，适合大 diff。
- `verification-before-completion`：审核方自己复算时，同样要“先证据后结论”。
- `fd-game-ui-review` / `fd-runtime-contract-guard`：涉及 UI 与 Runtime 合同时追加。

## 产出

结论 + findings 表（编号/问题/证据/处置）+ 复算命令与退出码 + 未核验项（明确写“未核验”，不写“应该没问题”）。

## 规范上下文（P2-04）

开始先读本 worktree 根 AGENTS.md → docs/agent-efficiency/READ-FIRST.md §0/§1/§2 对应路径；在既有任务块使用 docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md。列真实文件、章节/版本、已读与应用，缺失/冲突明确登记；本 Skill 不另立规则权威，不用历史聊天补正式规范。原图/规则/字段/Consumer/验收相互核对，按任务类型展开，不每任务全量读取。

原 fdkb/status/scope 命令须先确认文件/依赖存在；缺失则记录 MISSING 并定向人工定位，不安装、不重建平台，也不将 UNKNOWN 查询补写成已验证。Skill 中对 AGENTS 原 §2/§7 等引用现在对应 fd-development 的“原根 Runtime 协议”同号章节。

审核必须自行复读与实施者同版规范、卡图/规则/字段，检查负向测试及其原日志、Alternative Runtime Path、Legacy Bypass、Projection 和未跟踪/删除内容。缺证据返回 INSUFFICIENT_EVIDENCE；PASS_WITH_FIXES 不作最终通过，修复并新候选后重审，历史报告保留。
临时 Subagent 可按批次审成熟内容，但每卡单独结论；不要求用户新开聊天。不同运行名称、提示词只读不能证明独立性。阅读测试仅证明阅读/应用能力，不授予正式平台资格或卡牌准入。

## 历史缺陷与已确认裁定核对（强制）

按根入口获取与实施者同一版规范，自行读取原规则/原始卡图与印刷文本、FD-Game-Rules-Final.md §16.2 已确认特殊裁定及 §16.3 未决边界，再对照验收规范 §7.2 HDE-01–HDE-09 与 §7.3 逐卡记录。逐项给适用证据或不适用理由，不能只填“全部已读”。

实际 Consumer（含替代/效果/Legacy）、正向/负向/边界测试、原始命令/退出码/日志和玩家可见反馈都必须核对；测试文件存在、静态命中、开发者自评、旧 SHA 通过都不是解决证明。发现 HDE 历史模式时，即使任务未提及，也须报告编号、文件/行号、影响面与证据；独立问题登记，不替执行者擅自扩大修复范围。

没有证据或存在未决裁定保持 INSUFFICIENT_EVIDENCE/PENDING_ADJUDICATION；不得自行修卡/改规则。修复需新候选并重审，保留旧记录。本文不改变平台资格、不把临时子 Agent 的意见升级为未获证明的隔离 PASS。
