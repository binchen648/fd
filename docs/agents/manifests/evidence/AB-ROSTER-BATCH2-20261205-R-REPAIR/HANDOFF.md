# FD 第二批独立 R 整改（开发记录，非 PASS）

- 冻结对象 012dcda4e9d3091d439e04257619ce8ed920a334，原审 REJECT。任务 AB-ROSTER-BATCH2-20261205-R-REPAIR；授权消息 Sentinel_b8c8cc4d8ce481918ca18bb859a57d5a，只处理附件 B1/F1 和证据。N1 是未入库本地工具缺失，无需把工具塞进业务补丁。
- B1: 坂本龙马 ryoumaBatchMatches 次序末项改用 items[items.length - 1]（变量名 ids）；没有提升浏览器目标或改动牌组、费用、触发条件。锁定依赖的独立树 npm ci --offline；先 npm run typecheck 建立工作区依赖，旧 npm run build --workspace @fd/client 的 TS2550 复现（exit 2）；修后 npm run typecheck 与此完整客户端命令均 exit 0。先直接运行浏览器构建不足以发现客户端 TypeScript 使用的不同 lib。
- F1: V3RosterSandbox 测试 36→46，保留阿尔比恩替换限定和逐组真实建房检查；补核精确第二批十人的 ID。旧客户端定向复现 36/46（exit 1）；修后 npm run test:client 模块 26/26、153/153。
- 其余实测：11 个规则/编译套件 211/211；生成物确定性；实际 client/dist + 本地真实 WS + Edge：童谣/风魔/龙马/莫莱 4/4，含重连与私密投影。不是线上或完整十一回合。
- 改动仅 interpreter.ts 和 V3RosterSandbox.test.tsx，Git diff --check 通过；本地补丁 SHA256 864ac4fa4fcfb7b75d8d1eb32d2aa05d5a89290e30eb9e683e0886305ad1567。根因预防：扩池前按生产图、编译 CLI、规则和 Sandbox 全查人数假设；推候选前用锁定项目依赖顺序运行根 typecheck、真正 tsc && vite build、全客户端测试，而不是用临时 TS 配置或单 Vite 替代。独立审核必须以新提交/同一字节为准，不将本地修复宣称正式 PASS。

Code commit: dd55a5560098e86da6c3a93bcaab7210b7c151d2; tree: 96e3fa7e958571ff4b8a325f6eecf929a4ffd24d. Remote publication approval: Sentinel_f997c04d177081919af555054a05e115. Next commit is evidence only.

- b1-red-after-typecheck: SHA-256 8ae5a2b3740d69f291800a8015f7b22ed7af53ab3ba76e766584e9bc1ab9dcf1
- f1-red-after-typecheck: SHA-256 1a273a6fb0c15345c437d9576894821c6a6214bf1d368f4046729df00e26f9cd
- b1-green: SHA-256 688a88cd09e0f9ceb5e37f54885838bb72af072cffe80fed522010c0769901d2
- f1-green: SHA-256 5c19ef78c8c7ceaaa48718a3791c1ec576e0c9e78cfd87d41ac2c4c42f43bc8c
- workspace-typecheck-green: SHA-256 fafc376cb3c59fa8158c526a5713051aa1e0f57aac54cfe6b40f57fe6458b518
- native-green: SHA-256 3625ce5865a59865f50f730454e3d36e5c42db727217ee73c83f277899e19f56
- browser-green: SHA-256 9c0a436a8e045e89900869c883befb5b5258e8fe2b01f3d13d9e26ebb9f698fe
- generated-green: SHA-256 998866548569dc29d1a4e766f44de664782c0b973d7beea843ce93bf9cb9d1da
- compiler-first: SHA-256 74105df40541c20f9011fb73d3b4a34b6b941eeff371308cec897d00d53e50f2
- runtime-first: SHA-256 006b903fbc5ba3f35afcd272b1024cfebd2c4c6d8eeb7e5480afa9276701a524
