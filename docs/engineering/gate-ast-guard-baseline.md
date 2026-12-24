# 三门禁 AST 防回归清单

基线：`a8a52840ba9413dc76d594cceb22f04c94a7aff0`。

`packages/rules/tests/regression/gate-ast-guard.ts` 扫描 `packages/rules/src/ability` 和 `packages/rules/src/core` 的 207 个生产 TS（递归，不含 `__tests__`、`.test.ts`、`.d.ts`）。不扫描 JSON、前端、AI、match-session、内部归档或测试夹具；这些不是本次静态覆盖范围。正式牌包的动态合同由 `formal-pack-gate-contracts.test.ts` 独立验证。两项列入 `test:fast`。

检查三类 AST 读口：物理明暗/翻面标志在条件中直接读取、直接技能类型比较或字面成员判定、被动标签及 `ability_only` 比较或成员判定。包含属性/可选链/字符串下标、反向比较、否定组合、局部直接赋值及参数/嵌套解构别名、局部字面值/数组/Set别名、Object.is 与 switch case。只统计存在的语法表达式，不声称识别完整词法遮蔽、跨函数、动态键、任意数据流、所有插件或每张卡的真实可达性；合法的实际出牌暗置、类型管理、原生能力、签档及公开权限检查可能属于候选。物理明置和受众权限是不同语义，不能互相替代。

每个清单项均由 file、function、normalizedExpression、category 构成精确键，count 是基线多重集数量，baselineLine 为基线定位，status/reason 明确分类。新增表达式、增加相同表达式次数、重复登记及过期项均失败。

- `verified_allow`：已对照实际入口检查，确属合法的门禁本体或明确独立语义。
- `legacy_baseline`：已有条件表达式，尚未逐项证明其规则语义或可达性；冻结，不视为已经核实的合法口径，也不自动当作漏洞。
- `legacy_debt`：已知结构疑点/待裁定，冻结，不在本 PR 修业务。

本次首次冻结 698 次精确出现（623 个不同键）：已核合法 20 次、待核债务 12 次、未核实历史 666 次。明暗 471 次、红背 202 次、被动来源 25 次。上述计数是条件扫描结果而非缺陷数。

只允许经过独立审查的迁移删减；任何确需新增的合法读取必须独立说明具体依据，不能把失败输出批量回填成白名单。仓库没有自动刷新脚本；测试无法阻止有人同时手改生产代码与清单，清单自身的新增/改类需要人工 diff 复审。报告「守卫通过」仅指现有精确库存未漂移，不代表历史债务已修完。

## 纯搬家迁移记录（基线 `bf5a4109`）

仅将 `skillCurrentlyFaceUp`、`isSkillZoneFaceDown` 与奥尔科特同地点明置技能查询从 `ability/interpreter.ts` 搬入 `ability/visibility.ts`，保留原查询依赖/异常与解释器入口。五条已验证 `verified_allow` 精确迁移的 file 与 baselineLine（旧→新）：`skillCurrentlyFaceUp` 4757→18、4758→19、4759→20、4762→23；`isSkillZoneFaceDown` 5284→35。奥尔科特查询已走共享门禁，无直接读取清单项。

其余键（function、normalizedExpression、category）、count、status、reason 均原样保留；不新增允许项/债务，不全量刷新。扫描范围因新增模块从 207 增至 208 文件；总 698 次、623 个不同键及原分类计数不变。此记录是窄迁移，不替换上文首次冻结基线与历史证据。
