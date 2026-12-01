# FD Rules Conformance & Acceptance

> **文档性质**：Fate/Domination 数字版规则一致性与验收基线  
> **建议路径**：`D:\fd\docs\plans\fd-rules-conformance-and-acceptance.md`  
> **适用项目**：`D:\fd`  
> **目标**：定义“什么叫规则实现完成、如何证明实现正确、谁有资格宣布通过”。  
> **规则来源**：游戏规则以 `FD-Game-Rules-Final.md` 为准；本文不重新定义游戏规则，只定义 Runtime 的验证方式。

---

## 1. 文档目标

FD 项目必须严格区分：

```text
游戏规则是什么
        ↓
程序如何实现
        ↓
如何证明实现正确
```

推荐关系：

```text
FD-Game-Rules-Final.md
        │
        │ 定义 WHAT
        ▼
Canonical Rule IDs
        │
        ▼
Rules Runtime
        │
        ▼
fd-rules-conformance-and-acceptance.md
        │
        │ 定义 HOW TO PROVE
        ▼
Evidence
        │
   ┌────┼────┐
   ▼    ▼    ▼
 Gate A Gate B Gate C
   │    │    │
   └────┴────┘
        ↓
 E2E_VERIFIED
```

本文的核心目的不是增加测试数量，而是确保：

- 每条重要规则都有明确 Runtime Owner。
- 每张卡牌都能追踪到完整执行链。
- 每个流程状态都能证明允许/禁止行为正确。
- 每个持续效果都能证明创建、作用、结束正确。
- 每个多人同步场景都能证明服务器状态和玩家视图一致。
- Agent 不能仅凭“代码已写”“测试全绿”宣布完成。

---

## 2. 完成状态定义

项目内不得继续使用模糊的 `FULL / DONE / COMPLETE / AUTOMATIC / SUPPORTED` 作为最终验收结论。

统一使用：

| 状态 | 含义 |
|---|---|
| `DEFINED` | 已有规则或设计定义 |
| `IMPLEMENTED_UNVERIFIED` | 已存在代码，但未完成验收 |
| `COMPONENT_VERIFIED` | Gate A 通过 |
| `SCENARIO_VERIFIED` | Gate A + Gate B 通过 |
| `E2E_VERIFIED` | Gate A + Gate B + Gate C 通过 |
| `FAILED` | 已存在明确反例，证明实现错误 |
| `BLOCKED` | 被前置条件阻挡，当前无法验收 |
| `NOT_VERIFIED` | 证据不足，不能判断通过 |

必须坚持：

```text
IMPLEMENTED ≠ VERIFIED
NOT_VERIFIED ≠ PASS
```

开发 Agent 最多可以声明：

```text
IMPLEMENTATION_COMPLETE_CANDIDATE
```

最终 Gate PASS 必须由独立 Reviewer 基于证据判定。

---

## 3. 统一规则证据链

任何 Canonical Rule、流程能力或卡牌技能，要声明“已正确实现”，必须尽可能证明：

```text
Canonical Rule / Card Text
        ↓
Normalized Runtime Contract
        ↓
Executable Definition / Flow Definition
        ↓
Runtime Owner
        ↓
Legality
        ↓
Command
        ↓
Resolution
        ↓
State Delta
        ↓
Domain Events
        ↓
Trigger / Modifier / Lifecycle
        ↓
Projection
        ↓
Scenario Evidence
        ↓
E2E Evidence
```

任何关键环节无法证明，则为 `NOT_VERIFIED`。

---

## 4. Rule Conformance Record

每条重要 Canonical Rule 应建立一份规则一致性记录。沿用本节记录形状；关联 §7.1 的适用工程检查、具体规范章节/版本和实际读取清单（docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md），不新增平行规则记录体系。

```yaml
ruleId: FD-PLAY-001

title: Normal Play Batch

canonicalRequirement:
  玩家常规出牌时通常同时打出正好两张攻击。

runtimeOwner:
  module: PlayBatchEngine
  entryPoint: commitNormalPlayBatch

dependencies:
  - FD-PLAY-002
  - FD-COST-001
  - FD-ACTIVATION-001

legality:
  owner: LegalActionEngine
  actionType: COMMIT_PLAY_BATCH

positiveEvidence:
  - exactly-two-valid-attacks
  - hand-plus-skill-card
  - simultaneous-cost-payment

negativeEvidence:
  - one-card-when-two-available
  - three-normal-attacks
  - insufficient-total-mana
  - illegal-skill-zone-play
  - ability-inserted-between-batch

events:
  - PLAY_BATCH_COMMITTED
  - PLAY_BATCH_RESOLVED

stateEffects:
  - mana
  - card zones
  - activation state

scenarioTests:
  - normal-battlefield-play
  - mixed-hand-skill-play

e2e:
  - real-client-normal-play

status: E2E_VERIFIED
```

---

### 4.1 A-F04 / 奥伯龙历史交付的规范核验记录

本记录复用 Rule Conformance 的 canonicalRequirement/runtimeOwner/positive/negative/scenario/status 字段，不将历史实现当规则。实际可读 A-F04 提交为 1e1286ae524fa6fb23dfa257ba29361fe8c0eb23；本分支基线 2dc45961a36edbf4a6203e5add0ce03010eb2853 不包含该提交（祖先检查 exit 1）。本次未运行测试，未导入任何实现。历史测试路径在外部 D:/fd-validation/a-runtime-f04-advance-facedown-20261128/packages/rules/tests/regression/，不是当前 checkout 的可运行测试。

| 编号/事项 | 当前规则依据与可归档边界 | 原实现/测试及缺证据 |
|---|---|---|
| AF04-01 部署后前哨优先权 | 规则 §8.3 已允许部署前/后前哨能力；按是否仍有合法能力推进，不能剥夺选择 | 1e1286ae match-session.ts:2417；runtime-a-f04-advance-facedown.test.ts:35-77；79-89无后续能力反例。SOURCE_HIT，历史原日志/独立审核未定位，当前未通过 |
| AF04-02 有合法部署不能跳过 | 规则 §8.1 要求未在棋盘者部署；有效部署例外/限制仍从规则确认，不能无条件跳过 | 1e1286ae match-session.ts:2454-2456；同测试23-33拒绝 incomplete_advance_deployment。要求真实Session正反例，未复算 |
| AF04-03 未部署与非战场 | 保留“未部署不能直接被视为不在战场”的历史检查需求；未找到统一规则定义，不把程序not条件收紧升格为新一般规则，PENDING_ADJUDICATION | 1e1286ae interpreter.ts:1513-1517,1676-1680对not(controller_at_battlefield)要求location存在；测试40-48。需核具体能力印文/位置语义 |
| AF04-04 普通 servant_skill 暗置 | 规则 §9.5 已规定技能通常不能暗置，明确例外保留；后端原始打出/stage/效果入口都须验证 | 同测试91-125。禁止逻辑在A-F04父提交已存在，本交付主要增验证，不虚称此提交首次实现规则 |
| AF04-05 普通暗置基础攻击的主动触发 | 规则 §9.5：暗置仍属打出/使用但不激活；§11.3 打出时可属被动。仅检查主动/激活合同不能被暗置误执行；禁止推广为“暗置完全无打出/被动事件” | 同测试127-146断言该场景不发on_card_played/on_use_declared；与规则事件语义的边界尚需证据，不能当全局规则。INSUFFICIENT_EVIDENCE |
| AF04-06 奥伯龙首次X锁定/替换 | 历史实现成果，不以fixture确认原图/X取值/合法替换命令。首次X锁定时点和替换边界须目标原图/已确认合同；生产准入仍未证明 | 原runtime-a-obe-s1-s2.test.ts:313-342锁定/恢复；376-409手工替换。后续510da6c69d99e3ffdc6da072d363d6490c6173be曾REJECT，b688c02cee13f3ef20dc57584521a55a730d3a5b修补，27fb3f95封存。保留历史并不认定当前通过 |

后续奥伯龙证据位于 D:/fd-validation/a-oberon-first-activation-x-20261130/：
- packages/rules/tests/regression/runtime-oberon-first-activation-x.test.ts:43-75（首次/失败/暗置/翻明）、86-114（重开/效果激活/查询/恢复）、116-155（重复事件/副本/析构/嵌套初始化）。
- docs/agents/manifests/evidence/A-OBERON-FIRST-ACTIVATION-X-20261130/REPORT.md:21-29 说明声明/复制使用contract fixture，生产S1缺真名声明映射；:33-39记录旧拒绝与历史修补审核。它是历史声明，不能独自证明用户原始裁定。
- 同证据目录 gate-b-sealed.log:17,30,37-40 记录历史16新族+5旧OBE、9文件198 tests passed；receipts/A-OBERON-FIRST-ACTIVATION-X-20261130.json:47-67 记命令/exit/hash，:79-80保留fixture/提交绑定限制。未复算日志hash或运行测试，本次不授予VERIFIED。

针对这些事项的永久检查沿用 §7.2 HDE-03/04/07/08/09：合法部署/前哨、错阶段/无位置、暗置与主动事件隔离、首次失败不锁X、恢复不重复消费、不同实体/替换边界。当前缺失来源或原始日志的部分为 INSUFFICIENT_EVIDENCE，不要求为文档归档启动全量游戏。
## 5. Rule → Runtime → Test Matrix

项目应维护一张规则覆盖矩阵：

| Rule ID | Canonical Rule | Runtime Owner | Unit | Negative | Integration | Scenario | E2E | Status |
|---|---|---|---|---|---|---|---|---|
| FD-FLOW-001 | 回合阶段顺序 | FlowEngine | PASS | PASS | PASS | PASS | PASS | E2E_VERIFIED |
| FD-PLAY-001 | 同时常规出牌 | PlayBatchEngine | PASS | PASS | PASS | PASS | PASS | E2E_VERIFIED |
| FD-ABILITY-001 | 被动强制 | TriggerEngine | PASS | PASS | PASS | PASS | PASS | E2E_VERIFIED |
| FD-POWER-001 | 威力层级 | PowerEngine | PASS | PASS | PASS | PASS | PASS | E2E_VERIFIED |
| FD-LIFECYCLE-001 | 回合结束清理 | LifecycleEngine | PASS | PASS | PASS | PASS | PASS | E2E_VERIFIED |

Release Gate 不应只问“总共有多少测试通过”，而应问“所有必须覆盖的 Rule IDs 是否拥有足够证据”。

---

## 6. Primitive Acceptance Contract

Primitive 是可复用规则组件，例如：

```text
remove_advantage_position
gain_mana
close_attack
move_player
apply_modifier
reveal_true_name
```

Primitive 测试不应绑定具体卡牌 ID。

每个 Primitive 至少验证：

### 6.1 正常情况

```text
目标满足条件
→ 正确执行
→ 返回结构化结果
```

### 6.2 No-op

```text
目标不具备可变化状态
→ 不发生非法 mutation
→ result.status = no_effect
```

### 6.3 多目标实际结果

```text
P2 有地利
P3 无地利
P4 有地利

targets = [P2, P3, P4]

实际：
affected = [P2, P4]
affectedCount = 2
```

禁止用 `targets.length` 代替实际 affected 数量。

### 6.4 Invalid Input

不存在目标、非法实体类型、非法参数、不支持的 Primitive 类型必须 fail closed。

---

## 7. Card Acceptance Contract

每张正式卡牌或技能至少记录：

| 项目 | 内容 |
|---|---|
| Source | 原始卡牌文字 |
| Canonical Semantics | 规范化后的语义 |
| Trigger | 触发事件 |
| Requirements | 发动条件 |
| Cost | 支付 |
| Targets | 目标 |
| Effects | 效果序列 |
| Result Binding | 前置效果实际结果引用 |
| History / Limit | 首次、每回合、每局等 |
| Modifier | 持续规则修改 |
| Lifecycle | 结束时点 |
| Events | 产生的事件 |
| Negative Cases | 不能发动的场景 |
| Projection | 玩家可见信息 |
| Scenario | 真实卡牌场景测试 |
| E2E | 浏览器全链测试 |

卡牌不得仅以“存在 handler”或“JSON 可编译”判定完成。

---

### 7.1 历史检查索引

原 H1–H9 与下节 HDE-01–HDE-09 一一对应，具体要求仅维护在 §7.2；仍使用本文件 §4/§5/§7 的既有记录字段。它们是工程检查类别，不新增游戏规则/Rule Registry/Gate；具体卡按原图、规则和有限用户裁定取义。

### 7.2 Historical Defect Regression Requirements

本节正式承接原 §7.1 九类检查。历史表现来源为项目所有者 FD-ENGINEERING-STANDARDS-ARCHIVE-01 的归档要求；没有原始复现日志的条目不冒充已独立确认的当前缺陷。正确行为须结合规则正文、卡图和 §16.2 的有限裁定。全部测试定位只是源码存在，本次没有运行，不能声明修复/准入或永久回归通过。路径省略说明仅限行内已写明的相同目录。

#### HDE-01 — 可选触发被强制执行

- 历史错误表现：满足条件就自动结算，玩家没有拒绝入口。
- 正确行为：按印文/规则询问有权玩家；接受才执行可选效果，拒绝不产生其副作用。
- 禁止行为：用 passive/automatic 默认值抹去选择；拒绝后照样扣费、加次数或结算可选效果。
- 适用卡牌或 Ability：所有 optional_trigger；大江之鬼闹 OR-A、地利翻倍 OR-C。
- Runtime Consumer：Loader/Interpreter 的响应开放、resolve_response/decline；Session/Projection。
- 必需正向测试：合法触发→接受→效果/费用/次数/投影正确。
- 必需负向测试：拒绝、无权玩家、不满足触发条件均不执行该可选效果。
- 边界测试：取消、无目标、零费用、重复响应、恢复待选窗口；不把其它强制后续效果误删。
- 对应 Gate（不新增门禁）：Gate A/T1-T2；跨 Session 选择为 Gate B/T3，实际客户端反馈依原 Gate C。
- 现有测试位置：packages/rules/tests/ability-interaction-projection.test.ts:129-150；regression/complex-skills-regression.test.ts:785-810（均在 packages/rules/tests/ 下）。
- 尚缺失验收证据：这些是参考源码；目标卡接受/拒绝的真实 Session、原始日志、当前 Candidate 和独立审核未齐。

#### HDE-02 — 同时打出被误判为依次打出

- 历史错误表现：同一批两张牌因循环顺序被视为前后打出，立即反转/加属性。
- 正确行为：同批保留共同关系；批次结束后经效果追加打出是后续独立事件。OR-B只限制对应他人格能力。
- 禁止行为：以数组遍历/网络消息顺序替代 batch 语义；把额外打出混回已结算批次。
- 适用卡牌或 Ability：他人格 OR-B；played_with_basic_attack 等同批能力；Drake只作同批参考。
- Runtime Consumer：playBatch/playedCards、processEvent、效果 play_selected_cards；Session批次Consumer。
- 必需正向测试：同批满足明确同时条件；批后效果另算后续事件。
- 必需负向测试：同批不能触发他人格的依次反转/加属性；分批不能冒充一同打出。
- 边界测试：批次重排、暗置同伴、重复提交、费用不足、批中插能力、regular/effect隔离。
- 对应 Gate（不新增门禁）：Gate A；真实批次/效果消费者组合 Gate B；必要的远程链按原 Gate C。
- 现有测试位置：packages/rules/tests/drake-authoring.test.ts:77-94；packages/rules/tests/regression/attack-play-classifier-regression.test.ts:112-133,190-227。
- 尚缺失验收证据：缺他人格精确ID/原图、目标Session场景、当前执行日志和独立审核；测试存在不等于该卡通过。

#### HDE-03 — 效果链、令咒实体和使用次数错误

- 历史错误表现：结果绑定到错实体、不同实体共用次数，恢复/撤销后重复消费。
- 正确行为：效果引用实际前置结果及所属实体；按印文分别记录每局/回合/阶段/实例限制；适用的恢复重放不重复消费。
- 禁止行为：把令咒资源无依据当普通卡；用目标数代替实际affected；跨实体共享限次或查询消耗次数。
- 适用卡牌或 Ability：有 result binding/limit 的能力；令咒合同；Kintoki测试仅作实体限次参考。
- Runtime Consumer：Interpreter EffectContext/result/usage、Session令咒资源与恢复入口、实体替换Consumer。
- 必需正向测试：实际结果传下游；两个实体各自合法使用，合法恢复保持账本。
- 必需负向测试：错/未来binding、失败无消费、第二次非法使用、他人实体拒绝。
- 边界测试：部分成功/no-op、每轮/阶段切换、移除/替换、重复事件、Undo/Replay若支持；未支持写不适用/缺口。
- 对应 Gate（不新增门禁）：Gate A；Session资源/恢复 Gate B；真实恢复端到端按既有 Gate C。
- 现有测试位置：packages/rules/tests/authoring-interpreter.test.ts:297起；packages/rules/src/__tests__/match-session-regressions.test.ts:51-81；packages/rules/tests/regression/complex-skills-regression.test.ts:1044-1086。
- 尚缺失验收证据：缺目标链、真实令咒实体与撤销/恢复完整证据；既有测试并非一张卡的完整验收。

#### HDE-04 — 印刷阶段与实际阶段不一致、选择权缺失

- 历史错误表现：把战斗改行动或反之；May/Choose/Optional被自动结算。
- 正确行为：字段与确认印文/规则的阶段一致，保留玩家选择；OR-C选择已定而阶段待定。
- 禁止行为：按实现现状反裁原文；在地利阶段未核定时自行选最终阶段。
- 适用卡牌或 Ability：阶段/选择能力；地利翻倍 OR-C，以及各卡独有阶段合同。
- Runtime Consumer：Loader activation/playTiming、getLegalActions/canActivate/dispatch、Session阶段机及选择Consumer。
- 必需正向测试：合法阶段与有权玩家可发动/完成正确数量选择。
- 必需负向测试：错阶段、错actor、非法目标/数量拒绝；无选择不能伪造完成。
- 边界测试：阶段切换、取消/无目标、选择期间恢复、条件改变后重新校验。
- 对应 Gate（不新增门禁）：Gate A；真实Session阶段/选择 Gate B；客户端选择链按既有 Gate C。
- 现有测试位置：packages/rules/tests/ability-interaction-projection.test.ts:96-127；packages/rules/tests/authoring-interpreter.test.ts:117-134。
- 尚缺失验收证据：目标图/阶段冲突记录、正确字段版本、实际Session/日志未齐，阶段待裁定不是通过。

#### HDE-05 — 执行成功却没有玩家有效反馈

- 历史错误表现：有状态变化但投影/WS/UI不同步；把无视觉响应当没执行，或用动画假装成功。
- 正确行为：核对正式状态delta、合规投影、WS、重连和UI；区分接受、待选择、结算、拒绝、未知。
- 禁止行为：仅弹窗/动画、dispatch.ok、按钮消失证明效果完成；泄露隐藏来源作反馈。
- 适用卡牌或 Ability：所有需反馈能力；按具体作用和可见范围判断。
- Runtime Consumer：Session projectToClientState、match-room/server投影、remote-room-fixture adapter、MatchTable/反馈UI。
- 必需正向测试：实际成功结果送正确查看者，重连后相同正式状态可解释。
- 必需负向测试：后端拒绝/断网未知不得显示成功；非owner不见私密信息。
- 边界测试：旧revision、迟到/重复响应、待选恢复、结果关联、键盘/焦点及非颜色反馈。
- 对应 Gate（不新增门禁）：状态/组件 Gate A；Session Gate B；最小真实WS/UI/重连按既有 Gate C，不等于全局11回合。
- 现有测试位置：packages/rules/tests/projection/player-match-view.test.ts:46-93；apps/server/src/match-server.test.ts:69-128；apps/client/src/pages/MatchTable.test.tsx。
- 尚缺失验收证据：参考是通用同步/隐私源码；缺目标技能的可理解成功反馈、截图/浏览器及当前运行日志。

#### HDE-06 — 反应计数的范围、归属和生命周期错误

- 历史错误表现：一次技能无条件增加所有玩家/所有战场计数，跨回合残留或错误共享。
- 正确行为：每个counter有明确Owner/实体、事件集合和期限；特殊反应标记按OR-D独立、同场他人相关行动；确切事件待完整印文。
- 禁止行为：拿费用/移动账本代替反应标记；从字段名推事件；将同战场例外推广到所有counter。
- 适用卡牌或 Ability：OR-D指定机制；其他counter按各自卡合同。
- Runtime Consumer：事件producer/filter、实际计数写入口、Consumer、Session回合/阶段推进及序列化。
- 必需正向测试：已确认范围内的事件仅增正确持有人，消费者读同一记录。
- 必需负向测试：他人归属错误、跨战场、不相关/无效事件不增；无条件全员增长必须被反例捕获。
- 边界测试：同回合累计、跨回合/阶段、移动换场、源移除/恢复、重复事件；具体清零时点未定则待裁定。
- 对应 Gate（不新增门禁）：Gate A；真实Session生命周期 Gate B；持久化/网络链适用时按 Gate C。
- 现有测试位置：packages/rules/tests/regression/mana-spent-counter.test.ts:8-30（仅类比，不证明反应标记）；attack-play-classifier-regression.test.ts。
- 尚缺失验收证据：反应机制ID/完整卡图、事件集合/生命周期合同、专属测试和日志仍缺；不能认定已修复。

#### HDE-07 — 被动能力误入普通打出并阻断其它合法动作

- 历史错误表现：纯被动/能力牌可普通打出或进入攻击区，或生效后其它合法动作消失。
- 正确行为：依据卡的类型/印文区分被动、主动和普通牌；ability_only语义在后端真实入口约束，不因存储成卡自动获得攻击权限。
- 禁止行为：只隐藏按钮；效果/替代路径绕过；以一个被动挂起所有无关动作。
- 适用卡牌或 Ability：大江之鬼闹、战术躯体；其精确身份/例外仍须核对；其它纯被动逐卡判断。
- Runtime Consumer：Loader/cardType、playBatch/打出合法性、effect出牌、getLegalActions、Session/Server。
- 必需正向测试：被动按自身条件生效，保留无关合法动作；带明确主动例外正常使用。
- 必需负向测试：直接伪造play_card/stage/effect绕过均拒绝非法普通打出；无关动作不被无故阻断。
- 边界测试：手牌/技能区/攻击区、来源隐藏、主动+被动混合、关闭/移除、错误owner；能力卡是否有其它打出例外按印文。
- 对应 Gate（不新增门禁）：Gate A；真实Session及替代Consumer Gate B；UI与Server一致性按既有 Gate C。
- 现有测试位置：packages/rules/tests/ability-interaction-projection.test.ts（仅相关窗口参考）；当前未定位直接完整非干扰+ability_only回归。
- 尚缺失验收证据：当前分支未核实ability_only合法字段；不能造新enum；缺专属反例、动作非干扰Session和原日志。

#### HDE-08 — 合法阶段无法使用能力

- 历史错误表现：字段允许但UI无操作或后端拒绝，阶段切换后仍保留旧权限。
- 正确行为：每能力有确认阶段合同，字段、所有Consumer和UI/Server一致；合法正例必须可执行。
- 禁止行为：以隐藏按钮修后端拒绝；以泛化AnyPhase绕过；把未确认阶段写死。
- 适用卡牌或 Ability：有阶段能力；未指名战斗阶段问题 PEND-03。
- Runtime Consumer：getLegalActions、canActivate、dispatch、Session阶段推进、adapter/availableActions。
- 必需正向测试：正确阶段/条件/玩家合法操作到真实执行结果。
- 必需负向测试：错误阶段/玩家/失活、伪造旧offer被拒，状态不非法变化。
- 边界测试：阶段转换前后、响应窗口、取消/重连、来源状态改变后重算。
- 对应 Gate（不新增门禁）：Gate A；真实Session Gate B；相关UI/WS最低链按 Gate C。
- 现有测试位置：packages/rules/tests/ability-interaction-projection.test.ts:96-127；packages/rules/src/__tests__/match-session-regressions.test.ts:152-178。
- 尚缺失验收证据：缺具体失败卡ID/合法阶段原证据、全部Consumer与当前日志；不能由症状确定规则或根因。

#### HDE-09 — 即时真名解放被误设独立窗口

- 历史错误表现：打出即应生效却要求再开窗口/点一次，或重复解放。
- 正确行为：适用on_use_declared和OR-E时随正式使用声明完成，不另加独立窗口；保留其它明确条件式时点。
- 禁止行为：额外等待独立响应才能完成即时公开；重复事件/恢复重复发动；顺便免除成本条件。
- 适用卡牌或 Ability：领域外生命 OR-E；其它明确即时真名条款按各自印文。
- Runtime Consumer：Loader visibility推导、声明/activate/reveal、Session和Projection。
- 必需正向测试：合法正式使用后仅一次真名解放并投影。
- 必需负向测试：断言没有额外独立发动窗口；失败/未使用不公开，重复声明不重复效果。
- 边界测试：暗置/翻明、条件式时点保留、恢复和重复消息、同名不同实例。
- 对应 Gate（不新增门禁）：Gate A；真实Session Gate B；公开/WS/UI所需链按 Gate C。
- 现有测试位置：packages/rules/tests/authoring-interpreter.test.ts:285-291；packages/rules/tests/ereshkigal-authoring.test.ts:92-104（类比而非领域外生命专属）。
- 尚缺失验收证据：缺领域外生命目标ID/专属成功+无额外窗口负例、当前Session/日志及独立审核。

Reviewer 必须逐项给适用性和真实证据；没有足够 negative/boundary 或未核验实际Consumer时依原§18/§23拒绝PASS。不会为满足本节而自动运行全量游戏；仅按影响范围选原T1–T4/Gate。逐卡历史记录见§7.3，规则来源见FD-Game-Rules-Final.md §16。

### 7.3 逐卡历史问题的 Card Acceptance 记录

复用本节原Source/Canonical Semantics/Effects/Negative/Projection/Scenario字段。下列 HCA 是历史问题编号，不是新 Card ID/卡牌准入系统。历史表现来自所有者本任务§三；身份定位来自当前可读候选与旧库存/条款（SOURCE_HIT），Legacy仅身份线索，不是印文权威。修复状态必须绑定原始失败/修复日志与SHA，本次没有运行测试。缺少身份或原图的条目仍保留，不填猜测的数值/效果。

#### HCA-01 — 同一句恢复效果重复六次

- 对应卡牌身份：未给具体Card/Ability，UNKNOWN
- 历史表现：所有者报告恢复句被重复拼接六次；没有可绑定截图或原始日志。
- 已确认修复状态：无已确认修复；INSUFFICIENT_EVIDENCE
- 尚未验证内容：卡名、原图、渲染/生产/authoring版本、拼接来源、实际出现次数。
- 后续必须回归：按原文条款逐句对照；详情/列表/重连后只出现正确次数；真实效果不可因文本重复被多次执行。
- 规范引用：HDE-03/HDE-05；规则§16.3 PEND-06
- 文件与测试证据：未定位具体文件/定向测试；不得猜为神言魔术式或任意恢复卡。

#### HCA-02 — 原图无费用/威力而显示0/0

- 对应卡牌身份：未指名Card/Ability，UNKNOWN
- 历史表现：所有者报告未印刷数值被显示为0/0；不是所有合法0值都属于此缺陷。
- 已确认修复状态：无已确认修复；INSUFFICIENT_EVIDENCE
- 尚未验证内容：具体原图/身份、null/缺省/显式0在四层如何映射。
- 后续必须回归：无印刷/未知/显式0显示区分；确认原本0值不会被误删；后端费用不可从UI占位推定。
- 规范引用：HDE-04/HDE-05/HDE-07；PEND-06
- 文件与测试证据：未定位具体目标/图/测试。

#### HCA-03 — 印刷费用/威力与生产数据不一致

- 对应卡牌身份：未指名Card/Ability，UNKNOWN
- 历史表现：所有者报告印刷与生产冲突；不据数据猜正确数字。
- 已确认修复状态：无已确认修复；INSUFFICIENT_EVIDENCE
- 尚未验证内容：各版本原图、合法数值及公式、生产注册/显示字段和原日志。
- 后续必须回归：原图→authoring→生产→Projection→UI逐层相同语义；合法公式与数值边界；未知不填0。
- 规范引用：HDE-03/HDE-04/HDE-05；PEND-06
- 文件与测试证据：未给具体文件/目标测试，需先绑定身份。

#### HCA-04 — 被动/能力牌进入攻击区

- 对应卡牌身份：未唯一定位；不得自动绑定某被动卡
- 历史表现：所有者报告类型/区域路径错误；纯被动和带主动例外须分开。
- 已确认修复状态：无已确认修复；INSUFFICIENT_EVIDENCE
- 尚未验证内容：目标类型、原图、所有普通/效果/替代入口、实际状态变化。
- 后续必须回归：非法普通打出Server拒绝且区域不变；被动正常生效；其它合法动作保持，混合能力例外按原文。
- 规范引用：HDE-07/HDE-08
- 文件与测试证据：当前无该泛称的专属回归；ability-interaction-projection.test.ts仅窗口参考。

#### HCA-05 — 塞壬之歌、女神的微笑、复仇者文本冲突

- 对应卡牌身份：servant.euryale.skill.sc-euryale-2；servant.stheno.skill.sc-stheno-2；复仇者候选 card.card-avenger / card.x-avenger（不能静默选一）
- 历史表现：所有者报告三类文本冲突；不同同名版本存在，需逐版本卡图。
- 已确认修复状态：塞壬候选存在，仅历史报告声明测试；没有当前修复通过；其余UNKNOWN
- 尚未验证内容：印刷版本/条款与生产映射；复仇者身份；真实运行日志。
- 后续必须回归：逐原图准确条款/费用范围/可选或强制；错误版本不混入、换角色/副本不串文。
- 规范引用：HDE-01/HDE-03/HDE-04/HDE-05
- 文件与测试证据：data/authoring-candidates/servants/servant.euryale.json:435,499,603；docs/audits/epic01/FD-ABILITY-CLAUSE-LEDGER.csv:1669-1671,2403-2406；docs/audits/epic01/FD-CARD-ABILITY-MASTER-INVENTORY.csv:379,452,465；历史引用 packages/rules/tests/regression/euryale-siren.test.ts 当前MISSING，不能当已有测试。

#### HCA-06 — 齐格鲁德图片身份互换

- 对应卡牌身份：servant.sigurd.skill.sc-sigurd-1 / sc-sigurd-2 / sc-sigurd-3，未核定哪两张互换
- 历史表现：所有者报告图片身份错配；整角色共用开发图不是逐技能原图证据。
- 已确认修复状态：没有原图对照/当前修复；INSUFFICIENT_EVIDENCE
- 尚未验证内容：哪两个ID互换、原图、当前逐卡asset注册、截图和日志。
- 后续必须回归：三个技能ID逐一与正确卡图/名称/印文匹配；不靠数组序号猜图，切换/缓存/重连不串图。
- 规范引用：HDE-04/HDE-05
- 文件与测试证据：docs/audits/epic01/FD-CARD-ABILITY-MASTER-INVENTORY.csv:265；docs/audits/epic01/FD-ABILITY-CLAUSE-LEDGER.csv:1346-1354；外部 development-image-sources.json:1215-1222 为整角色图；当前 fd-asset-manifest.ts 无sigurd命中；专属测试未定位。

#### HCA-07 — 大江之鬼闹、战术躯体错误允许普通打出

- 对应卡牌身份：servant.ibaraki.skill.sc-ibaraki-1；servant.xiangyu.skill.sc-xiangyu-1
- 历史表现：所有者报告纯被动/能力牌打出问题；大江可选语义按OR-A已确认，不等于修复完成。
- 已确认修复状态：OWNER_CONFIRMED语义；实现/修复INSUFFICIENT_EVIDENCE
- 尚未验证内容：生产身份/图、ability_only实际合同、后端拒绝/无关动作保持证据。
- 后续必须回归：合法被动/选择执行，直接play/stage/effect非法路径拒绝且不入攻击区；其它合法动作不阻断。
- 规范引用：HDE-01/HDE-06/HDE-07；规则OR-A/D
- 文件与测试证据：docs/audits/epic01/FD-ABILITY-CLAUSE-LEDGER.csv:2601,2531-2536；docs/audits/epic01/FD-CARD-ABILITY-MASTER-INVENTORY.csv:405,397；D:/fd/workspaces/fate-domination-ui-redesign/src/content/generated/legacy-content.json:32253,31273。未定位当前生产/authoring/专属测试。

#### HCA-08 — 与彼方同坠的梦之瞳眸费用与威力

- 对应卡牌身份：servant.oberon.skill.sc-oberon-1
- 历史表现：所有者报告费用/威力与原图冲突；不能用旧fixture或旧X结论补真实卡。
- 已确认修复状态：未核图，当前修复INSUFFICIENT_EVIDENCE
- 尚未验证内容：原印刷费用/威力与X范围、生产注册及当前真实执行。
- 后续必须回归：费用/威力分层核对；首次激活X、失败/暗置/重开/恢复的适用边界须按确认合同。
- 规范引用：HDE-03/HDE-04/HDE-05；§4.1 AF04-06
- 文件与测试证据：docs/audits/epic01/FD-ABILITY-CLAUSE-LEDGER.csv:2693-2695；D:/fd/workspaces/fate-domination-ui-redesign/src/content/generated/legacy-content.json:33853；历史奥伯龙测试见§4.1，含fixture限制，不是本卡数值核验。

#### HCA-09 — 伪装者费用、威力和属性映射

- 对应卡牌身份：servant.oberon.skill.sc-oberon-2 / servant.hephaistion.skill.sc-hephaistion-2 / servant.ladyavalon.skill.sc-ladyavalon-2（候选全部列出）
- 历史表现：所有者报告映射不一致；不能把同名三版合成一张。
- 已确认修复状态：未确认具体版本/当前修复；INSUFFICIENT_EVIDENCE
- 尚未验证内容：原图、版别、数值/属性、生产显示/实际消费映射。
- 后续必须回归：逐版费用/威力/属性与原文一致；无印刷不补0，非法属性拒绝，角色/版本切换不串数据。
- 规范引用：HDE-03/HDE-04/HDE-05
- 文件与测试证据：docs/audits/epic01/FD-ABILITY-CLAUSE-LEDGER.csv:2696-2697,1961-1962,2246-2247；hephaistion.json:145/ladyavalon.json:135（均data/authoring-candidates/servants，仅未接入声明）；专属测试未定位。

#### HCA-10 — 无元剑制 X、次数与出牌限制

- 对应卡牌身份：servant.muramasa.skill.sc-muramasa-1
- 历史表现：所有者报告X/次数/出牌限制问题，本任务未确认具体取值和规则参数。
- 已确认修复状态：未确认修复；PENDING_ADJUDICATION/INSUFFICIENT_EVIDENCE
- 尚未验证内容：原图X表达式、限次维度、前提与适用批次；实际Consumer。
- 后续必须回归：合法X/次数/出牌正例；越限、非法X/错阶段、费用不足反例；边界/恢复/同批与额外事件。
- 规范引用：HDE-02/HDE-03/HDE-04/HDE-08
- 文件与测试证据：docs/audits/epic01/FD-CARD-ABILITY-MASTER-INVENTORY.csv:268；docs/audits/epic01/FD-ABILITY-CLAUSE-LEDGER.csv:1373-1375；D:/fd/workspaces/fate-domination-ui-redesign/src/content/generated/legacy-content.json:14372；当前authoring/生产/专属测试未定位。

#### HCA-11 — 沸腾之血费用边界与战斗结算限制

- 对应卡牌身份：servant.ibaraki.skill.sc-ibaraki-2
- 历史表现：所有者报告支付边界和结算限制，未提供允许费用范围与确切战斗时点。
- 已确认修复状态：未确认修复；PENDING_ADJUDICATION/INSUFFICIENT_EVIDENCE
- 尚未验证内容：完整印文、支付边界、战败/胜负/结算前后时点与真实Session。
- 后续必须回归：确认范围内支付生效；不足/超界/错时点拒绝且不扣费；零/最大边界和结算后重试。
- 规范引用：HDE-03/HDE-04/HDE-08
- 文件与测试证据：docs/audits/epic01/FD-ABILITY-CLAUSE-LEDGER.csv:2602-2603；D:/fd/workspaces/fate-domination-ui-redesign/src/content/generated/legacy-content.json:32287；当前专属测试/日志未定位。

#### HCA-12 — 神言魔术式详情文本重复

- 对应卡牌身份：servant.medea.skill.sc-medea-1；sc-medea-1.reveal/init/declare/recover-1/recover-2/recover-3
- 历史表现：所有者报告详情重复；三个不同战场recover分支本身不证明Bug，也不能只删分支解决展示重复。
- 已确认修复状态：历史候选声明8测试且productionAdmission=false、imagesViewed=false；当前修复INSUFFICIENT_EVIDENCE
- 尚未验证内容：原图、详情渲染输入/输出、字段说明与效果分支分层、真实日志。
- 后续必须回归：印文各句只显示应有次数；选择战场后只执行匹配分支，其他分支不重复恢复；空目标/失败无多次消费。
- 规范引用：HDE-03/HDE-04/HDE-05
- 文件与测试证据：data/authoring-candidates/servants/servant.medea.json:133,161,182,208,280,369,458；docs/audits/epic01/FD-ABILITY-CLAUSE-LEDGER.csv:1254-1255；历史引用 medea-divine-words.test.ts 当前MISSING，不认定已运行。

以上所有当前修复/回归均未 VERIFIED。不存在的历史测试必须明确MISSING；不能用相似卡、整角色合成图、候选verification字段、报告声称通过代替真实证据。针对未知目标的后续工作先补身份/图/合同，不擅自修生产内容。

## 8. Result Binding 验收

对于：

```text
Effect A
↓
返回 Resolution Result
↓
Effect B 引用 Effect A 的结果
```

必须验证实际结果，而不是重新查询并猜测。

示例：

```text
P2：有地利
P3：无地利
P4：有地利

Effect A：移除所有目标地利

期望：
affected = [P2, P4]
removedCount = 2

Effect B：读取 removedCount
最终后续数值 = 2
```

至少增加：

```text
unknown binding
future binding
duplicate binding
invalid result field
wrong expression type
unsafe branch binding
```

这些错误应尽可能在 compile-time fail closed。

---

## 9. Flow Acceptance Contract

每个 Flow State 应定义：

```text
State
Preconditions
Allowed Commands
Forbidden Commands
Transition
Events
Postconditions
```

示例：

```text
Current State:
ACTION
activePlayer = P2
step = AFTER_MOVE_ABILITY_WINDOW

Allowed:
- legal action-phase abilities
- command seal if legal
- continue to normal play

Forbidden:
- second normal move
- combat ability
- battle resolution
- another player's normal action

On Ability:
resolve ability
→ stay in AFTER_MOVE_ABILITY_WINDOW

On Continue:
→ PLAY_BATCH_DRAFT
```

必须证明 Server 真正拒绝 Forbidden Commands，UI 不能自行推进正式流程。

---

## 10. Flow Transition Acceptance

每个重要转换记录：

```text
Precondition
Command
Transition
Postcondition
Events
Illegal transitions
```

例如：

```text
ACTION_BEFORE_MOVE
      ↓
NORMAL_MOVE
      ↓
ACTION_AFTER_MOVE
```

还必须验证：移动成本、位置、`PLAYER_MOVED`、相关 Trigger、Ability Window 重算、第二次 Normal Move 消失、Projection 同步。

---

## 11. Event / Trigger Acceptance

每个正式 Domain Event 至少定义：

```text
事件何时产生
payload
事件前/后状态语义
哪些能力可以监听
同时 Trigger 如何排序
Trigger 能否产生新 Event
Optional Trigger 如何暂停并询问
是否允许重入
```

禁止核心流程通过 `if (cardId === ...)` / `if (skillId === ...)` 实现具体卡牌响应。

卡牌为什么触发必须可以从 Event Trace 中解释。

---

## 12. Effect Resolution Acceptance

Effect 应尽量返回结构化结果：

```json
{
  "effectType": "remove_advantage_position",
  "status": "partially_resolved",
  "affectedEntities": ["P2", "P4"],
  "payload": {
    "removedCount": 2
  }
}
```

需要能解释：目标、实际影响对象、未受影响对象、State Delta、Events、后续 Binding。

---

## 13. Modifier / Lifecycle Acceptance

持续效果至少验证完整生命周期：

```text
creation
↓
application
↓
interaction
↓
expiration
↓
cleanup
```

例如“本回合不能使用行动阶段能力”必须验证创建前合法、创建后非法、正确 reason、回合结束移除、下一回合重新合法。

不得由各卡牌散落地负责 cleanup。

---

## 14. Power Trace Acceptance

复杂威力测试不得只断言最终数字。

示例：

```text
P2 Power Trace

Attack A printed      3
Attack A base set     5
Attack A modifier    +2
Attack B printed      4
Activated attacks    11
Terrain base          3
Terrain add          +1
Terrain multiply     ×2
Terrain result        8
Aggregate            19
Total modifier       -2
Final set            none
FINAL POWER          17
```

涉及多层 Power Modifier 的 Golden Scenario 应验证过程层。

---

## 15. Battle Result Acceptance

建议结构化：

```ts
BattleResolutionResult {
  battlefieldId,
  participants,
  excludedByDefeat,
  powerByPlayer,
  highestEligiblePower,
  winners,
  tied,
  eventVpPool,
  competitiveVpPool,
  baseVpPerWinner,
  personalRewards
}
```

至少验证参与者、败北排除、并列、无人交战、竞争战果、事件 VP、个人奖励以及后续胜负触发。

---

## 16. Multiplayer / Projection Acceptance

多人验收必须同时检查：

```text
Authoritative Server State
Player 1 Projection
Player 2 Projection
Player 3 Projection
...
```

至少验证：自己的隐藏信息可见、他人隐藏信息不可见、真名解放后正确公开、暗置事件正确隐藏。

同时验证：

```text
revision
stale command
duplicate command
reconnect
pending interaction restore
active player restore
```

规则正确但多人状态不同步时，Runtime Gate 仍为 `FAILED`。

---

## 17. 三层 Acceptance Gate

### Gate A — Component Conformance

验证单个规则组件：positive unit、negative unit、boundary test。

通过后：`COMPONENT_VERIFIED`。

### Gate B — Scenario Conformance

验证多个规则组件组合，例如：

```text
技能攻击 × 8魔力门槛
残留 × 宝具禁止
败北 × 已激活技能
两张同时出牌 × Trigger
Modifier × Source Closed
```

通过 A+B：`SCENARIO_VERIFIED`。

### Gate C — Runtime Conformance

完整真实链：

```text
Real Client
→ ActionOffer
→ Command
→ Server Revalidation
→ Interpreter
→ State Mutation
→ Domain Events
→ Trigger
→ Projection
→ WebSocket
→ Client Update
→ Cleanup
→ Reconnect
```

通过 A+B+C：`E2E_VERIFIED`。

---

## 18. Negative Evidence 强制要求

任何规则都不能只证明合法情况能工作。

例如常规出牌至少考虑：1张、3张、魔力不足、技能区门槛不足、非本人卡、败北、错误阶段、重复提交、旧 revision、batch 中插入其他能力。

没有足够 Negative Evidence 时不得 PASS。

---

## 19. Rule Interaction Matrix

建议维护：

| A | B | Combination Test |
|---|---|---|
| Residual | Close | REQUIRED |
| Residual | Power | REQUIRED |
| Residual | Noble Phantasm Ban | REQUIRED |
| Defeat | Play | REQUIRED |
| Defeat | Ability | REQUIRED |
| Move | Enter Trigger | REQUIRED |
| Move | Redeploy | REQUIRED |
| Play Batch | Extra Play | REQUIRED |
| Hidden Card | Passive | REQUIRED |
| True Name | Projection | REQUIRED |
| Modifier | Source Closed | REQUIRED |

---

## 20. Golden Cards

选择代表性复杂卡牌做纵向全链：

```text
Golden Card A：多效果 + Result Binding
Golden Card B：Modifier + Lifecycle
Golden Card C：Multi-target Interaction
Golden Card D：Residual + Power
Golden Card E：Passive + Hidden Information
```

Golden Card 尽量走：

```text
JSON → Compile → Executable Definition → Match Runtime
→ ActionOffer → Client → Command → Resolution
→ Event / Trigger → State → Projection → Cleanup
```

---

## 21. Golden Flows

建议：

```text
Golden Flow 1：完整 Action Phase
Golden Flow 2：完整 Combat + Battle Resolution
Golden Flow 3：完整 Round End / Cleanup
Golden Flow 4：断线重连并恢复当前流程
Golden Flow 5：复杂 Trigger Chain / Optional Interaction
```

Golden Flow 失败时 Release Gate = `BLOCKED`。

---

## 22. System Invariants / Property Tests

长期逐步建立：

```text
CardInstance exactly one zone
mana 不出现非法负数
activePlayer 必须有效且未淘汰
Flow transition 必须合法
只有权威 Server 修改正式 GameState
pending interaction 存在时拒绝无关 command
hidden information 不得泄露
一张实体牌不能同时存在于 hand 和 attack zone
所有需要完成该阶段的玩家完成前不得推进 phase
```

用于 property tests、随机合法命令模拟和 fuzz scenarios。

---

## 23. Reviewer Acceptance Format

独立 Reviewer 建议输出：

```text
Acceptance Target:

Canonical Requirement:
PASS / FAILED / NOT VERIFIED

Runtime Owner:
PASS / FAILED / NOT VERIFIED

Positive Evidence:
PASS / FAILED / NOT VERIFIED

Negative Evidence:
PASS / FAILED / NOT VERIFIED

Scenario:
PASS / FAILED / NOT VERIFIED

E2E:
PASS / FAILED / NOT VERIFIED

Alternative Runtime Path:
NONE FOUND / FOUND / NOT VERIFIED

Legacy Bypass:
NONE FOUND / FOUND / NOT VERIFIED

Projection:
PASS / FAILED / NOT VERIFIED

Reconnect:
PASS / FAILED / NOT VERIFIED

Final:
COMPONENT_VERIFIED /
SCENARIO_VERIFIED /
E2E_VERIFIED /
FAILED /
BLOCKED /
NOT_VERIFIED
```

Reviewer 的职责是主动寻找反例，而不是重复 Implementer 的完成声明。

---

## 24. Release Gate

一个 Phase、Rule Set 或卡牌子集进入正式 Release 时，至少检查：

```text
Canonical Rules 已稳定
↓
Runtime Owner 明确
↓
无未授权 secondary runtime path
↓
Gate A 达标
↓
Required Gate B 达标
↓
Required Golden E2E 达标
↓
Projection / reconnect 达标
↓
Known regression suite 全绿
↓
无 P0 / P1 未解决规则偏差
```

“所有测试绿”只是证据之一，不是单独的 Release 判定。

---

## 25. 新规则 / 新卡牌工作流

### 新通用规则

```text
Canonical Rule
↓
Rule ID
↓
Runtime Contract
↓
Runtime Owner
↓
Positive + Negative Component Tests
↓
Scenario
↓
Required E2E
↓
Reviewer
```

### 新卡牌

```text
Card Text
↓
Normalized Semantics
↓
JSON
↓
Compiler Validation
↓
Primitive Composition
↓
Card Acceptance Contract
↓
Scenario Test
↓
必要时 E2E
↓
Reviewer
```

使用已有 Primitive 的新卡牌若仍要求修改多个 Rules Kernel 核心文件，应视为架构异味。

---

## 26. 实施原则

1. 规则决定实现，不允许程序现状反向修改 Canonical Rules。
2. 前端不复制 Rules Engine 的业务判断。
3. Server 是最终 legality authority。
4. Runtime 不允许通过 cardId/skillId 特判替代通用机制。
5. 临时 Resolution Data 不污染长期 GameState。
6. 持续效果通过 Modifier/Lifecycle 管理。
7. Trigger 必须可从 Domain Event 追踪。
8. 正常规则 no-op 与 runtime invariant failure 必须区分。
9. 正式内容加载必须 fail closed。
10. 测试必须证明错误不会发生，而不只是证明正确路径能跑通。

---

## 27. 当前项目接入建议

本文加入项目后，不要求立刻重写 Runtime。

推荐：

```text
1. 将本文作为项目验收规范
2. 对现有 Canonical Rule IDs 建 Rule Matrix
3. 结合 Flow Runtime Inventory 标记现有 Runtime Owner
4. 选少量 Golden Rules / Golden Cards / Golden Flows
5. 对现有测试映射 Evidence
6. 找出 Evidence 缺口
7. 按 Stabilization Plan 分 Slice 补齐
```

第一轮重点是建立“证明系统”，而不是一次性补齐所有规则测试。

---

## 28. 最终成功标准

对任何重要规则或卡牌，都应能够回答：

```text
规则是什么？
Rule ID 是什么？
谁负责实现？
合法性由谁判断？
通过什么 Command 执行？
会产生什么 State Delta？
会产生什么 Domain Events？
哪些 Trigger / Modifier / Lifecycle 会响应？
玩家分别看到什么？
正面测试在哪里？
反面测试在哪里？
组合测试在哪里？
真实 E2E 在哪里？
Reviewer 最终判定是什么？
```

当这些问题能够稳定回答，FD 才真正从“能运行的卡牌游戏”升级为“可证明规则一致性的通用规则引擎”。
