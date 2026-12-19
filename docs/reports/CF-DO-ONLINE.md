# CF-DO-ONLINE 独立持久化模块

本轮按用户追加指令，仅完成独立模块，保留 match-session.ts 的原预约。已实现存储基础，未宣称 DO 联机第一阶段完成。

Task ID CF-DO-ONLINE；Owner A；Base SHA 6dbf110c205700c1ed44998e507e4c51a49d4f6d。分支 feat/cf-do-online，工作树 C:/Users/chenshang/.codex/worktrees/cf-do-online/fd。Final SHA 由本报告所在提交绑定，交付消息列完整 SHA。无 B 内容变更或冻结合同输入。无卡牌 handler、原测试预期、生产路由修改，无云端资源。

## 模块与真实消费者

apps/server/src/cloudflare 下新增文件如下。

|文件|用途|
|---|---|
|codec.ts|AES-256-GCM + gzip、SHA-256、前缀增量编码|
|sql.ts|DO SQLite 结构接口|
|durable-room-store.ts|真实 SQLite 原子写入、不可变包、热状态、历史、链头、回执、计数|
|codec.test.ts、durable-room-store.test.ts|正例、拒绝、边界、篡改、回滚与幂等|
|sqlite-test-storage.ts|仅用于测试的 Node SQLite 桥接|
|workerd-probe.mjs、verify-workerd.mjs、wrangler.toml|本地真实 DO SQLite 验证入口|
|tsconfig.json|显式检查模块源文件，避免根 solution 配置空文件检查|
|README.md|调用合同、边界、复算步骤|

独立 store 的真实消费者为 Vitest 中的内存 SQLite 与 workerd-probe 中的真实 ctx.storage。尚无 MatchRoom/MatchSession 消费者，不使用 Mock Runtime 或构建时替换。SQL 测试桥不进入 Worker 包。

commit 接受已经执行完的候选热状态、最多 32 条新历史、不可变卡包和可信耗时。以事务共同写入 pack、hot、认证 head、历史与 actor/requestId 回执。调用方必须先鉴权和查回执，再执行 Runtime，失败后丢弃内存候选。当前计数覆盖 commit 请求，非全部 HTTP 请求。链头只含固定数量字段，单调序号与热状态摘要绑定。回执另表行存储，不放进热状态数组。

page 是私有服务端接口。每页最多 32 项、完整响应明文 1 MiB；从认证末端反向验证，硬上限 2048 行，超预算显式拒绝。单条不可分页历史在提交前拒绝。支持 O(page) 内存，尚非 O(page) I/O。动态玩家脱敏必须由真实 projection 消费后接入，禁止把原始页返回玩家。

metrics 使用独立 INTEGER PRIMARY KEY 表，记录请求、失败、重复、最高可信推进耗时、热状态 UTF-8 字节和已提交 SQL 物理行变更，包含索引与计数行。失败事务先回滚，再记录失败。回滚中的尝试写入不计入持久累计值，不能用作云账单。io.writes 为进程内尝试写入诊断。存储不可用时会抛错，不能承诺存储介质故障后的零丢计数。

## 失败证据与验证

独立审核复现了可提交却不可读的高压缩率大行、空历史批次覆盖、旧 hot 与新 head 混用。regression-red.log 中新增三个反例失败，修复后通过。另以 budget-red.log、page-byte-red.log、history-size-red.log 验证历史校验硬上限、分页内存上限和可读性。未删除旧断言。

实际命令在工作树根执行。

|命令|结果|
|---|---|
|npm ci --no-audit --no-fund|成功安装 241 包|
|npm run build --workspace @fd/content|构建缺失的 workspace 产物成功|
|cd apps/server && npx vitest run src/cloudflare|2 个文件，13 项通过|
|npx tsc -p apps/server/src/cloudflare/tsconfig.json --noEmit|退出 0，真实覆盖新模块|
|npx tsc --noEmit|退出 0；根 solution files=[]，不能单独证明全部项目|
|npm run test:fast|23 个文件、135 项通过|
|node apps/server/src/cloudflare/verify-workerd.mjs|HTTP 200，真实 DO SQLite|
|git diff --check|通过|

初始 fast 缺 @fd/content/rules dist，19 套件收集失败。按仓库正常依赖构建 content 后重跑通过，未修改既有代码规避。

workerd 本地端口 18997。测试首事务计数实际 13 行，重复后 14，注入真实 SQLite trigger 失败并回滚后 15。复核状态 revision=1、head sequence=2、无失败操作回执、失败次数=1；新 Store 读取恢复成功，链页校验成功。Wrangler 使用已安装的 D:/fd-validation/FD-CF-AUDIT/edge/node_modules/wrangler/bin/wrangler.js，运行 dev --local。没有新增远端依赖或部署。原始日志留在本地工作树的 store-test.log、workerd-test.log、fast-final.log、typecheck-module.log。

## 阶段 2A-3 及后续接口

自动结算回执的热状态体积、保留滑窗和 AI 微批影响尚未实测。独立模块原样保存调用方传入的数据，不剔除任何回执、日志或能力状态。不得引用旧基线测量作为 6dbf110c 的结果。

下一会话需要先获得 Session 预约，再提供以下真实接口。

- Session 导出可验证热状态和增量历史，复用原生封印、自动结算回执、隐私规则与恢复校验。
- Session 单动作推进及真人待决边界，明确微批步数、CPU 测量和事务失败内存回退。
- Room 控制身份与逐席 projection，投影只读。
- Worker 路由负责认证、重试键和版本，存储 receipt 查询在 Runtime 执行前。
- Hibernation 连接附件只保留会话引用，重新构造后复核席位权限并恢复待执行 AI。
- 有界回放消费原生历史封印，按请求身份投影，补全深历史可认证随机读取及回执清理政策。

真实 Runtime 热恢复、2A-3体积测量、微批、完整 HTTP 计数、七席隐私和双阵容11轮全部暂挂，依据本轮用户明确收窄范围。未运行完整对局，未修改卡牌 handler。当前 Gate B 存储集成及定向 Gate C 本地 HTTP+DO，不是完整游戏 E2E。生产上线未获批准。

工作区新增独立模块、任务/预约记录和本报告。主工作区既有改动未动。分支不推送。独立审核结果与最终提交 SHA 在交付消息绑定。

独立 R 复审为 PASS_WITH_FIXES，仅针对独立持久化模块。已报告阻塞均修复，关键反例2/2通过。Receipt Validator在此基线缺失，任务记录仅DECLARED。
