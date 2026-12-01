# FD A/B 双线协作合同（P2-04）

- 文档类型：流程合同
- 状态：P2-04 生效正文（2026-11-15）；本分支 §6 为待审核工程阅读补充，未自动生效
- 适用范围：A 线共享 Runtime 与 B 线卡牌内容之间的职责、文件预约、交接和冲突处理
- 权威边界：本文不定义游戏规则、字段语义、Runtime 行为或卡牌准入。与下列文件冲突时，以权威文件为准：
  - `docs/rules/FD-Game-Rules-Final.md`
  - `docs/rules/ability-fields.md`
  - `AGENTS.md`
  - `docs/plans/fd-rules-conformance-and-acceptance.md`

本合同的唯一作用是减少 A/B 两线之间的归属不清、并发改同一文件、交接缺证据和擅自解释规则。它不新增数据库、Agent 调度平台、Runtime 执行路径或第二套字段权威。

## 1. Ownership Registry

| 线 | 负责范围 | 默认文件范围 |
| --- | --- | --- |
| A | Runtime、Interpreter、Session、Resolver、Projection | `packages/rules/src/**`、`apps/client/src/**`、`apps/server/src/**` |
| B | 卡牌印文解析、字段映射、语义合同、卡牌测试 | `docs/rules/ability-fields.md`、`data/authoring/**`、`data/authoring-candidates/**`、`data/packs/**`、`packages/rules/tests/**/*authoring*.test.ts`、`packages/content/src/__tests__/**` |

机器可读归属表见 `AB-OWNERSHIP-REGISTRY.json`。该表是路由与责任说明，不是文件系统 ACL；实际允许修改的范围仍由任务登记中的 `reservedFiles` 决定。

共享合同：

- 任一方向提出 Loader 合同、字段形态、schema 或卡牌语义变更，必须先提交 Proposal。
- Proposal 由对应 Owner 审核：Runtime/Consumer 由 A 审核，字段与印文语义由 B 审核。
- 新字段与卡牌 schema 变更采用双签：A 批准 Runtime/Consumer 影响，B 批准字段与印文语义；任何一方未批准都不得实施。
- 游戏规则语义争议由项目所有者（用户）最终裁决。
- 未列入归属表的文件默认视为共享文件，必须提交 Proposal 并取得对应 Owner 审核。

## 2. File Reservation

每个任务开始修改前，必须先登记预约记录（结构见 `AB-RESERVATION.schema.json`）：

| 字段 | 必填 | 含义 |
| --- | --- | --- |
| `taskId` | 是 | 当前任务 ID |
| `owner` | 是 | `A` 或 `B` |
| `branch` | 是 | 任务分支 |
| `worktree` | 是 | 任务 Worktree |
| `baseCommit` | 是 | 任务基线 40 位 SHA |
| `reservedFiles` | 是 | 仓库相对路径，至少 1 个 |
| `reservationStatus` | 是 | `RESERVED` / `RELEASED` / `EXPIRED` / `CONFLICT` |

规则：

- 所有修改文件都必须登记预约；未取得预约，不得修改对方负责的 Runtime 热点文件。
- `reservedFiles` 必须是 POSIX 仓库相对路径：拒绝盘符、前导斜杠、反斜杠、UNC、`.`/`..` 段、空段以及任何以点或空格结尾的路径段。
- 只有 `*` 和 `**` 是通配符；`?` 和 `[]` 按字面字符处理。
- 同一文件同一时间只允许一个有效预约；冲突判断先规范化路径再比较，当前 Windows Worktree 下按不区分大小写比较。发现重叠时双方都暂停，状态置为 `CONFLICT`。
- 预约只表示文件范围，不表示规则语义、卡牌准入或 Coverage Credit 已获批准。
- 任务结束或放弃后置为 `RELEASED`；过期置为 `EXPIRED`。历史预约记录不删除、不改写。
- 预约记录随任务 Receipt 或交接记录保存，不新建数据库或调度服务。

## 3. Cross-line Handoff

交接必须使用 `AB-HANDOFF.schema.json`，不得用口头描述替代必填证据。

### B → A

必须提供：

- 卡牌 ID
- Ability ID
- 原始印文
- 现有字段映射
- 缺失 Runtime Consumer
- 最小验收案例

### A → B

必须提供：

- 已支持能力
- Consumer 状态
- 支持的字段形态
- 测试证据（命令、退出码、仓库相对日志路径、日志 SHA256、哈希已核对声明）；实际存在性和哈希由 P2 Receipt 校验器复核，不能只靠声明
- 尚未支持的限制

交接是证据输入，不是卡牌准入、Runtime 能力验收或规则裁决。字段缺失时，接收方应拒绝并按第 4 节暂停。

## 4. Conflict Resolution

出现以下任一情况，立即暂停相关任务：

1. A、B 对字段语义理解不同。
2. 双方需要修改同一文件。
3. Runtime 实现与卡牌印文不一致。
4. 出现未裁定的游戏规则。

处理流程：

1. 停止继续修改，保留当前状态、测试日志和失败证据。
2. 在交接或任务 Receipt 中记录 `conflict.trigger`、双方主张和证据。
3. 不得由 Agent 自行选择一种解释继续开发，也不得用 Legacy 路径绕过。
4. 上报项目所有者（用户）裁决；涉及规则语义时以规则正文和实际印刷卡图为准。
5. 裁决结果写入同一记录后，才能恢复任务。

同文件冲突由预约状态 `CONFLICT` 标记；任何一方都不得在冲突未裁决前继续写入。

## 5. 验证与接入

- 正常场景：归属查询、有效预约、释放/过期预约、双向交接、无冲突任务。
- 冲突场景：重叠预约、缺少交接必填项、方向与 payload 不匹配、同文件冲突、Runtime 与印文不一致、未裁定规则。
- 验证文件：`scripts/tests/agent-efficiency-ab-collaboration.test.ts`。
- 路由入口：`docs/agent-efficiency/READ-FIRST.md`。

P2-04 不修改 Runtime、卡牌内容、正式/候选卡包、字段语义、CI、P0/P1 工具或索引，也不授予任何准入或 Credit。
## 6. 工程规范读取与临时 R 职能

本合同仍是唯一 P2-04 流程合同；根 AGENTS.md → docs/agent-efficiency/READ-FIRST.md 是统一阅读入口。A 范围包括 Loader、Compiler、Interpreter、MatchSession、Resolver、Projection 及共享 Consumer，Registry 的宽路径归属不变；B 保留印文、身份、字段映射及 authoring 职责。文档字段字典不替代卡牌原图。

主 Agent 派发任务前在现有任务记录中附 Normative Context（模板见同目录 NORMATIVE-CONTEXT-MANIFEST.md），列 task/type、真实规范路径、章节/版本、已读/未读/缺失/冲突，以及如何用于当前任务；A/B/前端/R 使用相同权威来源。不能以聊天、记忆、全量已读声明或索引代替。

R 是临时独立审核角色，不是新开发线。现有 Orchestrator 可自动创建 Reviewer Subagent，不要求用户单独聊天或常驻审核者。R 自行读取原资料、同版规范、真实 Diff、测试源码/日志及交付，默认只读，不参与被审实现、不直接修复；发现问题交回后重审。开发者不得自我最终批准。平台不能核验的上下文/权限独立性保持 INSUFFICIENT_EVIDENCE；提示只读不等于 ACL。

缺失规则或冲突时按 §4 暂停受影响部分并请用户裁定，不自行创造机制。能力索引、Reservation、Handoff、Receipt、阅读清单均不授予准入/credit。引用 Schema/工具若当前 checkout 缺失，明确记录 MISSING，不冒充已校验或自行安装/补造；本修订不修改它们。

各任务修改前及交付时的实际检查要求见 READ-FIRST §2；卡牌验收九类工程检查统一在既有验收合同 §7.1。原 Ownership、双签、Reservation、冲突暂停、Gate 和测试范围继续有效，不建立 RACI 或新平台。
