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

- 状态：`decided`。适用 `event.moon_holy_grail.core_intrusion`。
- 并列时每名真实胜者各自可选择自己的至多一张基础攻击，可以不选。不是整张事件限一份，不重新判单一赢家。选择与任何未公开候选按既有视野规则投影。
- 「直至下次进行战斗」以该玩家真正参加下一场有对手的战斗为准，于该场结果结算后解除。独占胜利仍是获胜，但按 §12.4 不属于交战，不消耗此残留；仅在场但未实际参战也不消耗。
- 依据：原印《核心骇入》（月之圣杯图 `ScreenShot_2025-10-27_205447_609.png`）与《FD-Game-Rules-Final》§12.4–12.5。印面「自己的一张」限定每位胜者，而不是替所有胜者分配一张。

### R02 — 项羽《战术躯体》：反应标记事件范围

- 状态：`decided`，运行迁移待办。适用 `servant.xiangyu.skill.sc-xiangyu-1` 的 `sc-xiangyu-1.arm-matrix`；将通用规则 §16.2 OR-D 的同战场原则具体应用于本牌，不改其它反应牌。
- 在能力已发动、该名对手自己的行动回合内，实际明示打出的技能每张、实际使用的令咒每枚，在动作生效时须与项羽处于同一战场。自用、拒绝、取消、仅开窗、非「使用」的损失或转交，不计。暗置牌不推定为打出了技能。于该对手回合结束领取累计标记，领奖时不重算地点。
- 「移动至你所在的战场」是一项成立条件。同一对手的一个行动回合内，至少一次真正自外移入项羽所在战场计 1；该回合同一人重复移入不再加。本来就在场、只部署、取消移动或未改变位置不计。常规移动或效果移动均可，只要是真正的移入。不能以全局行动或简单本体位置代替该能力的同场范围。
- 依据：原图《战术躯体》`ScreenShot_2025-11-02_112528_380.png`（作者索引中的 `112517_851.png` 是项羽概览，生产卡图正确）；技能/令咒项分别印「每」，移入项没有。现 `reaction-counter-capability.ts` 只对移动检查地点、按玩家/轮去重，不视为已落实本条。

### R07 — 库·丘林《突穿死翔之枪》：真正的战斗阶段结束

- 状态：`decided`。适用 `servant.cu.skill.sc-cu-3` 的 `sc-cu-3.gouging-soaring-spear`；不适用于《穿刺死棘之枪》或《战斗续行》。
- 在该战斗阶段既有结果、计分及须先处理的战后链完成后，以阶段终态 `after_battle_ended` 开原有确认窗，只能结算一次；不在结果初判 `after_battle_result_determined` 先派，不在下一阶段再派。按冻结的实际对手和胜者结算，不按结算时站位重数；没有实际对手的独占不给此能力的分，也没有人被它扣分。
- 依据：原图《突穿死翔之枪》（作者档案登记 `ScreenShot_2025-10-31_220516_882.png`，卡面 7 魔／10 威），原印明确「战斗阶段结束后」。当前编译与解释器已使用阶段终态；作者档案中称现挂结果初判的旧开放问题不作当前实现证据。

### R03–R06 — `FROZEN_PENDING_ADJUDICATION`

以下冻结的是**卡牌行为和解释**，不是底座工作。保留当前实现及已有测试的语义，不改卡面、费用、属性、目标、触发、阶段或缺省值。切到对应规则域时先取唯一 Card/Ability ID、原图/规则/FAQ及真实生产路径，再决定是否解冻。

| 编号 | 冻结对象 | 解冻证据 |
|---|---|---|
| R03 | 地利翻倍的印刷阶段（沿用 PEND-04／OR-C 的未决部分，不动已确认的选择权） | 唯一原卡、印刷窗口、实际命令和执行链。 |
| R04 | 裁决者效果的具体发动口径（PEND-01）；未部署是否满足特定的否定地点条件（AF04-03） | 分开绑定到实体令咒/具体卡与能力印文；不把黄金之箭的已确认解释泛化。 |
| R05 | 莎士比亚《阵地建造》X 的字段和语义 | 核原卡 X 在哪一栏及对应版本；不可自行补为 0 或把公式套进已有工房收益。 |
| R06 | 吉尔伽美什及阿塔兰忒复制需要打出时初始化的实体值/变属性 | 原印与实例前后快照；明确创造、复制与真实打出的差异。 |
