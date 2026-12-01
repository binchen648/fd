# Document Change Manifest

Task FD-ENGINEERING-STANDARDS-ARCHIVE-01。
Base：2dc45961a36edbf4a6203e5add0ce03010eb2853。
Branch：codex/fd-engineering-standards-archive-01。
Worktree：D:/fd-validation/fd-engineering-standards-archive-20261201。
状态：文档候选，等待项目所有者审核；未合并/推送。

## 本任务边界与规范上下文

任务类型=工程文档/有限所有者裁定归档；owner=本任务Orchestrator。用户授权在隔离worktree实际编辑文档，目标是补全非重复内容。收益是正式保存裁定、历史模式与回归义务；复用既有入口、验收/问题记录与上一轮阅读验证，不新建平台。
已读根AGENTS、READ-FIRST通用/角色路径、fd-preflight/review、规则§8/§9/§11/§16、字段§2/§11/§15及现有验收§4/§7/§18/§23；原始Task附件为本次明确确认来源。逐卡与AF04来源由两个只读子Agent定向定位，旧历史SOURCE_HIT不升级为当前修复。
允许/reservedFiles为下列六个现有规范及本目录五项归档交付。作为当前授权任务块记录DECLARED范围，不冒充缺失Schema已验证的Reservation。
禁止=Runtime/客户端源码、卡牌数据/印文文件、测试实现、Receipt Schema/Validator、平台配置及主线；未定裁定不得补造。只改规则文档中的明确确认范围，保留阶段/事件待决。

## 逐文件Diff摘要

| 文件 | 原因/实际修改 | 影响 |
|---|---|---|
| docs/plans/fd-rules-conformance-and-acceptance.md | 原§7.1概览收敛为指向§7.2正式HDE；增加9项完整要求、§7.3十二类逐卡记录、§4.1六项历史成果核验 | A/B/前端/R的永久检查，不新建Gate/测试实现 |
| docs/rules/FD-Game-Rules-Final.md | 原§16结构后增加来源、5项有限裁定与6项未决；原通用规则不重写 | 只在确认对象/维度上优先；地利阶段、反应事件等仍未定 |
| docs/rules/ability-fields.md | 增§15八类四层映射；保留既有字段正文 | 不造字段/enum，ability_only仍须核实际支持 |
| .agents/skills/fd-review/SKILL.md | 附加强制原图/裁定/HDE/Consumer/正负/反馈检查 | 未提到历史模式也需报告，不凭测试存在PASS |
| docs/spec/adjudication-log.md | 在既有问题记录附确认正文定位与未决索引 | 不复制第二套规则正文，不覆盖旧裁定历史 |
| docs/agent-efficiency/READ-FIRST.md | 仅新增§8增量索引 | 原地图不重写，入口/四类模拟复用 |
| 本目录 HISTORICAL-DEFECT-ARCHIVE.md | 变更索引/去重说明 | 不成为新权威 |
| 本目录 DOCUMENT-CHANGE-MANIFEST.md | 本任务授权范围/Diff/回滚 | 任务交付记录 |
| 本目录 OWNER-RULING-TRACEABILITY.csv | 5确认+6未决映射 | 追溯导出，不能单独授予裁定/准入 |
| 本目录 HISTORICAL-REGRESSION-TRACEABILITY.csv | 9 HDE+12 HCA+6 AF04映射 | 当前状态/缺证据清晰保留 |
| 本目录 DOCUMENT-ACCEPTANCE-REPORT.md | 内容、链接/范围和复核证据 | 文档验收限制 |

原AGENTS、P2合同/Registry、NCM模板、兼容Rule Conformance入口、前端源码均未改动。不把原D:/fd中尚未提交的规则版本覆盖到本分支；以已交付的2dc基线增量保存本次确认，原工作区所有未提交成果保留。

## 验收和回滚

检查详细要求字段齐备、owner裁定/未决边界、CSV行数/状态/规范定位、真实链接与Git范围；新临时子Agent只读核验本次六文件正文，无需重复旧四类阅读测试。没有运行游戏、构建或测试；HDE/HCA归档不等于回归已执行。
回滚只选择性revert本次隔离提交，保留历史来源/旧报告；不reset/clean/stash原工作区、不自动合并或覆盖主线。若仅裁定更新，保留旧确认来源并按原§16变更，不静默删历史。
