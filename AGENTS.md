# FD Agent 工程规范入口

所有 Agent（含临时子 Agent）开始任务先读 [READ-FIRST](docs/agent-efficiency/READ-FIRST.md) §0，再按任务类型读取相关路径。它是唯一阅读地图，各规范保留原职责。

- 采用 P2-04：A 共享 Runtime，B 内容与字段，R 临时独立审核职能；主 Agent 负责派发及规范阅读清单，前端走地图的前端路径。
- 历史聊天、记忆、任务提示词、索引和代码命中不能替代正式规范；实现与测试通过不能反向改变规则。
- 原规则、印文、明确确认且可追溯的用户裁定、字段合同、流程合同、验收规范各司其职，按 READ-FIRST §0 使用。冲突列出双方原文/版本/位置，暂停受影响写入并请项目所有者裁定。
- 缺规则、卡图、合同或 Consumer 证据时记 MISSING/INSUFFICIENT_EVIDENCE，不补造路径、效果、字段或裁定。
- 修改前明确 taskId、Owner、Base、branch/worktree、允许/禁止范围、Reservation 和验收；复用现有任务记录，不建调度系统。无授权范围或存在冲突时不写。
- Runtime 遵循“修改哪里，验证哪里；影响谁，扩展到谁”。原根文件 §1–§11 的详细协议完整迁入 [.agents/skills/fd-development/SKILL.md](.agents/skills/fd-development/SKILL.md) 的“A 线 Runtime 修复协议”，按需展开。
- Query 只读，正式状态由 Command 修改；从真实 Consumer 核对合同，不只修 Loader，不用 Legacy 绕过 Typed Runtime。
- 保留既有未提交成果；禁止 reset/clean/stash、覆盖 main、整支合并 B、未授权扩范围和无关重构。提交/推送/合并按用户明确授权。
- 沿用既有 Gate A/B/C 和 T1-T4；未经明确授权不启动完整七人 11 回合。运行中、未运行或旧 SHA 证据不能宣称 PASS。
- R 自行读取与实施者相同的权威版本、真实 Diff 和日志；不参与实现、不自行修复，发现问题交回后重审。可自动启动临时 Reviewer，不要求用户另开聊天；提示词只读不是 ACL，无法核实的隔离能力如实记录。
- 执行者不得自我最终批准。报告区分实现、单元、集成、定向 E2E、完整游戏 E2E；只做了阅读模拟不能签署 Runtime 或卡牌准入。
- Phase 3 不参与本次路由、角色、Owner、Base 或任务索引；不读取它来填规范缺口。

Orchestrator 在既有任务块附 [Normative Context](docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md)，逐项列真实文件/章节/版本/应用/缺口；不能只写“全部已读”。子 Agent 收到同一规范清单并自行读取，不继承开发者结论。仅暂停受阻部分，独立任务继续；达到授权验收后即收口。
