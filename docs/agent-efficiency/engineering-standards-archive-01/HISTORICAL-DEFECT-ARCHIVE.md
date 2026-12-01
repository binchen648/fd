# Historical Defect Archive — 本次变更索引

Task FD-ENGINEERING-STANDARDS-ARCHIVE-01，2026-12-01。仅索引，不成为规则/准入/Registry权威。

## 已完成部分直接复用

上一隔离提交 2dc45961a36edbf4a6203e5add0ce03010eb2853 已提供根 AGENTS→唯一READ-FIRST、A/B/前端/R/准入/特殊路径、Normative Context、九类概览、四类Agent阅读模拟与重复验收入口收敛。本次从该提交建立新隔离分支，不重写根入口、不重复跑四类模拟、不重做Reviewer平台资格。

## 本次新增的唯一正文位置

| 内容 | 实际维护位置 | 本次产出 |
|---|---|---|
| 九类详细永久回归要求 | docs/plans/fd-rules-conformance-and-acceptance.md §7.2 | HDE-01–09；每项历史/正确/禁止/对象/Consumer/正负边界/Gate/现有测试/缺证据 |
| 十二类逐卡历史问题 | 同文 §7.3 | HCA-01–12；含同名多候选和无法唯一定位记录；不假称已修复 |
| A-F04与奥伯龙历史成果 | 同文 §4.1 | AF04-01–06；提交/外部测试/原规则与未决边界，不把历史PASS当当前 |
| 五项所有者明确裁定 | docs/rules/FD-Game-Rules-Final.md §16.1/§16.2 | OR-20261201-A–E；确认语义与未定身份/阶段/事件分开 |
| 未决事项 | 规则§16.3 + docs/spec/adjudication-log.md 的问题索引 | 六项明确保留PENDING_ADJUDICATION/INSUFFICIENT_EVIDENCE；另外保留AF04边界 |
| 字段四层语义 | docs/rules/ability-fields.md §15 | 印文/authoring/Runtime/展示分开，未确认字段不造新enum |
| Reviewer强制检查 | .agents/skills/fd-review/SKILL.md 新历史核对节 | 读原图、裁定、HDE、Consumer、正负测试、真实执行/反馈；主动报告模式但不扩修复范围 |
| 阅读入口增量 | docs/agent-efficiency/READ-FIRST.md §8 | 指向上述章节，不再造一张阅读地图 |

本目录两份 CSV 是这些正文的追溯导出，不维护另一份可竞争规则。OWNER-RULING-TRACEABILITY.csv 有5项有限确认+6项未决；HISTORICAL-REGRESSION-TRACEABILITY.csv 有9 HDE+12 HCA+6 AF04。

## 来源与状态

确认来源：项目所有者本任务附件§二.4 A–E；原字节SHA256为64D3803FEA70361CD2D5FDF8009A83137F23E76A6A0EA3DFFE1C550C2A54DF68，外部保存OWNER-TASK-AS-RECEIVED.txt。已归档文字不依赖后续Agent回看聊天。

十二类表现来自本次任务§三；具体身份另以当前可读候选/历史库存/条款定向定位。Legacy、整角色图、历史报告都不是实际印文/当前修复证据。恢复六次、无印刷0/0、费用威力冲突、被动进攻击区四类未给可唯一绑定的目标，明确UNKNOWN。未删除这些记录，也未猜一个相似卡替代。

AF04提交真实可读但不在当前基线，后续奥伯龙历史证据包含fixture/生产未闭合限制。没有把这些结果写成当前主线已通过。可读原始研究保存在 D:/fd-validation/fd-engineering-standards-archive-20261201-evidence/。

## 交付与边界

实际规范Diff及范围见 DOCUMENT-CHANGE-MANIFEST.md，检查与未完成证据见 DOCUMENT-ACCEPTANCE-REPORT.md。只修改文档/CSV，不改代码/卡牌生产数据/测试/Receipt或平台。分支候选等待所有者审核，不自动合并主线。
