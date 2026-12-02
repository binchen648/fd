# Engineering Docs Audit

Task：FD-ENGINEERING-SPEC-ACCESS-01；2026-12-01。候选分支 codex/fd-engineering-spec-access-01，隔离 worktree D:/fd-validation/fd-engineering-spec-access-20261201。Base f023d43455cd98a2a6887147206c301d93b795dc；原工作区同 HEAD，branch codex/real-test，9 modified/0 deleted/430 untracked。没有用历史报告推断当前状态。

## 权威、内容和引用核验

| 来源 | 实际检查与发现 | 本次处理/任务读者 |
|---|---|---|
| 原根 AGENTS.md | UNTRACKED；§12 绝对外部合同入口，§14.1 声称 fd-review 待建立但文件已存在；300+ 行重复路由 | 新根只留总入口/红线；Runtime §1–11 原文迁入 fd-development，所有 Agent 读根→地图 |
| READ-FIRST | UNTRACKED；角色指向被排除体系，历史冻结统计与实时 Git 不同，缺前端完整路径 | 定点替换路由章节，保留原 Gate/测试范围；历史移 §7，不再指令用旧快照替代新基线 |
| P2-04 合同/Registry | D:/fd MISSING；外部 fd-ab-integration-20261116-wt 存在 | 逐文件引入同一合同/Registry；Registry 字节不改；合同 §1–5 保留，新增 §6 候选阅读补充，不新建合同 |
| fd-review Skill | 原工作区 UNTRACKED；只读/自取上下文/四态判定存在，但缺稳定规范入口 | 加同版规范、负向/真实日志/替代路径/Legacy 检查；批次逐卡，不建常驻 R |
| ability-fields | 原工作区 UNTRACKED；字段字典含来源/已有个例解释及外部缺失文件引用 | 原字段正文保留，仅加地图/验收索引说明；Loader/Interpreter 描述不升级为游戏规则 |
| Card Acceptance / Rule Conformance | 两个 paths 原 tracked 且同字节；正文 §4/§5/§7/§18 已有记录与负向标准 | plans 为唯一正文；rules 兼容指针；在既有 §7.1 加九类工程核对索引，§4 引用，不新增 Card Contract |
| 规则定稿 | tracked；D:/fd 当前为 modified，隔离取 HEAD 版本，两份 hash 不同 | 不改任一规则；任务必须绑定所读版本，冲突登记，不抄主树未审规则 |
| 原规则来源 | 四份来源均在 docs/rules 存在：两份 DOCX、3X模式规则.txt、玩家回合流程和关键词.txt | 地图列真实路径与段/行核对方式；规则原始资料不是实施状态 |
| 原图/印文 | chm-extract 仅原工作区；已复制图在隔离树存在，fd-asset-manifest.ts 以 ID 映射 | 准入路径实际可查 copied 图并与 source 定向核对，不能猜图序或把 OCR 当印文 |
| 裁定日志 | docs/spec/adjudication-log.md tracked，有 decided/tbd | 必须核对确认出处，标签不足证明用户批准；特殊卡不推广 |
| Runtime Capability Registry/P1 | 本地 registry.ts/CAPABILITY-INDEX 均缺，外部原 P1 有 | 明确 MISSING/外部只读参考；TEST_EXISTS 不表示当前通过，不复制或新建 Registry |
| Task templates | 没找到可用非排除体系的 A/B/前端/R manifest 模板；有原 Skill 的任务块/交付格式、验收 §4/§7 | 复用这些记录，新增用户明确要求的一份轻量 NCM 片段；各 Skill 引用，不建任务平台 |
| 前端 | PRODUCT/DESIGN tracked；3 个 FD Skill 原工作区 untracked；PRODUCT 两个批准设计引用缺失；绝对规则路径会跨版本 | 逐项引入 Skill；PRODUCT 标缺失设计和本树规则版本；地图加入实际 adapter/Server 链及无障碍 |
| 通用 frontend-ui-engineering / vercel-react-best-practices | 原工作区存在，隔离缺失 | 非准入必读，保持可选方法参考，不大包复制。当前任务用已有 3 个 FD 专项 Skill 与 PRODUCT/DESIGN 完成路径 |
| fdkb/知识库工具 | 原工作区 fdkb status 实际运行 exit 0；当前任务 find 返回 UNKNOWN/exit 1；仓库快照 STALE、部分子索引 FRESH | 索引只作定位，不声称 RAG 或上下文已齐；隔离树工具 MISSING，未安装/重建 |
| 前端/交接 Skill 内置“confirmed” | 有无法逐项定位批准出处的游戏断言和七人基线陈述 | 从活跃方法中解除其裁定权；保留旧摘录以便追溯，规则仍须取原出处；七人产品支持不是全量测试要求 |

原 P2-04 外部合同 SHA256 2426C8B03718A4E018F964257045CD417D954CC62AEF358EC92A6E3AD55CF753；Registry SHA256 45202C39CEA33771A893830E65AFB6ABD19DED545B5BAC3D44C6A73FEEE9F745。本分支合同仅有工程阅读补充，未宣布主线自动采用。Schema/Validator/P1 不在本次变更中。

## 实际内容交叉核验

- 规则定稿来源 §1.1 列四份原资料。关键词原 TXT 41/45 与规则 §11.3 区分被动和可选阶段使用；字段 kind 定义进一步约束执行形态。引用三者不等于某张卡已符合。
- Drake source/ID→manifest→真实 copied 图可核验；骑乘首条是 forced_trigger 同批样例，不是 optional_trigger。现有测试 77–93 区分同批/分批，只读未运行。
- Eresh 图与 JSON 之间存在需核对的阶段/可选解释线索，本次只登记潜在差异，不确认缺陷、不改卡。
- Counter 的 manaSpentThisRound 写入口和 Consumer 在 interpreter/Session；测试标题“不超过实际拥有”实际只断言 finite/nonnegative，没有跨轮清零完整证据。本次不修 Runtime。
- 真实远程 legalActions→Session→room→client adapter→availableActions；adapter 可追加 battleParticipation.canDeclare。另一个 PlayerMatchView.availableActions 不是这条链的必经节点。不能拼假调用链。
- 只有隐藏按钮、dispatch.ok、组件测试、旧日志均不证明后端合法性/完整 Projection/玩家反馈。九类清单是核对类别，不是新游戏规则。

## 仍缺失与保留限制

任务要实际改 Runtime/做准入时，必须补对应 Card/Ability、原图与用户确认依据、P1 精确版本、有效 Reservation/缺失校验入口和真实日志。文档阅读可发现缺口，但不使缺依赖“自动通过”。本次四类阅读模拟不是平台只读资格或正式独立 R PASS。

没有读取被排除角色/任务索引正文、没有修改 Runtime/卡牌/测试/Schema/Validator/平台配置。保留原工作区全部成果；只在隔离分支提交规范候选。

## 历史 Skill 断言存档（非规则权威）

以下从原 fd-project-handoff 的既有节选保留，仅为追溯旧提示来源；不证明逐项已获用户确认。新任务仍须原规则/卡图/确认裁定，不得从此处直接执行。

## FD invariants already confirmed

- The local FD repository is the implementation target. External FD repositories are references, not rule authority.
- The standard development baseline is a seven-player match.
- Rule priority is: final rules document, user-confirmed clarification, structured content data, then current implementation.
- Back end is authoritative for state, legal actions, costs, and final settlement. The client may preview but must not determine final outcomes.
- A normal action turn completes its regular move from the workshop before its normal card play. A player normally plays two cards; if cards remain, they must keep playing, and may pass only with no playable cards unless a rule says otherwise.
- Card text may explicitly override only the dimensions it names. Default play is face-up and pays normal mana. Exceptions to cost, timing, visibility, or activation must be structured or flagged for host adjudication.
- Unstructured abilities use `HOST_ADJUDICATED`: the player proposes the action and the host makes the final ruling. Do not invent an LLM-based per-turn rules decision.
- Hidden information remains owner-only unless a rule explicitly reveals it. Master identity, public skills, command-seal count, mana, location, and public/used cards are generally inspectable.



## 最终引用检查补充
字段字典的两条嵌套引用在 clean checkout 缺失（动态卡面方案、历史字段反向索引），原工作区存在但未跟踪。本次不整包纳入，保留引用名称/路径并明确 MISSING/历史限制；未改字段定义，涉及公式的工作须先取得依赖。初次链接检查失败记录保留在外部 docs-check-attempt1.json。


## 逐文件来源/跟踪盘点

以下为本次实际盘点；源路径均为 D:/fd 下同相对路径，P2 两文件为前述外部来源。候选最终字节摘要保存在外部 docs-check.json，提交后以本分支 commit 为版本；本表不作自包含 hash。

| 相对路径 | 原工作区 Git/存在状态 | 原文件 SHA256 |
|---|---|---|
| .agents/skills/fd-development/SKILL.md | UNTRACKED | fab10baf70050d62add65adbcaf6942ba02565ee0d9f95a925b4257a89445e14 |
| .agents/skills/fd-game-ui-review/SKILL.md | UNTRACKED | d91e77f542ed5e08e1bda4440da29c2e4767f12ee6a1050a2eee59ffb858d8d2 |
| .agents/skills/fd-preflight/SKILL.md | UNTRACKED | 7addb770f900a7e9f3a54b893f015b03576a3c98b4813897f8b7b9b7c2709f23 |
| .agents/skills/fd-project-handoff/SKILL.md | UNTRACKED | 7e2ecf98ded293f31f1bbb63da29864a9255797fa2cd5ff68a79dd331f4f5386 |
| .agents/skills/fd-review/SKILL.md | UNTRACKED | 1639867b891565fb40c2af1179d7100b6873d5916163194cfc2985d68e699d20 |
| .agents/skills/fd-rules-to-ui/SKILL.md | UNTRACKED | dc022b3570acc7b3554ba29bc61420ddca3db52534df7c4a453a6bf5247cb10e |
| .agents/skills/fd-runtime-contract-guard/SKILL.md | UNTRACKED | c4bcadf2246276b91019682ed9da33405579fe66cff9435e90be94c35552a528 |
| .agents/skills/fd-verification/SKILL.md | UNTRACKED | bfb0e347ca902dd3044f3adcf8340a148663385fbed330e2c908a0e1fea9dc9e |
| AGENTS.md | UNTRACKED | a255c6b5dd5566100bfd139798311087185fb7605580f780ef7843f350ab2952 |
| apps/client/PRODUCT.md | TRACKED | 115d99b0462b33016c74c479d509cecfe77df42104bd5d2a5381ade0d21eed06 |
| docs/FD-DOCUMENT-ROADMAP.md | TRACKED | 7bd8f7bf1c6cc2c466c20233883a1729e330f8f27e561e72d6fe10c2a133f620 |
| docs/agent-efficiency/AB-COLLABORATION-CONTRACT.md | MISSING | —（新增模板或外部已有依赖，见正文） |
| docs/agent-efficiency/AB-OWNERSHIP-REGISTRY.json | MISSING | —（新增模板或外部已有依赖，见正文） |
| docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md | MISSING | —（新增模板或外部已有依赖，见正文） |
| docs/agent-efficiency/READ-FIRST.md | UNTRACKED | 4be46077ed94cdeda55f6f9b8f538d907c1c41b15540d27cf5fbe62aa5a394e7 |
| docs/plans/fd-rules-conformance-and-acceptance.md | TRACKED | 8b2b835ddfeada3f22e4dfe50d6d333179635b56c4c85da5c9dda18f5d518ac3 |
| docs/rules/ability-fields.md | UNTRACKED | 0fbd19384334abfda2975452919026082e777314d547acc5d64d550ada970198 |
| docs/rules/fd-rules-conformance-and-acceptance.md | TRACKED | 8b2b835ddfeada3f22e4dfe50d6d333179635b56c4c85da5c9dda18f5d518ac3 |
