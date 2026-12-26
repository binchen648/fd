# AST 基线差分门禁

本门禁比较 **Git 中的两份已提交清单**，不读取工作树里的 JSON，也不固定某次审计的数量。它与 `gate-ast-guard.test.ts` 分工：后者检查当前源码的实际命中是否与当前清单逐项匹配；差分检查防止同一 PR 同时放宽源码和清单。

| 改动 | 结果 |
| --- | --- |
| 删除旧债、降低同键 count、仅动行号 | 通过 |
| 新增或扩张 `legacy_baseline` / `legacy_debt`、在两种历史状态之间改名、跨门禁类别转移同一判定 | 拒绝；别处删掉同样多的条目也不能抵消 |
| 已证明的一对一纯搬家，包括已批准的 `verified_allow` | 通过。报告逐项列旧位置 → 新位置、数量和理由 |
| 新增 `verified_allow`、从历史条目升级、增加已批准次数，或无法证明是原批准项的迁移 | 必须有 PR diff 之外、精确到本次 HEAD 的 GitHub 审批凭据；不接受 PR 填 `approvedBy` |

**搬家证据。** 首先按表达式、门禁类别、状态和数量配对，候选不唯一不得自动消费；同一删除不能抵两处新增。再读两端源码：用可信基线的 AST 扫描器核实原位置的实际命中 N→0、新位置 0→N，允许旧位置保留不再含原判定的透传包装；整个顶层函数或单一 const 箭头声明的 TypeScript 记号相同，`outer.inner` 等嵌套键还须保留相同的相对嵌套路径（允许改声明名、添加 export 和改变排版/注释）。同名、相同表达式或行号接近都不是证明。模块级搬家仅接受原文件完整内容原样迁移。复杂包装、移动和改实现混合时不猜：拆成先纯搬家后改行为。该判定**不是**跨模块依赖或业务行为等价证明，仍需正常评审、测试。

**本地。** `npm run test:fast` 的纯策略合同在内存运行，不联网、不依赖远端引用。本地复核真实提交使用：

```sh
git fetch origin main
node scripts/testing/gate-baseline-diff.mjs "$(git rev-parse origin/main)" "$(git rev-parse HEAD)"
node --test scripts/testing/gate-baseline-git.test.mjs scripts/testing/gate-approval.test.mjs
```

CLI 退出码：0 无需新增批准；1 违规、格式/对象/历史无效或无法证明符合历史债约束；2 清单有需要独立审批的变更。浅克隆、不可用 SHA、无共同祖先或不唯一 merge-base 一律失败，无网络时可跑内存自测但不要把它当 Git 差分通过。

**CI。** `Test / test` 对 main 的 PR 依赖独立只读的 `gate-policy`。该 job 完整检出事件 base、从 GitHub 获取实际 PR head 并核对 SHA；用 base 版脚本读取唯一 merge-base 与候选 HEAD 的 blobs，不执行候选代码。需要 TypeScript 时只从基线锁文件安装且禁用生命周期脚本。新增授权或改动守卫、差分脚本、CI 等治理路径时，从 GitHub API 核验当前 PR 及两种外部证据之一：非 PR 作者的仓库所有者或显式配置的受信协作者，对当前 HEAD 给出有效 APPROVED；或仓库所有者在该 PR 留下未编辑的精确单行 `/gate-approve <完整 HEAD SHA>`。普通评论、标签和 PR 内字段均无效。更换 HEAD 后须重新审批；可信审核者针对当前 HEAD 的拒绝或撤销不能靠评论覆盖。main push 仍跑原有快检；**真实差分仅作 PR 合入前门禁**，不是事后用 `before` 充当 merge-base。

**维护者上线步骤（不由本 PR 变更设置）。**
1. 在 main 保留 required `build`、`test`、过期审批失效；打开“Require review from Code Owners”并将治理路径交给可独立复核的维护者，或改用独立受保护的 required workflow。CODEOWNERS 本身不会启动保护，required check 同名也不能阻止 PR 改写 workflow。
2. 若 PR 经常由仓库所有者创建，指定可独立审核的协作者并授予治理文件的 CODEOWNER 资格；如需接受其白名单审批，在 GitHub **Settings → Actions → Variables** 配置 `GATE_ALLOW_REVIEWERS`（逗号分隔的 GitHub 登录名）。单仓主模式也可以在独立检查 exact HEAD 后，亲自写入上述专用评论；这是仓主授权，不是假装另一个人做了复审。评论不会自动启动检查，请手工重新运行失败的 Test。评论是对单次 SHA 的授权；编辑或删除不会让已经通过的 required check 即时失效。撤销时先暂停合并，再重跑门禁或推送新 SHA；要求持续强制二人复核时应使用 GitHub 保护规则。不要让自动化代人创建批准。
3. 首次上线时，基线没有比较器，bootstrap 只允许现有运行时、AST 扫描器、基线清单及原守卫测试保持不变；它不会从候选检出新脚本自证。首次引入的 CI 本身仍待审；必须由仓主审阅治理文件、手工发出上述当前 HEAD 专用评论，并重新运行 Test，没有凭据则红灯。后续 PR 才运行已入主线的可信比较器。GitHub 身份本身不能分辨操作账户的是人还是共用同一凭证的 Agent，应隔离审批凭证。

## 【颜色】属性守卫补强（#912 后一次性历史冻结）

同一 Git 差分入口现并行校验普通门禁清单与 `color-token-attribute-guard-baseline.json`。两套 category/status 独立，不能互借条目。色彩守卫单文件词法绑定可跟随模块/闭包/块内别名及实际属性集合，且不因注释或调用共享 helper 的祖先节点免除内部裸谓词。范围仍是现有 ability/*.ts，排除既有 loader.ts、executable-card-pack.ts、color-token.ts；分析仅是词法、当前文件内的保守赋值联合，不是跨文件数据流或自动证明某卡规则正确。

长期政策：新增或扩张 `deferred_topic`（含改分类进入历史债）直接拒绝；精确缩债及经过真实两端 AST 证明且理由不变的一对一移动仍通过。修改历史待审项的冻结理由也不自动放行。新增、扩张或改变 `printed_identity` / `non_card_constant` 的分类、理由需要外部精确 HEAD 授权；跨 category 转移仍拒绝。CI 保护新增扫描器及其测试；不将普通 baseline 搬家误当治理脚本改动。

**首次启用例外，仅此次。** 用户已明确授权补录原主线 `8ff15615a8aecebd7230352e95c92e0d08812ac9` 上经增强扫描器真实发现的 23 个历史出现位置，对应 21 个去重键（两键各 count=2）。本次未修改生产/authoring 数据，既有 84 键逐项完全保留，无过期条目或重分类；完成后 105 键、107 处命中（35 印刷身份、2 非卡常量、70 历史待审出现位置）。普通 AST 基线未改。旧清单 blob `3ea98b439e64e607d3a0cbd8f53ab0759bd2b609` → 已授权新清单 blob `27d43565e3048be9735b2cb7b61aef21e9b0a4d9`。仅在可信基线仍无第二套比较器时允许这一个精确 blob 转移和限定治理文件差异；仍执行旧的可信比较器并要求仓主精确 HEAD 授权。新比较器一旦合入主线，后续新增历史债无例外，直接红灯。首次 bootstrap 不以候选脚本输出作为可信放行证据；独立审查应对照上列原 SHA、新 manifest 及候选源码一致性。

以下新项统一是 `deferred_topic`，**不等于印文已核准或玩家 Bug 已实锤**。13 处参数/结构域、10 处实际属性判断暂不动业务。两处重复键如实记录两个行号；准确理由写在对应清单中。

| 原始文件（ability/） | 函数 | 行号 | count | 规范化表达式 |
| --- | --- | ---: | ---: | --- |
| definition-declaration-deck-capability.ts | validateDeclaredAttributePlay | 215 | 1 | `( DECLARED_ATTRIBUTE_OPTIONS as readonly string [ ] ) . includes ( declaredAttribute )` |
| definition-declaration-deck-capability.ts | definitionDeclarationDeckRuntimeValidForRestore | 365 | 1 | `( DECLARED_ATTRIBUTE_OPTIONS as readonly string [ ] ) . includes ( value )` |
| definition-declaration-deck-capability.ts | definitionDeclarationDeckRuntimeValidForRestore | 375 | 1 | `( DECLARED_ATTRIBUTE_OPTIONS as readonly string [ ] ) . includes ( cardState . declaredAttribute )` |
| definition-variant-battery-capability.ts | validThunder | 79 | 1 | `specs . some ( ( [ i , attr ] ) => i === v . variantId && attr === v . attribute )` |
| definition-variant-battery-capability.ts | thunderBlocks | 91 | 1 | `attrs . includes ( v . attribute )` |
| event-eternal-ice-flame.ts | eternalIceFlameAttackBonus | 13 | 1 | `printedAttributes . has ( tag )` |
| interpreter.ts | sasakiSilenceSource | 690 | 1 | `d . cardFace . attributes [ 0 ] === SASAKI_AGILITY` |
| interpreter.ts | isPlayableSasakiTripleBlade | 814 | 1 | `d . cardFace . attributes [ 0 ] === SASAKI_AGILITY` |
| interpreter.ts | chironExchangeCandidates | 4793、4800 | 2 | `ownAttributes . includes ( attribute )` |
| interpreter.ts | hijikataDistinctBasicAttacks | 9819 | 1 | `attrsB . includes ( attr )` |
| interpreter.ts | tracksMedusaOriginalEyes | 11352 | 1 | `preBattleDefeatAttribute ( a ) === MEDUSA_SPECIAL` |
| interpreter.ts | recordMedusaSpecialEntry | 11366 | 1 | `attrs . includes ( MEDUSA_SPECIAL )` |
| interpreter.ts | armMedusaOriginalEyes | 11376 | 1 | `preBattleDefeatAttribute ( a ) !== MEDUSA_SPECIAL` |
| interpreter.ts | resolveEffectMutable | 13527 | 1 | `secondAttributes . includes ( attribute )` |
| interpreter.ts | resolveEffectMutable | 13735 | 1 | `cardAttrs . includes ( attr )` |
| interpreter.ts | applyAlterEgoTransform | 18743 | 1 | `( ALTER_EGO_MUTABLE_ATTRIBUTES as readonly string [ ] ) . includes ( attribute )` |
| interpreter.ts | settleRepeatedMatchingDraw | 19861、19869 | 2 | `attrs . includes ( attr )` |
| interpreter.ts | dispatch | 27516 | 1 | `ALTER_EGO_MUTABLE_ATTRIBUTES . some ( ( attribute ) => ! d . candidates . includes ( attribute ) )` |
| source-location-castle.ts | isExactAttributeChoiceTarget | 57 | 1 | `SOURCE_LOCATION_BASE_POWER_ATTRIBUTES . includes ( record . id as SourceLocationBasePowerAttribute )` |
| source-location-castle.ts | sourceLocationBasicAttackBasePowerMultiplier | 123 | 1 | `SOURCE_LOCATION_BASE_POWER_ATTRIBUTES . includes ( modifier . attribute )` |
| temporary-attacks.ts | validTemporaryAttackState | 236 | 1 | `attributes . includes ( temporary . attributes [ 0 ] ! )` |

**既有分类风险（只记录，未重分类）。** 旧 `printed_identity` 中五处直接调用 `getEffectiveCardAttributes`：`useCategoryForbidden:3066`、`noblePhantasmBound:5583/5598`、`settleBazettCounter:22843`、`projectAbilityState:25516`，实为动态属性读口；须后续逐项核印文和消费者决定是否迁移或调整分类，不能将该标签视为永久语义背书。本次原条目保持原状。

## 事件印刷战果读取：独立第三份清单

- 规则端统一查询：`getEventPrintedReward(pack, eventCardId)`（`packages/rules/src/ability/event-printed-reward.ts`），返回 fixed（含真正印刷 0）、variable（印刷 X）或 unknown。它不等于牌实体的有效战果、战果池或结算后的实得战果。原始事件定义编译、既有物理放置初始化和纯已公开展示出口的直接元数据读取只按精确登记保留。
- `event-printed-reward-guard.test.ts` 在 test:fast 本地检查 `rules/src` 生产 TypeScript（排除测试/声明文件），包括普通、可选属性访问、字面/单文件可静态绑定的括号键、解构读取及绑定别名；不执行游戏，不扫描字符串中的业务代码，也不声称可以推断跨文件任意动态计算属性。读取键按文件、完整函数名、规范化表达式、分类精确计数。新增、多计、重复或过期登记失败，并指出替代入口。
- 基于 #930 已合入的主线重新扫描：13 个精确注册键/21 次出现，均为 `verified_allow`，即中央读取、编译校验、既有物理事件数值初始化及公开展示；原候选的 2 个 `legacy_debt`（自然印度额外抽取数值与空岩替换记录）已由 #930 清除，现为 0。此治理候选未修改规则行为或旧两份门禁基线，不将印刷 X 当 0。
- 第三份 `event-printed-reward-guard-baseline.json` 分类独立；历史债禁止增长/新增/理由重写，仅允许删除、缩减或同分类同理由的精确完整函数 1:1 搬运。新增/增长/提升 verified_allow 或修改已验证理由需要外部独立的 exact HEAD 权威审批，候选清单里的自证字段无效。三份清单均由受信 base 上的 Git merge-base 比较器读取不可变 blob；新策略采用后，如果分支的 merge-base 还未有第三清单或其头删除清单，直接失败并要求按新 main 更新，不用空清单冒充旧基线。
- **首次采用**：运行时根因修复 A1/A2 应先独立验收，再从其合入基线启用治理 A3。第一次启用时，现有受信 base 的旧双策略仍执行；本候选的新比较器不能给自己 bootstrap 放行。A3 变更受保护扫描器、自测、测试分层、Git 比较器与 workflow 等路径，必须由外部维护者对确切候选 HEAD 独立审批；本地静态匹配与临时 Git 测试不构成实际 GitHub 审批。新策略合入后才由受信 base 运行第三份差分。CODEOWNERS 文件不等同于已启用仓库必需审核设置，不能自称已获实际保护或审批。
