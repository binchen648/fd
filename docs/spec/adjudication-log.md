# FD Adjudication Log

This file tracks wording gaps that materially affect engine behavior. Each entry must end in either `decided` or `tbd`.

## Status Key

- `decided` - safe to implement in engine
- `tbd` - unresolved; do not hardcode beyond a local placeholder

## Current Entries

### A-001: Simultaneous elimination ordering

- Status: `decided`
- Risk: an implementation tie-breaker would incorrectly eliminate players who must survive an elimination-line tie.
- Decision: determine the VP cutoff for the required minimum survivor count, then retain every player whose VP is at or above that cutoff. Players tied on the cutoff all survive; never use `militaryResult`, seat, player id, randomness, or resolution order to force the survivor count down to exactly 4/3/2.
- Logging policy: implementations may sort log entries deterministically, but presentation order must not change survival.
- Reason: this follows the authoritative elimination rule in `docs/rules/FD-Game-Rules-Final.md`.

### A-002: Climax Situation threshold check timing

- Status: `decided`
- Decision: threshold eligibility is evaluated at round start using the current active-player count before drawing the Situation card.
- Reason: this keeps round setup deterministic and avoids retroactive card validity changes mid-round.

### A-003: Moon Holy Grail event eligibility

- Status: `decided`
- Risk: event deck topology and map serialization depend on whether Moon Holy Grail can host normal Event cards, custom Event cards, or none.
- Decision: model Moon Holy Grail as a `custom` event-policy location that only accepts event cards explicitly allowlisted by location metadata.
- Reason: this keeps eligibility data-defined per location and avoids engine-wide branching while still allowing Moon-specific event content.

### A-004: Recon occupancy policy

- Status: `decided`
- Risk: movement legality and multi-player scouting edge cases are impossible to test cleanly without a stable occupancy rule.
- Decision: keep occupancy configurable per location schema and give `Recon` an explicit default occupancy limit of `1` in phase-one maps.
- Deferred edge: asymmetric scouting or reveal-side consequences remain outside the current slice and must not be inferred from occupancy alone.
- Reason: this makes movement legality testable now without hardcoding `Recon` inside the movement engine and leaves room for richer policy records later.

### A-005: Hidden True Name reveal timing

- Status: `decided`
- Decision: visibility changes are processed by the visibility engine when a reveal trigger is declared, not by the UI and not by battle rendering side effects.
- Reason: replay safety and deterministic logging require reveal to be an explicit state transition.

### A-006: Command Spell commonality vs Master-unique skills

- Status: `decided`
- Decision: Command Spells are shared player resources/components, not cards. They need their own state and common effect resolver; Master skill cards remain content-defined packages. A UI may visually render seals as tiles, but card-only rules must not apply to them unless a specific effect says so.
- Reason: the authoritative rules explicitly state that Command Spells are not cards and each seal is a once-per-game resource.

### A-007: Moon Holy Grail enablement source

- Status: `decided`
- Decision: Moon Holy Grail is enabled by match configuration and role/content hooks, not by map replacement.
- Reason: optional topology must be serializable and testable without rewriting the base map.

### A-008: Face-down event visibility in Shinto

- Status: `decided`
- Decision: location policy owns the default visibility mode for inserted Event cards; Shinto defaults to hidden insertion unless an effect overrides it.
- Reason: deck logic should call policy, not know city-specific behavior.

### A-009: Replacement effects that swap Master or Servant identity

- Status: `decided`
- Risk: high-impact transformation Masters and unusual rewrite effects need a stable ownership and state-carry policy.
- Decision: effect resolver delegates explicit identity-swap handlers to a dedicated replacement pipeline that updates `masterCardId` or `servantCardId` for the targeted player, preserves player-based card ownership/control fields as-is, rewrites `generatedBy` for all generated cards that still point at the replaced identity, and normalizes `owner_only` visibility to the current card owner.
- Deferred edge: ownership/control reassignment, non-owner visibility inheritance, and multi-clause rewrite chains stay outside the current slice.
- Reason: this keeps replay-safe source continuity even after generated cards are transferred, while limiting the new behavior to fields the current schema can represent deterministically.

### A-010: Optional location movement graph

- Status: `decided`
- Decision: movement adjacency is data-defined per map configuration; optional locations such as Moon Holy Grail extend the graph instead of patching movement code.
- Reason: this keeps future extra locations cheap to add.

### A-011: Standard table size

- Status: `decided`
- Decision: the standard game always has exactly seven active player seats. If fewer than seven humans participate, proxy players or AI fill the remaining seats; the current rules do not define a reduced 3–6 seat mode.
- Reason: the authoritative rules use the seven-seat game as the sole current balancing and implementation baseline.

### A-012: Regular movement origin and consumption

- Status: `decided`
- Decision: a player normally may start regular movement only from Magic Workshop, at most once per action turn, choosing and paying for the final destination in one operation. A non-Workshop location becomes a legal regular-movement origin only when location or effect text explicitly says the player there is not engaged; merely having no opponent present is insufficient.
- Reason: this prevents chained regular moves and preserves explicit card/location exceptions.

### A-013: Mandatory play with a short hand (partially superseded)

- Status: `decided`; the hand-first, skill-refill and all-source pass requirements are superseded by [A-014](#a-014-regular-play-card-sources-and-short-hands) as of 2026-12-16. The old wording below is retained for context, not as an implementation instruction.
- Historical decision: regular play is mandatory while any legal attack is available. With one or two cards in hand, every hand card must be included; other legal sources fill the batch toward two. If all legal sources together contain fewer than two attacks, play all of them. Passing is legal only when no attack can legally be played, unless a specific effect changes the requirement.
- Historical reason: card effects can reduce a hand below two, but that shortage does not create a voluntary pass or permission to retain remaining hand cards.

### A-014: Regular-play card sources and short hands

- Status: `decided` (2026-12-16, project owner).
- Decision: a normal two-card regular play may consist of two hand attacks, one hand attack and one legal skill attack, or two legal skill attacks. Choosing a skill attack does not force any hand attack into that batch, even with only one or two cards in hand. The usual 8-mana skill-zone threshold and simultaneous payment of the entire face-up batch still apply.
- If no skill attack is selected or can legally be played, use as many legal hand attacks as can be included up to the regular quota: play one if only one can legally be played, or pass if none can legally be played. Skill attacks are never mandatory just to fill the regular quota. Explicit effects and the face-up/face-down rules still apply.
- Basis: project owner's 2026-12-16 clarification; canonical wording is [FD-Game-Rules-Final.md §9.4–9.5](../rules/FD-Game-Rules-Final.md#94-常规出牌). The original 墨水修订1版 rulebook's regular-play section also lists both sources.

## 2026-12-01 owner rulings and unresolved archive

本节是现有问题记录的索引，规范确认文字只维护在 docs/rules/FD-Game-Rules-Final.md §16.2；工程回归只维护在 docs/plans/fd-rules-conformance-and-acceptance.md §7.2/§7.3。来源为项目所有者 FD-ENGINEERING-STANDARDS-ARCHIVE-01，本节不复制第二套规则。

- Status: decided（仅 OR-20261201-A–E 已列明维度）；对应大江选择权、他人格批次、地利翻倍选择、指定反应独立标记/同场他人范围、领域外生命即时真名。身份不唯一时仍先核对；OR-C最终阶段、OR-D事件集合不在decided范围。
- Status: tbd（下表）；标签与依赖保持，不推断实现已修复。

| 问题索引 | 对象与缺口 | 当前证据状态 | 恢复条件 |
|---|---|---|---|
| PEND-01 | 裁决者具体发动解释 | PENDING_ADJUDICATION | 完整目标印文、规则及所有者裁定 |
| PEND-02 | 葛饰北斋发动后不能打技能牌 | INSUFFICIENT_EVIDENCE | 确切候选、原始命令/拒绝日志、真实Consumer和最小复现 |
| PEND-03 | 未指名卡无法在战斗阶段使用 | INSUFFICIENT_EVIDENCE | 卡ID、合法阶段、字段与实际消费者核对 |
| PEND-04 | 地利印刷战斗阶段/字段冲突 | PENDING_ADJUDICATION | 原图与权威文本；OR-C只定选择权，不能自行定阶段 |
| PEND-05 | 反应标记具体事件类型 | PENDING_ADJUDICATION | 完整卡图、事件过滤和生命周期合同；OR-D不补未知参数 |
| PEND-06 | 未确认费用/威力/效果 | INSUFFICIENT_EVIDENCE | 正确原图/身份/版本；不填猜测的0/0、属性或效果 |
| AF04-03 | 未部署在否定战场条件中的语义 | PENDING_ADJUDICATION | 具体能力规则，不以历史程序分支替代 |
| AF04-05/06 | 暗置事件抑制范围、奥伯龙X生产闭环 | INSUFFICIENT_EVIDENCE | 原规则/图、实际Command、生产而非fixture和独立日志 |

HCA-01–12 的未验证状态见现有 Card Acceptance §7.3，不在此建立新的逐卡数据库。

## 2026-12-17 后端收口裁定（阶段 1 R01–R07）

来源：2026-12-17 项目所有者授权本轮先确定 R01、R02、R07，R03–R06 保持现状并冻结到对应规则域审核。以下只规定列出的牌与边界；不推广为全局规则，不把待迁移实现记为已通过。裁定登记与底座开发可以并行；不为配合底座迁移改这三张牌的运行行为。如现行行为不同，转所属规则域，以新增失败用例开工。

### R01 — 《核心骇入》：并列配额与残留结束

- 状态：`decided`（以同日项目所有者补充裁定为准）。适用 `event.moon_holy_grail.core_intrusion`。
- 并列胜者分别选择自己的一张基础攻击获得残留，每人各有一张的配额，不是整张事件共用一份。原印「可以」不改变，仍允许放弃选择。
- 「直至下次进行战斗」以该玩家下一场走完正式胜负结算为准。独占战场也算，哪怕无对手、未发生交战；如果没有走完胜负结算则不清。不能把本次奖励刚产生的残留当作已参加了下一场。
- 依据：原印与所有者直接裁定；独占仍是正式的胜负结算，不因它不属于交战而排除。现实现对残留到期有实际人数限制，转相应规则域验证和修复。

### R02 — 项羽《战术躯体》：全图计数与每轮移入上限

- 状态：`decided`（以同日项目所有者补充裁定为准）。适用 `servant.xiangyu.skill.sc-xiangyu-1` 的 `sc-xiangyu-1.arm-matrix`。本卡的明确裁定不推广到其它反应机制。
- 条件 1（实际打出技能）和条件 2（实际使用令咒）统计全图对手，不要求对手与项羽在同一地点或同一战场。两项分别逐张、逐枚计；取消、仅开窗、未实际使用的扣除或交接不计。
- 只有条件 3 要求该对手实际移入项羽所在战场。每名对手每轮最多计一次，不是每次进出都加，也不是全体每轮共用一次。被其他人用技能拉入或推入同样计入，归移动者，不归发动技能的人。这里裁的是哪些移动算、上限和归属，不新增领取时点或其它事件类型。
- 依据：原图《战术躯体》`ScreenShot_2025-11-02_112528_380.png`；作者索引中的 `112517_851.png` 是项羽概览，生产卡图正确。全图范围和每人每轮上限符合当前已查分支；强制移动需单独核真实事件来源与是否入账。

### R07 — 库·丘林《突穿死翔之枪》：本场胜负一确定即结算

- 状态：`decided`（以同日项目所有者补充裁定为准），运行迁移待办。适用 `servant.cu.skill.sc-cu-3` 的 `sc-cu-3.gouging-soaring-spear`；不适用于《穿刺死棘之枪》或《战斗续行》。
- 该场胜负结果刚确定时，立刻进入该能力的加减战果结算，不等全战斗阶段终态或其他战场处理完。使用该场已冻结的实际对手名单和胜者，不按事后站位重数。独占没有对手，因这张牌的加减均为零。本条只裁时点，不另改原有确认/取消方式；不得在结果判定和终态各结算一次。
- 现况与裁定不能混同：当前编译及解释器使用 `after_battle_ended` 的阶段终态；正确目标是单场胜负刚判定的时点，后续应补先失败的时点/幂等用例验证。原图《突穿死翔之枪》为 7 魔／10 威，作者档案登记 `ScreenShot_2025-10-31_220516_882.png`。

### 2026-12-19 裁定：美杜莎《石化之魔眼》的待判败北

- 状态：`decided`。依据：项目负责人于 2026-12-19 选择 A；适用于 `servant.medusa.skill.sc-medusa-2`。
- 已发动但尚未实际施加的【败北】，若来源在判定前被关闭，则取消该次待判；已经实际施加的【败北】不回退。保留原有触发时机与目标条件。
- 不推广至其他预登记、延后结算的能力。

### R03–R06 — `FROZEN_PENDING_ADJUDICATION`

以下冻结的是**卡牌行为和解释**，不是底座工作。保留当前实现及已有测试的语义，不改卡面、费用、属性、目标、触发、阶段或缺省值。切到对应规则域时先取唯一 Card/Ability ID、原图/规则/FAQ及真实生产路径，再决定是否解冻。

| 编号 | 冻结对象 | 解冻证据 |
|---|---|---|
| R03 | 地利翻倍的印刷阶段（沿用 PEND-04／OR-C 的未决部分，不动已确认的选择权） | 唯一原卡、印刷窗口、实际命令和执行链。 |
| R04 | 裁决者效果的具体发动口径（PEND-01）；未部署是否满足特定的否定地点条件（AF04-03） | 分开绑定到实体令咒/具体卡与能力印文；不把黄金之箭的已确认解释泛化。 |
| R05 | 莎士比亚《阵地建造》X 的字段和语义 | 核原卡 X 在哪一栏及对应版本；不可自行补为 0 或把公式套进已有工房收益。 |
| R06 | 吉尔伽美什及阿塔兰忒复制需要打出时初始化的实体值/变属性 | 原印与实例前后快照；明确创造、复制与真实打出的差异。 |


## 2026-12-19 裁定：关牌与已结算的合计威力

- 状态：`decided`。依据：项目负责人于 2026-12-19 核对《伽伐尼电池》原图后确认。
- 已结算并施加给玩家的合计威力加成，不因来源牌之后被关闭而失效；仍按原效果规定的时限清除。已到账的魔力也不回退。
- 「此牌增加威力」只修改该牌本身；该牌被关闭后，其自身威力（含这类修正）不再计入战斗合计威力。
- 例：《伽伐尼电池》战斗能力已结算，玩家合计威力为 7、魔力为 12。随后关牌，只移除该牌自身的 1 威力；已给予玩家的 +4 合计威力仍有效，结果为 6 威力、12 魔力。
- 边界：此裁定不代表关牌前尚未施加的效果仍会结算；牌文明示需来源持续有效的效果遵守原文。独立的延后效果按各自的生效时点、条件和牌文核实，不自动归入本裁定。

### 2026-12-21 裁定：U-奥尔加玛丽《重力圈》与《无元剑制》

- Status: `decided`
- 《橄榄枝》在第 8 回合结束时变身按印文完成既有扩张；不解锁《重力圈》，不额外创建解锁窗口，不发放【神之使徒】。这不改变《重力圈》只能在高潮回合开始前通过正式机制解锁的限制。
- 《无元剑制》的「千锤百炼」牌堆不足 3 张时仍可支付 6 魔力发动：只移除现有牌，不把弃牌堆洗回，威力只取实际移除牌的印刷威力之和，且只加给此牌。

### 2026-12-23 裁定：斋藤一《诚之旗》的关闭属性

- 状态：`decided`。依据：项目负责人于 2026-12-23 直接确认。适用 `servant.saitou.skill.sc-saitou-2` 的 `sc-saitou-2.flag`（effect `play_shown_matching_basics_then_close`）；不推广为其他「或」措辞的通用规则。
- 「免费正面打出所有因此效果展示的基础力量和敏捷攻击」照旧同时免费正面打出展示手牌中具有力量或迅捷/敏捷属性的所有基础攻击。
- 「然后关闭你所有的基础力量或敏捷攻击」由控制者在结算时从力量、迅捷中选定一种属性，只关闭己方攻击区内该属性的基础攻击（含刚由本效果免费打出的牌）；另一种属性及其它类型攻击不关闭。
- 若当前只有一种可关闭属性，直接关闭该属性；没有可关闭攻击时不产生选择。选择前拒绝或待选恢复不得提前关闭任何牌；重复提交不得重放关闭。属性名「敏捷」与「迅捷」视为同一属性。

### 2026-12-23 裁定：全局暗置技能牌口径与海伦娜《金星神·火炎天主》

- 状态：`decided`。依据：项目负责人于 2026-12-23 直接确认。
- **暗置技能牌判定（全局统一门禁 `skillCurrentlyFaceUp` / `isSkillZoneFaceDown`）**：普通开局御主技能牌默认明置（`outside_game` 升华/效果暗置生成的御主技能除外）；从者技能牌开局默认暗置。技能牌经打出、使用纯被动或被动/阶段能力、被公开展示，或所属从者触发【真名解放】后，均转为持久明置——即便后续因效果重新【真名隐藏】，已明置的技能牌也不会暗置回去；只有被效果显式翻暗（`faceDown=true`）才重新视为暗置（含御主技能牌）。全游戏相关技能、事件（如《盛夏阎魔亭》《泳池吧》《奥尔科特上校》、天草连携、全场技能明置触发等）与投影均统一消费同一门禁。
- **暗置技能牌能力与出牌限制（全局通用）**：无封锁时，暗置技能牌允许从技能区常规打出（打出即明置）；仅纯被动及带「被动/」「被动：」的被动阶段能力（以及明确消费反应指示物的反应技能）可在暗置技能区生效/发动（发动后转为明置）；不带「被动/」的主动阶段能力及普通暗置自动触发（`forced_trigger`）一律禁止在暗置技能区发动或翻明。
- **海伦娜《金星神·火炎天主》（`mana-synchronization`）**：生效期间，同地点对手技能区内处于暗置状态的技能牌**禁止打出和发动阶段能力，保留纯被动**。
- **局势牌宝禁**：当局势牌禁止使用宝具（`situationNoblePlayForbidden`）生效时，除禁止打出外，宝具牌上的阶段能力与「被动/行动阶段」等被动阶段能力同样一并禁用。

### 2026-12-31 裁定：B.B.《权限访问》同条被动/行动阶段能力每回合共享 1 次上限

- 状态：`decided`。依据：项目负责人于 2026-12-31 直接确认。适用 `servant.bb.skill.sc-bb-1`（《权限访问》）。
- 《权限访问》的「移动至【月之圣杯】」（`sc-bb-1.move-to-moon`）与「未处于交战状态时从月之圣杯移动至一处战场并保留地利」（`sc-bb-1.move-from-moon`）属于同一条「被动/行动阶段」能力，每回合共享 1 次发动上限：同一回合只能选择上月杯或下月杯其中之一，不能在同一回合先上月杯再花 3 蓝下来（反之亦然）。
- `phaseAbilityUseKey` 与 `projectCardAbilityStates` 均统一消费同一共享键 `${sourceId}:sc-bb-1.moon-access`，覆盖 `getLegalActions`、`activate_ability`、客户端状态投影与 `restoreMatchSession` 读档恢复。

### 2027-01-02 裁定：伊凡雷帝《魔兽外形》与新版曼迪卡尔多

- 状态：`decided`。依据：项目负责人于 2027-01-02 直接确认并提供新版曼迪卡尔多 4 张正式卡图。
- **伊凡雷帝《魔兽外形》（`servant.ivan.skill.sc-ivan-2`）**：被动在技能区即常驻生效（不影响前哨部署）；当有玩家发动相关能力试图移动伊凡，或同战场对手获胜要获取战果时，暗置的《魔兽外形》自动公开明置并立即使被动生效（同地点对手获得战果减半向上取整；与秋叶红赤朱各自减半叠加）。
- **伊凡雷帝《于吾梦路 潜行而出之黑犬》（`servant.ivan.skill.sc-ivan-1`）**：三项行动阶段选项共享每回合 1 次上限；沙皇之律仅限魔力 ≥ 1 对手；沙皇之怒为本回合己方每张激活攻击各 +1 威力。
- **新版曼迪卡尔多（`servant.mandricardo`）**：《木剑》（力量/迅捷/魔术，0 蓝 4 威）被动基本威力视为 3 且可如同手牌一般打出（免 8 蓝门槛，可被《骑乘》坐骑召唤打出），未移除前禁止使用曼迪卡尔多其它宝具牌；战斗阶段发动「迪朗达尔」威力翻倍、于战力结算记录实际威力 X 并在回合结束移除游戏，随后《绝世的幻剑》（宝具，8 蓝 X 威，真名解放）解锁并以 X 为基本威力。
