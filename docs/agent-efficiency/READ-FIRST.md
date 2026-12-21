# FD Agent READ-FIRST

唯一工程规范阅读地图。根入口 AGENTS.md；本文只路由与明确应用要求，不重新定义游戏规则、字段或准入。仅 P2-04 A/B/R，Phase 3 排除。

## 0. 通用必读与权威

所有任务先读根 AGENTS.md、本文 §0/§1、对应 §2 路径，以及：
- docs/agent-efficiency/AB-COLLABORATION-CONTRACT.md §1/§2/§4：Owner、全部修改预约、共享 Proposal/双签、冲突暂停。
- docs/agent-efficiency/AB-OWNERSHIP-REGISTRY.json：文件归属；未列文件仍视为共享，不是自由写入。
- docs/plans/fd-rules-conformance-and-acceptance.md §2/§3/§17/§18：实现与验收分开，证据链、Gate 和负向证据。
- docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md：在现有任务记录填写逐项实际读取证据，不另建任务系统。

| 文件/来源 | 权威职责及阅读目的 | 限制 |
|---|---|---|
| docs/rules/FD-Game-Rules-Final.md | 项目通用规则；按目标章节读取 | 不证明已实现，必须记录实际版本 |
| docs/rules/Fate_Domination 基础规则【墨水修订1版】.docx、docs/rules/Fate_Domination FQA.docx、docs/rules/3X模式规则.txt、docs/rules/玩家回合流程和关键词.txt | 原始规则来源；DOCX 引段落，TXT 引行 | 与定稿矛盾列出处交用户，不自行改规则 |
| 目标卡原图/印文记录 | 核对具体身份、印刷条款、来源映射 | OCR/legacy JSON/文件名不能代替实际看图 |
| docs/spec/adjudication-log.md | 按条查 decided/tbd 和确认依据 | decided 标签不自动证明用户确认；tbd 不实施，特殊裁定不推广 |
| docs/rules/ability-fields.md | authoring 字段/组合语义字典 | 机器实现描述不覆盖卡面/规则，图不明不能猜字段 |
| P2-04 合同/Registry | A/B 文件、交接、冲突及 R 职能 | 不授予规则裁定、Runtime 能力、Coverage Credit 或卡牌准入 |
| docs/plans/fd-rules-conformance-and-acceptance.md | §4/§5 Rule Conformance；§7 Card Acceptance；验证要求 | 示例 PASS 表不是当前结果；无需第二套合同 |
| 源码、测试、能力索引 | 定位实际生产路径与实现证据 | SOURCE_HIT 不等于可达或测试通过 |
| 前端 PRODUCT/DESIGN/Skills | 呈现、交互、无障碍和状态保护 | UI 不决定合法性、费用或结算 |
| 历史报告、聊天、快照 | 按任务定向查询历史线索 | 不能替代当前 Git、原规则、印文或确认裁定 |

冲突必须列双方原文、路径、章节、版本及影响 Card/Ability/Consumer，暂停受影响写入，请项目所有者裁定；其它独立工作继续。缺来源记 MISSING、无运行证据记 INSUFFICIENT_EVIDENCE，不猜规则。先定向查目标，不全库扫描。

## 1. 启动事实与缺失依赖

每次核实实时 branch、完整 HEAD、工作区、本地可见 origin/main，及任务 Base/Owner/允许文件/Reservation。不得用 §7 冻结数字代替现状。下列缺失项是原盘点快照，不代替当前 checkout 核实；分支候选在合并前不得声称主线已接入。

历史盘点标记以下入口为缺失；核实本次 checkout 前，不得宣称可运行：
- tools/fdkb.mjs、knowledge/INDEX.md、knowledge/README.md：原工作区为未跟踪工具/资料；若任务环境确有工具，可先 status 再按 taskId 查询 developer/reviewer context；UNKNOWN 不推断。没有语义服务时使用定向 Markdown/源码搜索，不声称已 RAG。
- scripts/agent-efficiency/status.ts、scope.ts、registry.ts：本分支 MISSING；人工列受影响文件/检查，不用 npx 安装补齐。§3 原命令仅适用于工具实际存在的环境。
- docs/agent-efficiency/CAPABILITY-INDEX.json：本分支和原 D:/fd 均 MISSING；A 维护的 P1 现有索引在外部 D:/fd-validation/fd-ab-integration-20261116-wt/docs/agent-efficiency/CAPABILITY-INDEX.json。只读参考，核对生成 SHA/状态，不能凭 TEST_EXISTS 宣称当前支持；不另建 Registry。
- AB-RESERVATION.schema.json、AB-HANDOFF.schema.json、RECEIPT.schema.json 与 Receipt Validator：本分支 MISSING。本次不改它们；正文引用不等于已接入，相关机器校验证据不足。现有任务记录只能记声明，不能冒充已验证预约/交接。
- apps/client/AGENTS.md、docs/plans/2026-11-04-b-line-field-regularization-handover.md：本分支 MISSING，不能当作可完成的必读入口。后者历史 B 原则不替代现有字段与规则。
- PRODUCT 引用的 docs/plans/2026-08-31-fd-desktop-ui-reference-design.md 与 docs/plans/2026-08-31-fd-universal-card-inspection-design.md：实际缺失。当前可读设计是 apps/client/PRODUCT.md 与 DESIGN.md。
- 已复制卡图在 apps/client/public/assets/fd/real/chm-used/servants/；原 chm-extract 在本分支缺失。通过 apps/client/src/state/fd-asset-manifest.ts 的 ID 映射查实际图，不能按技能序号猜图片序号。

字段字典另引用动态卡面方案 docs/plans/2026-11-06-dynamic-card-face-formulas.md 和历史字段反向索引 docs/audits/epic01/FD-ABILITY-FIELD-SKILL-INDEX-2026-11-05.md：本 checkout MISSING，原工作区未跟踪；公式任务须先定位确切依赖，历史索引不能宣称当前覆盖。

主 Agent 派发同一份真实规范路径、章节、版本/hash 和验收清单给执行者与 R；不向 R 传开发者自评/PASS 建议。缺失只阻塞依赖该证据的结论；独立已授权定位继续。Skill 是方法，不能自带新规则。

## 2. 按任务读取并应用

下表仅在 §0/§1 和对应角色路径之上补充按改动域必读的分册；根 [AGENTS.md](../../AGENTS.md) 是总纲，本文仍是完整阅读地图。分册是工程约束，不替换印文、裁定、P2-04 或准入依据。

| 改动域 | 必读 |
| --- | --- |
| 规则、威力、权威回执、各视角及恢复 | [规则与投影红线](../engineering/rules-and-projection-redlines.md) |
| V3 合法动作、私牌、播报、Buff、卡图与桌面布局 | [V3 前端红线](../engineering/v3-frontend-redlines.md) |
| 基线、预约、资产、CI、DO 性能与证据分级 | [协作与门禁](../engineering/workflow-and-ci-standards.md) |

### A — Runtime

读 .agents/skills/fd-preflight/SKILL.md 的范围声明，再读 .agents/skills/fd-development/SKILL.md 中原 Runtime 协议。核对目标 Card/Ability 字段合同（ability-fields §2 activation/responseWindow/visibility、§3 effects 及对应 condition/limit/lifecycle）、验收 §7/§8/§11/§13、P2 Ownership/Reservation。
再读 packages/rules/src/ability/loader.ts、interpreter.ts、types.ts、packages/rules/src/match-session.ts 相关函数、状态机/事件源、真实 Consumer 及回归。索引缺失记 UNKNOWN，不能说索引验收完成。
修改前给出“需求原文/合同 → Loader/Interpreter → Session/Consumer → 状态/事件/Projection → 正反向测试”的符号级路径。验收证明实际路径、Owner、scope、失败/取消/回滚和适用恢复，组件通过不替代集成。
Counter 例：types.ts 的 RoundPlayCounters/账本，interpreter.ts 的 recordManaSpent/advanceAbilityPhase/playBatch，match-session.ts 的 dispatch/下一轮准备入口；读 packages/rules/tests/regression/mana-spent-counter.test.ts 和 attack-play-classifier-regression.test.ts，检查断言是否真的证明归属/事件/重置。不得凭标题认定生命周期覆盖。

### B — 内容

读规则正文对应章、docs/spec/servant-recognition-workflow.md 的来源核对流程、目标卡原图/印文、docs/spec/adjudication-log.md 相关条目、ability-fields 和验收 §7/§11/§13/§18。
从目标 authoring 找身份/ability/source，复核 Consumer 合同。逐条标 [PRINT] 印文、[RULE] 规则、[RULING] 有用户确认出处的裁定、[UNRESOLVED] 未定解释。不得补效果；不确定暂停该卡语义并询问用户。
先复用文本化 JSON/字段组合，原图仅按目标定向核对，不全图库预读；最终准入不能跳过来源。缺 Consumer 按 P2 §3 交接，不改 Runtime 热点。

### 前端 — 状态/交互/反馈

读 apps/client/PRODUCT.md、DESIGN.md 的操作/反馈/权限与无障碍；再读 .agents/skills/fd-rules-to-ui/SKILL.md、fd-runtime-contract-guard/SKILL.md、fd-game-ui-review/SKILL.md 的 workflow/状态/交互检查。
同时读规则对应章节、验收 §9/§16/§18，及生产链：packages/rules/src/ability/interpreter.ts 的 legalActions → match-session.ts 的 projectToClientState → match-room.ts → apps/client/src/state/match-room-client.ts → remote-room-fixture.ts → pages/MatchTable.tsx、components/CardInspectionOverlay.tsx；命令回 App.tsx → apps/server/src/match-server.ts → MatchSession 再校验。
remote-room-fixture.ts 从 Session legalActions 生成 availableActions，并可从 battleParticipation.canDeclare 追加选项；它不是 packages/rules/src/projection/player-match-view.ts 中同名 availableActions 的同一接口，不拼接假调用链。
记录字段来源、local/remote、阶段/玩家选择、pending/成功/拒绝反馈和恢复/旧 revision。隐藏按钮不能代替后端限制；动画完成不是正式成功；缺状态字段提交 Runtime Gap，不编 API。桌面产品目标与 UI Skill 的审核尺寸分别记录。

### R — 临时独立审核

与实施者用同一权威版本，但自行读原规则、卡图/印文、字段、任务合同、真实 Diff（新增/未跟踪/删除前内容）、测试源码/日志、交付。
读 .agents/skills/fd-review/SKILL.md 与验收 §18/§23；检查范围、负向证据、Consumer、Alternative Runtime Path、Legacy Bypass、Projection。缺图/负例/日志必须指出，不凭实现者总结 PASS。
可自动启动临时 Reviewer，不需要用户新建聊天。显式不继承实现者结论；提示词只读不是权限隔离。平台不能证明独立性则报告 INSUFFICIENT_EVIDENCE，阅读模拟不是正式资格验证。发现问题交实现者后重审，保留旧结论。

### 卡牌准入

B 路径 + 验收 §4/§5 Rule Conformance、§7 Card Acceptance、§17/§18、§20 Golden Cards、§23 Reviewer，按需读 docs/plans/fd-golden-card-and-flow-acceptance-plan.md 的全链目标。
逐卡绑 ID、来源/语义/Trigger/Cost/Limit/Lifecycle/Negative/Projection/Scenario、候选/日志/审核。图像示例：data/authoring/servants/servant.drake.json 的 source 与 fd-asset-manifest.ts → apps/client/public/assets/fd/real/chm-used/servants/servant-drake/01.png；同批/分批回归 packages/rules/tests/drake-authoring.test.ts。这不是该卡准入。
可选语义读规则 §11.3、原 玩家回合流程和关键词.txt，再查字典 optional_trigger；不能因某 JSON 写 passive 就认定印文强制触发。缺图或未确认裁定不可准入。

### 特殊规则与跨模块

读验收 §8 Result Binding、§11 Event/Trigger、§13 Lifecycle、§16 Projection/恢复；适用时读 docs/plans/fd-effect-result-binding-plan.md 的基础设施/生产接入区别。
Counter 必查事件范围、归属实体、作用域、重复事件、创建/更新/重置/过期/恢复；同批与额外出牌核查 batch 隔离。九类工程检查统一在验收 §7.1，逐项给证据/不适用理由，不新增门禁或新卡牌裁定。
## 3. Gate 与测试层级

| 层级 | 含义 | 默认执行 | 对应 Gate |
| --- | --- | --- | --- |
| T1 | 直接单元/合同测试 | 是 | Gate A |
| T2 | 受影响 Consumer 集合 | 是 | Gate A |
| T3 | 真实 `MatchSession` / 多模块集成 | 仅受影响集合 | Gate B |
| T4 | 完整对局、11 回合、浏览器/恢复链路 | 需明确批准 | Gate C |

生成计划（只生成，不执行）：

```text
npx tsx scripts/agent-efficiency/scope.ts --files <path>[,<path>...]
npx tsx scripts/agent-efficiency/scope.ts --base <sha> [--head <sha>]
npx tsx scripts/agent-efficiency/scope.ts            # 默认读工作区
```

`--base` 无 `--head` 时按“工作区 vs 基线”计算，并并入未跟踪文件；指定 `--head` 时只比较两个提交。

规则：

- 普通单卡任务默认只到 T1/T2，不自动进入 11 回合。
- `npm test` 会跑根 vitest 全量，其中包含 11 回合/完整对局用例：`match-session.test.ts`、`complex-skills-regression.test.ts`、`full-match-closure.test.ts`、`multi-seed-match.test.ts`、`state-invariants.test.ts`、`servant-ownership.test.ts`、`mana-spent-counter.test.ts`、`terrain-bonus.test.ts`。这些只属于 T4。
- `test:ci` 不是完整测试：它通过 `--exclude` 跳过 6 组用例，且不运行 client、server、Playwright。
- `scope.ts` 无法确定影响面时会输出 `[needs review]`，不得据此自动扩大到全量测试。
- `--files` 指向不存在或非文件路径时 Fail-Closed：向 stderr 报错、退出码 2、stdout 不输出任何测试计划；删除文件请用 `--base <sha>` 计算。
- `--base` 与默认工作区模式需要可读的 Git 工作树：目录不是 Git 仓库、Git 不可用或 Git 命令失败时 Fail-Closed，向 stderr 报错、退出码 2、stdout 不输出任何测试计划；`--files` 模式不需要 Git。
- `--files`、`--base`、`--head` 缺少取值，或 `--head` 未与 `--base` 同时使用时 Fail-Closed：stderr 报错、退出码 2、stdout 不输出任何测试计划。
- `--base` 删除文件时从基线版本读取原始内容，保留原 import 依赖，并把仍引用该文件的测试列入 T1/T2；删除测试或非源码文件仍只输出 `[needs review]`。
- 传播深度：ability-contract / interpreter / tools / package-surface 为 0；schema / visibility 为 1；projection 为 2；其余 Runtime 为 1。visibility 影响一跳到投影与客户端测试；projection 影响两跳到客户端视图测试。
- schema / visibility 影响超过 25 个测试、projection 超过 40 个测试时，完整影响清单保留在 `[T2 review-only (manual, no command)]`，但转为人工审核，不生成 T2 批量执行命令。review-only 具有粘性：同一次多文件变更中，后续变更不会把该测试重新送入 T2；若同一测试又被另一变更直接覆盖为 T1/T3，它仍可在 T1/T3 执行，但 review-only 记录保留（计数可与 T1/T3 重叠）。review-only 不计入自动 T1/T2 数量上限。
- 真实 `MatchSession` 驱动测试（`restoreSession`、`runUntilRoundEnd`、`runUntilHumanInputOrRoundEnd`、`serializeSession`）在状态域变更时识别为 T3；含 `runFullMatch` 或 `maxRounds >= 8` 的测试始终只进 T4。
- 不重复跑同一 SHA 的同一测试集合；只改受影响的模块就只做对应类型检查/构建。


以上原工具命令仅在 §1 核实工具和依赖存在后使用；本分支缺失不触发安装。最小链路检查不等于完整 11 回合。
## 4. 任务类型首读表

主路由见 §2；A/B/前端/R 复用同一 Normative Context 模板。候选/生成物命令须核对当前 package.json；MISSING 不能假称运行。文档治理以路径引用检查和四类阅读模拟验证，不运行游戏。咨询按需查，不加载整个库。

## 5. 历史检索

历史 audits/reports、快照、外部工作树、legacy JSON、generated 只按确切任务定向查；不替代现行规则/裁定或实时状态。docs/rules/fd-rules-conformance-and-acceptance.md 是指向 plans 版的兼容入口。不得读取 Phase 3 填缺口。

## 6. 交付要求

记录 Task/Base/Candidate、实际 Diff、已读规范版本、需求到 Consumer 映射、命令/退出码/原日志、未验证项、Gate 和独立审核意见。没跑写 NOT_RUN；VERIFIED 要可复算证据，DECLARED 是声明，SOURCE_HIT 只是定位，UNKNOWN 不猜，STALE/CONFLICT 列依据；索引 HEAD 漂移无内容证据为 UNKNOWN。Receipt 未运行 Validator 不算 VERIFIED。
复用有效证据；同 SHA 同集合不重复全跑。达到目标即收口；开发者自评不授予 PASS。原 Runtime 复现/红绿/原子性/独立审核协议在 fd-development Skill 按任务适用，纯文档不伪造运行结果。
## 7. 历史冻结记录（不是当前启动基线）

不要只用 `HEAD` 当基线。工作区在冻结时是：

| 项 | 值 |
| --- | --- |
| branch | `codex/real-test` |
| HEAD | `f023d43455cd98a2a6887147206c301d93b795dc` |
| origin/main / remote main | `2fdfaee533c9ff67763e14ea7480373cf48cdde3` |
| ahead / behind | 37 / 634 |
| 工作区 | 冻结时 40 modified、8 deleted、157 untracked path（历史值，勿当现状）；2026-11-24 实测 `git status --porcelain=v1` 120 行、`git status --short -uall` 337 条；实时以 `status.ts` 输出为准 |

冻结时 `AGENTS.md`、`apps/client/AGENTS.md`、`docs/rules/ability-fields.md` **未被 Git 跟踪**，但已包含在快照中。不要假设单纯 checkout HEAD 能恢复这些文件。

冻结候选快照（完整、可恢复，不是 Git 提交）：

- 路径：`D:\fd-validation\fd-agent-p0-snapshot-20261115`
- 创建时间：`2026-11-15T11:30:34.921Z`
- 内容：`1210` 个文件 / `104,346,478` bytes，另存 `8` 个 HEAD 中已删除文件
- `manifest.json` SHA256：`65b129f0dfa64dc9366a69f943555f572c0686b7bba75710b2ae9fbc1700ccac`
- `MANIFEST.sha256` SHA256：`ec0ab19288d9e8175f1199bfcedcf6fe09584a73fc91d4d6f266216d7b4e7f33`
- 恢复：`node D:/fd-validation/fd-agent-p0-snapshot-20261115/restore.mjs --target <empty-dir>`
- 只校验：`node D:/fd-validation/fd-agent-p0-snapshot-20261115/restore.mjs --verify-only`

快照包含 13 个被 tracked 代码引用但未提交的 Runtime 模块。历史快照不是新任务自动选定的基线；新任务须确认当前 Base 与依赖，不把历史缺失数当现状。快照在 P0 工具生成之前采集，所以 `scripts/agent-efficiency/*` 与本文属于快照之后的增量，不包含在 1210 个文件内。

P0 增量的独立快照：`D:\fd-validation\fd-agent-p0.1-increment-20261115`，覆盖 8 个文件（`scripts/agent-efficiency/*`、`scripts/tests/agent-efficiency-*`、`docs/agent-efficiency/*`），基线为上面的 P0 快照（`manifest.json` SHA256 `65b129f0…00ccac`）。该目录自带 `manifest.json`、`MANIFEST.sha256` 与 `freeze.mjs`；校验命令：`node .../freeze.mjs --verify-only`。

先运行只读状态：

```text
npx tsx scripts/agent-efficiency/status.ts
```

它会显示分支与 HEAD、相对 origin/main 的 ahead/behind、未提交 Runtime 模块及其 tracked importers、权威文档状态、测试与 CI 覆盖、字段索引是否过期、最新快照信息。

状态标记固定为：段标签 `[baseline]`、`[working tree]`、`[baseline integrity]`、`[authority documents]`、`[tests]`、`[ci coverage]`、`[field index]`、`[candidate snapshot]`；文档状态 `[TRACKED]`、`[UNTRACKED]`、`[MODIFIED]`；计划标签 `[changed]`、`[T1 (direct/unit)]`、`[T2 (affected set)]`、`[T2 review-only (manual, no command)]`、`[T3 (MatchSession / Gate B, affected set only)]`、`[T4 (full-match, never auto-run)]`、`[needs review]`、`[commands]`、`[notes]`。需人工确认时统一写 `[needs review]`。

## 8. 已确认裁定与历史缺陷的增量阅读（FD-ENGINEERING-STANDARDS-ARCHIVE-01）

不重复 §0–§6 的阅读流程，以下只增加本次已归档定位：
- A/B/R/准入：docs/rules/FD-Game-Rules-Final.md §16.1/§16.2 是本次所有者确认的来源和有限裁定；§16.3 与 docs/spec/adjudication-log.md 保留未决边界。精确对象/阶段/事件不明不得补写。
- A/B/R：docs/rules/ability-fields.md §15 区分印文、authoring、Runtime、展示语义；ability_only 是待核实现合同的语义名称，不是假设已支持的新enum。
- A/B/前端/R：docs/plans/fd-rules-conformance-and-acceptance.md §7.2 Historical Defect Regression Requirements（HDE-01–09）按任务适用性读取；§7.3 HCA-01–12 为逐卡历史记录，含身份候选/未验证/必需回归，不能以报告声称已修复。
- A/R：同验收文件 §4.1 核验A-F04/奥伯龙历史成果的提交/测试与规则边界；外部历史分支不是当前实现。
- 前端：同时读HDE-05/07/08/09及相应卡面/裁定；正式状态→Projection→WS→重连→UI必须对应，不用显示效果代替执行证据。
- R：按fd-review新增强制检查，不因任务未提到HDE而漏报已发现的同类模式；不擅自扩大修复范围。

本次复用既有Normative Context模板与四类阅读模拟，不新增重复入口/阅读平台。新变更索引在 docs/agent-efficiency/engineering-standards-archive-01/HISTORICAL-DEFECT-ARCHIVE.md，它不是规则权威。
