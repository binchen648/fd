---
name: fd-preflight
description: Use at the start of any FD task to classify the task type, load the minimum required context through fdkb, and declare the task block (scope, forbidden scope, acceptance, Gate) before a single file is edited.
metadata:
  short-description: Classify task, load context, declare scope
---

# FD Preflight

入口 Skill。目标是**在动手前把边界定死**，而不是先读一堆文件再想。

## 何时用

- 任何会改文件、跑测试、出结论的 FD 任务开始之前。
- 用户给的指令含糊、跨线、或涉及 `packages/`、`apps/`、`data/`、`knowledge/`。

不用于：纯咨询、单次只读问答。

## 步骤

1. **判定任务类型**：根 AGENTS.md → READ-FIRST §0/§1，再使用 §2 对应路径与 §4 首读表；不再引用旧根 §14.1。
2. **看现状**：先核实工具存在，缺失按 READ-FIRST §1 人工记录；工具存在时，`node tools/fdkb.mjs status` 取仓库计数、任务状态、索引新鲜度。它不等于 `scripts/agent-efficiency/status.ts`，两者不互相替代。
3. **取上下文**：工具存在时，有 taskId 就 `node tools/fdkb.mjs find <taskId> --context=developer`；审核方用 `--context=reviewer`。查不到证据写 `UNKNOWN`，不要静默取第一条命中。
4. **声明任务块**：taskId、baseCommit（HEAD 实测值）、branch、允许修改范围、禁止范围、验收标准、需要跑哪些测试、Gate 等级。
5. **选后续 Skill**：开发走 `fd-development`，审核走 `fd-review`，收口走 `fd-verification`。按需加载，不要四连全跑。

## 硬约束

- 任务块没写清之前，不改任何文件（`AGENTS.md` §2）。
- `SOURCE_HIT` 不等于运行时可达；`unsampled`/`degraded` 不等于 clean；索引 HEAD 漂移且无内容级证据时是 `UNKNOWN`。
- 保护工作区既有改动：禁 `git reset`/`clean`/`stash`，提交需明确授权。

## 复用

- `fd-project-handoff`：需要先建立项目基线、确认规则/内容/Git 现状时。
- `systematic-debugging`：任务由失败日志驱动时，先复现再定位。

## 产出

任务块 + 本次要执行的命令清单 + Gate 判定 + 明确的“不在范围内”列表。

## 规范上下文（P2-04）

开始先读本 worktree 根 AGENTS.md → docs/agent-efficiency/READ-FIRST.md §0/§1/§2 对应路径；在既有任务块使用 docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md。列真实文件、章节/版本、已读与应用，缺失/冲突明确登记；本 Skill 不另立规则权威，不用历史聊天补正式规范。原图/规则/字段/Consumer/验收相互核对，按任务类型展开，不每任务全量读取。

原 fdkb/status/scope 命令须先确认文件/依赖存在；缺失则记录 MISSING 并定向人工定位，不安装、不重建平台，也不将 UNKNOWN 查询补写成已验证。Skill 中对 AGENTS 原 §2/§7 等引用现在对应 fd-development 的“原根 Runtime 协议”同号章节。
