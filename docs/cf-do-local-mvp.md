# Cloudflare DO MVP: 本机同域试玩

请在集成分支的仓库根目录打开 PowerShell。首次使用请先安装仓库依赖：

```powershell
npm ci
```

首次生成本机密钥（已存在就保留；换密钥后，原来的本机房间无法恢复）：

```powershell
if (!(Test-Path .dev.vars)) {
    $secret = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
    Set-Content -Path .dev.vars -Value "FD_MVP_SECRET=$secret" -Encoding ascii
}
```

构建规则与同域浏览器入口，然后仅在本机启动：

```powershell
npm run typecheck
node node_modules/typescript/bin/tsc -p tsconfig.worker.json --noEmit
npm run build --workspace @fd/client
npx wrangler@4.175.0 dev --local --config wrangler.toml --ip 127.0.0.1 --port 18992 --inspector-port 18993 --persist-to .wrangler/local-mvp
```

直接打开 <http://127.0.0.1:18992/> 即为正式 V3 主菜单，无需附加参数或设置默认模式。选择「开始游戏」进入联机大厅，以房间号邀请其他玩家。旧版原型只供开发验收，不会打入发布包。
也可在另一个 PowerShell 检查
`Invoke-RestMethod http://127.0.0.1:18992/api/health`，应返回 `ok: true`。
独立浏览器会话可用无痕窗口加入或观战。目录仅显示可公开的房名、房主显示名、阶段和席位计数。
分支只做本地集成，不需要登录 Cloudflare 或部署。若端口被占用，改用空闲端口。

`.dev.vars.example` 展示所需变量。未来经过发布批准后，Cloudflare 侧唯一需要配置的应用密钥名是 `FD_MVP_SECRET`（32 字节随机值，用 64 位十六进制表示）。公网应使用不同密钥，绝不能上传本机的 `.dev.vars` 或 SQLite 数据。

公开 MVP 不支持旧 Node 签档导入。DO 的增量签封不声称能防止服务端整库回滚到一份旧的合法备份。

## 阶段 2/3：隔离验收与边界

- 已开局房主裁定走原生权限校验与单步原子保存；旧指令句柄被拒，重复请求返回已保存结果，不再次结算。
- 在真实 workerd 上强制休眠驱逐七席房间：原七名玩家及观战的八条连接直接唤醒新实例，投影一致，未授权载荷不含抽检的本人私牌标识。
- 60 秒房主宽限、2 小时空闲与 15 分钟终局收尾使用同一 Alarm。验收用受控时钟调用真实处理器；终局进入状态由夹具提供，不代表实际等待 15 分钟的整局测试。
- 已销毁房间拒绝旧连接；同名显式重建也不接受上一代凭证。移除目录并删除持久化数据，不允许迟到的关闭回调重建控制表。
- 旧 Node 存档上传及回滚不进入本地 DO MVP；尚未完成 R1/R5/R10 点击到回执 P95 的阶段 4 门槛。没有推送或云端部署。
