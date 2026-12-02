# Engineering Docs Acceptance Report

任务 FD-ENGINEERING-SPEC-ACCESS-01；文档阅读与应用验证，非游戏验收、非正式平台独立资格。
四个实际临时子 Agent 均用 fork_turns=none；分别只给 root worktree 与模拟问题，从根 AGENTS 自行读，不提供预期规范/结论，不读本任务验收/审计报告。与执行者使用同一 worktree 规范；没有要求用户创建聊天。

| 阅读测试 | 平台返回身份 | 实际读取/应用证据 | 观察结果 |
|---|---|---|---|
| A Counter 生命周期 | /root/readtest_a | AGENTS→地图→原Runtime协议/字段/验收 H6→实际 recordManaSpent/playBatch/Session/Consumer；看回归断言 | 能指出测试“上限”标题只断言非负，Helper reset 不证明真实 Session 顺序；具体 Ability 未给，拒绝认定根因/通过 |
| B 可选+同批准入 | /root/readtest_b | 规则 §11.3 与原关键词 TXT 41/45 对照字段；实际 view_image 查看 Drake 01.png、ID映射及同/分批源码断言 | 识别 Drake 样例是 forced 非 optional；目标身份/原图/用户裁定不明，不虚构目标，返回 INSUFFICIENT_EVIDENCE |
| C 发动无反馈 | /root/readtest_c | PRODUCT/DESIGN/3 Skills、H5/H8、实际 remote/local 适配与 Session/Server/UI 命令和回传 | 追到 projection 日志/拒绝 alert；发现未发送 requestId 的关联缺口，不能靠隐藏按钮/动画/dispatch.ok 证明反馈 |
| D 缺负向审核 | /root/readtest_d | 自读同版 P2/模板/验收 §2/§18/§23/fd-review 和真实文档 Diff | 引“没有足够 Negative Evidence 时不得 PASS”，拒绝开发者总结；发现旧引用并要求落实归档路径 |

所有模拟均只读；另行将原回复保存到外部 D:/fd-validation/fd-engineering-spec-access-20261201-evidence/，不写游戏文件。子 Agent 阅读回复是原始应用层证据，不是平台签名证明或正式独立审核许可。实际运行未执行任何 FD 测试；建议的回归集合全部 NOT_RUN。

## 已发现问题及处置

- D/F1：fd-preflight 引用旧根 §14.1，已改为当前地图；R 再读确认修复。
- D/F2：handoff 引用审计历史摘录起初未产出，现已生成在实际所指路径；交付前存在性复核，不用历史缺失结论冒充当前缺口。
- A/B/C 看到的字典 hash 是新增路由前言前的原字段正文版本。随后只加非语义索引前言/标旧设计缺失/Skill 路由说明；字段/规则/源码不变；D 对最终规范检查了相同字段语义及 Runtime 协议保留。未变范围不重复整集阅读。
- 语义未明、P1/Schema/素材缺失是被正确发现的结果，不把它们写为已修复或准入通过。

## 文档检查与限制

原 Runtime 协议 §1–11 对照原根按换行规范化逐字相同；Registry 与外部生效副本原字节相同。卡牌/Runtime/测试/规则正文/Schema/Validator 不在修改清单。路径链接检查及最终分支文件范围见外部 docs-check.json，提交前完成。
四类实际回复都包含具体章节/符号、应用要求和证据不足项：证明能够按任务定位并应用规范，超出“知道路径”的口头声明。它们不证明当前卡牌/Runtime正确，也不降低 Gate。

结论：文档阅读流程达到本任务的定位/应用验证目标，交付为 IMPLEMENTATION_COMPLETE_CANDIDATE，待项目所有者审核。不由实施者自授正式 R PASS。

最终检查：文档链接零悬空（缺失依赖已明确标记）；范围零越界；原 Runtime 协议逐字保留、Registry 原字节一致、D:/fd 原状态 hash 未变。初次检查发现的两条原字典缺失链接已在正文标记 MISSING，未修改字段定义；失败记录保留，最终检查 exit 0。D/F2 后续存在性复核 True/exit 0，归档引用问题闭合。四份原回复已保存到外部 evidence 目录。
