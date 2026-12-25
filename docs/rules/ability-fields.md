# 能力字段字典（FD-CARD-AUTHORING 唯一字段权威）

工程阅读路由：docs/agent-efficiency/READ-FIRST.md。本文定义字段合同；原图/规则/用户裁定须按任务核对，正文实现说明不替代运行证据。准入与历史检查统一见 docs/plans/fd-rules-conformance-and-acceptance.md §7/§7.1。本次不改字段定义或卡牌裁定。

2026-11-08 病弱新增卡级 `zoneMoveReplacement` 与 `combatHandRule`。前者固定为 `{from:'hand',requestedDestination:'removed_from_game',replacementDestination:'discard'}`，按用户裁定，御主、从者技能或事件效果移除手牌中的本牌时改为弃置。后者为 `{revealWhenOwnerFights:true,totalPower:0,discardAfterCombat:true}`，在实际参战且本牌位于本人手牌时，仅公开命中实例，最终合计威力设为0，战斗后弃置当次展示的实例。退出战斗者不触发。

病弱使用真实牌库定义 `card.x-weak`，`sc-okita-4` 只作来源条目。三张从者技能以外的病弱进入12张牌库，按牌库卡处理。牌在手牌外时不触发上述移除替换；暗置打出后也不再满足手牌战斗规则。

2026-11-08 「神威车轮」新增 `replace_location_event_from_deck`。它是已激活行动阶段能力的唯一效果，无额外参数。先选当前地点的一张事件，再从实际抽出的两张事件中选一张明置到该地点，未选者洗回事件牌库。两步选择均可保存恢复。抽取、放置触发和事件限制刷新与主线共用；选项只投影给发动者。

2026-11-08 「誓言的羽织」扩展 `set_zone_visibility`。`zone:'hand', owner:'controller', visibility:'public'` 须配 `lifecycle.duration:'this_round'`。实际发动后按该控制者的当前手牌投影，包括本回合新入手的牌。离开手牌后按目标区域处理。公开记录在回合末到期，允许未激活的被动/阶段来源，随会话存档保存。一次性 `reveal_hands` 仍按实例快照处理。

临时攻击的回合限制（用户裁定，见规则书 §11.5）：创建和复制产生的临时攻击只存在于产生它的回合。关闭时立即消解，最迟在该回合结束时消解。存档恢复沿用该回合的期限。后续临时攻击字段统一执行这一规则。

2026-11-08 新增 `create_temporary_attack`。参数 `count` 为1至100的整数，`basePower` 为0至1000000的整数，`attribute` 为单个攻击属性，`basic` 决定是否为基础攻击。实例直接以公开、已激活状态进入控制者攻击区，登记本回合攻击属性。创建本身没有实际打出事件、额外费用或常规出牌计数。期限固定为创建回合，与 `copy_temporary_attack` 共用关闭和回合末消解。

2026-11-08 千里眼新增 `discard_deck_top`、`result.<id>.basePower` 与 `target.printed_base_power`。弃置并公开本人实际牌库顶的一张牌。空牌库先用既有流程洗回本人弃牌。两堆均空时绑定结果的 `affectedCount` 为0，读取基本威力前须检查该值。可用 `targetRef` 等待单张卡牌目标确定后再弃牌。

2026-11-08 神圣的献身新增 condition `controller_has_highest_victory_points`，无需参数。发动时比较当前仍在游戏中的玩家战果。控制者与其他玩家并列最高时成立。准备阶段声明、真名解放和高潮额外奖励沿用已有字段。

2026-11-08 诚之旗复用 `limit:{type:'per_round',uses:3,scope:'this_card'}`。主动阶段能力通常每回合一次，显式声明多次时由已有回合计数执行该上限。单张必选的 `play_selected_cards` 以效果出牌规则预检当前候选和魔力，配合 `exists_target` 在有合法牌时才开放选择。选定后正常付费并追加明置打出，然后抽牌。

2026-11-08 皇帝特权新增 effect `schedule_round_turn_order_position`，参数 `position:'first'|'last'`。对象为能力控制者，限准备阶段主动或被动/阶段能力。与已有 pay_mana、choice 和 branch 组合。准备阶段声明并支付后登记，准备阶段全部玩家完成后应用于本回合后续阶段，保持其他玩家相对顺序。同一回合已有登记时阻止再开启同类声明窗口。

有效顺位供 Session 各阶段、响应排序和 controller_seat_in_first_half 共用。下一回合清除调整，按基础队列正常轮转。modeState.roundTurnOrder 记录回合、基础队列、目标位置和是否已应用，Session 序列化、恢复与检查点验证其结构。旧快照缺少记录时以原 seat 顺序兼容。准备阶段使用的被动/阶段来源按已有展示规则公开该牌。

2026-11-08 接入剩余四张对魔力版本，来源为阿尔托莉雅、斋藤一、拉克什米·芭伊、谜之女主角 X 的现有 JSON 及同一规则程序 core.saber-magic-resistance。印文中的魔法、魔术用词保留，执行属性沿用参考 handler 的魔术属性。保护读取同时补齐发动边界。主动或被动/阶段的保护从声明并安装后生效，本回合保护持续到回合末，来源关闭后仍按已安装记录适用。纯被动可从手牌、技能区按自身条件适用。后续新增保护依照该持续时间建模。

B 线执行原则（2026-11-08 用户明确要求）：每次优先处理已 JSON 文本化的卡牌，先复用已有 JSON 和规则程序，核对现有字段组合及执行器。查看图像仅用于核对文本，不作为选卡或接入的前置步骤。申请新字段前必须说明现有组合为什么无法实现；仅测试本批新接入卡牌。完整执行约束见 `docs/plans/2026-11-04-b-line-field-regularization-handover.md` §0。

2026-11-08 神言魔术式：复用 store_card_value、round.number、controller_at_location_kind、event_location_is、exists_target、move_card 及 after_controller_loses_battle。战斗阶段先主动声明并绑定本回合战场，真实战败后回收一张自己已移除的万符必应破戒；不允许战败后补声明，不跨回合/跨战场追溯。目标不存在时不阻塞结算；当前地图三战场逐分支绑定，未引入新 selector 或字段。

同批已有读点修正：controller_played_highest_cost_noble_phantasm_in_battle_this_round 比较真实参战者和战斗攻击快照对应的本回合宝具费用账本，不再把本人账本的最大值误当整场最高值。场外玩家及已关闭、不在战斗攻击集合的宝具不参与，费用并列最高可满足。highest_cost_noble_phantasm_cost_at_least 对同一战斗集合中的本人宝具取数。按规则书§11.3，被动/阶段的 optional_trigger 可从隐藏手牌/技能区使用，实际选择使用时仅展示来源卡，不默认解放从者真名。

2026-11-08 用户裁决魔术抗性与沙皇之怒均为持续范围修正。七张 Saber「魔术抗性」在战斗阶段发动后，本回合用 `attack.currentPower` 和 `engaged_opponents_same_battlefield` 按当前参战地点和攻击状态把对手的明置、已激活魔术攻击设为 0。离开范围后恢复正常计算，后来进场或追加的攻击满足条件即生效。伊凡「沙皇之怒」用既有 `create_modifier` 对当前自身明置、已激活攻击 +1，包含后来在战斗阶段打出的攻击。两者均用 `in_zone` 和 `card_active` 检查当前目标。

同日补充裁决。魔术抗性范围内的魔术攻击默认归零，包括之后入场、打出或激活的攻击。生效的 `opponent_ability_effects + ignore` 可拦截。仅保护攻击当前威力的已安装效果复用 `attack.currentPower + ignore`，按该修正的范围和牌约束拦截其他玩家的威力修正，保留持牌方自身的加成。按规则书 §12.2，普通自身当前威力修正在其他玩家的同层修正之前计算。

2026-11-08 保护时点裁定见原规则书 §11.3.1。`行动阶段：` 和 `被动/行动阶段：` 是主动发动时点，发动后的保护持续至本回合结束。字段映射将 `phase:'action'` 放在 activation 中，将本回合持续时间表达为生命周期；持续读取保护时不再以当前是否为行动阶段作条件。普通阶段能力完成出牌、激活与声明要求后生效；`被动/行动阶段` 可无需先激活，但仍需在本人行动阶段声明。纯 `被动：` 按牌所在区域及原有适用条件持续读取，无需阶段声明。后续接入同类保护能力统一遵循本裁定，阶段推进本身不解除本回合保护。

`create_modifier.modifier.scope.snapshot` 和阶段主动能力的 `ruleModifiers[].scope.snapshot` 可用于明确要求冻结实例的本回合逐攻击威力修正。设为 true 时保存结算时符合条件的攻击实例 ID，包括空集合。威力读取按保存的名单和生命周期处理。上述两种持续范围修正省略此选项。

2026-11-08 陨铁之鞴（用户已批准）：新增 `targets[].distinctBasePower` 布尔字段，仅允许 card_instance 目标。true 表示所选实例的基础威力两两不同，false 不启用。按既有基础威力公式在提交时读取，比较的是基础威力而非最终攻击威力；零张合法，单张仍需有可确定的基础威力。隐藏且无权读取、无定义基础威力或未初始化动态值不能默认成0。

同值选择原子拒绝，不扣魔力、不打出、不移除剩余手牌，已完成的前置抽牌保留且不重复抽牌，选择窗口继续有效。声明来自已加载能力定义，待决快照省略/关闭该开关不能绕过；在选牌提交及 play_selected_cards 实际执行前均核对整组。正常费用、禁止与效果追加通道保持适用。陨铁之鞴组合 draw_cards → play_selected_cards → move_all_remaining，实现抽2、正常付费追加任意张基础威力不同的攻击、移除剩余自身手牌；不消耗常规出牌位。来源见既有 cards.json，未查看图像。

2026-11-08 黄金剧场：复用 `store_card_value`、`round.number`、`add/multiply/gt`、`after_controller_wins_battle` 与既有 `round_end`。生效首回合计1，来源实例保存生效回合及最近获胜回合；每次真实获胜按生效回合数给战果，本回合未获胜则回合末关闭。来源关闭清除存值，重新打出重新计数。`advanceAbilityPhase(...,'round_end')` 现真正派发已有 `round_end` 事件，先执行回合末文字，再进行临时攻击及持续效果清理；按回合稳定事件 ID 防重复。Session 原有阶段推进共用此入口。此批没有新增 authoring 字段。

2026-11-07 诉状箭书候选。`copy_temporary_attack` 引用必选的单张 `card_instance` 目标。运行时核对所选牌确实由发动者在本回合明置打出，排除来源和临时实例，再按打出时的印刷定义创建公开、激活的临时攻击。当前适用于可从印刷定义独立运行的自动牌。若定义依赖 `card.storedValue`，待裁决初值规则后扩展。牌在区间移动后仍可通过打出记录识别。旧存档缺少打出者时，仅在持有人和控制者一致时按该身份解释。

临时实例沿用印刷定义和新实例自己的使用次数。它记录加入攻击的属性，但不触发实际打出、免付之外的费用逻辑或常规出牌计数。关闭及回合末均消解，原牌照常处理。阶段主动能力复用 `limit.type:'unique'` 和 `groupId`，同一控制者每回合同组限一次。原响应窗口的 `unique` 仍按窗口分组。

2026-11-07 无貌之王接入。现有 `not_card_type` 可作为 `playRequirements` 或 `cardFace.requirements` 的直接子项，`cardType` 必填。出牌前按实际批次对除自身外的每张牌应用牌型约束。暂存时按拟选组合检查，确认时重检。独立效果追加各用自己的批次。明置无貌之王可搭配明置基本攻击或合法暗置手牌，暗置牌对其他玩家保持隐藏。符合规则书 §9.4 的单张批次也可通过该约束。

无貌之王用已有 `choice` 和 `store_card_value` 选择并保存模式，两种行动效果共用一个阶段能力。地利模式用 `create_modifier` 的 `terrain_multiplier`，战斗阶段可声明获胜奖励，按已记录的战场和可信战斗胜者事件给2战果。地利倍率在本回合内遵守来源能力已声明的 `when_card_leaves_active_area` 生命周期。

2026-11-07用户补正（无貌之王）：通常两个常规出牌位与通过效果追加的出牌分开；追加须有明确效果来源，走effect通道，不占常规配额，也不混入常规playedCards批次。基本攻击按cardType:'basic_attack'识别；不得以同回合已打过技能或未经规则证实的第三个常规位，误判无貌之王＋基本攻击组合。原新增泛化排他字段提案已暂停，先复核已有条件及批次前置接线。

补充裁决：明置无貌之王＋暗置的另一张手牌也是合法的常规两位组合。played_with_basic_attack目前只检查明置基本攻击，不可直接作为本卡唯一门槛；不得强制另一张明置，也不得因校验本卡而向其他玩家揭示该暗置手牌。

2026-11-07「塞壬之歌」扩展（用户已批准，裁决已明确）：

- ruleModifier `rule:'card.manaCost', operation:'add', value:数值, scope:{subject:'all_players',location:'source_location',zone:['hand','skill'],constraints:[{type:'is_attack'}]}`：实时调整同地点持有者手牌/技能区攻击费用，受来源激活状态、地点、区域、目标保护及条件约束；与永久改费相加后最低0。印刷值不改写；普通支付、实付查询与宝具费用快照复用当前费用读点。while_active被动按现状求值，不与安装后的同一持续记录重复计数。读点登记于modifier-readers.ts。
- passive阶段能力的`activation.ignorePriority:true`目前仅限明确的前哨advance能力。effect `play_card_group`要求`phase:'advance', includeSource:true, ignorePriority:true, ignoreRequirements:['controller_seat_in_first_half']`，target为单一必选card_instance：将来源与选定牌作为同一批次正常核费、打出，只免指定顺位条件，不默认免除魔力、技能区8魔力门槛或其他限制。目标区域可用`zone:['hand','skill']`。exists_target和选牌窗口预检整组合法性/总费用；不先进入无合法支付组合的强制窗口。
- effect `replace_phase_abilities`，必填`id/target/phase/duration:'this_round'/then[]`：替换选中、受控制且激活的具体卡实例的phase_action主动能力，保留被动和强制文字。当前生成指定阶段、无额外代价及无新目标的主动能力，执行then。记录只保存来源卡/来源能力/模板id/回合，从已验证模板读取效果；不是任意脚本或共享玩家标记。来源或目标关闭、回合到期后失效；替换能力已使用后不能借恢复原主动段再次使用。
- effect `schedule_at_player_action_end`，必填then：必须在自己的行动回合结束前声明，保存当前控制者、来源、回合及结算上下文。主线completePlayerActionTurn在转移当前行动顺位前消费本人的预约，使用playerActionEnds回合账本保证一次；不等到全体行动阶段结束。未声明不发奖、来源不再有效则取消。主线主动结束、自动推进和AI走同一入口；存档和检查点恢复验证替换及预约记录。事件`after_controller_action_turn_ended`只通知对应玩家的行动结束。
- 用户裁决：只替换单独行动，前哨同时允许越顺位及免除其前半顺位使用条件。新主动仍需在自己行动阶段声明，然后本人行动回合末获得7战果并将单独行动移出游戏；塞壬之歌不随之移除，其改费仍在合法范围内生效。单独行动原战败−5强制文字保留。
- 本批新卡测试同时修复主线回合末技能去向：普通非残留技能明置回持有人技能区；基本牌弃置；已使用的每局一次牌移出游戏；仍激活的合法残留继续保留。只按用户要求测试新增塞壬之歌的交互，不将旧卡未重跑的路径宣称为本批全量验收。

2026-11-07「女神的视线」扩展（用户已批准）：

- effect `reveal_hands`，必填`targetRef`（已声明player目标）与`bind`：对合法且不受保护的目标玩家，公开本次结算时的手牌实例集合；牌不移动，不激活、不触发打出或真名解放。binding保存`revealedCards`（实例/定义/原持有人/原控制者/牌名），同时保存已有affectedCardIds/affectedCards结果。新摸的牌不自动加入，技能区、牌库和其他地点不会顺便公开。
- card_instance目标可用`targetsFromBinding:'上述bind'`，配`scope:{zone:'hand',owner:'any',controller:'any'}`和既有约束：仅选择该展示集合内仍在原手牌、定义/持有人/控制者均匹配且能由当前能力控制者合法打出的实例。费用、禁止、阶段、顺位和保护在选择时重新检查。
- effect `play_revealed_card`，必填`target`及`binding`，目标计数必须0..1且引用同一reveal_hands生产者：可选择不打；选择时保持ownerPlayerId，将controllerPlayerId设为能力控制者，走已有playBatch的effect通道，正常付费、记录实际打出并触发相关能力，不占常规出牌配额。没有展示绑定或牌已离开合法区域时不取得代打权限；普通play_card命令不会因此获权。
- 公开当前手牌的权限只在该待选择结算期间有效；完成或放弃后收回。`lastHandReveal`输出最近一次公开信息快照，即使没有可选幸运也能给所有查看者看到本次展示结果；该历史快照不是持续公开手牌或再次代打的授权。客户端显示公开记录并按控制者放置代打攻击，持有人仍单独保留。
- Session序列化、恢复及检查点恢复验证展示绑定的结构、牌定义和持有人/控制者；不把客户端传来的额外卡ID作为授权。后续关闭和回合结束丢弃沿用原持有人去向。
- 本卡的【幸运】为牌名，复用or+has_card_id识别既有`basic.luck`与`card.luck`，不把所有特殊属性牌或臆造幸运属性当作合法对象。

2026-11-06「祈祷之弓」扩展（用户已批准）：

2026-11-07续验：本回合实付支出与宝具费用比较账本在新回合启动统一重置；反例与本批证据见FD-CANDIDATE-ROBIN-PAYMENT-STATUS-2026-11-07。

- 卡级`playPayment:{waiveManaWhen:条件}`只改变本次打出实付。当前接受已有`controller_servant_revealed`及not/or/and组合；拒绝依赖目标选择或能力局部变量的支付条件。`cardPlayManaPayment()`在出牌校验、批量支付和Session支付提示共用，所有费用在扣费、激活和真名解放之前核定。`cardManaCost()`仍返回卡牌费用，`card.currentManaCost`不变；宝具费用比较账本使用支付前核定的卡牌费用，`manaSpentThisRound`只记实付。不隐含免除技能区8魔力门槛。
- 玩家目标`selection:'all'`配已有合法`selector`：在本段结算前自动取得全部符合约束的玩家，min/max只校验、不截断；不开放手工少选窗口。`engaged_opponents*`按实际参战玩家集合取交战对手，排除自己、异场、退战和非战场。
- 条件/玩家约束`has_player_status`，必填`statusId`：查询当前上下文玩家携带的有效具名状态。玩家target.constraints会按每个目标玩家查询，可复用not/or/and。
- effect `apply_player_status`，必填`targetRef`（已声明player目标）、安全标识符`statusId`、`duration:'until_end_of_this_round'|'until_end_of_next_round'`：对全部已解析目标施加状态并遵守对手能力保护。状态复用`status.ts`的activeStatuses，保留sourceControllerId/sourceCardId/sourceAbilityId，另有`targetPlayerId`与精确到期`expiresAtRound/expiresAtPhase:'round_end'`。同来源控制者、同状态、同目标刷新；不同来源的期限独立。
- `poisoned`仅是有实际查询者的标记，不自动造成损失、败北或其他效果；祈祷之弓先对已有中毒对手执行已有`apply_defeat_status`，再施加中毒至下一回合结束。固定期限不随来源关闭或玩家移动消失。Session存档/恢复/检查点验证新目标状态；公开投影仅列有效状态ID，不暴露来源隐藏牌。
- 修复§12.6已有败北读点：战算忽略败北玩家，败北不能打出牌但仍可发动合法能力；败北层数保留到本回合战斗及结束处理之后，在下一回合启动时统一清除。旧控制者/地点状态的期限及部署钩子保持原语义，具名目标状态不被当作地点部署状态。

2026-11-06「痛哭幻奏」扩展（用户已批准）：

- 卡目标 `selector:'same_base_power_non_residual_attacks'`，配 `scope:{zone:'attack_area',owner:'any',controller:'any'}`：按当前战场实际参战者的明置激活攻击分组，按基本威力求值（含基本威力设置，不含当前威力加减）。返回全部有另一张同基本威力攻击作比较伙伴的非残留攻击，排除来源牌；来源与残留仍在比较全集中。退出战斗者、外场、失活或暗置牌不参与。自动解析全部目标，不开手工少选窗口；min/max用于校验，不用于截断。
- effect `close_cards`，必填 `target`（已声明card_instance目标）：按规则书§11.4/§11.5关闭目标。技能明置回持有者技能区；普通攻击先暗置失活、回合末再入弃牌；明确临时实例消解；已使用的每局一次残留攻击移出游戏。对手保护照常生效，自身关闭不受对手保护拦截。此入口用于其他目标，来源自闭沿用 `close_source_card`。
- `close_cards.resultVar`记合格目标数（含被保护而未实际关闭者）；可选`bind`记录实际关闭数量，二者不混用。关闭清除卡实例存值；持续效果按既有来源激活检查失效。内部`cardState.residual`可覆盖印刷残留资格，`temporary:true`表示临时实例。临时身份由复制或直接创造登记，`generatedBy` 只记录来源。
- 痛哭幻奏无目标分支复用`look_at_deck_top`与`move_all_remaining`，只移自己现有牌库顶最多3张，不抽牌、不重洗、不默认公开；有未完成的looked_cards交互时不启动本能力。

2026-11-06 Owner解冻后：`cardFace.cost` 已支持非负数值或 `{formula: AST, printedExpression?: string}`，复用 `basePower.formula` 的受控公式机制。公式费用最低0；不改变威力公式语义。支付前核定每张费用，并复用于实际支付、支出记账和宝具费用记录。见动态卡面方案（docs/plans/2026-11-06-dynamic-card-face-formulas.md，本 checkout MISSING；外部原工作区存在，涉及公式时须核实依赖版本）。

`after_player_deployed_to_location` 为已有部署事件，仅匹配源卡控制者；Session附带实际 `locationId`，可通过 `event_location_is` 判断工房等目的地。不同于普通移动进入事件。残留奖励应要求源卡active，不能在技能区未激活时领取。

配套阅读：字段—技能文本反向索引（docs/audits/epic01/FD-ABILITY-FIELD-SKILL-INDEX-2026-11-05.md，本 checkout MISSING；历史定位，不能称当前验收），可按字段查看现有JSON中的卡文实例、引用文件，以及参考authoring的词汇适配筛查。索引不代表额外能力已经实现或全部原文已覆盖。

> 这份文件是 `docs/plans/2026-11-01-ability-field-closure-plan.md` §5 第 6 步要求的那份「唯一字段权威」。
> **机器权威是代码，本文件解释代码**：白名单在 `packages/rules/src/ability/loader.ts`，执行体在
> `packages/rules/src/ability/interpreter.ts` 与 `packages/rules/src/ability/extended-effects.ts`。
> 三者冲突时以代码为准，并立刻回来改本文件（漂移即 bug）。

写法：`type` 列是写入 JSON 的字面量；「必填」只列**不给就报错或静默不生效**的键；括注行号是 `interpreter.ts` 的定位锚点。

---

## 0. 三层结构

| 层 | 必填 | 说明 |
| --- | --- | --- |
| pack | `schemaVersion:'fd-card-authoring-v1'`、`id`、`cards[]` | 缺任一 `throw new Error('Invalid authoring archive')` |
| card | `id`、`abilities[]` | `id` 必须唯一且非空，否则 `Invalid or duplicate card definition` |
| ability | `id`、`kind`、`activation`、`effects[]`、`execution.mode` | 其余字段按需；`cost` 只在有 `pay_mana` 时能带变量 |

一个 card 只能有**一个** owner；一张卡可以 `abilities: []`（卡面存在、暂无语义，能通过门禁，例如 `servant.shakespeare.skill.sc-shakespeare-3`）。

---

## 1. ability 的 13 个字段

| 字段 | 必填 | 类型 | 语义与判据 |
| --- | --- | --- | --- |
| `id` | 是 | string | 卡内唯一；建议 `sc-<servant>-<n>.<语义>`，测试与日志都靠它定位 |
| `kind` | 是 | enum | 见 §2.1。决定「什么时候能被调用」与「需不需要触发事件」 |
| `printedClause` | 建议 | string | 印文原句，逐字抄，用于对表与 lint；不参与执行 |
| `activation` | 是 | object | `phase` / `opens` / `trigger` / `requiresSourceState`，见 §2.2 |
| `sourceEligibility` | 否 | `{ kind: 'native_skill_or_active' }`；仅明确原生未激活技能区能力，合法来源、时点、阶段封禁及费用仍独立验证 |
| `conditions` | 否 | RuleNode[] | 全部为真才可激活；**纯静态条件写这里，动态条件写进 effects 的 `branch`** |
| `targets` | 否 | Target[] | 见 §4。effects 里用 `targetRef` 引用其 `id` |
| `effects` | 是 | RuleNode[] | 按序执行，见 §3 |
| `cost` | 否 | object | `{pay_mana:{amount}}`；**凡在公式里用到的变量名都必须在这里声明，否则 `Unexpected variable`** |
| `ruleModifiers` | 否 | Modifier[] | 见 §6。必须带 `lifecycle`，否则 `Modifier requires lifecycle` |
| `creates` | 否 | object | 声明本 ability 产生的实体（状态/卡），供 loader 记账 |
| `lifecycle` | 视情况 | object | `duration` + `cleanup`，见 §2.4。**只有 `ruleModifiers` / ongoing 效果需要** |
| `responseWindow` / `limit` / `visibility` / `execution` | 否 | object | 见 §2.5 / §2.6；`execution.mode` 参与门禁判定 |
| `bindings` | 否 | `ResolutionSnapshot[]` | **解析期快照**：在定点前读值，后续引用不受本次结算影响。用于「按打出瞬间的数值结算」 |
| `markers` / `copies` / `transforms` | 否 | array | 印文标记（`真名解放` 走这里）、复制与转化声明 |

`limit.type` 三种写法互斥：
- `unique` → 必须同时给 `conflictPolicy:'only_one_effect_may_activate_per_window'` 与 `groupId`；
- `per_game` / `per_round` → 必须 `scope:'this_card'` + 正整数 `uses`。

---

## 2. 枚举域

### 2.1 `kind`

`phase_action`（主动，占行动窗口）· `passive`（常驻）· `residual`· `declaration_reveal` · `conditional_reveal` · `forced_trigger`（不可拒）· `optional_trigger`（可拒）· `response` · `continuous_formula`（持续计算）

判据：印文以「打出时 / 使用时」开头 → `forced_trigger` + `trigger:'on_use_declared'`；印文以「X 阶段：」开头且是主动选择 → `phase_action`；印文是「直到…」的持续改写 → `continuous_formula` + `ruleModifiers`。

### 2.2 `activation`

| 键 | 取值 |
| --- | --- |
| `phase` | `preparation` / `advance` / `action` / `combat` |
| `opens` | `phase_action` 必填，`controller_action_window`（行动阶段）或 `controller_combat_action_window`（战斗阶段） |
| `trigger` | 见下表，23 个 |
| `requiresSourceState` | 只有 `active` |

`trigger` 全表：`on_use_declared`、`on_card_played`、`controller_action_window`、`controller_combat_action_window`、`after_battle_result_determined`、`after_controller_wins_battle`、`after_controller_gains_victory`、`when_formula_condition_met`、`after_controller_loses_battle`、`while_active`、`when_power_calculation_applied`、`after_battle_ended`、`after_player_deployed_to_battlefield`、`when_play_requirements_checked`、`game_start`、`after_controller_enters_location`、`after_controller_loses_all_command_seals`、`round_end`、`after_controller_first_loses_battle`、`on_card_enters_skill_zone`、`before_situation_or_event_resolves`、`when_movement_options_requested`、`after_player_deployed_to_location`。

`sourceEligibility` 放在能力对象顶层，不写入 `activation`。一般御主原生 `ability_only`、常规攻击及纯被动沿用原有门禁；只在印文明确允许未打出/未激活即可发动的技能区能力声明此字段。该字段只允许真实本人的原生技能槽（从者或御主）、或另有已验证创建/训练授权的特殊来源；单纯物理翻暗不取消此资格，借用、复制或伪造槽位不因此取得资格。它不把技能激活成攻击，不改变主动/自动语义，不豁免同地点暗置技能禁用、阶段能力封锁、属性/宝具禁止、时点、次数、目标或费用。需先激活的普通能力保持 `requiresSourceState:'active'`。

- 原生阶段能力节选：`{"kind":"phase_action","activation":{"phase":"action","opens":"controller_action_window"},"sourceEligibility":{"kind":"native_skill_or_active"}}`。
- 原生条件触发节选：`{"kind":"forced_trigger","activation":{"trigger":"after_controller_defeated"},"sourceEligibility":{"kind":"native_skill_or_active"}}`；只按真实触发结算，不生成主动按钮。
- 普通已激活阶段能力节选：`{"kind":"phase_action","activation":{"phase":"combat","opens":"controller_combat_action_window","requiresSourceState":"active"}}`，不声明 `sourceEligibility`。

编译合同：`sourceEligibility` 仅接受上述精确结构（未知值/额外键拒绝），只用于 `automatic` 的技能定义与真实阶段/强制或可选触发能力，不能与 `requiresSourceState` 并存。编译必须保留此字段；未通过 Loader 或 executable 结构校验不得准入。历史已签牌包保留原身份和内容，无字段兼容仅认已核实的旧定义、归属与精确能力指纹，不依赖显示文案。

### 2.3 `execution.mode`

`automatic`（引擎全自动）· `host_adjudicated`（需主持人裁决，`executeAbility` 直接 reject）· `unsupported` · `text_unconfirmed`。
**B 线只允许写 `automatic`**；其余三种等于「声明了但不跑」，只用于诚实标注缺口。

### 2.4 `lifecycle`

`duration`：`round_count`（必须正整数 `rounds`）/ `while_card_active` / `while_active` / `this_round`。
`cleanup`：`expire_after_duration` / `when_card_leaves_active_area` / `remain_active` / `close_at_round_end` / `discard_at_round_end` / `remove_from_game`。

### 2.5 `responseWindow`

作者侧只认两个键：`opens`（字符串；`kind` 为 `optional_trigger` 或 `response` 时**必填**，否则 `Explicit response window is required`）与 `order`（只允许 `'turn_order'`，写 `priority` 也必须同值）。
loader 会自动补 `order:'turn_order'` 与 `passBehavior:'decline_this_window'`——**作者不要手写 `passBehavior`**。

### 2.6 `visibility`

缺省由 loader 推导；`markers` 含 `真名解放` 时自动补
`{revealsTrueName:true, revealTiming:'on_use_declared', revealScope:'servant_package'}`。
手写 `visibility` 只在需要 `scope:'owner_only'` 等特例时才用。

---

## 3. effect 字典（原有 42 个作用效果 + schedule_at_phase + 1 个结构节点）

`resolveEffect`（`interpreter.ts:1258`）执行 22 个；其余 20 个转发到 `resolveExtendedEffect`（`extended-effects.ts:85`）。`branch` 不算作用效果，单列在 §3.7。

### 3.1 牌与区域

| type | 必填 | 可选 | 语义 |
| --- | --- | --- | --- |
| `draw_cards` | `count` | — | 抽 `count` 张；牌库空先把弃牌洗回 |
| `create_card` | `cardId`、`to.zone` | `count`(默认1)、`then` | 造卡进指定区；`zone:'skill'` 时逐个派发进入技能区事件 |
| `create_temporary_attack` | `count`、`basePower`、`attribute`、`basic` | — | 创建公开、已激活的本回合临时攻击 |
| `move_card` | `to.zone` + (`target` 或 `random`) | `count`、`activate`、`deactivate`、`face`、`optionalCost`、`resultVar`、`scope.subject` | 见下方两种形态 |
| `move_all_remaining` | `from`、`to.zone` | `excluding`(id 数组)、`resultVar` | 把 `from` 区剩下的全搬走 |
| `move_source_card` | `to.zone` | `activate`/`deactivate`/`face` | 移动源卡自身 |
| `play_source_card` | — | `face` | 源卡必须在手牌；按卡类判定去向，派发 `on_use_declared` + `on_card_played` |
| `play_selected_cards` | `target`(手牌) | `face` | 以 `effect` 配额调 `playBatch`，不占行动次数 |
| `look_at_deck_top` | `count` | — | `resultZone` 必须是 `'looked_cards'` |
| `discard_deck_top` | `bind` | `targetRef` | 本人顶牌明置弃置，记录实际牌实例与印刷基本威力。可先完成单卡选择 |
| `replace_location_event_from_deck` | — | — | 当前地点弃一张事件，抽两张选一张放置，另一张洗回 |
| `shuffle_deck` | — | — | 洗牌库 |
| `shuffle_zone_into_deck` | `from.zone` | — | loader 只允许 `discard` → `deck` |
| `set_zone_visibility` | `zone`、`visibility:'public'` | `owner`，手牌须为 `'controller'` | 必须挂在 ongoing ability 上，支持弃牌和本回合本人手牌 |
| `reveal_information` | `subject` | — | `subject.target` 指向 servant 需 `targetRef`；或 `subject.scope:'servant_package'` |
| `claim_and_discard_location_events` | — | — | 拿当前地点的事件牌，累加其 `victoryPoints`，进事件弃牌堆 |

`move_card` 两种形态（二选一，混写会取 `random` 分支）：
1. **定向**：`target` 指向已声明 target；候选经 `implicitCardTargets` 兜底。缺 target 且无 `random` → `Card movement requires a declared target reference`。
2. **随机**：`random` 写**源区域名**（`'any_hand'` = 任意手牌），配 `scope.subject`（默认 `opponents_same_battlefield`）与 `count`。

### 3.2 资源与计数

| type | 必填 | 可选 | 语义 |
| --- | --- | --- | --- |
| `adjust_mana` | `amount` | — | 上限 `manaCaps[id] ?? 12`，下限 0；受 `manaGainBlocked` 拦截 |
| `pay_mana` | `amount` | — | 必须是 0 ≤ amount ≤ 现有魔力，否则 `insufficient_mana` |
| `adjust_victory_points` | `amount` | `player`、`targetRef` | 见下方目标优先级 |
| `adjust_command_seals` | `amount` | `directive` | 归零时派发 `after_controller_loses_all_command_seals` |
| `increase_this_card_mana_cost` | — | `amount`(默认1)、`then` | 给**本卡实例**永久加费，写 `runtime.cardCostBonuses`；与 `cardManaCost()` 对应 |
| `opponents_random_discard` | — | `count`(默认1)、`bind` | 只对同地点 active 对手的手牌（须 `visibility.scope==='owner_only'`）；`seededIndex` 保证可复现；binding 带 `byTarget[].flags.lacks_luck_or_agility` |
| `transfer_vp_to_owner` | `amount` | — | 从控制者转给源卡 owner |

`adjust_victory_points` 目标优先级（`interpreter.ts:1390`）：`targetRef` → `ctx.selections` 里的玩家 **优先**；为空且 `player:'battle_opponents'` → 本场战斗的参战对手（winners ∪ loserIds 去掉自己）；两组都空 → 自己。结果 `Math.max(0, vp+amount)`，不会出现负战果。

### 3.3 位移

| type | 必填 | 可选 | 语义 |
| --- | --- | --- | --- |
| `move_player` | `to` | `targetRef`/`playerIds` | `to` 可为已声明 target 的 id 或地图地点 id；受 `movementLockAt` 的 `blocksEntry`/`blocksExit` 拦截；无目标则移动自己 |

### 3.4 玩家状态

| type | 必填 | 可选 | 语义 |
| --- | --- | --- | --- |
| `apply_defeat_status` | `targetRef` | `then` | 目标排除自己；先查 `immune_to_defeat`，命中则记 `defeat_status_immune` 日志且不生效；否则 append `'defeated'` 到 `statusEffects` |
| `unlock_ascension_skill` | — | `then` | 用御主卡 definitionId 前缀找 `ascensionSkill:true` 且未拥有的定义，塞进 `zone:'skill'` 并派发进入事件 |
| `create_status` | `statusId` | `duration`(默认 `this_round`)、`rounds` | 扩展效果；状态实体记账走 `creates` |

### 3.5 派生与改写

| type | 必填 | 可选 | 语义 |
| --- | --- | --- | --- |
| `create_modifier` | `modifier` | — | 交给 `installCreatedPowerModifier`；`modifier.scope.subject` 有值时用 `subjectPlayerIds` 决定受影响者，否则自己 |
| `terrain_multiplier` | — | `value`(默认2) | 地形倍率 |
| `soul_drag_power_bonus` | — | — | 无参；`amount = ceil(round/2)`，写 `card.currentPower` 规则 |
| `reverse_situation_and_event_power_modifiers` | — | — | 无参；按 `locationId` 记录 `reversedModifierLocations`，对源卡自豁免 |
| `attach_card_to_player_attack` | `target`、`cardId` | `returnAtRoundEnd`、`controllerCannotWinStatus` | 把卡挂到某玩家的攻击上，回合末归还 |
| `close_source_card` | — | — | 源卡 → `zone:'skill'` 且 `active=false` |
| `hide_servant_true_name` | — | — | 从 `revealedServants` 移除控制者 |
| `false_attendant_book_replacement` | — | `sakuraMasterId`(默认 `master.sakura`)、`preserveVictoryPoints` | 伪臣之书；同步 `servantOwnership` |
| `transform_to_return_silence_on_loss` / `return_silence_battle_start` | — | — | 扩展效果，成对用于「失去时转化为…」与「战斗开始时…」两个时点；具体行为读 `extended-effects.ts` 实现 |
| `append_only_rule` | — | — | **空实现**（占位，写了不生效） |
| `remove_advantage_position` / `noop` / `fail_invariant` | — | — | Phase 3A 基建，见 §9 |

### 3.6 御主专用

`record_master_directive`(directive、payload) · `create_independent_deck`(deckId、definitionId、quantity) · `draw_from_independent_deck`(deckId) · `activate_card_by_id`(definitionId) · `replace_card_in_deck`(definitionId、target) · `look_at_match_deck_bottoms`(deckKinds 默认 `['situation','event']`) · `swap_revealed_with_deck_bottom`(revealedKind)。

### 3.7 结构

| type | 必填 | 语义 |
| --- | --- | --- |
| `branch` | `branches[]` | 每项 `{if, then}` 或 `{else, then}`；**取第一个 `condition(if)` 为真的分支，无 `if` 的项即兜底**；命中后执行 `then` 并**继续执行剩余 effects**（`interpreter.ts:1586-1590`） |

`branch` 是唯一的分支手段：没有 `if` 语句，没有三元，条件必须走 `condition` 的 type 集合（§5）。

### 3.8 已获用户批准的延迟结算（2026-11-05）

`schedule_at_phase` 必填 `phase`、`edge:'before'`、非空 `then[]`。phase 支持 `preparation / advance / action / combat`；只允许本回合尚未进入的阶段，combat 对应会话的 battle。暂不支持嵌套 schedule、跨回合或延迟的非玩家选目标，loader 会拒绝相应声明。

排程写入 `modeState.scheduledPhaseEffects`（id、round、phase、edge、context、effects），由 `advanceAbilityPhase` 在切换阶段和派发窗口前执行。到期重新计算 then 引用的已声明 player selector 目标集合，逐个应用 constraints，并校验 count；不要求玩家提前选对手。执行只消费 effects，不再支付 ability cost；源卡离场不取消已支付的排程。队列随 JSON 会话快照保存，消费一次；跳过的阶段与旧回合项过期。结算异常由阶段事务回滚，保留原队列、阶段、日志和 revision。

石化之魔眼：行动阶段主动发动 → schedule(combat,before) → 对 `opponents_at_same_battlefield` 经下述历史条件过滤后的所有玩家 `apply_defeat_status`。印刷4魔力在打出时支付，发动和到期不重复支付。未新增 trigger 或 selector。

---

## 4. 目标（`targets`）

```json
{ "id": "ally", "type": "player", "selector": "players_at_same_location",
  "count": { "min": 1, "max": 1 } }
```

| 键 | 取值 |
| --- | --- |
| `type` | `card_instance` / `location` / `choice` / `player`（四种之外 → `Unmapped target type`） |
| `scope.zone` | 仅 `card_instance` 校验：`battle_area` / `attack_area` / `looked_cards` / `hand` / `deck` / `removed_from_game` / `discard` / `skill` |
| `scope.owner` | 仅 `controller` / `any` |
| `scope.controller` | 仅 `self` / `any` |
| `selector` | 只有 `player` 用，见 §4.1 |
| `count` | **对象 `{min, max}`，默认各 1**；`min ≤ max` 且都是整数，否则 `Invalid target cardinality` |
| `constraints` | 卡目标过滤器，见 §7.1；`choice` 类型不看 |

**坑**：`count` 写成扁平数字（`"count": 2`）不会报错，会被当成 `{min:1,max:1}` —— 静默变成单选。要选两张必须写 `{"count":{"min":2,"max":2}}`。

`location` 目标若写了 `any_enabled_location`，`constraints` 里就只能再出现 `any_enabled_location` / `not_location_kind` / `from_location_in` / `ignore_engagement`，否则 `Any-location selection cannot silently ignore additional constraints`。

### 4.1 player selector 全表（`interpreter.ts:256`）

| selector | 返回 |
| --- | --- |
| `all_players` | 全部 active 玩家 |
| `controller` / `self` | 控制者 |
| `all_opponents` | 全部 active 对手 |
| `opponents_at_same_battlefield` / `same_battlefield_opponents` / `engaged_opponents` / `engaged_opponents_same_battlefield` | 同战场的 active 对手（排除自己） |
| `players_at_same_battlefield` | 同战场所有 active 玩家（含自己） |
| `players_at_same_location` | 同地点所有 active 玩家（含自己，不限战场） |

空 `selector` 返回 `null` = 不做玩家过滤；写错值 → `Unsupported player selector: X`。

---

## 5. condition 字典（`interpreter.ts:679-760`）

**通用反转**：任意 condition 加 `"negated": true` 即取反（`:682`），不用找反向 type。

### 5.1 时机与地点

| type | 参数 | 语义 |
| --- | --- | --- |
| `event_location_is` | `locationId` | 触发事件发生的地点（不是施动者当前所在地） |
| `controller_at_battlefield` / `at_battlefield` | — | 控制者在任一战场 |
| `controller_at_location_kind` | `locationKind` | 支持 `侦察`/`侦查`→recon、地图 id、地点 tag、`workshop`→magic_workshop |
| `source_card_in_zone` | `zone` | 源卡在某区；`field` 兼容 `attack_area` |
| `card_not_on_board` | `cardId` | 该定义没有任何实例在场 |

### 5.2 对手与交战

| type | 参数 | 语义 |
| --- | --- | --- |
| `controller_at_battlefield_with_exactly_one_opponent` | — | 同战场 active 对手恰为 1 |
| `controller_alone_at_battlefield` | — | 同地点无其他 active 玩家，且未被 `engagedPlayerIds` 卷入 |
| `played_with_basic_attack` | — | 同一事件里打出过未盖的基本攻击（排除源卡自身） |
| `event_played_card_has_attribute` | `attribute` | 同事件打出的牌带该属性 |
| `exists_target` | `targetRef` | 该 target 此刻有合法候选 |
| `selected_count_at_least` | `targetRef`、`value` | 已选数量 ≥ value |
| `choice_is` | `choiceId`、`value` | 某选择项被选中 |

### 5.3 资源与战果

补充目标条件：`opponent_lacks_round_attack_attribute` 必填 `targetRef`（已声明 player 目标）、`attribute`（非空字符串）。对所引用玩家逐个检查：必须是控制者以外的 active 玩家，且本回合历史不含该属性。空目标不视为真。在 player target.constraints 中按每个候选的单元素 targetRef 检查，保留原能力控制者身份。

记账为 `abilityRuntime.roundAttackAttributes: Record<playerId,string[]>` 与 `roundAttackAttributesRound`。`on_card_played` 及加入攻击路径（move_card、move_all_remaining、create_card、activate_card_by_id、attach_card_to_player_attack）记录实际接收控制者，属性去重，离场不抹除历史。沿用引擎现有暗置属性不生效的语义，暗置与非攻击卡不记；回合切换清空，旧快照缺字段兼容为空。历史不进入玩家投影。

| type | 参数 | 语义 |
| --- | --- | --- |
| `skill_zone_mana_at_least` | `value` | 源卡在技能区时判魔力；卡带 `playRuleException` 则恒真 |
| `controller_mana_at_least` / `min_mana` | `value` | 控制者魔力 ≥ value |
| `can_adjust_mana` | — | 未被封魔且未到上限 |
| `controller_won_battle` / `controller_loses_battle` / `controller_sole_winner` | — | 读 `event.battleResult` |
| `highest_cost_noble_phantasm_cost_at_least` | `value` | 本回合已打出的宝具最高费 ≥ value |
| `controller_played_highest_cost_noble_phantasm_in_battle_this_round` | — | 打出的是本回合战斗内最高费宝具 |

### 5.4 御主与座位

`controller_servant_revealed` · `controller_used_command_spell_this_round` · `directive_recorded_this_round`(directive) · `controller_seat_in_first_half`（座次在前半）· `binding_cards_lack_attribute`(binding、attributes)。

### 5.5 逻辑

`not`(`condition`) · `or`(`conditions[]`) · `and`(`conditions[]`) · `gt` / `lte`（`left`/`right` 可为字符串=变量名，或公式 AST）· `not_controller`（**恒 true**，仅作约束占位，别当否定用）。

---

## 6. ruleModifiers

```json
{ "rule": "card.currentPower", "operation": "add", "amount": 2, "subject": "controller",
  "lifecycle": { "duration": "this_round", "cleanup": "expire_after_duration" } }
```

`operation`（8）：`add` / `set` / `ignore` / `lock` / `exclude` / `forbid` / `negate` / `require`
`subject`（10）：`controller` / `single_opponent` / `source_card` / `source_card_owner` / `opponents_same_battlefield` / `engaged_opponents_same_battlefield` / `opponents_at_same_battlefield` / `opponents_same_location` / `all_players` / `this_effect`

`rule` 全表（`loader.ts:52`，**21 条**，每条都必须在引擎里有真实读点）：

`attack.currentPower` · `card.currentPower` · `card.manaCost` · `battle.totalPower` · `effect_prevention` · `use_skill_card` · `play_card_attribute` · `enter_or_leave_current_battlefield` · `terrain_and_external_servant_or_npc_effects` · `movement.reverse_arrows` · `situation_restrictions` · `situation_play_forbid` · `skill_zone_mana_requirement` · `skill_zone_mana_at_least` · `netherworld_protection` · `command_spell_phase` · `opponent_ability_effects` · `immune_to_defeat` · `deployment.requirement` · `terrain.multiplier` · `battle.winVpBonus`

**加新 rule 名 = 同时加引擎读点**，否则是死字段（`verify-candidates` 之外还有 `FD-CANONICAL-EFFECT-IR` 门禁）。

`effect_prevention` 是唯一有附加约束的 rule：`operation` 必须是 `ignore`，且必须带 `priority:{tier:'explicit_exception'}`，否则 `Prevention exception requires explicit_exception`。

---

## 7. 约束

### 7.1 卡目标约束（`interpreter.ts:234-253`）

`base_power_at_most`(value；要求该定义 mode 与全部 ability 都是 `automatic`) · `has_card_id`(cardId) · `not_card_id`(cardId) · `has_attribute`(attribute) · `not_source_card` · `played_this_round` · `not_card_type`(cardType) · `is_attack`(face) · `card_active` · `card_face_down` · `in_zone`(zone) · `or`/`and`/`not`

### 7.2 地点约束（`interpreter.ts:390-403`）

`any_enabled_location`（恒真）· `from_location_in`（恒真）· `ignore_engagement`（恒真）· `not_location_kind`(`workshop` 排除魔术工房；`battlefield` 排除带 battlefield tag 的地点)

`ignore_engagement` / `from_location_in` 的「恒真」是历史实现：它们在 loader 里承担**声明**作用，真正的过滤在候选生成侧。写它们等于写注释——不要指望它们过滤。

---

## 8. 公式与指标

`op`（11，`loader.ts:49`）+ 各自 arity：

| op | 操作数 | 说明 |
| --- | --- | --- |
| `const` | 用 `value` | 必须是有限数字，字符串会报 `String expressions are forbidden` |
| `var` | 用 `var`（或 `name`） | 只能是 server metric、`result.<id>` 或本 ability 已声明变量 |
| `add` / `multiply` / `min` | ≥1（`args[]`） | 逐项折叠；空 args → `Formula operands are required` |
| `ceil` / `floor` | 恰好 1 | 否则 `Ceil requires one operand` |
| `divide` | 恰好 2 | **分母 0 直接 reject `Divide by zero`**，不会返回 0 |
| `gt` / `lte` | 恰好 2 | 返回 0/1 |
| `count_cards` | 0（用 `owner`/`zone`/`constraints`） | `owner` 只允许 `'controller'`；数「控制者自己、该 zone、满足全部 constraints」的牌 |
| `count_cards`（本场计分事件牌） | 0（`scope: scored_battle_events`，至少声明 `minPrintedVp` / `maxPrintedVp` 之一，含边界） | 只数已完成结算的这场战斗中实际纳入事件战果池的事件牌，按印刷战果筛选；当前只允许在可信胜战触发的个人战果公式中使用，不支持混用玩家牌的 `owner` / `zone`，不读取其他战场、事件牌库或事件弃牌堆。 |

非 op 取数写法：`{"formula": <AST>}` 直接内联；`{"formulaRef":"cardFace.basePower"}` 取源卡卡面基础攻击力；`{"formulaRef":"card.currentManaCost"}` 在能力cost数组中读取源卡当前魔力消耗（动态卡面费用+既有改费，用户于2026-11-06批准）。后者不可用于cardFace.cost、cardFace.basePower或其他非能力代价路径；loader拒绝，运行时另有递归检测，不回落到0费。

`move_card.activate:true` 可初始化尚无运行时状态的牌；因效果加入攻击时不填写playedRound、不派发打出事件，但按实际属性记录加入攻击历史。已有playedRound保留为此前真实打出的历史；`played_this_round`只认当前回合的真实打出记录。

限制：`depth > 8`、节点数 `> 64`、AST 预算 128 步、结果非有限 → 各自报错。

**server metric 全表（8）**：

| 指标 | 实际取值 |
| --- | --- |
| `controller.availableMana` | 控制者当前魔力 |
| `consecutive_play_rounds` | 该源卡连续打出回合数，**缺省 1** |
| `controller.movement_distance_this_round` | 控制者本回合累计移动距离 |
| `round.number` | 当前回合数 |
| `controller.players_moved_in_this_round` | **同地点、除自己以外**本回合移动过的玩家数（不含自己） |
| `controller.mana_spent_this_round` | 控制者本回合已花魔力 |
| `controller.battlefields_passed_or_stayed_this_round` | 本回合经过或停留的战场数 |
| `battle_opponent_count` | 本场战斗对手数（PR-37 新增） |

`result.<id>` 通用字段为 `affectedCount`、`affectedPlayers`（受影响玩家数）。`discard_deck_top` 成功弃置一张牌时另外提供 `basePower`，按牌面公式求值并在移区前保存，不含场上威力修正。

`battle_opponent_count` 的特殊之处：它由服务端在 `EffectContext.battleOpponentCount` 派生，**只经 `effectVariables()` 合流进公式求值**（`interpreter.ts:480`）。所以：
- 可以在 `amount` / `count` / `value` 的公式里用；
- **不能**写进 `cost`/`variables` 声明（`executeAbility` 的守卫会报 `Unexpected variable`）；
- 新加同类派生指标 = ①`types.ts` 加 `EffectContext` 字段 ②`context()` 返回值带上 ③`effectVariables()` 合流 ④`loader.ts` serverMetric 登记（否则 `Unbound server metric or variable`）。

`resultVar` / `result.<id>`：effect 产出结果后，后续 effect 可用 `{"var":"result.<id>"}` 引用；引用必须晚于生产，否则 `referenced before it is produced`。

---

## 9. `mechanicKeys`（合法键名，`loader.ts:76`）

写了不在这个集合里的键 → `Unmapped mechanic field`。分组速记：

- 通用：`type` `id` `printedClause` `scope` `subject` `owner` `player` `target` `amount` `count` `value` `min` `max` `uses` `optional`
- 区域与移动：`to` `from` `zone` `resultZone` `excluding` `activate` `deactivate` `face` `optionalCost` `ignoreEngagement` `locationIds` `locationId` `maxSteps`
- 目标与选择：`targets` `targetRef` `selector` `playerIds` `constraints` `choiceId` `options` `label` `condition` `conditions` `targetKind` `attributes`
- 公式：`var` `op` `args` `left` `right` `formula` `formulaRef` `printedExpression` `expr` `valueType`
- 绑定与结果：`resultVar` `bind` `binding` `bindings` `read` `prev` `onFailure` `transaction` `snapshot` `targetsFromBinding` `flag` `field`
- 牌与卡：`cardId` `cardType` `attribute` `sourceCard` `object` `controller` `location` `definitionId` `quantity` `deckId` `deckKinds` `revealedKind`
- 结构：`branches` `if` `then` `else` `negated` `tier` `specificity` `kind` `rule` `modifier` `aggregate` `operation` `random`
- 御主：`directive` `payload` `rounding` `targetPlayer` `oncePerRound` `replacement` `returnAtRoundEnd` `preserveVictoryPoints` `sakuraMasterId` `fallbackServantPool` `controllerCannotWinStatus`
- 基建：`ids` `reason` `message` `statusId` `duration` `interpretation` `name` `source`
- 延迟结算：`phase` `edge`（schedule_at_phase 使用；then 已在原集合）

> 注：`lifecycle.rounds` 不在本集合内 —— `mechanicKeys` 只扫 mechanics 节点，`lifecycle` 是另一套校验。别因为没报 `Unmapped mechanic field` 就以为键名合法。

---

## 10. 三个组合手法

2026-11-06卡实例存值（用户已授权）：

- effect `store_card_value`，必填安全标识符`id`与数值/AST `value`。只写入激活来源实例的`cardState[instanceId].values[id]`，不跨卡共享。
- `{"formulaRef":"card.storedValue","id":"已声明的写入ID"}` 可供基本威力与后续能力读取。loader要求该卡声明写入；不用于初次打出前的`cardFace.cost`。未初始化/已关闭时明确拒绝，不默认为0。
- 普通移动出激活区、关闭、暗置失活后清理；残留且仍激活则跨回合保留。存档与回放写出/恢复校验数值，非法键、非有限数不接受。使用同一实体牌的新一次激活重新计算。
- `base_power_at_most` 在未初始化X时将该手牌视为暂不满足目标资格，而不是猜测X=0；已经激活并记录X的牌正常按实际数值判断。
- 高声颂爱的“返回数量+2”为单次结算快照，不随后续抽牌变化；威力加成也不改变维护费。支付或关闭用已有choice/branch/pay_mana/close_source_card组合，无新增维护费专属类型。


2026-11-06神授智慧扩展（用户已授权，仅本场战斗中的基础攻击）：

- 卡目标约束 `controlled_by_battle_participant`：控制者本人及目标牌控制者必须实际参战，目标实例须在服务端战末 `battleCardIds` 快照中；`value:'opponent'` 再排除控制者本人。结合原有card_active/非暗置/基础牌类型/属性约束，不读取对手隐藏牌。
- bindings `read:'target.base_power', targetRef:'单卡目标ID'`：取该选择的基本威力（含基本威力设置），在交换前保存；不含当前威力加成，不读取隐藏对手卡。两个数值可直接复用gt比较。
- bindings `read:'target.printed_base_power', targetRef:'单卡目标ID'` 保存单张选定牌的印刷基本威力，照常求值牌面公式。基本威力设置与当前威力修正不进入该读点。读取权限沿用 `target.base_power`。
- effect `exchange_cards_to_hands`，`target`与`targetRef`为两个不同的单卡攻击区目标：完整验证同场实际参战、基础攻击、激活、属性相交和对手保护后，一次性进入彼此手牌，更新owner/controller/owner_only可见性并关闭两张攻击；失败不只交换一边。不触发打出或移动进入事件。
- 本卡复用单场 `after_battle_result_determined` 可选窗口，不把战斗阶段整体结束的 `after_battle_ended` 改成逐战场事件。Session以modeState.battleResolutionProgress保存已完成战场，战后窗口暂停及恢复后不重复战算/计奖。
- 单独行动可复用 `not(not_source_card)` 精确匹配来源实例，再用 `played_this_round` 判断其本回合真实打出；可通过多个合法zone目标的exists_target组合覆盖关闭/移除后的来源，无需新建共享标记或“已使用技能”字段。


2026-11-06护国鬼将扩展（用户已授权）：

- effect `schedule_deployment_on_battle_win`：仅战斗阶段、控制者位于战场时执行；保存本回合/战场/控制者/来源。可信 `after_battle_result_determined` 须带匹配locationId，且控制者为胜者，才确认预约。次回合开始通过Session部署入口兑现一次，过期/败北/淘汰不兑现。它不是普通移动，也不扩展 `schedule_at_phase` 的同回合合同。
- `create_modifier.modifier.scope.subject:'players_moved_into_current_battlefield'`：服务端从同战场玩家与本回合移动记录交集派生（不是人数公式、不是客户端选人）；创建合计威力修正时固定为实际玩家ID集合。未进入移动记录的普通部署者不匹配。
- 预约保存在modeState.deferredDeployments，含captured location、declaredRound、dueRound、confirmed/decided及来源身份；快照写出/恢复/回放恢复校验，次回合消费后移除。来源不必持续激活；真实地点/入场/地利限制仍适用。效果部署不推进正常玩家顺位，不触发移动记账。
- `cardFace.typeLabel:'被动'` 的从者技能不作为免费攻击打出；其既有passive阶段能力可从技能区主动发动。原图没有印刷费用/威力时不捏造数值。
  纯被动卡用 `playTiming.mode: ability_only`，省略未印的 `cardFace.cost` 和 `cardFace.basePower`，不要填 0 或 null。能力自身的阶段、触发及魔力费用仍写在 `abilities`。正式包编译会拒绝被动技能的 0 占位；确实印有 0 的攻击依原图保留。


1. **`negated:true`** — 任意 condition 取反。别为否定新造 type。
2. **`then` 链** — `create_card` / `apply_defeat_status` / `unlock_ascension_skill` / `increase_this_card_mana_cost` 支持 `then`（同一条 effect 的后续动作），其余靠 `effects` 数组顺序。
3. **`branch`** — 条件分支唯一手段；命中分支后剩余 effects 继续执行，不 return（`interpreter.ts:1586-1590`）。

---

## 11. 写完自查（14 条）

1. `pack.report === []`
2. 每个 `type` 都在 `supportedTypes`（本文件 §3–§7 出现过的都在）
3. 每个键都在 `mechanicKeys`（§9）
4. 公式里的每个 `var` 是 metric 或已声明变量；派生指标走 `effectVariables`
5. `cardFace.basePower` 是公式 AST，不是字符串
6. `move_card` 有 `target` 或 `random`
7. `move_player.to` 是 target id 或地图地点 id（`miyama_town` / `shinto` / `magic_workshop` / `recon` / `moon_holy_grail`）
8. `play_selected_cards` 的 target 指向手牌 `card_instance`
9. 带 `ruleModifiers` 的 ability 有 `lifecycle`
10. `limit.type:'unique'` 带 `conflictPolicy` + `groupId`；`per_game`/`per_round` 带 `scope:'this_card'` + `uses`
11. 技能卡回归测试里实例放 `zone:'attack_area'`（放 `skill` 永远不 active）
12. `target.count` 是 `{min,max}` 对象，不是数字
13. 印文里的每个分句都能在 `printedClause` 与 `effects` 之间一一对上，没有「写了但跑不到」的装饰性 effect
14. 新增原语时：`supportedTypes` 登记 + 引擎分支 + 回归三件套，并回来更新本文件
15. 新增 metric / rule / op 时，同时补引擎读点与本文件对应表

---

## 12. 未覆盖的类型（写前必须读源码）

下面这些 name 在 `supportedTypes` 里、但本文件未给参数语义（多为别的链路在用）。要用先读实现，别按名字猜：

| type | 近似位置 |
| --- | --- |
| `integer` / `choice` / `explicit_ids` / `power_bonus` / `terrain_bonus` / `has_terrain` / `opponent_has_no_terrain` / `reachable_along_arrows` / `existing_attack_controlled_by_target` | `packages/rules/src/ability/loader.ts` 校验侧 + `packages/rules/src/ability/interpreter.ts` 的 `candidates()` / `condition()` 兜底分支 |
| `remove_advantage_position` / `noop` / `fail_invariant` | Phase 3A 的 `resolution-dataflow.ts` 通道；不能据白名单推定 ability interpreter 可执行 |
| `move_source_card` | 与 `play_source_card` 同源，参数见 `packages/rules/src/ability/interpreter.ts` 的 `moveCard` 调用点 |

判断方法：`grep -n "'<type>'" packages/rules/src/ability/*.ts`，看它出现在 loader 白名单还是真有执行分支——**只在白名单里等于哑字段**（`append_only_rule` 就是例子）。

## 13. 仅供主持人裁决的卡面档案

卡级 `execution:{mode:'host_adjudicated'}` 仅允许与 `abilities:[]` 同用。loader 保留卡定义并设 `card.mode='host_adjudicated'`，不产生自动能力，也不作为结构错误；自动打牌发现与执行均排除该卡。verify:candidates 的零 finding 仅表示结构合法，不证明此卡自动可玩。卡级其他 execution 声明或同时带能力则报 issue。能力级 host_adjudicated 原有门禁逻辑不变。

## 14. 地利基础设施字段与读取（2026-11-05，T1/T2）

原规则依据：FD-Game-Rules-Final.md §3.3、§8.2、§12.2；具体付费限制对照无间业火印文。以下为已获本轮授权实现的基础设施，不包含NP扩展。

- `modeState.terrainAssignments[locationId]`：与地图地利槽数等长的`Array<PlayerId|null>`。null表示空位；删除占领不压缩数组。读取、普通部署、失去、移动释放、Phase3A和快照统一使用`ability/terrain-state.ts`。
- `modeState.terrainStateVersion=1`：保序槽状态。旧密集数组按保存索引解释，规范化时记`terrainCompatibility={strategy:'saved-index-only',historicalIdentityVerified:false}`，不是历史还原。未知玩家、过长槽数组、未知状态版本等非法快照明确拒绝恢复。读取投影不为了补齐数组而修改状态。
- `deploymentSlots()`按`terrainBonuses[index] <= paidVp`限制可用槽；Session按允许且空闲的槽中印刷值从高到低分配，不再用占领人数或index+1替代槽值。
- 已有`create_modifier`可使用`modifier.type:'terrain_bonus'`，`operation:'add'`（缺省）或`'set'`，`amount`/`value`、`scope.subject`与`locationId`/`location`、`duration`。set与add均记入terrainBonuses，由operation区分；其余operation运行时拒绝。`terrain_multiplier`沿用现有通道。不新增effect type或selector。
- 结算先汇总合法槽值，加所有有效地利增加，再乘有效倍率，最后应用地利设置，才汇总到合计威力。多个设置仍按记录顺序消费；涉及相互冲突的专属卡面需按规则书优先级单独验证，不以本服务代替裁决。
- `BattleModifierBreakdown.terrainCalculation`提供`slotIndexes/base/addition/multiplier/setting?`供结算证据读取；`CombatParticipantInput.terrainSlotIndex`兼容旧单槽输入，可用`terrainSlotIndexes`表达多槽的结算输入。该输入不构成NP取得多槽的授权或客户端命令。
- 普通/效果移动释放离开地点的占领，不补领新地利；回合重置清空。事件「给予地利占领者」的加成按玩家去重，不能因占两个槽重复给同一玩家奖励。

骑英之缰绳仍为host_adjudicated：三槽选两槽、自身槽、重部署限制/费用及触发语义未裁决，不新增重占动词，不自动执行移动半句。

## 15. 印文—字段—执行—展示映射与已确认裁定

本节为既有字段的核验地图，不新增 JSON 键、类型、默认值或独立 Registry。项目所有者本次确认只在 FD-Game-Rules-Final.md §16.2 OR-20261201-A–E 的对象/维度适用；未定阶段和事件集合仍为 PENDING_ADJUDICATION。字段默认不能替代未确认规则，现有实现与裁定冲突时保留两方证据，不“归一化”原文。

| 概念 | 印刷/裁定语义 | Authoring 定位 | Runtime 必核对象 | 展示要求与缺口 |
|---|---|---|---|---|
| Optional Trigger | 按“可以/被动阶段”等规则决定选择，OR-A/C仅对应对象 | §2.1 kind optional_trigger、§2.2 activation、§2.5 responseWindow；不要只改 execution.mode | interpreter 的响应开放/接受/decline、实际 effect 与 usedAbilities、Session 继续路径 | 接受/拒绝操作明确；拒绝不产生可选效果副作用；字段可解析不代表消费者已接入 |
| Batch Play | 同批不是依次；OR-B同批不立即反转/加属性，批后效果另算 | 已有 played_with_basic_attack 条件及 play_selected_cards；检查当前 schema 实际支持，不发明 batchId 字段 | playBatch 的 playedCards、事件过滤、regular/effect 配额与费用；同批关系不依赖遍历顺序 | 显示同批/追加来源，不用多条 UI 日志推断顺序 |
| Event Scope | 具体事件语义来自完整卡图；OR-D仅限该特殊机制 | trigger/conditions/targets/selector 的既有组合；不能猜 event type | processAbilityEvent/processEvent 的 actor、source、目标、战场与派发时点 | 仅向合法查看者显示该归属结果；不同类型 counter 不共用推断 |
| Counter Owner | 指定实体/玩家/来源的归属；OR-D需独立标记 | limit.scope 和实际状态合同；通用费用/移动账本不是反应标记 | types.ts AbilityRuntime 的真实账本、写入口、Consumer、序列化；本分支未核实完整独立反应标记字段，记 RUNTIME_GAP | 展示谁持有、增加原因，不伪造全局计数 |
| Counter Lifecycle | 按印文分别确认每阶段/轮/局/实例语义 | §2.4 lifecycle、limit、对应公式/指标；不得把 duration 默认当未知规则答案 | 初始化/更新/重复事件/重置/过期/撤销或恢复（适用时）；manaSpentThisRound 测试不能替代反应计数 | 显示有效/已过期，不保留幽灵状态；期限未知阻塞该语义 |
| Phase Restriction | 原阶段与玩家选择不丢失，OR-C阶段未定 | activation.phase/opens、playTiming、Requirements 区分；双方矛盾须待裁定 | getLegalActions/canActivate、dispatch、Session阶段推进及所有 Consumer | 正确阶段开放，错阶段 Server 拒绝；UI隐藏不是强制校验 |
| on_use_declared | 对适用即时真名条款随正式使用声明处理，OR-E不额外开窗 | §2.6 visibility/revealTiming；不覆盖明确 conditional timing | Loader 推导→声明事件/activate→reveal→Projection，单次执行、失败无重复公开 | 正式结果后公开；不能动画假成功或要求第二次点击 |
| ability_only | 卡面纯能力与普通打出权限必须区分；OR-A不因建模成卡而变成普通攻击 | 是本任务的语义检查名称；当前本分支未核实有该 authoring enum，严禁直接新填 unsupported 字段 | Loader/cardType/打出合法性/真实 playBatch 和效果替代入口都须约束；字段缺失走 P2 Proposal | 不仅隐藏按钮，原始命令也须拒绝非法普通打出；带主动/例外能力逐条核对 |

逐项回归见现有验收规范 §7.2 Historical Defect Regression Requirements；每张卡的历史问题与缺证据见 §7.3。四层必须分别记录，不能拿展示标签证明 Runtime 生效、拿 Runtime 成功反推印文，或拿字段组合覆盖所有者明确裁定。

## 16. 扩张事件牌的规则说明与公开投影

- 新增或更新任何通过扩张进入对局的事件牌时，必须为每种定义登记**可核对的完整原印文**；每个实体副本应以正式定义 ID 取得同一说明。缺少印文或原始证据时标记待补，不得以只有牌名、卡图或「未提供说明」作为正式验收通过。
- 卡牌公开时，服务端沿现有战场事件投影提供规则说明，客户端直接展示；普通战场投影的暗置牌位只能显示匿名牌背，不得携带印文、牌名或定义 ID。规则另行授权的私下查看仍走其原有受控入口。替换进入牌位时使用实际公开事件的定义，不借邻场或同名牌面。
- 原印文保留阶段、适用对象、例外和 X 等变量；动态奖池、实际生效与结算结果仍分别读取后端权威状态，禁止前端把印文转算成结果。
- 正式扩张目录的准入回归应覆盖**所有实体副本和三端原始投影**：公开有印文及正确牌池奖励，暗置不泄露原文或定义。印度扩张本组原印文见 master.peperoncino.playtest.json 的 master.peperoncino.skill.s4；验证见 runtime-event-history-visibility.test.ts。
