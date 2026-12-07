# 第一批独立 R 复审交接（开发证据；非审核结论）

- 旧基线 / 原候选：origin/main 开发基线 009c96fcc38bb80fb23a8c61f9f33149af947d29；原始复审冻结 SHA 6919784ba5fd67abeb52c6037364f4424a1f9a9a。新的 R 修复从后者断开工作，不掺第二批。
- 补齐历史交接遗漏：土方 52ede38d 后，摩根 cf367bad、尼托克丽丝 b616a79c、原图 ca9bd7dc、前端授权牌面 6919784b 已纳入原审候选。所有这些已存在于冻结版本；没有冒充此次新改动。
- 原保留文件只授权 interpreter.ts、match-session.ts 两个文件的移交，原预约和其他所有者不变。当时没有为以下 13 个已实际新增模块记录逐路径授权，所有者已明确要求保留以下文件并纳入本次独立 R（确认消息：Sentinel_4a2ffd73595c8191b41579844d7dfa0c）。该确认不回填历史授权，不移动其他预约。

| 历史新增路径（packages/rules/src/ability/） | 范围处置 |
| --- | --- |
| carmilla-deployment-choice.ts | 本次保留并纳入独立 R |
| carmilla-native-bloodbath.ts | 同上 |
| carmilla-vampirism.ts | 同上 |
| commander-combat-residue.ts | 同上 |
| hildr-exact-recall.ts | 同上 |
| morgan-avalon-advance.ts | 同上 |
| morgan-ideal-removals.ts | 同上 |
| nitocris-egyptian-magic.ts | 同上 |
| nitocris-sky-immunity.ts | 同上 |
| ortlinde-action-mana.ts | 同上 |
| skadi-rune-use.ts | 同上 |
| tezcat-secret-battle-plan.ts | 同上 |
| thrud-terminal-close.ts | 同上 |

## 原因与预防

1. B1：loader 初始化支持类型时从包含 Runtime 的模块读常量。Vitest 以 compiler 冷启动时先进入环，变量未初始化。修复为纯词汇/验证模块；运行时调用与既有 API 不变。锁定两种入口，各在独立 Vitest 进程验证：compiler-first、runtime-first。一个入口成功不够。
2. F1：把随机 seed 当作固定名单，候选扩池后原测试前提失效。明确给定真实有资格的从者池和测试真正需要的守方，继续断言真实开局、牌组、选择/通行权；禁止加 seed 数掩盖或改正式规则。对 F04 fixture 找不到指定御主直接失败，不再偷偷选别席。
3. F2：实现中加入新能力模块，但没有让真实 diff、预约、交接索引一起更新。以后交接就逐文件比较历史全量 diff 与本轮 scope，任何未覆盖文件先列明再裁定；新 SHA 或生成物一变就更新 handoff；独立 R 必须用 fdkb Reviewer Context 实际解析，不得用开发验收代替。

## 可复验状态

- 审核报告中 6 个测试文件原来 60 失败；B1/F1 独立修复后 79/79 通过。本地无主线修改或推送。
- 新增 cold import regression 已用实际编译器和生产原始包，在两次独立启动通过。
- 此工作树仅是修复候选，旧审核结论不覆盖新候选，开发方也不给 PASS。历史模块已获本次保留确认，F2 仍应由独立 R 核查。


## Candidate and receipt binding

Code/test commit: 24b6cfd88e058ef20bb8e62bcb0f126478813027 (parent 6919784ba5fd67abeb52c6037364f4424a1f9a9a, checked tree ebda366ca988965f06c1dd7b416ce0ccbe868641). The following evidence-only commit annotates this code SHA and does not alter its bytes. The development Receipt is docs/agent-efficiency/receipts/AB-ROSTER-PLAYABLE-20261204-R-REPAIR.json. No self-issued PASS.
