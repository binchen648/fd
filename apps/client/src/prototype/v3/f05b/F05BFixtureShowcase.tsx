import { FdImage } from '../../../components/FdImage';
import { useState } from 'react';
import { withBaseAssetUrl } from '../../../state/fd-asset-registry';
import type {
  ClientAvailableAction,
  InspectableCard,
} from '../../../state/playtest-fixture-loader';
import {
  isCardTokenTargetWindow,
  partitionResidualCards,
  resolveAuthoritativeCardManaCost,
  resolveAuthoritativeCardPower,
  type F05BInteractionWindowExt,
  type ProjectedPlayerToken,
} from './f05b-types';
import {
  V3CardTokenCornerBadge,
  V3SeatPublicTokenStrip,
  V3SelfStatusTokenBar,
} from './V3TokenSystem';
import {
  V3GlobalResidualStrip,
  V3ResidualFourTuplePanel,
  V3Zone1OpponentResiduals,
  V3Zone2SelfResidualTray,
  V3Zone3LocationResiduals,
} from './V3ResidualZones';
import '../v3-tokens.css';
import '../v3-table.css';
import './v3-f05b.css';

/**
 * [PROTOTYPE_FIXTURE] Standalone visual & layout verification harness for F05-B.
 * Clearly tagged as prototype fixture — NEVER used as production Runtime data.
 * Accessible at `?prototype=f05b-fixture`.
 */
export function F05BFixtureShowcase() {
  const [inspected, setInspected] = useState<InspectableCard | null>(null);
  const [tokenMode, setTokenMode] = useState<'populated' | 'empty' | 'undefined'>('populated');
  const [reactionStacks, setReactionStacks] = useState(2);
  const [targetingActive, setTargetingActive] = useState(true);
  const [targetFeedback, setTargetFeedback] = useState<string | null>(null);

  const selfTokens: ProjectedPlayerToken[] | undefined =
    tokenMode === 'undefined'
      ? undefined
      : tokenMode === 'empty'
        ? []
        : [
            {
              id: 'xiangyu.reaction',
              labelZh: '反应',
              stacks: reactionStacks,
              tone: 'buff',
              visibility: 'public',
              cleanup: 'manual',
              summaryZh: '[PROTOTYPE_FIXTURE] 项羽专属计数标记',
              iconKey: 'reaction',
            },
            {
              id: 'ruler.seal',
              labelZh: '裁决印',
              stacks: 2,
              tone: 'neutral',
              visibility: 'public',
              cleanup: 'permanent',
              summaryZh: '[PROTOTYPE_FIXTURE] 裁决者公开印记',
              iconKey: 'ruler',
            },
            {
              id: 'self.secret',
              labelZh: '秘仪预备',
              stacks: 1,
              tone: 'buff',
              visibility: 'owner_only',
              cleanup: 'expire_at_round_end',
              expiresAtRound: 3,
              summaryZh: '[PROTOTYPE_FIXTURE] 仅本家可见私有状态',
              iconKey: 'mana',
            },
            {
              id: 'debuff.curse',
              labelZh: '魔力灼伤',
              stacks: 1,
              tone: 'debuff',
              visibility: 'public',
              cleanup: 'expire_at_round_end',
              expiresAtRound: 2,
              summaryZh: '[PROTOTYPE_FIXTURE] 回合末清除的负面状态',
              iconKey: 'curse',
            },
            {
              id: 'buff.star',
              labelZh: '星之加护',
              stacks: 3,
              tone: 'buff',
              visibility: 'public',
              cleanup: 'while_source_active',
              summaryZh: '[PROTOTYPE_FIXTURE] 溢出折叠测试第 5 枚标记',
              iconKey: 'star',
            },
          ];

  const oppTokens: ProjectedPlayerToken[] = [
    { id: 'o-1', labelZh: '护盾', stacks: 1, tone: 'buff', visibility: 'public', cleanup: 'expire_at_round_end', iconKey: 'shield' },
    { id: 'o-priv', labelZh: '私有暗谋', stacks: 1, tone: 'debuff', visibility: 'owner_only', cleanup: 'manual' },
    { id: 'o-2', labelZh: '灼烧', stacks: 2, tone: 'debuff', visibility: 'public', cleanup: 'expire_at_round_end', iconKey: 'flame' },
    { id: 'o-3', labelZh: '裁决印', stacks: 1, tone: 'neutral', visibility: 'public', cleanup: 'permanent', iconKey: 'ruler' },
  ];

  const fixtureCards: InspectableCard[] = [
    {
      instanceId: 'fx-res-self-1',
      definitionId: 'fixture.res.self.1',
      name: '真圆誓约之星',
      cardType: '从者技能',
      ownerLabel: '你',
      visibility: '公开',
      imageUrl: withBaseAssetUrl('/assets/fd/skills/riding.png'),
      rulesSummaryZh: '[PROTOTYPE_FIXTURE] 本家绑定残留牌（Zone 2），含合法主动动作。',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        bindingTarget: { kind: 'player', playerId: 'p1' },
        currentLocationId: 'loc.shinto',
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: true,
      },
    },
    {
      instanceId: 'fx-res-opp-1',
      definitionId: 'fixture.res.opp.1',
      name: '夺取的咒印',
      cardType: '从者技能',
      ownerLabel: 'P2',
      visibility: '公开',
      rulesSummaryZh: '[PROTOTYPE_FIXTURE] 控制权转移至本家，但绑定对象仍为 P2 -> 保留在 Zone 1。',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p2',
        controllerPlayerId: 'p1',
        bindingTarget: { kind: 'player', playerId: 'p2' },
        currentLocationId: 'loc.miyama',
        cleanupPolicy: 'manual',
        hasActivePhaseAbility: false,
      },
    },
    {
      instanceId: 'fx-res-opp-2',
      definitionId: 'fixture.res.opp.2',
      name: '黑泥侵蚀',
      cardType: '御主技能',
      ownerLabel: 'P2',
      visibility: '公开',
      rulesSummaryZh: '[PROTOTYPE_FIXTURE] P2 第二张残留牌。',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p2',
        controllerPlayerId: 'p2',
        bindingTarget: { kind: 'player', playerId: 'p2' },
        cleanupPolicy: 'expire_after_duration',
        hasActivePhaseAbility: false,
      },
    },
    {
      instanceId: 'fx-res-opp-3',
      definitionId: 'fixture.res.opp.3',
      name: '溢出测试残留',
      cardType: '从者技能',
      ownerLabel: 'P2',
      visibility: '公开',
      rulesSummaryZh: '[PROTOTYPE_FIXTURE] P2 第三张残留牌，折叠至 +1 浮层。',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p2',
        controllerPlayerId: 'p2',
        bindingTarget: { kind: 'player', playerId: 'p2' },
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: false,
      },
    },
    {
      instanceId: 'fx-res-loc-1',
      definitionId: 'fixture.res.loc.1',
      name: '冥界佑护',
      cardType: '从者技能',
      ownerLabel: 'P3',
      visibility: '公开',
      rulesSummaryZh: '[PROTOTYPE_FIXTURE] 地点绑定残留（Zone 3），无事件牌照常显示。',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p3',
        controllerPlayerId: 'p3',
        bindingTarget: { kind: 'location', locationId: 'loc.miyama' },
        currentLocationId: 'loc.miyama',
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: false,
      },
    },
    {
      instanceId: 'fx-res-global-1',
      definitionId: 'fixture.res.global.1',
      name: '大圣杯律令',
      cardType: '事件残留',
      ownerLabel: 'P4',
      visibility: '公开',
      rulesSummaryZh: '[PROTOTYPE_FIXTURE] 全局残留牌（Global Strip）。',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p4',
        controllerPlayerId: 'p4',
        bindingTarget: { kind: 'global' },
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: false,
      },
    },
  ];

  const handCards: InspectableCard[] = [
    {
      instanceId: 'fx-hand-1',
      definitionId: 'fixture.hand.1',
      name: '强打',
      cardType: '基础攻击',
      ownerLabel: '你',
      visibility: '仅本人',
      imageUrl: withBaseAssetUrl('/assets/fd/cards/strength-2.png'),
      cost: 3,
      currentManaCost: 2,
      power: 5,
      currentPower: 7,
      rulesSummaryZh: '[PROTOTYPE_FIXTURE] 权威费用/威力已由 Runtime 下发。',
      tokens: [
        {
          id: 'card.mana-discount',
          labelZh: '刻印',
          stacks: reactionStacks,
          tone: 'buff',
          visibility: 'owner_only',
          cleanup: 'while_source_active',
          summaryZh: '[PROTOTYPE_FIXTURE] 卡牌附着标记（不用于前端算术）',
        },
      ],
    },
    {
      instanceId: 'fx-hand-2',
      definitionId: 'fixture.hand.2',
      name: '骑乘',
      cardType: '从者技能',
      ownerLabel: '你',
      visibility: '仅本人',
      imageUrl: withBaseAssetUrl('/assets/fd/skills/riding.png'),
      cost: 2,
      power: 4,
      rulesSummaryZh: '[PROTOTYPE_FIXTURE] 非候选目标卡牌。',
    },
  ];

  const targetWindow: F05BInteractionWindowExt | undefined = targetingActive
    ? {
        id: 'fx-win-token-target',
        kind: 'target',
        title: '[PROTOTYPE_FIXTURE] 为合法手牌附着标记',
        controllerId: 'p1',
        targetPurpose: 'card_token_attachment',
        candidates: [{ id: 'fx-hand-1', label: '强打', kind: 'card', zone: 'hand' }],
        actions: [],
      }
    : undefined;

  const isTokenTarget = isCardTokenTargetWindow(targetWindow);
  const candidateIds = new Set((targetWindow?.candidates ?? []).map((c) => c.id));
  const partitioned = partitionResidualCards(fixtureCards, 'p1');
  const legalActions: ClientAvailableAction[] = [
    {
      actionId: 'fx-act-res-1',
      kind: 'respond',
      ownerPlayerId: 'p1',
      label: '发动星辰誓约',
      sourceCardInstanceId: 'fx-res-self-1',
      abilityId: 'ab.star_oath',
      abilityLabel: '星辰誓约',
    },
  ];

  const playerLabelById = new Map([
    ['p1', 'P1 爱丽丝菲尔（你）'],
    ['p2', 'P2 久宇舞弥'],
    ['p3', 'P3 肯尼斯'],
    ['p4', 'P4 奥尔加玛丽'],
  ]);
  const locationLabelById = new Map([
    ['loc.miyama', '深山町'],
    ['loc.shinto', '新都'],
    ['loc.grail', '月之圣杯'],
  ]);

  return (
    <div
      className="v3-live-root"
      data-prototype-version="f05b-fixture"
      style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, minHeight: '100vh', boxSizing: 'border-box' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ color: '#e5c784', fontSize: 13 }}>
          [PROTOTYPE_FIXTURE] FD Phase F05-B — U-02 / U-03 布局与交互验收样板（非生产 Runtime 数据）
        </strong>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="v3-f05b-residual-act-btn" onClick={() => setReactionStacks((s) => s + 1)}>
            反应层数 +1（当前 {reactionStacks}）
          </button>
          <button type="button" className="v3-f05b-residual-act-btn" onClick={() => setTokenMode((m) => (m === 'populated' ? 'empty' : m === 'empty' ? 'undefined' : 'populated'))}>
            切换 U-02 状态：{tokenMode}
          </button>
          <button type="button" className="v3-f05b-residual-act-btn" onClick={() => setTargetingActive((v) => !v)}>
            卡牌标记选目标：{targetingActive ? '开启' : '关闭'}
          </button>
        </div>
      </div>

      {/* Top 7-seat bar budget test */}
      <header className="v3-top-ritual-bar" aria-label="顶部席位栏样板">
        <div className="v3-opp-strip" role="list" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, width: '100%' }}>
          {(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'] as const).map((pid, idx) => (
            <div key={pid} role="listitem" className={`v3-opp-capsule ${pid === 'p1' ? 'is-self-seat' : ''}`}>
              <div className="v3-opp-capsule__main">
                <div className="v3-opp-capsule__head">
                  <span className="v3-opp-capsule__name">P{idx + 1} 御主</span>
                </div>
                <div className="v3-f05b-seat-extras">
                  <V3SeatPublicTokenStrip
                    rawTokens={pid === 'p2' ? oppTokens : pid === 'p1' ? selfTokens : []}
                    playerLabel={`P${idx + 1}`}
                    maxVisible={2}
                  />
                  <V3Zone1OpponentResiduals
                    cards={partitioned.zone1ByPlayerId.get(pid) ?? []}
                    playerLabel={`P${idx + 1}`}
                    onInspect={(rc) => setInspected(rc)}
                    maxVisible={2}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </header>

      {/* Global + Zone 3 Locations */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <V3GlobalResidualStrip
          cards={partitioned.globalResiduals}
          availableActions={legalActions}
          onInspect={(rc) => setInspected(rc)}
        />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
          {(['loc.miyama', 'loc.shinto', 'loc.grail'] as const).map((locId) => (
            <div key={locId} style={{ padding: 10, borderRadius: 8, border: '1px solid rgba(201,164,92,0.3)', background: 'rgba(18,16,22,0.88)' }}>
              <div style={{ color: '#e5c784', fontWeight: 700, fontSize: 13 }}>{locationLabelById.get(locId)}</div>
              <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 4 }}>事件牌：无（验证 Zone 3 独立存在）</div>
              <V3Zone3LocationResiduals
                locationId={locId}
                locationName={locationLabelById.get(locId) ?? locId}
                cards={partitioned.zone3ByLocationId.get(locId) ?? []}
                availableActions={legalActions}
                onInspect={(rc) => setInspected(rc)}
                maxVisible={2}
              />
            </div>
          ))}
        </div>
        {targetFeedback && (
          <div style={{ fontSize: 12, color: '#67d5c6' }} data-testid="f05b-target-feedback">
            {targetFeedback}
          </div>
        )}
      </main>

      {/* Bottom Workbench: U-02 bar + Zone 2 separate physical slot + Hand with card-attached tokens */}
      <footer style={{ display: 'flex', gap: 12, alignItems: 'stretch', padding: 10, borderRadius: 10, border: '1px solid rgba(201,164,92,0.32)', background: 'rgba(14,13,18,0.95)' }}>
        <div style={{ flex: '0 0 340px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 12, color: '#f3e8cf', fontWeight: 700 }}>P1 爱丽丝菲尔 · 底部工作台</div>
          <V3SelfStatusTokenBar rawTokens={selfTokens} maxVisible={4} />
        </div>

        <V3Zone2SelfResidualTray
          cards={partitioned.zone2Self}
          availableActions={legalActions}
          onInspect={(rc) => setInspected(rc)}
          onExecuteAction={(act) => setTargetFeedback(`派发权威动作：${act.abilityId}`)}
        />

        <div style={{ flex: 1, display: 'flex', gap: 10, alignItems: 'center' }}>
          {handCards.map((card) => {
            const isCand = candidateIds.has(card.instanceId);
            return (
              <button
                key={card.instanceId}
                type="button"
                className={[
                  'v3-hand-card',
                  isTokenTarget && isCand ? 'v3-card-token-target-candidate' : '',
                  isTokenTarget && !isCand ? 'v3-card-token-target-dimmed' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{ width: 112, height: 152, position: 'relative' }}
                onClick={() => {
                  if (isTokenTarget && isCand) {
                    setTargetFeedback(`已派发 choose_target -> ${card.instanceId}`);
                  } else if (isTokenTarget && !isCand) {
                    setTargetFeedback(`非法目标 ${card.instanceId} 不可选择`);
                  } else {
                    setInspected(card);
                  }
                }}
              >
                {card.imageUrl && <FdImage src={card.imageUrl} alt={card.name} className="v3-hand-card__art" />}
                <div className="v3-hand-card__scrim" />
                <div className="v3-hand-card__top">
                  <span className="v3-card-pip is-cost">费 {resolveAuthoritativeCardManaCost(card)}</span>
                  <span className="v3-card-pip is-power">威 {resolveAuthoritativeCardPower(card)}</span>
                </div>
                <V3CardTokenCornerBadge card={card} isOwnerOrSelf={true} />
                <div className="v3-hand-card__bottom">
                  <span className="v3-hand-card__name">{card.name}</span>
                </div>
              </button>
            );
          })}
        </div>
      </footer>

      {inspected && (
        <div className="v3-inspector-backdrop" role="dialog" aria-modal="true" onClick={() => setInspected(null)}>
          <div className="v3-inspector-card" style={{ gridTemplateColumns: '1fr', maxWidth: 480, padding: 20 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="v3-inspector-card__close" onClick={() => setInspected(null)}>✕</button>
            <div className="v3-inspector-card__details">
              <h3 className="v3-inspector-card__title">{inspected.name}</h3>
              <p className="v3-inspector-card__rules">{inspected.rulesSummaryZh}</p>
              {inspected.residual?.isResidual && (
                <V3ResidualFourTuplePanel
                  residual={inspected.residual}
                  playerLabelById={playerLabelById}
                  locationLabelById={locationLabelById}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
