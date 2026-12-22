# 临时攻击前端对接

## 接入范围

任务 A-TEMP-ATTACK-GATE。代码在 codex/musashi-8812785f 的隔离工作树，基线 8812785ff7e1e59b43a37366c23a0882f859ac77，含此前武藏候选。交付前按同目录 RECEIPT.json 和 candidate.patch 复核候选内容。主线未自动更新。

## 权威数据

联机从 MatchRoomProjection.match.view.cards 读取，本地从 MatchSession.getPlayerView 的 cards 读取。以服务器投影中的 instanceId 为牌的身份。每张临时牌都是独立实例，原牌与复制牌可能共用 definitionId。普通创造牌可能借用一张基础牌作内部模板，禁止用该模板补图、费用、属性、技能或名称。

规则端 projectAbilityState 在 packages/rules/src/ability/interpreter.ts，类型在同目录 types.ts。客户端入口为 apps/client/src/state/remote-room-fixture.ts 和 seven-authoring-smoke-fixture.ts，均经 temporary-attack-face.ts 转成 InspectableCard，并保留 temporaryAttack 对象。

| 读点 | 前端行为 |
| --- | --- |
| card.temporaryAttack | 存在时标为临时牌。缺失时不根据名称或 ID 猜测 |
| temporaryAttack.kind | copy 显示「临时复制」，create 显示「临时创造」。旧快照缺失时只标「临时」 |
| temporaryAttack.name / attributes / basic | 使用投影名称、当下属性和基础攻击资格。基本威力与基础攻击资格相互独立 |
| temporaryAttack.basePower / cost | 基本威力和卡面费用，允许缺失，0 是有效值。费用不表示本次实际支付 |
| card.currentPower / powerBreakdown | 当前威力及计算细目。禁止客户端再叠加属性效果或再次翻倍 |
| temporaryAttack.printedText | 展示印文，不据此派发技能。仅使用当前合法动作 |
| temporaryAttack.createdRound | 创建回合。旧快照可能缺失 |
| temporaryAttack.expiresAt | round_end 表示关闭或回合末消解，until_closed 表示残留，source_inactive 表示依赖来源继续生效。旧快照缺失时不猜期限 |
| temporaryAttack.artDefinitionId | 仅允许用此字段经 resolveCardImageUrl 取图。缺失时展示通用临时牌模板。显示武藏复制的宝具时以投影的 1 覆盖原图印刷威力 |
| temporaryAttack.sourceCardId | 可见的发动来源实例，按当前 cards 查找。它指向发动技能的牌，不是被复制的实体。缺失或失去可见性时禁用跳转。不暴露私有牌堆、原实例 ID 或历史出牌顺序 |

InspectableCard 的 power 保存基本威力，currentPower 保存当前威力。imageUrl 已由共享适配器处理。关闭、移区和回合末的消解由服务器决定，遇到待选窗口时可延迟。不要自行删除，也不应播放弃牌或移除实体牌的动画。

## 命令与表现

1. 从当前玩家 legalActions 取 activate_ability，原样派发 cardInstanceId 与 abilityId。不要把技能区的来源牌当成需要打出的牌。
2. 有 pendingDecision 时只显示服务器授权的 candidates 和数量限制。使用同一个 decisionId 提交 choose_target 和 selectedIds。取消、跳过等按钮以合法动作为准。
3. 发送后等待新投影。禁止提前扣蓝、插入卡牌或生成本地 ID。重复点击时锁定请求，断线后按新窗口与 revision 重建，拒绝时刷新当前合法动作。
4. 比较同一局连续投影中新进入攻击区的临时 instanceId，一批多张可合并展示。首屏、重连、读档或重复 revision 不重播。牌消解后移除，来源不可见时不用来源动画。
5. 复制或创造只激活，不额外支付模板费用，不触发打出时、真名解放和常规出牌计数。主动阶段能力按钮仍按合法动作显示。

## 五张卡验收

| 卡牌 / abilityId | 验收操作和结果 |
| --- | --- |
| 六道五轮 / sc-musashi-six-wheels.wind | 只有对手打过牌时不可发动。每次支付 1 魔力选一张自己本回合打出的合法攻击，可选宝具及非宝具技能攻击。复制基本威力为 1，保留印刷属性，原宝具 +5 合计威力不再触发。每回合最多已获得标记数次 |
| 诉状箭书 / sc-atalanta-2.copy | 有地利时复制自己本回合打出的其他合法攻击，可选宝具及非宝具技能攻击，排除来源本身。地利失效时不可结算。复制使用印刷威力或公式，不继承原实例加成 |
| 王之军势 / sc-iskandar-np.create-army | 使用 army_mix 的六个选项，力量 0 到 5 张，余下为迅捷，共 5 张基本威力 2 的基础攻击 |
| 无明三段突 / sc-okita-2.create-attacks | 2 张基本威力 4 的迅捷攻击，不视为基础攻击 |
| 不死的万名骑兵 / sc-darius-3.summon-immortals | 5 张特殊属性基本威力 2 的不死兵。交战后按规则向上取整关闭一半，剩余牌可跨回合。不要统一显示回合末消失 |

旧档含武藏复制对手攻击的实例时应拒绝恢复，不得改写来源或猜测补偿。新投影使用可选增量字段，无需新增客户端命令。

## 前端接续边界

已对接本地与联机卡面数据、可见来源、图像和期限说明。仍由前端负责专属角标、来源跳转、批量入场及消解动画、无图模板和真实浏览器验收。建议覆盖一名操作者与一名观察者、重连、相同模板多张并存、临时牌上显示当前威力为 0 和来源隐藏的情形。
