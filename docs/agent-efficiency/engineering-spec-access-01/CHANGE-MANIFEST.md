# Change Manifest — FD-ENGINEERING-SPEC-ACCESS-01

状态：IMPLEMENTATION_COMPLETE_CANDIDATE，等待项目所有者审核；不自动合并/推送。
Base：f023d43455cd98a2a6887147206c301d93b795dc。
Branch：codex/fd-engineering-spec-access-01。
Worktree：D:/fd-validation/fd-engineering-spec-access-20261201。

## 本任务 Normative Context / 授权范围

taskType=工程治理/文档；owner=本任务 Orchestrator，R 为只读文档复核职能；用户已明确授权隔离实施并提交。价值：把规范变为可找到、可应用、可审核的任务依据，复用既有合同与验收。
已实际读：原 AGENTS §1–14；原 READ-FIRST §1–6；P2 合同 §1–5 和 Registry；fd-preflight/development/review/handoff/verification 及 3 个 FD 前端 Skill；规则 §1/§11 与原关键词 TXT；字段 §2/条件/lifecycle；验收 §2/§3/§4/§7/§11/§13/§16–23；PRODUCT/DESIGN；实际源路径由只读子 Agent 核实。
需读但缺：本地 P1 索引、Schema/Validator、两份旧前端批准设计、原 B handover。冲突/缺口详见审计。原始卡图按具体模拟定向查看，未读全库。
reservedFiles/allowedScope=下列准确文件及本交付目录 Markdown；forbiddenScope=Runtime、卡牌数据/印文、规则正文、测试源码、Receipt Schema/Validator、平台配置和正式主线。Reservation 为本用户授权任务块中的范围声明（DECLARED），缺 Schema 未伪装机器核验，不新建登记系统。P2共享文档修订为显式授权的候选 Proposal，不自授最终批准。

## 文件、理由与影响

- AGENTS.md：选择性纳入原未跟踪入口；移出 Runtime 细则到既有 Skill，保留硬约束和唯一地图。只影响 Agent 阅读。
- docs/agent-efficiency/READ-FIRST.md：选择性纳入并按章节修订，补 A/B/前端/R/准入/跨模块路径、权威与缺口，保留 Gate/测试纪律和历史。
- docs/agent-efficiency/AB-COLLABORATION-CONTRACT.md：纳入既有外部唯一 P2-04 合同；§1–5 保留，§6 仅候选工程阅读补充，状态标未自动生效。
- docs/agent-efficiency/AB-OWNERSHIP-REGISTRY.json：既有 P2 依赖原字节纳入，不修改路径/职责/双签内容，不另建 Registry。
- docs/rules/ability-fields.md：纳入未跟踪现有字典，仅加入口/验收索引前言，原字段/卡牌语义不变。
- docs/plans/fd-rules-conformance-and-acceptance.md：在原 §7.1 增九类工程核对，原 §4 引用，原 Gate 不变。
- docs/rules/fd-rules-conformance-and-acceptance.md：字节重复副本改兼容链接，完整规范仍保留在 plans，无历史规则删除。
- .agents/skills/fd-development/SKILL.md：纳入原 Skill，接收原根 Runtime §1–11；协议原文不变，附地图/实际上下文。
- .agents/skills/fd-preflight/SKILL.md：修旧根不存在章节，工具存在性前置，接任务模板。
- .agents/skills/fd-review/SKILL.md：接同版规范/逐项读取、负向/日志/替代路径检查与临时审核限制。
- .agents/skills/fd-project-handoff/SKILL.md：将无原出处的游戏断言解除当前权威，原文存本任务审计历史摘录；七人产品基线不自动要求全量测试。
- .agents/skills/fd-verification/SKILL.md：保留证据纪律，接规范记录/缺失工具要求。
- .agents/skills/fd-rules-to-ui/SKILL.md：保留旧摘录但明确需当前规则/批准依据，接阅读地图，不重裁规则。
- .agents/skills/fd-runtime-contract-guard/SKILL.md：缺失 runtime-audit/OQ 批准记录不得虚构，接阅读模板。
- .agents/skills/fd-game-ui-review/SKILL.md：接规范上下文，保留原交互/视觉审核要求。
- apps/client/PRODUCT.md：改本树规则定位、标旧缺失设计、解释 adapter 产品概念，未改产品规则/实现。
- docs/FD-DOCUMENT-ROADMAP.md：P2入口指地图/合同，历史阶段文件不作本任务角色入口。
- docs/agent-efficiency/NORMATIVE-CONTEXT-MANIFEST.md：本任务要求的一份轻量片段模板；原无可用非排除体系模板，现有 Skill 任务块不能表达逐文件已读/冲突，因此集中模板并由原产出引用，不新建四套模板。
- docs/agent-efficiency/engineering-spec-access-01/ 下审计、阅读索引、验收与本清单：用户要求的任务交付记录，不是平行规范权威。

## 验收与回滚

文档引用/文件范围/协议原文与 Registry 一致性检查，四类临时 Agent 的真实阅读应用模拟。没有运行游戏/测试/构建；不产生任何新 Gate 或准入 PASS。
回滚由项目所有者选择性 revert 本隔离分支提交（保留历史）；不 reset/clean 原工作区，不删除旧裁定，不改变主线。README/Skill/字典新纳入文件的来源均在审计记录；不整包复制外部提交或工作树。

补充：字段字典另将两条原缺失超链接标为明确 MISSING/历史引用，原字段定义不变。原通用规则正文未修改；所有变更只属于上述文档文件。
