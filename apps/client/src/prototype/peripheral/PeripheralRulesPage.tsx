import { definitions, questions } from './handbook-data';
import { Lesson, Timeline, Standings, VictoryExamples } from './HandbookLessons';
import './handbook.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { resolvePublicAssetUrl } from './peripheral-store';

export type RulesSectionId = 'flow' | 'vp' | 'locations' | 'command_spells' | 'special' | 'strategy' | 'controls' | 'setup' | 'play' | 'power' | 'terms' | 'faq';
export type BoardLocationId = 'magic_workshop' | 'miyama_town' | 'shinto' | 'recon';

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
  { id: 'setup', index: '08', label: '开局与资源', shortTitle: '御主、从者、魔力与选角' },
  { id: 'play', index: '09', label: '出牌与能力', shortTitle: '常规出牌、八魔力与响应' },
  { id: 'power', index: '10', label: '威力与结算', shortTitle: '地利、归家之路与合计威力' },
  { id: 'terms', index: '11', label: '关键词百科', shortTitle: '能力与状态词典' },
  { id: 'faq', index: '12', label: '常见问题', shortTitle: '实战答疑' },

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
const sectionTopics: Partial<Record<RulesSectionId,string>> = {
  flow:'淘汰线 同分保护 圣杯溢出 提前胜利 共同捧杯 回合结束 摩根 伊莉雅 誓约胜利之剑 前哨 准备 行动 战斗',
  vp:'竞争战果 事件奖池 平分 向上取整 并列 独占 侦查 淘汰线演练',
  locations:'魔术工房 深山町 新都 侦查 路费 部署 常规移动 地利位',
  command_spells:'魔力补给 战斗强化 强制移动 特殊令咒 代价',
  special:'败北 交战 效果移动 真名 暗置 免疫',
  controls:'操作日志 按键 确认打出 暂存 手牌 跳过移动',
  strategy:'八蓝 顺位 前置位 后置位',
  setup:'初始 起始 3X 购点 圣晶石 召唤 局势 牌库 手牌上限',
  play:'技能攻击 8 魔力 追加打出 支付费用 前哨 被动 暗置',
  power:'基本威力 当前威力 翻倍 减益',
};
const searchRows = [
  ...RULES_TABS.map(t=>({id:t.id,title:t.label,text:t.shortTitle+(sectionTopics[t.id] ?? ""),entry:''})),
  ...definitions.map(([title,text])=>({id:'terms' as const,title,text,entry:title})),
  ...questions.map(([title,text])=>({id:'faq' as const,title,text,entry:title})),
];
const bookmark = 'fd.handbook.v1';
function readPosition() {
  try { return sessionStorage.getItem(bookmark)?.split('|') ?? []; } catch { return []; }
}

export function PeripheralRulesPage({
  onBack,
  onStartGame,
}: {
  onBack: () => void;
  onStartGame?: () => void;
}) {
  const [saved] = useState(readPosition);
  const [requested] = useState(()=>new URLSearchParams(window.location.search).get('rules'));
  const [activeTab, select] = useState<RulesSectionId>(()=>RULES_TABS.find(t=>t.id===(requested || saved[0]))?.id ?? 'flow');
  const [lookup,setLookup] = useState(0);
  const [entry,setEntry] = useState('');
  const [query,setQuery] = useState('');
  const [advanced,setAdvanced] = useState(saved[2]==='true');
  const panel = useRef<HTMLElement>(null);
  const first = useRef(true);
  const keyword = query.trim().toLowerCase();
  const results = keyword ? searchRows.filter(row=>(row.title+row.text).toLowerCase().includes(keyword))
    .sort((a,b)=>Number(b.title.includes(keyword))-Number(a.title.includes(keyword))) : [];
  function setActiveTab(id:RulesSectionId, term='') {
    select(id);
    setEntry(term);
    if(term) setLookup(previous=>previous+1);
    setQuery('');

    if(panel.current) panel.current.scrollTop=0;
    panel.current?.focus({preventScroll:true});
  }
  useLayoutEffect(()=>{
    if(requested) window.history.replaceState(window.history.state,'','?rules='+activeTab);
    const el = panel.current!;
    if(first.current && (!requested || requested===saved[0])) el.scrollTop = Number(saved[1]) || 0;
    first.current = false;
    function remember() {
      try {sessionStorage.setItem(bookmark,[activeTab,el.scrollTop,advanced].join('|'));} catch { /* private browsing */ }
    }
    remember();
    el.addEventListener('scroll',remember);
    return ()=>el.removeEventListener('scroll',remember);
  },[activeTab,advanced,requested]);
  const [selectedLocId, setSelectedLocId] = useState<BoardLocationId>('magic_workshop');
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
          {onStartGame && <button type="button" className="fd-peri-btn is-sm is-primary" onClick={onStartGame}>
            ⚔ 前往大厅开始游戏
          </button>}
          <button type="button" className="fd-peri-btn is-sm" onClick={onBack}>
            {onStartGame ? '返回' : '返回主菜单'}
          </button>
        </div>
      </div>

      <div className="hb-layout">
        <aside>
          <input type="search" placeholder="搜索规则或关键词" aria-label="搜索规则" value={query}
            onChange={e=>setQuery(e.target.value)}
            onKeyDown={e=>{
              if(e.key==='Escape'){e.stopPropagation();setQuery('');}
              if(e.key==='Enter' && results[0]) setActiveTab(results[0].id,results[0].entry);
            }}/>
          {query.trim() && <div className="hb-results">
            <small role="status">{results.length ? '找到 '+results.length+' 项' : '暂无匹配，试试「地利」'}</small>
            {results.map(row=><button type="button" key={row.id+row.title} onClick={()=>setActiveTab(row.id,row.entry)}>{row.title}</button>)}
          </div>}
      <div className="fd-rules-tabs" hidden={!!query.trim()} role="tablist" aria-orientation="vertical" aria-label="规则章节目录">
        {RULES_TABS.map((tab) => {
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`rules-tab-${tab.id}`}
              aria-selected={selected}
              tabIndex={selected?0:-1}
              onKeyDown={e=>{
                if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
                e.preventDefault();
                const n=RULES_TABS.length;
                const id=RULES_TABS[e.key==='Home'?0:e.key==='End'?n-1:(currentIdx+(e.key==='ArrowDown'?1:n-1))%n].id;
                select(id); setEntry('');
                document.getElementById('rules-tab-'+id)?.focus();
                if(panel.current) panel.current.scrollTop=0;
              }}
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

        </aside>
      <section ref={panel} tabIndex={-1}
        className="fd-peri-panel fd-rules-content"
        role="tabpanel"
        id={`rules-panel-${activeTab}`}
        aria-labelledby={`rules-tab-${activeTab}`}
      >
        <div className="hb-top">
          <span>圣杯战争　／　规则手册　·　1.1.0</span>
          <div className="hb-options">
            <button type="button" aria-pressed={!advanced} onClick={()=>setAdvanced(false)}>新手</button>
            <button type="button" aria-pressed={advanced} onClick={()=>setAdvanced(true)}>进阶</button>
            {onStartGame && <a href={'?rules='+activeTab} target="_blank" rel="noopener noreferrer">独立阅读 ↗</a>}
          </div>
        </div>
        {activeTab==='flow' && <div className="hb-cover" style={{backgroundImage:'linear-gradient(95deg,#091425 8%,#102034bb 55%,transparent),url('+resolvePublicAssetUrl('assets/fd/locations/miyama.png')+')'}}>
          <small>新手 30 秒速览</small><h2>争夺战果，捧起圣杯</h2>
          <p>第 8、9、10 回合末至少保留前 4、3、2 名，同分受保护。<br/>第 11 回合末比较战果，特殊胜利可提前结束对局。</p>
          <button type="button" onClick={()=>setActiveTab('setup')}>从开局学起 →</button>
        </div>}
        {advanced && <div className="hb-options hb-terms">
          {definitions.filter(([title])=>['地利','败北','交战','暗置','残留','响应','真名解放','合计威力'].includes(title)).map(([title,text])=>
            <button type="button" key={title} onClick={()=>setActiveTab('terms',title)}>{title}<span role="tooltip">{text}</span></button>)}
        </div>}
        {advanced && <p className="hb-note">进阶查阅　·　悬停或聚焦上方词条查看释义。具体牌文明确改变通用规则时，按牌文处理。</p>}
        <Lesson key={activeTab+lookup} id={activeTab} entry={entry}/>
        {activeTab === 'flow' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">一、游戏流程与获胜条件</h2>
            <p className="fd-rules-lead">
              《Fate Domination》基础支持 <strong>3–7 名玩家</strong>（当前线上为 7 席圣杯战争，可用 AI 替身补齐）。
              通常最多进行 <strong>11 个回合</strong>，每一回合代表圣杯战争的一天；需要轮流行动时，按当前顺位依次处理，
              全员完成后再进入下一阶段。
            </p>

            <h3 className="fd-rules-subtitle">每回合 6 步流程</h3>
            <Timeline/>
            <details open={advanced}><summary>每个阶段的详细步骤</summary><ol className="fd-rules-timeline">
              <li>
                <span className="fd-rules-step-tag">1. 准备阶段</span>
                <p>
                  手牌补至上限（通常为 <strong>3 张</strong>，已有 ≥3 张时不抽）→ 翻开本回合<strong>局势牌</strong>并全员获得其印刷魔力
                  → <strong>深山町</strong>放 1 张明置事件牌、<strong>新都</strong>放 1 张暗置事件牌 → 依次结算准备阶段能力。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">2. 前哨阶段（白天）</span>
                <p>
                  按顺位将御主部署至 <strong>魔术工房 / 深山町 / 新都</strong> 之一（不能直接部署于侦查），领取对应工房魔力或战场<strong>地利位</strong>；可在部署前或后使用前哨能力。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">3. 行动阶段（夜晚）</span>
                <p>
                  先翻开<strong>新都</strong>的所有暗置事件牌 → 按顺位每人执行：<strong>常规移动（可选，每回合至多 1 次）→ 常规出牌（通常同批打 2 张攻击牌）</strong>。行动能力与令咒可在合法时点穿插使用。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">4. 战斗阶段（夜晚）</span>
                <p>
                  按顺位使用战斗阶段能力，调整己方或对手的威力、状态与胜负条件。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">5. 战力结算</span>
                <p>
                  先向位于<strong>侦查</strong>的玩家发放 2 战果 → 再分别比较<strong>深山町</strong>与<strong>新都</strong>的合计威力，决出各战场胜者并分配战果。
                </p>
              </li>
              <li>
                <span className="fd-rules-step-tag">6. 回合结束与淘汰</span>
                <p>
                  处理战斗后效果 → 御主离场、弃置局势与事件、保留合法残留并清理其余牌 → 处理回合结束时效果 → 本回合效果（含【败北】）到期→ 到达指定回合时进行淘汰或最终捧杯裁定 → 顺位轮转。
                </p>
              </li>
            </ol></details>

            <h3 className="fd-rules-subtitle">淘汰线与最终获胜（捧杯条件）</h3>
            <div className="fd-rules-grid is-two">
              <article className="fd-rules-card">
                <h4>⏳ 第 8 / 9 / 10 回合淘汰</h4>
                <ul>
                  <li>第 <strong>8</strong> 回合结束：保留战果前 <strong>4</strong> 名。</li>
                  <li>第 <strong>9</strong> 回合结束：保留战果前 <strong>3</strong> 名。</li>
                  <li>第 <strong>10</strong> 回合结束：保留战果前 <strong>2</strong> 名。</li>
                  <li>采用<strong>同分保护</strong>：凡达到淘汰线分数者一并存活，不强行筛掉。</li>
                </ul>
              </article>
              <article className="fd-rules-card is-gold">
                <h4>🏆 第 11 回合终局捧杯</h4>
                <ul>
                  <li><strong>战果最高者</strong>直接捧起圣杯获胜。</li>
                  <li>若最高分平局：平局者中本回合赢得<strong>深山町</strong>战斗者胜出。</li>
                  <li>若仍无唯一胜者：触发<strong>圣杯溢出</strong>，本局无人捧杯。</li>
                  <li>特殊胜利依牌文判定。有的能提前获胜，有的只在第 11 回合生效，也有共同胜利。</li>
                </ul>
              </article>
            </div>
            <VictoryExamples/>
          </div>
        )}

        {activeTab === 'vp' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">二、如何获得战果</h2>
            <p className="fd-rules-lead">
              战果决定你能否挺过第 8–10 回合淘汰线并在第 11 回合捧杯。战果<strong>没有上限</strong>，一般扣减不会低于 0。
              主要通过以下 <strong>4 种方式</strong>获取：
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
                  <li><strong>独身占场</strong>：若战场只有你 1 人，符合胜利条件时拿走事件牌战果，但不触发竞争战果。</li>
                  <li><strong>平分示例</strong>：深山町事件合计 3 战果 + 竞争 2 战果 = 5 战果，若 2 人并列胜出，则每人获得 <code>⌈5 ÷ 2⌉ = 3 战果</code>。</li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>2. 前往「侦查」稳健拿分</h4>
                <p>
                  战力结算开始时，位于<strong>侦查</strong>的玩家直接获得 <strong>+2 战果</strong>，无需与他人比拼合计威力，适合手牌或魔力不足时稳步保分。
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
              例如：从版图最左侧「C 魔术工房」直接移动到最右侧「G 侦查」需一次性支付 <code>1 + 2 + 2 = 5</code> 魔力；越过中间地点不触发进入或部署奖励。
            </p>

            <div className="fd-rules-grid is-two">
              <article className={`fd-rules-card ${selectedLocId === 'magic_workshop' ? 'is-selected-loc' : ''}`}>
                <div className="fd-rules-card__head">
                  <h4>C · 魔术工房</h4>
                  <span className="fd-rules-pill">非战场 · 通常上限 4 人</span>
                </div>
                <ul>
                  <li>版图左侧起点。前哨阶段部署时，按可用工房位由高到低占据 <strong>+2 / +1 / +1 / +1</strong>，<strong>立即获得对应魔力</strong>。</li>
                  <li>不会发生战斗与交战，适合魔力紧张时蓄力攒蓝，再于行动阶段花 1 魔力右移切入深山町。</li>
                </ul>
              </article>

              <article className={`fd-rules-card is-gold ${selectedLocId === 'miyama_town' ? 'is-selected-loc' : ''}`}>
                <div className="fd-rules-card__head">
                  <h4>B2 · 深山町</h4>
                  <span className="fd-rules-pill is-battle">战场 · 人数无上限</span>
                </div>
                <ul>
                  <li>版图左中战场。事件牌在<strong>准备阶段即明置</strong>，情报透明，方便提前评估是否值得争夺。</li>
                  <li>前哨部署可依次占据 <strong>+3 / +1 地利位</strong>（结算时仍占据原位通常才计入合计威力，禁止计入地利时除外）。</li>
                  <li>存在对手时竞争战果 <strong>+2 战果</strong>；<strong>第 11 回合最高战果平局时由深山町胜者裁定捧杯</strong>。</li>
                </ul>
              </article>

              <article className={`fd-rules-card is-gold ${selectedLocId === 'shinto' ? 'is-selected-loc' : ''}`}>
                <div className="fd-rules-card__head">
                  <h4>B3 · 新都</h4>
                  <span className="fd-rules-pill is-battle">战场 · 人数无上限</span>
                </div>
                <ul>
                  <li>版图右中战场。事件牌准备阶段<strong>暗置</strong>，直到<strong>行动阶段开始时才翻开</strong>，收益上限更高。</li>
                  <li>前哨部署同样提供 <strong>+3 / +1 地利位</strong>，结算时仍占据原位通常才计入，另有效果时依其文字。</li>
                  <li>存在对手时竞争战果高达 <strong>+3 战果</strong>（全场最高）。</li>
                </ul>
              </article>

              <article className={`fd-rules-card ${selectedLocId === 'recon' ? 'is-selected-loc' : ''}`}>
                <div className="fd-rules-card__head">
                  <h4>G · 侦查</h4>
                  <span className="fd-rules-pill">非战场 · 上限 1 人</span>
                </div>
                <ul>
                  <li>版图最右侧。<strong>前哨阶段不能直接部署于侦查</strong>，通常在行动阶段通过移动进入（且空位仅有 1 席）。</li>
                  <li>战力结算开始时直接获得 <strong>+2 战果</strong>，不参与战场拼点。</li>
                </ul>
              </article>
            </div>

            <div className="fd-rules-tip">
              <strong>移动关键提醒：</strong>
              后续移动进入魔术工房或战场<strong>不会</strong>补领部署魔力或地利位；若你在战场与至少一名对手同处（即处于<strong>交战状态</strong>），
              则不能进行常规移动，但仍可通过令咒强制移动或卡牌「效果移动」脱身。
            </div>
          </div>
        )}

        {activeTab === 'command_spells' && (
          <div className="fd-rules-section">
            <h2 className="fd-rules-section__title">四、令咒说明</h2>
            <p className="fd-rules-lead">
              以令咒支付其他能力的代价时，不会同时触发基础效果。特殊令咒的来源、用途与时机以对应文字为准。每名玩家开局通常拥有 <strong>3 枚令咒</strong>。每枚令咒<strong>全局仅限使用 1 次</strong>（用完即消耗），
              不进入手牌或牌库。基础规则下<strong>没有每回合限用 1 枚的限制</strong>——只要时点合法，同一行动阶段可以连续使用多枚令咒。
            </p>

            <div className="fd-rules-tip" style={{ marginBottom: 14 }}>
              <strong>使用时点：</strong>
              通常仅限<strong>自己的行动阶段回合</strong>（常规移动前、移动与出牌之间、或出牌之后），
              <strong>不可插入</strong>同一批次的常规出牌或支付过程。（极少数御主/从者文字可将令咒改至其他阶段使用。）
            </div>

            <div className="fd-rules-grid is-three">
              <article className="fd-rules-card is-gold">
                <h4>✦ 1. 魔力补给</h4>
                <p className="fd-rules-big-stat">+4 魔力</p>
                <p>
                  立即恢复 <strong>4 点魔力</strong>（仍受自身魔力上限约束）。适合紧急凑齐高费攻击、跨区移动路费，或达到 8 魔力技能区攻击的通常门槛。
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
                  <strong>直到本回合结束效果处理完成后自动解除</strong>，下回合照常继续参与圣杯战争。免疫按来源与期限生效，来源失效后需重新判断。
                  <br />
                  <small style={{ color: '#fde68a' }}>
                    备注：「不受他人能力影响」可以不受其他玩家打出的败北效果影响，但若因事件牌等中立事物带有败北效果，则无法免疫。
                  </small>
                </li>
              </ul>
            </article>

            <div className="fd-rules-grid is-two">
              <article className="fd-rules-card">
                <h4>🃏 明置、暗置与技能区 8 魔力门槛</h4>
                <ul>
                  <li>常规出牌通常同批打出 <strong>2 张攻击牌</strong>，所有明置牌同时支付总魔力（不可中途用令咒补费）。</li>
                  <li><strong>位于战场时通常至少 1 张必须明置</strong>；位于魔术工房或侦查时可全暗置。若效果导致手牌均无法打出或均不能明置，先公开手牌，再尽可能暗置，详见「出牌与能力」。</li>
                  <li><strong>暗置牌</strong>仍算使用，通常不能暗置技能牌。暗置不付魔力、不计威力、不算激活攻击（但满足条件的 <code>被动：</code> 仍会触发）。</li>
                  <li>从<strong>技能区</strong>打出技能攻击，通常须在开始出牌前持有 <strong>≥ 8 点魔力</strong>（出牌门槛，随后照常支付该牌魔力消耗）。</li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>🎭 真名保密与公开情报</h4>
                <ul>
                  <li>每名玩家的<strong>从者真名与手牌</strong>默认隐藏，使用带【真名解放】的牌会展示从者概览与全部技能。私下查看仅对获准者可见，不会自动公开。</li>
                  <li>界面中所有未公开的对手从者均会严格保密，你可通过其御主、魔力消耗与已公开技能进行心理博弈。</li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>⚔ 交战状态与效果移动</h4>
                <ul>
                  <li>只要你所在的战场有至少 1 名对手，你即自动进入<strong>交战状态</strong>，无法进行常规移动。</li>
                  <li>写明「移动至… / 沿（逆）箭头移动 X 步」的卡牌效果及令咒强制移动属于<strong>效果移动</strong>，不付基础路费且无视交战，但仍受终点容量与明确的进入限制。</li>
                </ul>
              </article>

              <article className="fd-rules-card">
                <h4>⏳ 残留攻击与响应边界</h4>
                <ul>
                  <li>带<strong>「残留」</strong>标记的攻击牌在回合结束时不会关闭清理，会保留到下回合继续发挥作用。</li>
                  <li>本作<strong>没有任意插队的自由响应栈</strong>：只有在轮到自己的阶段回合，或满足被动 / 强制 / 明确响应时点时才可发动能力。</li>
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
                    达到八点魔力通常满足<strong>技能区攻击的门槛</strong>，还需另行核对整批费用；此时再挑合适的战场（深山町 / 新都）全力打战力、抢事件池与竞争战果（简称<strong>“跑分”</strong>）。
                  </li>
                </ul>
              </article>

              <article className="fd-rules-card is-gold">
                <h4>⚖ 行动后仍有变数：前后置位的核心博弈</h4>
                <ul>
                  <li>
                    <strong>行动结束后常规出牌已完成</strong>，战斗阶段的能力仍可能关闭攻击、改变威力，甚至逆转胜负。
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
              进入真实牌桌后，画面按功能分为 <strong>6 个主要区域</strong>。如果你发现「手牌点不了」或「回合卡住没反应」，
              通常是前面还有<strong>必按的推进键</strong>没有点（最常见的是行动阶段未先表态是否移动）。
            </p>

            <div className="fd-rules-deskmap" role="img" aria-label="真实游戏桌面六大区域键位分布图">
              <div className="fd-rules-deskmap__top">
                <span className="fd-rules-deskmap__num">1</span>
                <strong>顶部 7 席玩家条</strong>
                <span>回合数 R1–R11 · 当前行动者高亮 · 战果 / 魔力 / 公开状态（点击可查详情）</span>
              </div>
              <div className="fd-rules-deskmap__mid">
                <div className="fd-rules-deskmap__board">
                  <span className="fd-rules-deskmap__num">2</span>
                  <strong>中央 4 地点版图（C 魔术工房 / B2 深山町 / B3 新都 / G 侦查）</strong>
                  <span>部署、常规移动时直接点亮的目标地点；点击战场可看双方合计威力拆解</span>
                </div>
                <div className="fd-rules-deskmap__right">
                  <span className="fd-rules-deskmap__num">3</span>
                  <strong>右侧「操作 / 日志」栏</strong>
                  <span>
                    必按推进键（<code>不进行常规移动</code> / <code>结束阶段</code>）、可发动能力、响应与选目标弹窗；切日志可看结算明细
                  </span>
                </div>
              </div>
              <div className="fd-rules-deskmap__bot">
                <div className="fd-rules-deskmap__cell">
                  <span className="fd-rules-deskmap__num">4</span>
                  <strong>左下：御主核心栏</strong>
                  <span>魔力值、3 枚令咒按钮（行动阶段点击发动）、牌库 / 弃牌堆 / 御主专属牌堆</span>
                </div>
                <div className="fd-rules-deskmap__cell is-highlight">
                  <span className="fd-rules-deskmap__num">5</span>
                  <strong>中下：暂存行动区</strong>
                  <span>先选牌放入 A / B 槽（可切明暗置），再点「确认打出」或「完成常规出牌」</span>
                </div>
                <div className="fd-rules-deskmap__cell">
                  <span className="fd-rules-deskmap__num">6</span>
                  <strong>右下：手牌与技能区</strong>
                  <span>切换「全部 / 从者 / 御主」，点手牌或技能攻击加入暂存区，或触发可用技能</span>
                </div>
              </div>
            </div>

            <h3 className="fd-rules-subtitle">新手必看：4 个最容易卡住的操作顺序</h3>
            <div className="fd-rules-grid is-two">
              <article className="fd-rules-card is-gold">
                <h4>1. 前哨阶段：在中央版图点选部署地点</h4>
                <p>
                  轮到你前哨部署时，可以先使用满足条件的前哨能力，也可在<strong>中央版图（区域 2）</strong>直接点击「魔术工房 / 深山町 / 新都」之一完成部署。
                </p>
              </article>

              <article className="fd-rules-card is-gold">
                <h4>2. 常规出牌之前：先点「移动」或「不进行常规移动」</h4>
                <p>
                  进入自己的行动阶段时，<strong>必须先表态是否常规移动才能开始打牌</strong>：要么在<strong>中央版图（区域 2）</strong>点向右的高亮地点，要么在<strong>右侧操作栏（区域 3）</strong>点击「不进行常规移动 / 跳过移动」。
                </p>
              </article>

              <article className="fd-rules-card is-gold">
                <h4>3. 行动阶段第二步：进暂存区后必须点「确认打出」</h4>
                <p>
                  点击手牌或技能攻击只是把牌放进<strong>中下暂存区（区域 5）</strong>，此时尚未扣魔生效——选满后必须点<strong>「确认打出」</strong>才会真正打出；无牌可出时需点<strong>「完成常规出牌」</strong>。
                </p>
              </article>

              <article className="fd-rules-card">
                <h4>4. 等待他人操作 & 响应 / 选目标弹窗</h4>
                <p>
                  若右侧顶部提示「等待 XXX 操作」，说明当前是其他玩家回合；若弹出<strong>选择目标或响应窗口</strong>，需先在右侧操作栏（区域 3）完成选择或在允许时点放弃，流程才会继续推进。
                </p>
              </article>
            </div>
          </div>
        )}

        {activeTab==='vp' && <Standings/>}
        {activeTab==='controls' && onStartGame && <button type="button" className="fd-peri-btn" onClick={onStartGame}>⚔ 看懂了，立即开始游戏</button>}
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
              <button type="button" className="fd-peri-btn is-sm is-primary" onClick={onStartGame ?? onBack}>
                {onStartGame ? '⚔ 看懂了，立即开始游戏' : '返回主菜单'}
              </button>
            )}
          </div>
        </footer>
      </section>
      </div>
    </main>
  );
}
