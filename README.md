<div align="center">

<img src="apps/client/public/assets/fd/peripheral/main-menu-bg.jpg" alt="Fate/Domination Banner" width="100%" />

# Fate/Domination · 圣杯战争策略卡牌桌游

**7 人圣杯战争回合制策略卡牌对战平台 · 在线多人联机 / 单人离线 AI / PWA 跨端适配**

[![在线试玩](https://img.shields.io/badge/%F0%9F%8E%AE_%E5%9C%A8%E7%BA%BF%E8%AF%95%E7%8E%A9-fate--domination.top-E4BA60?style=for-the-badge)](https://fate-domination.top)

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Phaser](https://img.shields.io/badge/Phaser-4-8B5CF6?style=flat-square)](https://phaser.io/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20Durable%20Objects-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![PWA](https://img.shields.io/badge/PWA-Offline%20Ready-5A0FC8?style=flat-square)](https://web.dev/progressive-web-apps/)

</div>

---

## 游戏简介

**Fate/Domination（FD）** 是一款以 **7 人圣杯战争** 为题材的策略卡牌桌面游戏。每局最多 **11 天（回合）**，7 位玩家各自选择 **御主（Master）** 与 **从者（Servant）** 组成阵营，在冬木市的各大地点之间部署、移动、暗置/明置博弈、解放宝具与消耗令咒，争夺**战果**与最终圣杯胜利。

当前仓库已收录 **48 位御主**、**119 位从者** 与 **887 张卡牌数据**，由统一的 TypeScript 规则引擎驱动。可直接访问 [**fate-domination.top**](https://fate-domination.top) 开玩（支持桌面端与手机横竖屏浏览器，亦可安装为 PWA 离线运行），同时支持：

- **🌐 多人在线联机**：基于 Cloudflare Workers + Durable Objects 的权威房间托管与 WebSocket 实时同步，支持断线重连与增量快照持久化。
- **⚔ 单人离线对战（PWA）**：内置浏览器 Web Worker 离线引擎与启发式 AI 替身，零网络即可完成完整 7 人 11 回合对局与本地自动存档。
- **🎓 3 分钟真实牌桌新手教学**：两幕制交互引导（第 1 天常规回合《怒不可遏》→ 第 11 天高潮《天之杯》决战捧杯），在真实牌桌上零门槛上手。

---

## 核心特性

| 模块 | 亮点说明 |
| --- | --- |
| **权威规则引擎 (`@fd/rules`)** | `Command / Query` 严格隔离，全部动作由单一 `MatchSession` 裁定；按 **本人 / 对手 / 观战** 三视角独立投影，严防暗置牌、私看手牌与未公开真名信息泄漏。 |
| **丰富内容与事件池 (`@fd/content`)** | 覆盖 48 名御主、119 名从者及多套可切换事件牌池（如 **月之圣杯**、**魔法使之夜**、**仲夏夜** 等），完整支持高潮局势《天之杯》等地图规则剧变。 |
| **双端自适应牌桌 (`@fd/client`)** | 桌面端 16:9 / 宽屏三栏工作台；移动端原生 1:1 响应式横竖屏布局（`44×44` 触控热区、Tap-to-Focus + 450ms 长按检视、六分类威力明细与公开情报抽屉）。 |
| **可追溯对局与恢复** | 支持操作撤回 / 待选取消、增量签档持久化、回放检查点恢复与自动对账校验。 |

---

## 回合流程速览

每回合围绕四个阶段推进（默认共 11 回合，后期触发高潮局势与淘汰赛制）：

| 阶段 | 核心行动 |
| --- | --- |
| **1. 准备阶段** | 翻开本回合**局势牌**（常规局势或后期高潮局势），结算全员魔力回复、补牌与特殊规则。 |
| **2. 前哨阶段** | 7 位御主依次选择部署地点（**魔术工房**、**深山町**、**新都**、**侦察**等），抢占先手**地利**与资源位。 |
| **3. 行动阶段** | 执行移动或留场，随后以**明置**（触发效果）或**暗置**（隐藏情报、0 费）方式打出攻击牌与技能牌，可追加出牌或使用御主令咒。 |
| **4. 战斗与结算阶段** | 揭晓暗置牌并发动战斗阶段能力，按「基础威力 + 地利 + 局势 + 事件 + 技能/能力 + 令咒」结算胜负与战果，推进至下一日。 |

---

## 仓库架构

这是一个基于 npm workspaces 的 TypeScript Monorepo：

```text
fd/
├── apps/
│   ├── client/          # React 18 + Vite + Phaser 4 前端牌桌、大厅与 PWA 离线 Worker
│   └── server/          # Cloudflare Workers + Durable Objects 联机服务端与 Node 房间服务
├── packages/
│   ├── rules/           # 核心规则引擎、MatchSession、状态投影、AI 策略与回放校验
│   ├── content/         # 卡牌/御主/从者/事件池内容包加载与校验
│   ├── contracts/       # 共享协议与领域契约
│   ├── game-contracts/  # 游戏层类型契约
│   ├── pipeline/        # 内容编译与数据管线
│   └── providers/       # 外部/模型适配提供方
├── data/                # 生成的内容库与事件/角色卡包数据
├── e2e/                 # Playwright 桌面端与移动端真实浏览器 E2E 测试
└── docs/                # 工程红线、规则裁定与开发协作规范
```

---

## 本地开发与验证

### 环境要求

- **Node.js** `>= 20`（建议 Node 22/24）
- **npm** `>= 10`

### 安装与启动

```bash
# 1. 安装依赖
npm ci

# 2. 构建工作区包并做全局类型检查
npm run typecheck

# 3. 启动前端开发服务器（支持本地单人离线与新手教学）
cd apps/client
npm run dev
```

如需本地联机调试，可参考 [apps/server/README.md](apps/server/README.md) 启动本地房间服务或 Wrangler `workerd` 开发环境。

### 常用测试命令

```bash
# 检查测试分层归属（fast / slow / assets 无重叠无遗漏）
npm run test:tiers:check

# 运行核心快速回归测试（Rule / AST 守卫 / 状态机）
npm run test:fast

# 运行前端客户端测试
npm run test:client

# 运行新手教学与移动端 Playwright 触屏 E2E
npx playwright test e2e/fd-tutorial-flow.spec.ts --config=playwright-solo.config.ts
```

---

## 文档与规范

- [工程规范入口 (AGENTS.md)](AGENTS.md)
- [规则与投影红线](docs/engineering/rules-and-projection-redlines.md)
- [V3 前端验收红线](docs/engineering/v3-frontend-redlines.md)
- [协作与 CI 门禁](docs/engineering/workflow-and-ci-standards.md)
