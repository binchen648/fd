# FD Card FX（方案 B：React + CSS 3D）

> 本目录是**独立表现层原型**，不是 Rive 成果，也不包含 `.riv` 文件。
> 入口：`?prototype=fx-playground`。不修改 Runtime / Rules / Server / WebSocket / Projection 契约。

## 1. 职责边界

| 层 | 负责 |
| --- | --- |
| FD Runtime | 出牌 / 发动是否合法、明暗置规则、资源变化、结算、最终状态 |
| React（调用方） | 读取当前视角的 Projection，把权威事实作为 props 传入；在**权威结果返回后**调用一次性触发器 |
| FX 组件 | 只负责翻转、发光、激活、拒绝、按钮反馈等视觉状态；不产生、不修改任何规则状态 |

推荐流程：用户操作 → React 提交命令 → Runtime 验证 → 权威结果 → React 更新 props / 调用 `activate()` 或 `reject()` → FX 播放。

## 2. 文件

| 文件 | 内容 |
| --- | --- |
| `card-fx-state.ts` | 纯函数状态机：阶段、时长、触发守卫、正反面判定、分层发光强度 |
| `fx-runtime.ts` | 计时器/实例登记（用于证明卸载释放）、`usePrefersReducedMotion` |
| `fx-assets.ts` | 资源路径集中管理（全部为仓库已有 `public/assets/fd/**`） |
| `FdFxCard.tsx` + `fx-card.css` | 卡牌组件 |
| `FdFxButton.tsx` + `fx-button.css` | 按钮组件与 `useFxButtonStatus` |
| `FxPlayground.tsx` + `fx-playground.css` | A–F 演示页 |

## 3. `FdFxCard` 输入规范

### 3.1 持续输入（props，来自权威状态）

| 输入 | 类型 | 效果 |
| --- | --- | --- |
| `front` | `FxCardFront \| null` | 当前视角**允许看到**的正面数据。`null` 时只渲染背面，DOM / aria 中不出现任何正面信息 |
| `face` | `'front' \| 'back'` | 请求的朝向；变化时按 `faceTransition` 播放 |
| `faceTransition` | `'flip' \| 'reveal' \| 'none'` | 朝向变化的演出方式 |
| `staged` | `'none' \| 'face_up' \| 'face_down'` | 明置（金色芯片）/ 暗置（暗紫 + 锁，强制背面） |
| `selected` | `boolean` | 金边增强 + 放大 1.04，鼠标离开不取消 |
| `skillReady` | `boolean` | 边缘能量流（3.6s 一圈）+ 插画右下局部符文 |
| `resolving` | `boolean` | 结算中芯片 + 慢速边缘呼吸；期间 `activate()` 被拒绝 |
| `disabled` / `disabledReason` | `boolean` / `string` | 插画与边框降饱和，文字保持可读；不触发悬停/点击 |
| `forceHover` | `boolean?` | 由父级强制悬停外观（演示/键盘场景） |
| `glowTuning` | `{edge,highlight,sheen,energy,runes,danger}` 倍率 | 各光效层独立调强度 |
| `motion` | `boolean` | 全局动效开关；与系统 `prefers-reduced-motion` 合并 |

### 3.2 一次性触发（ref 句柄）

| 方法 | 何时调用 | 守卫 |
| --- | --- | --- |
| `activate()` | Runtime **已接受**发动之后 | 演出中 / disabled / resolving / 背面 → 返回 `{ok:false, reason}` 并回调 `onTriggerBlocked` |
| `impact()` | 只需短促冲击 | 同上 |
| `reject(reason)` | Runtime 拒绝 | 永不丢弃：激活中立即打断（不出火星/成功效果）；翻转中排队到翻转结束 |

### 3.3 阶段与时长（ms）

| 演出 | 阶段 | 时长 |
| --- | --- | --- |
| Flip | `flip-out` 200 → 中点换面 → `flip-in` 240 | 440 |
| Reveal | `reveal-out` 280（上抬+放大+闪光渐强）→ 中点换面 → `reveal-in` 320（回弹）→ `reveal-shock` 360（冲击波） | 960 |
| Activation | `charge` 260 → `activation` 200 → `impact` 240（轻震+8 粒火星）→ `settle` 320 | 1020 |
| Rejected | `rejected` 520（短抖 + 暗红边） | 520 |

只渲染当前一面，换面发生在 90°，因此不会出现正反面同时可见或镜像文字。

### 3.4 Reduced motion

翻转 / Reveal 瞬时完成；激活改为 480ms 静态高亮；拒绝保留 600ms 静态暗红边。芯片、原因文字和可操作性不变。

## 4. `FdFxButton`

| prop | 说明 |
| --- | --- |
| `variant` | `normal` / `primary` / `danger` / `skill` / `command-spell` |
| `status` | `idle` / `pending`（转圈，`aria-busy`，屏蔽点击）/ `success`（暗金短反馈）/ `rejected`（暗红短抖） |
| `disabled` | 原生 disabled |
| `feedback` | 结果文案（`role="status"` 播报） |

Hover / Pressed 为原生 `:hover` / `:active`，键盘 Space/Enter 也有按下态。`useFxButtonStatus().run(submit)` 封装“pending → 权威结果 → 反馈 → idle”。

## 5. 接入正式牌桌（建议映射，尚未接入）

| FX 输入 | 来源 |
| --- | --- |
| `front` | `vm.cardsById` 中当前视角可见的卡；对手暗牌传 `null` |
| `staged` | 暂存槽位的 `mode`（明置 / 暗置） |
| `disabled` | 该卡在 `availableActions` 中无可用动作 |
| `skillReady` | 存在该卡的 `activate_ability` 合法动作 |
| `resolving` | 当前结算 / 决策窗口来源为该卡 |
| `activate()` | 发动命令返回成功后 |
| `reject()` | 命令返回拒绝时 |
| `face` + `reveal` | 投影事件明确揭示时 |

## 6. 已知限制

- 不是 Rive：无 `.riv`、无 Rive Timeline / State Machine。如果以后改用 Rive，可以沿用第 3 节的输入接口。
- 能量流动依赖 CSS `@property`（Chromium / Safari 16.4+ / Firefox 128+）；不支持时静态显示。
- Playground 中的“服务端结果”为本地 `setTimeout` 模拟，仅供表现验收。
