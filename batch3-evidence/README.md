# FD 第三批阶段提交（WIP，不是正式准入）

以第二批已复验的 631a873a 为基线；不继承其独立审核，不改正式内容包、共享运行时代码或已有预约。

- 崔斯坦：隔离包编译得 48 档案、7 御主、20 事件、零阻塞；真实七席起手、三技能、签名恢复和隐私通过。四张图验看；两张由同印文开发版对应图补齐，不声称与缺失的 CHM 文件字节相同。未跑正式浏览器 Gate C 或独立 R。
- 布狄卡、伊斯坎达尔、美杜莎：仅「坐骑召唤」复用德雷克的私密选择协议并定向通过。另有技能阻塞全档案，不能认作可玩候选。尼禄要先抽再选，不套单阶段协议。
- published-intake.json 是 20 位来源及初检状态；sources 是只读快照。typed-pilots 是已按印刷威力映射的 10 份牌组；verified-deck-evidence.json 记录其余缺口。

从仓库根目录安装锁定依赖后复验：
```text
npx tsx scripts/compile-playtest-content-pack.ts --pack batch3-evidence/preflight/servant.tristan.verified.json --output batch3-evidence/preflight/out-servant.tristan
npx vitest run --config batch3-evidence/pilot-vitest.mts batch3-evidence/tristan-candidate.test.ts batch3-evidence/riding-gateway.test.ts packages/rules/tests/regression/interaction-room-boundary.test.ts packages/rules/tests/regression/runtime-tristan-pending-power.test.ts
```
发布基线上 4 个测试文件、11 项全过；未将任何草稿加入正式牌池。
