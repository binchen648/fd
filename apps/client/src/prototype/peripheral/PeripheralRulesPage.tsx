import { useState } from 'react';
import { resolvePublicAssetUrl } from './peripheral-store';

export type RulesSectionId = 'flow' | 'vp' | 'locations' | 'command_spells' | 'special' | 'strategy' | 'controls';
export type BoardLocationId = 'magic_workshop' | 'miyama_town' | 'shinto' | 'recon';
export type DeskZoneId = 'top_bar' | 'board' | 'workbench' | 'master_core' | 'staging' | 'hand_field' | 'skills';
export type WalkthroughId = 'deploy' | 'combo_play' | 'undo_staged' | 'activate_skill' | 'move_intel';

interface WalkthroughExample {
  id: WalkthroughId;
  badge: string;
  label: string;
  goal: string;
  tip: string;
  zoneSteps: Partial<Record<DeskZoneId, string>>;
  steps: readonly { zone: string; action: string; detail: string }[];
}

const DESK_ZONE_DETAILS: Record<DeskZoneId, { title: string; summary: string; controls: string }> = {
  top_bar: {
    title: '① 顶部 7 席玩家条与全局栏',
    summary: '显示当前回合（R1–R11）、局势牌效果与 7 名玩家的战果、魔力、令咒和当前威力。',
    controls: '点击任意对手头像可打开情报抽屉，查看其公开御主技能与已明置的从者技能；注意游戏分「联机对战」与「单机练习」两种模式，仅单机练习模式会在顶部提供「回退上一步」。',
  },
  board: {
    title: '② 中央 4 地点版图',
    summary: '依次排列 C 魔术工房、B2 深山町、B3 新都、G 侦查；战场间蓝色数字箭头代表移动魔力费。',
    controls: '前哨阶段点击空位部署；行动阶段开头点击相邻高亮地点花魔力移动；点击战场可展开双方威力明细。',
  },
  workbench: {
    title: '③ 右上角「操作 / 日志栏」',
    summary: '集中承载所有能力发动、响应窗口、选目标弹窗与行动战报。',
    controls: '轮到你选目标或响应时自动切到「操作」页并列出候选项；切到「行动与被动日志」可按「与我有关」复盘刚刚的结算。',
  },
  master_core: {
    title: '④ 左下：御主核心栏',
    summary: '展示你的头像、战果、当前魔力/上限（满 8 点解锁技能区红背牌出牌）、3 枚令咒与牌库余量。',
    controls: '点令咒可直接发动基础/特殊令咒；点左下角「弃牌堆 / 牌库」随时查看剩余手牌构成与专属牌堆。',
  },
  staging: {
    title: '⑤ 左二：暂存行动与撤回栏',
    summary: '所有「出牌」的统一发射台，实时统计「普通 X/2 · 追加 Y」。',
    controls: '槽 A/B 放常规牌，+追加打出放追加牌；放错牌在确认前随时点「撤回暂存」退回重选；配齐后点底部「确认打出」，不出牌点「不进行常规移动 / 结束行动」。',
  },
  hand_field: {
    title: '⑥ 中下：手牌区与本家留场',
    summary: '左侧扇形区展示你的手牌（可点选或拖入暂存槽），右侧「本家留场」显示场上残留与临时复制牌。',
    controls: '点击手牌弹出「明置 / 暗置 / 检视」菜单；暗置 0 魔力 0 威力且对手不可见，明置计入威力并触发牌面效果。',
  },
  skills: {
    title: '⑦ 右下：技能区（从者 / 御主 / 升华技）',
    summary: '存放从者技能、御主自带技能与解锁后的升华技，右上角可点开完整角色卡。',
    controls: '顶部可切换「全部 / 从者 / 御主」；红背技能牌需当前魔力 ≥ 8 才能明置加入暂存（默认不可暗置），带「被动/阶段」的能力可直接点击发动。',
  },
};

const WALKTHROUGH_EXAMPLES: readonly WalkthroughExample[] = [
  {
    id: 'deploy',
    badge: '前哨',
    label: '前哨抢点部署',
    goal: '去魔术工房拿 +2 魔力，或抢占深山町 / 新都的 +3 地利槽位。',
    tip: '前哨阶段手牌和暂存区均不可点，直接点中央版图上的高亮空位即可。',
    zoneSteps: { top_bar: '1 看顺位', board: '2 点空位部署' },
    steps: [
      { zone: '顶部玩家条', action: '确认当前为「前哨阶段」且你的头像亮起行动中', detail: '顺位靠前更容易抢到工房 +2 魔力或战场 +3 地利。' },
      { zone: '中央版图', action: '点击魔术工房空位，或深山町 / 新都的地利空位', detail: '头像落位后魔力或地利立即生效，自动轮到下一名玩家。' },
    ],
  },
  {
    id: 'combo_play',
    badge: '出牌',
    label: '1 明 + 1 暗 + 追加打出',
    goal: '行动阶段一次提交两张常规手牌，再追加一张红背技能牌（如《援护射击》）。',
    tip: '技能区红背牌需要当前魔力 ≥ 8 才能加入暂存，且不能暗置打出；必须点「确认打出」才会真正生效。',
    zoneSteps: { workbench: '1 跳过移动', hand_field: '2 选明/暗手牌', skills: '3 选追加技能', staging: '4 确认打出' },
    steps: [
      { zone: '暂存区 / 右上角操作栏', action: '先点击「不进行常规移动」（或先在版图移动）', detail: '行动阶段必须先表态是否移动，手牌与技能区才会解锁。' },
      { zone: '手牌区', action: '点第 1 张选「明置」、第 2 张选「暗置」放入槽 A / B', detail: '暂存区顶部会更新为「普通 2/2」，此时尚未扣魔。' },
      { zone: '技能区', action: '确认魔力 ≥ 8 后，点红背追加牌选「明置」', detail: '自动进入「+追加打出」槽，不占用普通 2 张名额。' },
      { zone: '暂存行动区', action: '点击底部高亮的「确认打出」按钮', detail: '三张牌合并一次性结算扣魔并进入你所在战场的攻击区。' },
    ],
  },
  {
    id: 'undo_staged',
    badge: '撤回',
    label: '放错牌了：撤回暂存重选',
    goal: '把刚放进槽 A / B 的牌撤回手牌或技能区，改换明暗置或换另一张牌。',
    tip: '只要还没点「确认打出」，随时可以无损点「撤回暂存」；若已确认打出则不可撤回，需在提交前核对好费用与明暗置。',
    zoneSteps: { hand_field: '1 已放入暂存', staging: '2 点「撤回暂存」', skills: '3 重新选牌' },
    steps: [
      { zone: '暂存行动区', action: '检查槽 A / B 与「+追加打出」里的牌和明暗标记', detail: '发现放错牌、算错魔力或明暗选反时，先不要点确认打出。' },
      { zone: '暂存行动区', action: '点击次级按钮栏里的「撤回暂存」', detail: '暂存槽立即清空，卡牌退回原来的手牌区或技能区，魔力不变。' },
      { zone: '手牌 / 技能区', action: '重新选择要打出的牌，确认无误后再点「确认打出」', detail: '在本地单机练习模式下，顶部工具栏还额外提供「回退上一步」用于悔棋复盘。' },
    ],
  },
  {
    id: 'activate_skill',
    badge: '技能',
    label: '发动技能并选目标',
    goal: '发动场上或技能区的阶段能力（例如把某张已打出的攻击牌临时复制给自己，或为友方/自身附加效果）。',
    tip: '若桌面暂停推进，先看右上角操作 / 日志栏是否弹出了必选目标或响应窗口。',
    zoneSteps: { skills: '1 点可用技能', workbench: '2 选目标并确认', hand_field: '3 查看留场结果' },
    steps: [
      { zone: '技能区 / 右上角操作栏', action: '点击高亮的技能按钮（或在「操作」页直接点发动）', detail: '符合阶段、魔力与前置条件的能力才会亮起。' },
      { zone: '右上角操作 / 日志栏', action: '在「选择目标」候选列表中勾选目标，再点「确认选择」', detail: '例如勾选一张已打出的攻击牌或目标地点并提交，才真正完成发动与扣费。' },
      { zone: '本家留场 / 日志', action: '在「本家留场」看到新生成的临时复制或残留牌', detail: '需要复盘数值变化时，切到「行动与被动日志」筛选「与我有关」。' },
    ],
  },
  {
    id: 'move_intel',
    badge: '转场',
    label: '看情报、花蓝移动与算余牌',
    goal: '避开高威对手扎堆的战场，花魔力转移到空战场或侦查拿分。',
    tip: '侦查不可在前哨直接部署，必须先落新都，再在行动阶段花 2 魔力向右移动进入。',
    zoneSteps: { top_bar: '1 查对手魔力/技能', board: '2 点高亮地点移动', master_core: '3 点牌库算余牌' },
    steps: [
      { zone: '顶部玩家条', action: '对比各席魔力与战果，点击对手头像看公开技能', detail: '确认对手是否满 8 蓝或已解放真名，评估硬拼胜算。' },
      { zone: '中央版图', action: '行动阶段开头点击相邻高亮地点（箭头数字即移动费）', detail: '例如从新都花 2 魔力移进侦查，稳拿结算 +2 战果。' },
      { zone: '左下御主核心栏', action: '点击「牌库 / 弃牌堆」核对剩余攻击牌', detail: '顺便确认令咒余量，决定是否留到战斗阶段保底翻盘。' },
    ],
  },
];

interface RulesTabMeta {
  id: RulesSectionId;
  index: string;
  label: string;
  shortTitle: string;
}

const RULES_TABS: readonly RulesTabMeta[] = [
  { id: 'flow', index: '01', label: '流程与胜负', shortTitle: '游戏流程与获胜条件' },
  { id: 'vp', index: '02', label: '获取战果', shortTitle: '如何获得战果' },
  { id: 'locations', index: '03', label: '四大地点', shortTitle: '游戏版图与地点介绍' },
  { id: 'command_spells', index: '04', label: '令咒说明', shortTitle: '令咒使用与三种基础效果' },
  { id: 'special', index: '05', label: '特殊规则', shortTitle: '【败北】等特殊注意事项' },
  { id: 'strategy', index: '06', label: '实战思路', shortTitle: '攒魔跑分与顺位博弈心得' },
  { id: 'controls', index: '07', label: '桌面操作', shortTitle: '真实桌面键位与操作顺序' },
];

interface BoardLocationGuide {
  id: BoardLocationId;
  zoneCode: string;
  name: string;
  kindLabel: string;
  isBattlefield: boolean;
  imagePath: string;
  slotsSummary: string;
  rewardBadge: string;
  moveCostToNext?: number;
}

const BOARD_LOCATIONS: readonly BoardLocationGuide[] = [
  {
    id: 'magic_workshop',
    zoneCode: 'C',
    name: '魔术工房',
    kindLabel: '非战场 · 通常上限 4 人',
    isBattlefield: false,
    imagePath: '/assets/fd/locations/workshop.png',
    slotsSummary: '工房位：+2 / +1 / +1 / +1 魔力',
    rewardBadge: '部署即得魔力',
    moveCostToNext: 1,
  },
  {
    id: 'miyama_town',
    zoneCode: 'B2',
    name: '深山町',
    kindLabel: '战场 · 人数无上限',
    isBattlefield: true,
    imagePath: '/assets/fd/locations/miyama.png',
    slotsSummary: '地利位：+3 / +1 · 明置事件',
    rewardBadge: '竞争 +2 战果',
    moveCostToNext: 2,
  },
  {
    id: 'shinto',
    zoneCode: 'B3',
    name: '新都',
    kindLabel: '战场 · 人数无上限',
    isBattlefield: true,
    imagePath: '/assets/fd/locations/shinto.png',
    slotsSummary: '地利位：+3 / +1 · 暗置事件',
    rewardBadge: '竞争 +3 战果',
    moveCostToNext: 2,
  },
  {
    id: 'recon',
    zoneCode: 'G',
    name: '侦查',
    kindLabel: '非战场 · 上限 1 人',
    isBattlefield: false,
    imagePath: '/assets/fd/locations/recon.png',
    slotsSummary: '空位：0/1 · 不可直接部署',
    rewardBadge: '结算 +2 战果',
  },
];

/**
 * Beginner-friendly Rules & How-to-Play Guide (`route === 'rules'`).
 * All rules text aligns strictly with `docs/rules/FD-Game-Rules-Final.md`.
 */
export function PeripheralRulesPage({
  onBack,
  onStartGame,
}: {
  onBack: () => void;
  onStartGame: () => void;
}) {
  const [activeTab, setActiveTab] = useState<RulesSectionId>('flow');
  const [selectedLocId, setSelectedLocId] = useState<BoardLocationId>('magic_workshop');
  const [activeWalkthroughId, setActiveWalkthroughId] = useState<WalkthroughId>('combo_play');
  const [focusedDeskZone, setFocusedDeskZone] = useState<DeskZoneId>('staging');
  const activeWalkthrough = WALKTHROUGH_EXAMPLES.find((w) => w.id === activeWalkthroughId) ?? WALKTHROUGH_EXAMPLES[0]!;
  const focusedZoneMeta = DESK_ZONE_DETAILS[focusedDeskZone];
  const currentIdx = RULES_TABS.findIndex((t) => t.id === activeTab);
  const prevTab = currentIdx > 0 ? RULES_TABS[currentIdx - 1] : undefined;
  const nextTab = currentIdx < RULES_TABS.length - 1 ? RULES_TABS[currentIdx + 1] : undefined;

  return (
    <main className="fd-peri-main fd-rules-page" aria-label="规则与玩法说明">
      <div className="fd-peri-header">
        <div className="fd-rules-heading">
          <h1 className="fd-peri-title">规则 / 玩法说明</h1>
          <span className="fd-peri-rec-badge is-inline">新手推荐阅读</span>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="fd-peri-btn is-sm is-primary" onClick={onStartGame}>
            ⚔ 前往大厅开始游戏
          </button>
          <button type="button" className="fd-peri-btn is-sm" onClick={onBack}>
            返回
          </button>
        </div>
      </div>

      <div className="fd-rules-tldr" role="note">
        <strong>✦ 新手 30 秒速览：</strong>
        <span>
          每局共 <strong>11 回合</strong>，每回合依次经历「准备 → 白天部署 → 夜晚移动与出牌 → 战斗能力 → 战力结算」。
          第 <strong>8 / 9 / 10</strong> 回合末淘汰落后玩家（保留前 4 / 3 / 2 名），第 <strong>11</strong> 回合末
          <strong>战果最高者捧起圣杯</strong>！
        </span>
      </div>

      <div className="fd-rules-tabs" role="tablist" aria-label="规则章节目录">
        {RULES_TABS.map((tab) => {
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`rules-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`rules-panel-${tab.id}`}
              className={`fd-rules-tab ${selected ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="fd-rules-tab__num">{tab.index}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <section
        className="fd-peri-panel fd-rules-content"
        role="tabpanel"
        id={`rules-panel-${activeTab}`}
        aria-labelledby={`rules-tab-${activeTab}`}
      >
        {activeTab === 'flow' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">一、游戏流程与获胜条件</h2>
            <p className="fd-rules-lead">
              《Fate Domination》基础支持 <strong>3–7 名玩家</strong>（当前线上为 7 席圣杯战争，可用 AI 替身补齐）。
              全游戏共 <strong>11 个回合</strong>（第 9–11 回合为<strong>高潮回合</strong>），每一回合代表圣杯战争的一天。
              开局随机决定 1 号位并按顺时针排定顺位，每人初始 <strong>3 张手牌</strong>与御主指定初始魔力（常见 3–5 点）。
              各阶段全员按当前顺位轮流行动，全员完成后进入下一阶段。
            </p>

            <h3 className="fd-rules-subtitle">每回合 6 步流程（看哪里 · 看什么 · 做什么）</h3>
            <ol className="fd-rules-timeline">
              <li>
                <span className="fd-rules-step-tag">1. 准备阶段</span>
                <p>
                  <strong>系统自动推进</strong>：未打出的手牌保留，个人牌库补牌至 <strong>3 张</strong>（已有 ≥3 张时不抽；牌库摸空时将个人弃牌堆洗混成新牌库）
                  → 翻开本回合 1 张全场共享<strong>局势牌</strong>，全员按其印刷值回蓝（魔力上限通常 <strong>12</strong>，极少数御主如间桐脏砚可达 16）
                  → <strong>深山町</strong>放 1 张明置事件牌、<strong>新都</strong>放 1 张暗置事件牌 → 结算准备阶段能力。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">2. 前哨阶段（白天）</span>
                <p>
                  <strong>看顶部顺位条与中央版图空位</strong>：按顺位点击<strong>魔术工房 / 深山町 / 新都</strong>空位落位（不能直接部署到侦查），领取工房魔力或战场<strong>地利位</strong>；可在部署前或后发动前哨能力。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">3. 行动阶段（夜晚）</span>
                <p>
                  <strong>先全员翻开新都暗置事件牌</strong>，再按顺位看<strong>暂存区 / 行动日志与手牌技能区</strong>：先表态<strong>常规移动</strong>（每回合至多 1 次相邻 1 格移动，或点「不进行常规移动」）→ 再把手牌/技能牌放入暂存槽（常规至多 <strong>2 张</strong>，可叠追加）→ 点<strong>「确认打出」</strong>一次性扣魔落区。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">4. 战斗阶段（夜晚）</span>
                <p>
                  <strong>看技能区、令咒与右上角「操作 / 日志栏」</strong>：按顺位决定是否发动战斗阶段能力或交令咒，调整威力、状态与胜负条件；位于魔术工房或侦查的玩家若满足技能自身条件，同样可跨地点发动干扰。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">5. 战力结算</span>
                <p>
                  <strong>严格按顺序结算</strong>：先向位于<strong>侦查</strong>的玩家发放 +2 战果 → 再结算<strong>深山町</strong> → 最后结算<strong>新都</strong>。可点击中央战场卡片查看双方威力构成明细。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">6. 回合结束与淘汰</span>
                <p>
                  结算「战斗后 / 回合结束时」效果 → <strong>所有御主棋子撤回场外</strong>（下回合重新部署），非「残留」技能牌回到技能区、临时状态与【败北】解除 → 到达指定回合进行淘汰或捧杯裁定 → <strong>当前 2 号位轮转为下回合 1 号位</strong>（已淘汰席位跳过）。
                </p>
              </li>
            </ol>

            <h3 className="fd-rules-subtitle">淘汰线与最终获胜（捧杯条件）</h3>
            <div className="fd-rules-grid is-two">
              <article className="fd-rules-card">
                <h4>⏳ 第 8 / 9 / 10 回合淘汰</h4>
                <ul>
                  <li>第 <strong>8</strong> 回合结束：保留战果前 <strong>4</strong> 名。</li>
                  <li>第 <strong>9</strong> 回合结束：保留战果前 <strong>3</strong> 名。</li>
                  <li>第 <strong>10</strong> 回合结束：保留战果前 <strong>2</strong> 名。</li>
                  <li><strong>同分顺延保护</strong>：例如第 8 回合第 4、5 名同分则 5 人一并晋级；第 9 回合仍按第 3 名分数线卡位，凡达到该分数线者全部存活。</li>
                </ul>
              </article>
              <article className="fd-rules-card is-gold">
                <h4>🏆 第 11 回合终局捧杯</h4>
                <ul>
                  <li><strong>战果最高者</strong>直接捧起圣杯获胜。</li>
                  <li>若最高分平局：平局者中<strong>本回合唯一赢得深山町战斗</strong>者胜出（含该平局者独身占领深山町胜出）。</li>
                  <li>若深山町无人、平局者均未赢得深山町，或仍有两人同赢深山町：触发<strong>圣杯溢出</strong>，本局无人捧杯。</li>
                  <li>注：少数特殊卡牌（如摩根理想乡、誓约胜利之剑、伊莉雅天之杯）可触发提前胜利或共同捧杯。</li>
                </ul>
              </article>
            </div>
          </div>
        )}

        {activeTab === 'vp' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">二、如何获得战果</h2>
            <p className="fd-rules-lead">
              战果决定你能否挺过第 8–10 回合淘汰线并在第 11 回合捧杯。战果<strong>没有上限</strong>，一般扣减不会低于 0。
              战力结算严格按 <strong>① 侦查 → ② 深山町 → ③ 新都</strong> 顺序进行，主要通过以下 <strong>4 种方式</strong>获取：
            </p>

            <div className="fd-rules-formula">
              <div className="fd-rules-formula__title">战场基础战果计算公式（深山町 / 新都）</div>
              <code>
                基础战果池 = 该战场全部事件牌战果总和 + 竞争战果（仅存在对手时：深山町 +2 / 新都 +3）
              </code>
              <code>
                并列胜利时每人所得 = 向上取整（基础战果池 ÷ 胜者人数）
              </code>
            </div>

            <div className="fd-rules-grid is-two">
              <article className="fd-rules-card is-gold">
                <h4>1. 赢得战场战斗（最主要来源）</h4>
                <p>
                  在<strong>深山町</strong>或<strong>新都</strong>取得最高合计威力且未处于【败北】即可胜出：
                </p>
                <ul>
                  <li><strong>有对手竞争</strong>：赢得全部事件牌战果 + 该战场竞争战果（深山町 +2 / 新都 +3）。</li>
                  <li><strong>多人混战</strong>：3–4 人同场时仍只有<strong>最高威力者</strong>胜出（并列最高则平分），第 2 名及以下无安慰奖。</li>
                  <li><strong>独身占场</strong>：若战场只有你 1 人，自动胜出并拿走事件牌战果，但不触发竞争战果。</li>
                  <li><strong>平分示例</strong>：事件与竞争先合并成总池——如深山町事件 3 + 竞争 2 = 5，2 人并列时每人获得 <code>⌈5 ÷ 2⌉ = 3 战果</code>。</li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>2. 前往「侦查」稳健拿分</h4>
                <p>
                  战力结算开始时，位于<strong>侦查</strong>的玩家直接获得 <strong>+2 战果</strong>，无需与他人比拼合计威力；即使被跨地点技能击成【败北】也不影响领取侦查固定 +2 战果（除非受额外禁得效果限制）。
                </p>
              </article>

              <article className="fd-rules-card">
                <h4>3. 令咒「战斗强化」额外赏金</h4>
                <p>
                  使用令咒选择<strong>战斗强化</strong>后，除本回合 +2 合计威力外，若本回合成功赢得战斗，还将<strong>个人额外获得 +2 战果</strong>。该奖励不进公共池，不与并列胜者平分。
                </p>
              </article>

              <article className="fd-rules-card">
                <h4>4. 御主 / 从者 / 事件特殊效果</h4>
                <p>
                  部分御主技能、从者宝具、局势牌或事件牌会在满足条件时直接奖励额外战果；通常与基础战场战果分开独立结算。
                </p>
              </article>
            </div>
          </div>
        )}

        {activeTab === 'locations' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">三、游戏版图与四大地点介绍</h2>
            <p className="fd-rules-lead">
              实际对局版图由 4 个地点按<strong>从左到右单向路线</strong>连接。常规移动只能沿箭头方向前进，
              每回合至多 1 次、必须在常规出牌前完成，并一次性支付沿途各段的魔力路费（点击下方版图可高亮对应地点说明）：
            </p>

            <div className="fd-rules-board" role="group" aria-label="游戏版图与四大地点路线">
              {BOARD_LOCATIONS.map((loc) => {
                const isSelected = selectedLocId === loc.id;
                return (
                  <div key={loc.id} className="fd-rules-board__item">
                    <button
                      type="button"
                      className={`fd-rules-board__loc ${loc.isBattlefield ? 'is-battlefield' : ''} ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => setSelectedLocId(loc.id)}
                      aria-pressed={isSelected}
                    >
                      <img
                        className="fd-rules-board__bg"
                        src={resolvePublicAssetUrl(loc.imagePath)}
                        alt={`${loc.name} 版图`}
                      />
                      <div className="fd-rules-board__scrim" />
                      <div className="fd-rules-board__top">
                        <span className="fd-rules-board__code">{loc.zoneCode}</span>
                        <strong className="fd-rules-board__name">{loc.name}</strong>
                        <span className={`fd-rules-board__badge ${loc.isBattlefield ? 'is-battle' : ''}`}>
                          {loc.rewardBadge}
                        </span>
                      </div>
                      <div className="fd-rules-board__bottom">
                        <span className="fd-rules-board__kind">{loc.kindLabel}</span>
                        <span className="fd-rules-board__slots">{loc.slotsSummary}</span>
                      </div>
                    </button>
                    {loc.moveCostToNext !== undefined && (
                      <div className="fd-rules-board__arrow" aria-label={`移动消耗 ${loc.moveCostToNext} 魔力`}>
                        <span className="fd-rules-board__diamond">{loc.moveCostToNext}</span>
                        <span className="fd-rules-board__arrow-label">魔力 →</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="fd-rules-caption">
              例如：从版图最左侧「C 魔术工房」可一次跨多格直达最右侧「G 侦查」，一次性支付 <code>1 + 2 + 2 = 5</code> 魔力即可；越过中间地点不触发进入或部署奖励。
              注：<code>C / B2 / B3 / G</code> 仅为版图区块编号（工房 / 战场 / 侦查），无额外规则含义。
            </p>

            <div className="fd-rules-grid is-two">
              <article className={`fd-rules-card ${selectedLocId === 'magic_workshop' ? 'is-selected-loc' : ''}`}>
                <div className="fd-rules-card__head">
                  <h4>C · 魔术工房</h4>
                  <span className="fd-rules-pill">非战场 · 通常上限 4 人</span>
                </div>
                <ul>
                  <li>版图左侧起点。前哨阶段部署时，按可用工房位由高到低占据 <strong>+2 / +1 / +1 / +1</strong>，<strong>立即获得对应魔力</strong>。</li>
                  <li>前哨拿到魔力后，哪怕行动阶段花 1 蓝移出工房，魔力<strong>不会收回</strong>；反之，行动阶段别人后移进空工房也<strong>不会</strong>补拿魔力。</li>
                </ul>
              </article>

              <article className={`fd-rules-card is-gold ${selectedLocId === 'miyama_town' ? 'is-selected-loc' : ''}`}>
                <div className="fd-rules-card__head">
                  <h4>B2 · 深山町</h4>
                  <span className="fd-rules-pill is-battle">战场 · 人数无上限</span>
                </div>
                <ul>
                  <li>版图左中战场。事件牌在<strong>准备阶段即明置</strong>，情报透明，方便提前评估是否值得争夺。</li>
                  <li>前哨部署依次占据 <strong>+3 / +1 地利位</strong>（第 3 名及以后为 <strong>+0</strong>）；地利计入战斗<strong>合计威力</strong>（结算时仍留原地才生效）。</li>
                  <li>存在对手时竞争战果 <strong>+2 战果</strong>；<strong>第 11 回合最高战果平局时由深山町胜者裁定捧杯</strong>。</li>
                </ul>
              </article>

              <article className={`fd-rules-card is-gold ${selectedLocId === 'shinto' ? 'is-selected-loc' : ''}`}>
                <div className="fd-rules-card__head">
                  <h4>B3 · 新都</h4>
                  <span className="fd-rules-pill is-battle">战场 · 人数无上限</span>
                </div>
                <ul>
                  <li>版图右中战场。事件牌准备阶段<strong>暗置</strong>，直到<strong>行动阶段首位玩家开始行动前</strong>统一翻开，收益上限更高。</li>
                  <li>前哨部署同样提供 <strong>+3 / +1 地利位</strong>（第 3 名及以后为 +0）。</li>
                  <li>存在对手时竞争战果高达 <strong>+3 战果</strong>（全场最高）。</li>
                </ul>
              </article>

              <article className={`fd-rules-card ${selectedLocId === 'recon' ? 'is-selected-loc' : ''}`}>
                <div className="fd-rules-card__head">
                  <h4>G · 侦查</h4>
                  <span className="fd-rules-pill">非战场 · 上限 1 人</span>
                </div>
                <ul>
                  <li>版图最右侧。<strong>前哨阶段不能直接部署于侦查</strong>，只能在行动阶段通过移动进入（且空位仅有 1 席）。</li>
                  <li>战力结算开始时直接获得 <strong>+2 战果</strong>，不参与战场拼点。</li>
                </ul>
              </article>
            </div>

            <div className="fd-rules-tip">
              <strong>移动关键提醒：</strong>
              后移进入魔术工房或战场<strong>不会</strong>补领部署魔力或补占空出的地利位；若你在战场与至少一名对手同处（即处于<strong>交战状态</strong>），
              则不能进行常规移动，但仍可通过令咒强制移动或卡牌「效果移动」脱身。
            </div>
          </div>
        )}

        {activeTab === 'command_spells' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">四、令咒说明</h2>
            <p className="fd-rules-lead">
              每名玩家开局通常拥有 <strong>3 枚令咒</strong>。每枚令咒<strong>全局仅限使用 1 次</strong>（用完即消耗），
              不进入手牌或牌库。基础规则下<strong>没有每回合限用 1 枚的限制</strong>——只要时点合法，同一行动阶段可以连续使用多枚令咒。
            </p>

            <div className="fd-rules-tip" style={{ marginBottom: 14 }}>
              <strong>使用时点与交令咒时机：</strong>
              通常仅限<strong>自己的行动阶段回合</strong>（常规移动前、移动与出牌之间、或出牌之后），
              <strong>不可插入</strong>同一批次的常规出牌或支付过程。（极少数御主/从者文字可将令咒改至其他阶段使用。）
              新手建议前期攒蓝尽量省着用，留到<strong>凑八蓝门槛、拼大事件池多拿 +2 战果、被交战卡死强移脱身</strong>或第 8–11 回合淘汰/决赛局再交。
            </div>

            <div className="fd-rules-grid is-three">
              <article className="fd-rules-card is-gold">
                <h4>✦ 1. 魔力补给</h4>
                <p className="fd-rules-big-stat">+4 魔力</p>
                <p>
                  立即恢复 <strong>4 点魔力</strong>（仍受自身魔力上限约束）。适合紧急凑齐高费攻击、跨区移动路费，或达到 8 魔力技能区出牌门槛。
                </p>
              </article>

              <article className="fd-rules-card is-gold">
                <h4>✦ 2. 战斗强化</h4>
                <p className="fd-rules-big-stat">+2 威力 · 胜+2 战果</p>
                <p>
                  本回合合计威力 <strong>+2</strong>；若本回合赢得战斗，再<strong>个人额外获得 +2 战果</strong>（不与并列胜者平分）。
                </p>
              </article>

              <article className="fd-rules-card is-gold">
                <h4>✦ 3. 强制移动</h4>
                <p className="fd-rules-big-stat">免费无视交战</p>
                <p>
                  当你位于<strong>深山町或新都</strong>时，直接移动至任一合法地点。属于<strong>效果移动</strong>，不付基础移动魔力、无视交战状态（仍受终点人数上限与封锁限制）。
                </p>
              </article>
            </div>
          </div>
        )}

        {activeTab === 'special' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">五、特殊规则与新手必看注意事项</h2>

            <article className="fd-rules-alert" role="note">
              <h3>⚠ 核心概念：【败北】不等于退场或淘汰！</h3>
              <ul>
                <li>
                  <strong>不能打牌，但仍可发动合法能力：</strong>
                  被赋予【败北】的玩家本回合<strong>不能打出牌</strong>；已经打出或激活的牌不会自动撤销，仍可使用合法阶段能力。
                </li>
                <li>
                  <strong>无法赢得本回合战斗：</strong>
                  在战力结算决定战场胜者时，【败北】玩家会被<strong>完全忽略</strong>（既不能获胜，也不会挡住其他玩家获胜）。
                </li>
                <li>
                  <strong>回合末自动解除（支持整回合免疫）：</strong>
                  【败北】在战力结算与「战斗后」期间保持生效，
                  <strong>直到本回合结束效果处理完成后自动解除</strong>，下回合照常继续参与圣杯战争；若本回合获得「无视败北」「免疫败北」等效果，则整个回合都不受败北影响。
                  <br />
                  <small style={{ color: '#fde68a' }}>
                    备注：「不受他人能力影响」可以不受其他玩家打出的败北效果影响，但若因事件牌等中立事物带有败北效果，则无法免疫。
                  </small>
                </li>
              </ul>
            </article>

            <div className="fd-rules-grid is-two">
              <article className="fd-rules-card">
                <h4>🃏 基础牌库、明暗置与手牌循环</h4>
                <ul>
                  <li><strong>12 张基础牌库</strong>：7 名玩家基础构成相同（力量 / 迅捷 / 魔术各 4 张，威力 2/3/4/5；5 威通常费 1 蓝，其余 0 蓝；部分模式含特殊基础牌）。</li>
                  <li>常规出牌每回合至多 <strong>2 张</strong>，可再叠「+追加打出」；<strong>在战场时至少 1 张必须明置</strong>，在工房或侦查可全暗置。</li>
                  <li><strong>暗置牌</strong> 0 魔力、0 威力、不暴露牌面且不激活攻击效果（仅满足条件的 <code>被动：</code> 仍可触发），通常到回合结束也不翻开、直接进弃牌堆。</li>
                  <li>回合末未打出的手牌<strong>保留</strong>，下回合准备阶段补至 3 张；牌库摸空后将弃牌堆洗混重用。</li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>🔥 技能区、8 魔力门槛、升华技与复用</h4>
                <ul>
                  <li><strong>≥ 8 魔力门槛</strong>：在把红背技能牌放入暂存并<strong>确认打出那一刻</strong>判定当前魔力（若同回合先打牌把蓝降到 8 以下，剩余红背牌就无法再打出）。</li>
                  <li><strong>可重复使用</strong>：非「残留」红背技能牌回合结束时<strong>回到技能区</strong>，后续回合只要魔力 ≥ 8 仍可反复打出（写明「每局限 1 次」除外）。</li>
                  <li>技能区还包含<strong>低门槛御主固定能力</strong>（非红背卡面，满足阶段与费用即可直接发动）；<strong>升华技</strong>为解锁后的强化技能，其中红背技能牌同样遵守 ≥ 8 门槛且不可暗置。</li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>🎭 真名保密与技能明置 / 暗置区别</h4>
                <ul>
                  <li><strong>御主身份与自带能力默认明置公开</strong>；<strong>从者真名与从者技能默认暗置</strong>。</li>
                  <li>暗置技能只有带 <code>被动：</code> 或 <code>被动/阶段</code> 的能力可用，普通「行动阶段：/ 战斗阶段：」须先明置；使用或展示后即转为<strong>明置</strong>（后续即使真名再次隐藏也不会变回暗置）。</li>
                  <li>通过【真名解放】宝具或特殊效果会公开从者身份及全部从者技能。</li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>⚔ 交战、残留、临时复制、局势与攻击区</h4>
                <ul>
                  <li>战场有至少 1 名对手即处于<strong>交战</strong>，不可常规移动；令咒强制移动或「效果移动」可无视交战（仍受终点容量与封锁限制）。</li>
                  <li><strong>攻击区 vs 本家留场</strong>：「攻击区」是本回合战场上打出的牌；「本家留场」展示<strong>残留</strong>（跨回合保留）与<strong>临时复制</strong>（按自身费用与效果生效，回合末消散）。</li>
                  <li><strong>局势牌</strong>每回合准备阶段翻开 1 张<strong>全场共享</strong>（第 9–11 回合为高潮局势）；本作<strong>没有任意插队的自由响应栈</strong>。</li>
                </ul>
              </article>
            </div>
          </div>
        )}

        {activeTab === 'strategy' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">六、实战思路与新手心得</h2>
            <p className="fd-rules-lead">
              看懂基础规则后，真正决定胜负的是<strong>魔力规划</strong>与<strong>顺位博弈</strong>。
              掌握下面几条实战思路，能帮你更快上手：
            </p>

            <div className="fd-rules-grid is-two">
              <article className="fd-rules-card is-gold">
                <h4>💎 核心节奏：先攒到「八蓝」再进场跑分</h4>
                <ul>
                  <li>
                    开局和前期通常先以<strong>攒魔力</strong>为主（如部署魔术工房、保留低费过渡），把魔力攒到
                    <strong> 8 点以上（简称“八蓝”）</strong>。
                  </li>
                  <li>
                    一旦手握八蓝以上，就能解锁<strong>技能区出牌门槛</strong>并负担高费强力攻击；此时再挑合适的战场（深山町 / 新都）全力打战力、抢事件池与竞争战果（简称<strong>“跑分”</strong>）。
                  </li>
                </ul>
              </article>

              <article className="fd-rules-card is-gold">
                <h4>⚖ 行动结束即定型：前后置位的核心博弈</h4>
                <ul>
                  <li>
                    <strong>行动阶段结束后，基本上就不再能打牌了</strong>，各战场的合计威力已经基本定型（战斗阶段通常只剩少量战斗能力微调）。
                  </li>
                  <li>
                    因此，<strong>后置位（靠后行动的玩家）</strong>能先看清前置位已经亮出来的战力与位置，再决定是进场争夺、换战场偷鸡，还是去<strong>侦查</strong>稳拿 +2 战果，后手打架占很大优势。
                  </li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>🛡 前置位怎么破局：抢地利与技能先手</h4>
                <ul>
                  <li>
                    <strong>抢占高额地利位：</strong>前哨部署时，前置位能优先抢到战场最高 <strong>+3 地利位</strong>，直接给合计威力加底气，弥补后手信息差。
                  </li>
                  <li>
                    <strong>技能机制先手：</strong>部分御主或从者的技能效果在<strong>前置位时有先天优势</strong>（如先手封锁、抢先占据工房高魔力位、先触发前置条件等）。
                  </li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>🎲 运筹与应变</h4>
                <ul>
                  <li>
                    这款游戏一方面<strong>吃运气</strong>（手牌补牌、局势与事件翻牌），另一方面<strong>非常吃顺位与站位</strong>。
                  </li>
                  <li>
                    不要每回合都硬拼：手牌差或处于劣势顺位时懂得<strong>攒魔蓄力 / 暗置过牌 / 侦查保分</strong>，优势时果断进场争夺，<strong>随机应变</strong>才是最稳的赢法。
                  </li>
                </ul>
              </article>
            </div>
          </div>
        )}

        {activeTab === 'controls' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">七、真实桌面键位与必按操作顺序</h2>
            <p className="fd-rules-lead">
              下面按真实牌桌比例摆出了<strong>顶部席位条、中央版图、右上角操作 / 日志栏与整条底部玩家操作栏（含撤回暂存）</strong>。
              点击下方任意<strong>实操范例</strong>，对应要操作的区域会自动高亮并标出步骤；也可以直接点击示意图中的任意区域查看按键说明。
            </p>

            <div className="fd-rules-walkthrough-bar" role="group" aria-label="桌面操作实操范例">
              {WALKTHROUGH_EXAMPLES.map((example) => {
                const selected = example.id === activeWalkthrough.id;
                return (
                  <button
                    key={example.id}
                    type="button"
                    aria-pressed={selected}
                    className={`fd-rules-walk-pill ${selected ? 'is-active' : ''}`}
                    onClick={() => {
                      setActiveWalkthroughId(example.id);
                      const firstZone = Object.keys(example.zoneSteps)[0] as DeskZoneId | undefined;
                      if (firstZone) setFocusedDeskZone(firstZone);
                    }}
                  >
                    <span className="fd-rules-walk-pill__tag">{example.badge}</span>
                    <span>{example.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              className="fd-rules-annotated-board"
              role="img"
              aria-label="真实游戏桌面六大区域键位分布图"
            >
              <img
                className="fd-rules-annotated-board__img"
                src={resolvePublicAssetUrl('/assets/fd/guide/table-controls-guide.webp')}
                alt="真实游戏桌面操作栏与版图分布截图"
              />
              {(
                [
                  { id: 'top_bar', num: '1', label: '顶部 7 席条' },
                  { id: 'board', num: '2', label: '中央 4 地点版图' },
                  { id: 'workbench', num: '3', label: '操作 / 日志栏' },
                  { id: 'master_core', num: '4', label: '御主核心栏' },
                  { id: 'staging', num: '5', label: '暂存与撤回栏' },
                  { id: 'hand_field', num: '6', label: '手牌与留场' },
                  { id: 'skills', num: '7', label: '技能区' },
                ] as const
              ).map((zone) => {
                const stepText = activeWalkthrough.zoneSteps[zone.id];
                const isFocused = focusedDeskZone === zone.id;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    aria-label={`${zone.num} ${zone.label}`}
                    className={`fd-rules-hotspot is-zone-${zone.id} ${stepText ? 'is-step-active' : ''} ${isFocused ? 'is-focused' : ''}`}
                    onClick={() => setFocusedDeskZone(zone.id)}
                  >
                    <span className="fd-rules-hotspot__tag">
                      <span className="fd-rules-hotspot__num">{zone.num}</span>
                      <span>{zone.label}</span>
                    </span>
                    {stepText && <em className="fd-rules-hotspot__step">{stepText}</em>}
                  </button>
                );
              })}
            </div>

            <div className="fd-rules-walkthrough-detail" aria-live="polite">
              <div className="fd-rules-walkthrough-card">
                <div className="fd-rules-walkthrough-card__head">
                  <span className="fd-rules-walk-pill__tag">{activeWalkthrough.badge}</span>
                  <strong>实操范例：{activeWalkthrough.label}</strong>
                </div>
                <p className="fd-rules-walkthrough-card__goal">
                  <strong>场景目标：</strong>
                  {activeWalkthrough.goal}
                </p>
                <ol className="fd-rules-walkthrough-steps">
                  {activeWalkthrough.steps.map((step, index) => (
                    <li key={step.action}>
                      <span className="fd-rules-walkthrough-steps__idx">{index + 1}</span>
                      <div>
                        <strong>
                          【{step.zone}】{step.action}
                        </strong>
                        <p>{step.detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="fd-rules-tip">
                  <strong>提示：</strong>
                  {activeWalkthrough.tip}
                </p>
              </div>

              <aside className="fd-rules-zone-inspector" aria-label="当前选中桌面区域说明">
                <span className="fd-rules-zone-inspector__eyebrow">当前选中区域详解</span>
                <h4>{focusedZoneMeta.title}</h4>
                <p>{focusedZoneMeta.summary}</p>
                <p className="fd-rules-zone-inspector__ctrl">
                  <strong>怎么操作：</strong>
                  {focusedZoneMeta.controls}
                </p>
              </aside>
            </div>

            <h3 className="fd-rules-subtitle">新手必看：4 个最容易卡住的操作顺序</h3>
            <div className="fd-rules-grid is-two">
              <article className="fd-rules-card is-gold">
                <h4>1. 前哨阶段：先在中央版图点选部署地点</h4>
                <p>
                  轮到你前哨部署时，手牌还不能打出——先在<strong>中央版图（区域 2）</strong>直接点击「魔术工房 / 深山町 / 新都」之一完成部署。
                </p>
              </article>

              <article className="fd-rules-card is-gold">
                <h4>2. 行动阶段第一步：必须先点「移动」或「不进行常规移动」</h4>
                <p>
                  进入自己的行动阶段时，<strong>必须先表态是否常规移动才能开始打牌</strong>：要么在<strong>中央版图（区域 2）</strong>点向右的高亮地点，要么在<strong>右上角操作 / 日志栏（区域 3）</strong>或<strong>暂存行动栏（区域 5）</strong>点击「不进行常规移动 / 跳过移动」。
                </p>
              </article>

              <article className="fd-rules-card is-gold">
                <h4>3. 行动阶段第二步：进暂存区可随时「撤回暂存」，确认后才生效</h4>
                <p>
                  点击手牌或技能攻击只是把牌放进<strong>暂存行动栏（区域 5）</strong>，此时尚未扣魔生效——放错可随时点<strong>「撤回暂存」</strong>退回重选；配齐后必须点<strong>「确认打出」</strong>才会真正打出，无牌可出时点<strong>「完成常规出牌」</strong>。
                </p>
              </article>

              <article className="fd-rules-card">
                <h4>4. 等待他人操作 & 响应 / 选目标弹窗</h4>
                <p>
                  若右上角提示「等待 XXX 操作」，说明当前是其他玩家回合；若弹出<strong>选择目标或响应窗口</strong>，需先在右上角操作 / 日志栏（区域 3）完成选择或点放弃，流程才会继续推进。
                </p>
              </article>
            </div>
          </div>
        )}

        <footer className="fd-rules-footer">
          <div>
            {prevTab && (
              <button type="button" className="fd-peri-btn is-sm" onClick={() => setActiveTab(prevTab.id)}>
                ← 上一章：{prevTab.label}
              </button>
            )}
          </div>
          <span className="fd-rules-progress">
            {currentIdx + 1} / {RULES_TABS.length} · {RULES_TABS[currentIdx]?.shortTitle}
          </span>
          <div>
            {nextTab ? (
              <button type="button" className="fd-peri-btn is-sm is-primary" onClick={() => setActiveTab(nextTab.id)}>
                下一章：{nextTab.label} →
              </button>
            ) : (
              <button type="button" className="fd-peri-btn is-sm is-primary" onClick={onStartGame}>
                ⚔ 看懂了，立即开始游戏
              </button>
            )}
          </div>
        </footer>
      </section>
    </main>
  );
}
