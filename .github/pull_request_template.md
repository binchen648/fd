# PR 交付说明

## 本次解决什么

- Task / Owner / 分支 / Base SHA / 验证 HEAD：
- 真实现象、最小复现、根因、共用修复入口：
- 改动域/文件、预约状态、增量差集、明确不做什么：
- [根总纲](https://github.com/binchen648/fd/blob/main/AGENTS.md)与本次适用分册：[规则/投影](https://github.com/binchen648/fd/blob/main/docs/engineering/rules-and-projection-redlines.md) · [V3](https://github.com/binchen648/fd/blob/main/docs/engineering/v3-frontend-redlines.md) · [协作/CI](https://github.com/binchen648/fd/blob/main/docs/engineering/workflow-and-ci-standards.md)。

## 证据（不适用写原因，未跑写 NOT_RUN）

| 检查 | 命令/环境/席位/同局恢复点 | 结果：红→绿、计数/耗时/未覆盖 |
| --- | --- | --- |
| tsc / 客户端构建 / 定向 / tiers:check / fast | | |
| 正常、边界/幻影、无效、三端原始载荷 | | |
| 逐定义动态 / 浏览器真实点击 / WebSocket | | |
| 不中断 / 待选恢复 / 结算后 Token 重连 | | |
| 本地 workerd / 公网 DO 跨进程（分开） | | |

- 权威写入与授权受众：源、顺序、实际差值、去重、旧档缺证据如何处理？
- 对应回归：临时效果/牌寿命、隐私历史、位移/暗置、特殊候选、三端、资源为 0，哪些与本次有关？
- 涉及投影枢纽或大范围跨端时，是否建议添加 `run-full-tests`？未触发/未注入 CHM 层不得报通过。
- 旧预期/夹具是否变更？有授权的改动列出原因；无关断言不得改。
- **共用闸口（适用时必填）**：合法动作/候选 → 提交及二次确认复核 → 权威支付/结算 → 投影/回执。列对应函数和适用范围，区分阶段发动、普通打出、强制触发，以及令咒实际使用和资源支付。
- **新增内容／机制（适用时必填）**：按[准入必检](https://github.com/binchen648/fd/blob/main/docs/engineering/rules-and-projection-redlines.md#新卡新事件准入必检工程合同不增添规则裁定) 列复用入口与真实正负、恢复证据；无新增内容或机制写不适用原因。
- **反例证据（适用时必填）**：拒绝/放弃、封阶段或关牌、余额或令咒不足、陈旧确认不发生支付或状态变化；待选恢复与重放不重复；分开写本人/对手/观战和真正采用的回执差值。证据缺失标 NOT_RUN 或 INSUFFICIENT_EVIDENCE，不拿自检替代独立审核。

- 剩余风险、冻结/待证、未覆盖的动作与环境；独立审核证据及其边界：

## 既有专项审核与机器清单

以下原结构保持不变。按现行 CI 的适用范围填写；普通任务不伪填 Phase 3 角色、SHA 或独立审核结论，实际适用的门禁不得绕过。

## Role and Task

- Role:
- Task ID:
- Dependencies:

## Phase 3 Task Manifest

```json phase3-task-manifest
{
  "schemaVersion": "fd-phase3-promotion-manifest-v2",
  "role": "I",
  "taskId": "P3-...",
  "prType": "promotion",
  "base": {
    "ref": "main",
    "sha": ""
  },
  "head": {
    "ref": "",
    "sha": ""
  },
  "dependsOnPrs": [],
  "affectedAbilityIds": [],
  "runtimeBehaviorChanged": false,
  "rules": {
    "source": "",
    "referenceCommit": ""
  },
  "review": {
    "sha": "",
    "reviewer": "github:binchen648",
    "reviewThread": "https://github.com/binchen648/fd/pull/000#issuecomment-000",
    "evidencePath": "docs/reviews/phase3/P3-...-review.json",
    "evidenceSha256": "",
    "conclusion": "",
    "reviewedCandidateSha": ""
  },
  "synchronization": {
    "sha": ""
  },
  "migrationCounts": {
    "mainline": 0,
    "recovery": 0,
    "candidate": 0
  },
  "tests": [
    {
      "command": "",
      "result": ""
    }
  ],
  "uncoveredScenarios": ["None declared."],
  "knownBlockers": ["None declared."],
  "zeroMigrationCredit": false,
  "reverifyOnUpstreamHeadChange": true
}
```

## Required Evidence

- Base SHA / Head SHA:
- Dependency PRs:
- Affected ability IDs:
- RuntimeBehaviorChanged:
- Rules source and Reference commit:
- R review SHA, reviewer, thread, evidence path/digest, and conclusion:
- R reviewed candidate SHA:
- A synchronization SHA:
- Mainline migration count:
- Recovery migration count:
- Candidate migration count:
- Test commands and results:
- Uncovered scenarios:
- Known blockers:
- Promotion is zero migration credit:
- Upstream HEAD changed after validation:

## Reviewer Notes

- Independent reviewer:
- Latest reviewable push approved:
- Conversation resolution complete:
