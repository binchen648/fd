# 第二批候选开发交接

- Task: AB-ROSTER-BATCH2-20261205; code e08fcec1417983d4594704eede7c834a9a6e4884; tree 5e8bca1e67808ce83177967aa9f08a5390bcd001; parent 1e58761063bd4ca19272a6f00a5ee30f55d76e37; target codex/candidate-roster-batch2-20261205. 下一提交仅同步审核证据。
- 用户授权独立候选发布（Sentinel_43cf41182b988191b7f5b66102d1156c），并允许旧编译计数、卡图/名单/CLI 和童谣迁移断言及本地旧池夹具的限范围调整（Sentinel_b9d6290d19f0819183dbb7a09b1d235b）。本轮未改其他预约，没有改分支保护或主线。executable-card-pack.test.ts 仅 191→222 定义及 37→47 牌组，保留所有负向检查。
- 十位：超人俄里翁（非另一俄里翁）、静谧哈桑、列奥尼达一世、枪阶斯卡哈、织田信长、托马斯·爱迪生、风魔小太郎、童谣、坂本龙马、雅克·德·莫莱。正式生成物有 47 档案、46 初始可选（阿尔比恩仅替换）、7 御主、20 事件。41 张图逐文件绑原图字节哈希，30 张起始技能加莫莱附属牌；每位 12 张起始牌。童谣只登记完整 .playtest 档案，不登记旧单技能迁移稿。
- 首批一度发生的初始化顺序问题继续用纯字段导入，并独立测试两种冷启动。对精确候选不继承第一批验收。旧 37 人 local pilot 不得用扩池运行后重复注入候选；保留本地断言并固定旧牌池，一次补跑通过 190/190。不把这些本地试验夹具作为正式候选依赖。
- 开发验收：136/136 发布/编译/卡图/Native，79/79 第一批原 R（合在 production-native.log 的另两项为 2/2 native）；两种冷启动各 1/1。定向浏览器 4/4：童谣私密两次选择、风魔暗牌视角隔离、龙马付三抽弃、莫莱下回合衍生牌；均真实 WS 与重连。未运行全仓或完整 11 回合。构建仅改 Windows 本地依赖分辨路径，实际包和正式公开资源无隔离替换。
- 规范入口：同一候选树 AGENTS.md、READ-FIRST §0–3/6、AB-COLLABORATION-CONTRACT §1–4、AB-OWNERSHIP-REGISTRY、fd-rules-conformance-and-acceptance §7/16–18/23；审核人按 fd-review 独立读取规则/印文/命令。童谣同种基础攻击和风魔即时顺位一轮依照 Sentinel_f421b0c413dc8191b5cc558986212323。
- 无独立 PASS 声明，无 merge / PR / deploy。审查需核实原图、逐卡路径、实际 diff 与保密/重连。

## 校验日志
- production-release-tests: six updated release and native checks, SHA-256 cf7724c08c4bdf089991db3717432df933a67033bbffb375549a17edfa89d620
- production-native: six original R suites and native production roster, SHA-256 ed60dc02dd0981020a8f28664c3110ca2a092e503575b8d37315d9f3b397efa0
- production-compiler-first: clean compiler-first Cold Import, SHA-256 4ca3d7a89e1858e8bb521a528bb569fc074b42874ecde1a9b0e54790e1049a02
- production-runtime-first: clean runtime-first Cold Import, SHA-256 be496bbd12108d48820e7bc63450b1fb58189263520aa0ca5c4f43f09d752d01
- production-targeted-final: retained local 37-suite workshop regression, SHA-256 4b2a30e5ffbf111cad2b18faccfe70b2107fcd9ca242c24510593d29a896480e
- production-determinism: actual candidate artifacts equal two clean compilations, SHA-256 a72e4f8273ede4138096a34ff597f0f1948a53e039fb88b7bdf4f7a5778a0346
- production-vite: client bundle of actual pack, SHA-256 2f2fab0f05622bdf64f61b4413ec033f3d4afe9c256053ea45a97adcee68a657
- production-browser: no content override, four real WS interactions, SHA-256 9c0a436a8e045e89900869c883befb5b5258e8fe2b01f3d13d9e26ebb9f698fe
