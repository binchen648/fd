---
name: fd-verification
description: Use before claiming an FD task is done or passing, to run the declared checks, record real exit codes and counts, judge the Gate level, and state explicitly what remains unverified.
metadata:
  short-description: Run checks, record evidence, state gaps
---

# FD Verification

收口 Skill。**先证据，后结论**；没跑过的不要写成通过。

## 何时用

- 开发与审核都结束后，准备向用户宣布完成。
- 需要判定 Gate 等级、需要写交付报告的“测试与证据”一节。

不用于：仍在调试中、结论未定的时候。

## 步骤

1. **列出该跑什么**：任务块里声明的测试集合 + 直接被改文件的依赖测试 + 类型检查/构建（若相关）。不要顺手全量 CI。
2. **真跑**：记录命令、退出码、用例数（pass/fail/skip）、耗时、日志落盘路径。
3. **判定 Gate**：Gate A 局部组件；Gate B 多模块集成（真实 MatchSession）；Gate C 端到端链路。普通改动不做七人 11 回合。
4. **写清未验证项**：没跑的、跑不了的、只跑子集的，逐条写明原因，不用“应该没问题”替代。
5. **核对工作区**：HEAD、branch、`git status --porcelain` / `--short -uall` 行数、被保护文件哈希未变、没有越界写入（含 ignored 目录）。
6. **给出终态**：可复现的哈希（生成物、关键输入）+ 一句结论，结论不得超越证据。

## 纪律

- 同一 SHA 的同一测试集合不重复跑；换了内容就重跑受影响子集。
- 旧 SHA 的结果不能证明新 SHA（`AGENTS.md` §7）。
- 测试仍在运行时不报 PASS；失败先修当前范围内的问题，不删测试、不降断言。
- Receipt 未运行 Validator 就不算 `VERIFIED`；`SOURCE_HIT` 不算运行时可达。

## 复用

- `verification-before-completion`：证据先于声明的完整检查清单。
- `fd-project-handoff`：需要重新确认基线时。

## 产出

测试命令 + 真实结果（数字 + 退出码 + 日志路径）+ Gate 判定 + 未验证项 + 工作区状态 + 生成物 SHA256。

## 规范上下文（P2-04）

开始先读本 worktree 根 AGENTS.md → docs/agent-efficiency/READ-FIRST.md §0/§1/§2 对应路径；在既有任务块使用 docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md。列真实文件、章节/版本、已读与应用，缺失/冲突明确登记；本 Skill 不另立规则权威，不用历史聊天补正式规范。原图/规则/字段/Consumer/验收相互核对，按任务类型展开，不每任务全量读取。

原 fdkb/status/scope 命令须先确认文件/依赖存在；缺失则记录 MISSING 并定向人工定位，不安装、不重建平台，也不将 UNKNOWN 查询补写成已验证。Skill 中对 AGENTS 原 §2/§7 等引用现在对应 fd-development 的“原根 Runtime 协议”同号章节。
