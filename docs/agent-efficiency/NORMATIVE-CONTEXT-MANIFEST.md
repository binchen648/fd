# Normative Context Manifest

这是嵌入现有 Task Manifest/任务块/Receipt 说明的轻量阅读片段，不是第二套任务登记或 Validator。所有路径相对任务 worktree；外部依赖须绝对路径、来源及 hash。A/B/前端/R 复用此模板。

## 任务字段

- Task ID / Task Type（A Runtime / B 内容 / 前端 / R / 卡牌准入 / 工程治理）：
- owner / implementer 或 reviewer 身份：
- Base SHA / Candidate SHA（未冻结明确写未冻结）/ branch / worktree：
- 当前合同版本、目标 Rule/Card/Ability ID：
- 目标、实际收益、已有可复用内容、完成证明：
- 允许修改/reservedFiles、禁止范围、依赖：
- Reservation ID/存放路径/状态/核验方式（未校验写 DECLARED；缺失不得假称有效）：
- 验收标准 / 既有 Gate / 需要的检查命令（文档阅读不冒充游戏 Gate）：

## 逐项阅读记录

| 必须读取的真实文件 | 应读章节/理由 | 实际读取位置与版本/SHA256 | 实际读取状态 | 应用于本任务的要求/真实符号或证据 |
|---|---|---|---|---|
| AGENTS.md | 总入口/权限边界 | 填本 worktree 版本 | READ/NOT_READ/MISSING | 不可只填“全部已读” |
| docs/agent-efficiency/READ-FIRST.md | §0/§1 + 任务路径 | 填章节/hash | 待填 | 角色、权威、缺口 |
| 按任务逐项追加，不填整目录作为已读 | 对应章/段/图片页 | 精确路径、符号或图像 identity | 待填 | 不能用索引命中替代原文 |

## 分类型应用要求

- A：Card/Ability Contract、P1 既有能力索引或缺口、实际 Consumer、Loader/Interpreter/Session/状态机/事件、回归；给出语义到写入/重置/消费/Projection 的路径，正例/反例/边界和适用的真实 Session。
- B/准入：原规则书、原图/印文、身份、字段/Ability、Consumer、Card Acceptance；分别列 PRINT/RULE/RULING/UNRESOLVED。图不明/用户确认依据不明时待裁定，不补写效果。
- 前端：规则/Runtime/产品设计/无障碍；字段 producer/adapter/consumer、availableActions 与 legalActions、正式结果/失败反馈和后端限制；UI 隐藏不代表合法性成立。
- R：收到与实施者同一规范版本但自行读取；独立 Diff（含删除/新增/未跟踪）、测试源码和日志；负向证据、替代路径/Legacy、权限及上下文限制；缺证据不 PASS。

## 缺口、冲突与交付

| 缺失/冲突 | 双方文件/章节/原文及版本 | 影响对象 | 阻塞范围 | 提交用户的问题/恢复条件 |
|---|---|---|---|---|

- 九类历史检查：按验收 §7.1 填每项适用证据或不适用理由，不填推测 PASS。
- 未运行检查、未覆盖 Consumer、依赖尚未进入 Git 的文件：
- 命令/真实 exit code/数量/原日志/hash；阅读模拟原回复与判定：
- 独立审核记录与限制；修改后是否需要重审：
- Orchestrator 将本清单传给子 Agent；Reviewer 自行复读并登记。缺口只暂停受影响任务，不全批重复加载或全仓测试。
