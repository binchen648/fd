import { useMemo, useState } from 'react';
import { FdImage } from '../../../components/FdImage';
import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import { V3ResidualFourTuplePanel } from '../f05b/V3ResidualZones';
import '../v3-tokens.css';
import '../v3-table.css';
import '../f05b/v3-f05b.css';
import './v3-f05d.css';
import { V3MasterCoreColumn } from './V3MasterCoreColumn';
import { V3StagingActionColumn } from './V3StagingActionColumn';
import { V3PlayerStatusRail } from './V3PlayerStatusRail';
import { V3Zone2CollapsiblePanel } from './V3Zone2CollapsiblePanel';
import { V3UnifiedSkillGrid } from './V3UnifiedSkillGrid';
import { V3DynamicHandFan } from './V3DynamicHandFan';
import { V3MicroVfxOverlay } from '../vfx/V3MicroVfxOverlay';
import { vfxDispatcher } from '../vfx/VfxDispatcher';

export type F05DScenarioKey = 'A' | 'B' | 'C' | 'D' | 'E';

function makeHandCard(idx: number, attr: '力量' | '敏捷' | '魔术', power: number): InspectableCard {
  const fam = attr === '力量' ? 'strength' : attr === '敏捷' ? 'agility' : 'magecraft';
  return {
    instanceId: `f05d-hand-${idx}`,
    definitionId: `basic.${fam}.${power}`,
    name: `${attr}攻击${power}`,
    cardType: '基础攻击牌',
    ownerLabel: '你',
    visibility: '仅本人',
    rulesSummaryZh: `测试夹具基础攻击牌 · ${attr}威力 ${power}`,
    cost: power >= 5 ? 1 : 0,
    power,
    keywords: [attr],
    imageUrl: `/assets/fd/real/basic-attacks/basic-${fam}-${Math.min(5, Math.max(2, power))}.png`,
  };
}

function makeSkillCard(
  id: string,
  name: string,
  opts: {
    group: 'servant' | 'master';
    cost?: number;
    power?: number;
    np?: boolean;
    sealed?: boolean;
    additional?: boolean;
    abilityOnly?: boolean;
  },
): InspectableCard {
  return {
    instanceId: id,
    definitionId: `fixture.${id}`,
    name,
    cardType: opts.group === 'master' ? '御主技能' : '从者技能',
    ownerLabel: '你',
    visibility: '仅本人',
    rulesSummaryZh: `测试夹具技能：${name}`,
    ...(opts.cost !== undefined ? { cost: opts.cost } : {}),
    ...(opts.power !== undefined ? { power: opts.power } : {}),
    ...(opts.np ? { keywords: ['宝具'] } : {}),
    ...(opts.sealed ? { playLifecycle: 'exhausted_for_match' as const } : {}),
    ...(opts.additional ? { requiredAdditionalPlay: true } : {}),
    ...(opts.abilityOnly ? { playKind: 'ability_only' as const } : {}),
  };
}

function makeResidualCard(id: string, name: string, transferred = false): InspectableCard {
  return {
    instanceId: id,
    definitionId: `fixture.${id}`,
    name,
    cardType: '从者技能',
    ownerLabel: transferred ? '卫宫切嗣' : '你',
    visibility: '公开',
    rulesSummaryZh: `测试夹具本家留场牌：${name}`,
    cost: 2,
    power: 0,
    residual: {
      isResidual: true,
      ownerPlayerId: transferred ? 'p2' : 'p1',
      controllerPlayerId: 'p1',
      bindingTarget: { kind: 'player', playerId: 'p1' },
      currentLocationId: 'shinto',
      cleanupPolicy: 'remain_active',
      hasActivePhaseAbility: true,
    },
  };
}

/**
 * TEST-FIXTURE-ONLY Showcase (`?prototype=f05d-showcase`) for deterministic 5-scenario × 3-resolution
 * verification of FD F05-D Four-Column Bottom Workbench. Never mounted in production default entry.
 */
export function F05DFixtureShowcase() {
  const initialParam =
    typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('scenario')?.toUpperCase() as F05DScenarioKey | undefined)
      : undefined;
  const [scenario, setScenario] = useState<F05DScenarioKey>(
    initialParam && ['A', 'B', 'C', 'D', 'E'].includes(initialParam) ? initialParam : 'A',
  );
  const [inspectedCard, setInspectedCard] = useState<InspectableCard | null>(null);
  const [stagedIds, setStagedIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<string>('测试夹具模式（非正式 Runtime）');

  const data = useMemo(() => {
    const baseHand = [
      makeHandCard(1, '力量', 2),
      makeHandCard(2, '敏捷', 3),
      makeHandCard(3, '魔术', 4),
      makeHandCard(4, '力量', 5),
    ];
    const crowdedHand = [
      ...baseHand,
      makeHandCard(5, '敏捷', 2),
      makeHandCard(6, '魔术', 3),
      makeHandCard(7, '力量', 4),
      makeHandCard(8, '敏捷', 5),
      makeHandCard(9, '魔术', 2),
      makeHandCard(10, '力量', 3),
    ];

    const baseSkills = [
      makeSkillCard('sk-1', '黄金鹿与暴风夜', { group: 'servant', cost: 4, power: 7, np: true }),
      makeSkillCard('sk-2', '星之开拓者', { group: 'servant', cost: 2, power: 4 }),
      makeSkillCard('sk-3', '暴风航海者', { group: 'servant', abilityOnly: true }),
    ];
    const richSkills: InspectableCard[] = [
      ...baseSkills,
      makeSkillCard('sk-4', '誓约胜利之剑', { group: 'servant', cost: 6, power: 9, np: true, sealed: true }),
      makeSkillCard('sk-5', '援护射击', { group: 'master', cost: 2, power: 0, additional: true }),
      {
        ...makeSkillCard('sk-6', '固有时制御', { group: 'master', abilityOnly: true }),
        masterSkillKind: 'native',
        effectTiming: '行动阶段',
        rulesSummaryZh: '行动阶段（卡面固有能力）：本回合你的下一次移动消耗魔力 -1。',
      },
      {
        ...makeSkillCard('sk-6b', '魔术师杀手', { group: 'master', abilityOnly: true }),
        masterSkillKind: 'native',
        effectTiming: '被动',
        rulesSummaryZh: '被动（卡面固有能力）：你的魔术属性攻击对抗敌方技能时获得额外穿透。',
      },
      makeSkillCard('sk-7', '固有结界·王之军势', { group: 'servant', cost: 5, power: 8, np: true }),
    ];

    const richTokens = [
      { id: 'round.power', labelZh: '合计威力+', stacks: 5, tone: 'buff', visibility: 'public', cleanup: 'expire_at_round_end', expiresAtRound: 3, summaryZh: '本回合合计威力 +5', iconKey: 'power' },
      { id: 'xiangyu.reaction', labelZh: '反应', stacks: 3, tone: 'buff', visibility: 'public', cleanup: 'permanent', summaryZh: '每层提供额外反应触发', iconKey: 'reaction' },
      { id: 'temple.cost', labelZh: '神殿加费', stacks: 2, tone: 'debuff', visibility: 'public', cleanup: 'expire_at_round_end', expiresAtRound: 3, summaryZh: '受光辉大复合神殿影响，技能耗魔 +2', iconKey: 'curse' },
      { id: 'poisoned', labelZh: '中毒', stacks: 1, tone: 'debuff', visibility: 'public', cleanup: 'expire_at_round_end', expiresAtRound: 4, summaryZh: '战斗结算威力 -2', iconKey: 'flame' },
      { id: 'ruler.seal', labelZh: '裁决者令咒', stacks: 2, tone: 'neutral', visibility: 'public', cleanup: 'permanent', summaryZh: '剩余裁决者令咒数量', iconKey: 'ruler' },
      { id: 'muramasa.forge', labelZh: '试斩蓄力', stacks: 4, tone: 'buff', visibility: 'public', cleanup: 'permanent', summaryZh: '试斩蓄力层数', iconKey: 'shield' },
      { id: 'extra.curse', labelZh: '魔力封锁', stacks: 1, tone: 'debuff', visibility: 'public', cleanup: 'expire_at_round_end', expiresAtRound: 3, summaryZh: '本回合魔力回复上限降低', iconKey: 'seal' },
      { id: 'extra.star', labelZh: '星辰祝福', stacks: 2, tone: 'neutral', visibility: 'public', cleanup: 'permanent', summaryZh: '中性计数标记示例', iconKey: 'star' },
    ];

    const richResiduals = [
      makeResidualCard('res-1', '冥界佑护', false),
      makeResidualCard('res-2', '光辉大复合神殿', false),
      makeResidualCard('res-3', '暗夜密约', true),
      makeResidualCard('res-4', '魔力炉心', false),
    ];

    const hand = scenario === 'E' ? crowdedHand : baseHand;
    const tokens = scenario === 'B' ? richTokens : [];
    const residuals = scenario === 'C' ? richResiduals : [];
    const allSkills = scenario === 'D' ? richSkills : baseSkills;
    const servantSkills = allSkills.filter((c) => c.cardType === '从者技能');
    const masterSkills = allSkills.filter((c) => c.cardType === '御主技能' && !c.requiredAdditionalPlay);
    const masterAttackCards = allSkills.filter((c) => c.cardType === '御主技能' && Boolean(c.requiredAdditionalPlay));

    const cardsById = new Map<string, InspectableCard>();
    for (const c of [...hand, ...allSkills, ...residuals]) cardsById.set(c.instanceId, c);

    const actions: ClientAvailableAction[] = [
      ...hand.map((c) => ({
        actionId: `stage:${c.instanceId}`,
        ownerPlayerId: 'p1',
        label: `加入攻击区 ${c.name}`,
        kind: 'play_card' as const,
        sourceCardInstanceId: c.instanceId,
        backendCommand: { type: 'stage_attack_card' as const, cardInstanceId: c.instanceId, faceDown: false },
      })),
      ...allSkills
        .filter((c) => c.playLifecycle !== 'exhausted_for_match' && c.effectTiming !== '被动')
        .map((c) => ({
          actionId: `act:${c.instanceId}`,
          ownerPlayerId: 'p1',
          label: c.playKind === 'ability_only' ? '发动' : '加入攻击区',
          kind: 'play_card' as const,
          sourceCardInstanceId: c.instanceId,
          ...(c.playKind === 'ability_only' ? { abilityId: `${c.instanceId}.ab` } : {}),
          backendCommand:
            c.playKind === 'ability_only'
              ? { type: 'activate_ability' as const, cardInstanceId: c.instanceId, abilityId: `${c.instanceId}.ab` }
              : { type: 'stage_attack_card' as const, cardInstanceId: c.instanceId, faceDown: false },
        })),
      ...residuals.slice(0, 1).map((r) => ({
        actionId: `res-act:${r.instanceId}`,
        ownerPlayerId: 'p1',
        label: '发动留场能力',
        abilityId: `${r.instanceId}.phase`,
        abilityLabel: '发动留场',
        kind: 'play_card' as const,
        sourceCardInstanceId: r.instanceId,
        backendCommand: { type: 'activate_ability' as const, cardInstanceId: r.instanceId, abilityId: `${r.instanceId}.phase` },
      })),
    ];

    return { hand, tokens, residuals, servantSkills, masterSkills, masterAttackCards, cardsById, actions };
  }, [scenario]);

  const stagedCards = stagedIds
    .map((id) => data.cardsById.get(id))
    .filter((c): c is InspectableCard => Boolean(c));

  return (
    <div
      className="v3-table-shell"
      data-f05d-showcase={scenario}
      style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#070911', color: '#f1e6cf' }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 14px',
          borderBottom: '1px solid rgba(201,164,92,0.35)',
          background: '#0d101c',
          gap: 10,
        }}
      >
        <strong style={{ fontSize: 13, color: '#f4d892' }}>
          FD F05-D 四栏底栏验收夹具（TEST FIXTURE ONLY）
        </strong>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['A', 'B', 'C', 'D', 'E'] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={`v3-proto-switcher__btn ${scenario === key ? 'is-active' : ''}`}
              onClick={() => {
                setScenario(key);
                setStagedIds([]);
                setNotice(`切换至场景 ${key}`);
              }}
            >
              场景 {key}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="v3-f05d-pile-btn"
            style={{ flex: '0 0 auto', padding: '0 8px' }}
            onClick={() => {
              const src = document.querySelector('[data-f05d-skill-card]')?.getBoundingClientRect();
              const dst = document.querySelector('[data-f05d-showcase-stage]')?.getBoundingClientRect();
              if (src) {
                vfxDispatcher.dispatch({
                  kind: 'skill_activate',
                  eventId: `showcase-phase:${Date.now()}`,
                  targetRect: { left: src.left, top: src.top, width: src.width, height: src.height },
                  destinationRect: dst
                    ? { left: dst.left + dst.width / 2 - 20, top: dst.top + dst.height / 2 - 20, width: 40, height: 40 }
                    : undefined,
                  tone: 'cyan_gold',
                });
                setNotice('演示：阶段能力发动（青金描边 + 白芯星芒 + 符文环 + 光弧）');
              }
            }}
          >
            演示阶段能力
          </button>
          <button
            type="button"
            className="v3-f05d-pile-btn"
            style={{ flex: '0 0 auto', padding: '0 8px' }}
            onClick={() => {
              const src =
                document.querySelector('[data-vfx-anchor="command-spell:2"]')?.getBoundingClientRect() ??
                document.querySelector('[data-vfx-anchor="command-seals"]')?.getBoundingClientRect();
              const dst = document.querySelector('[data-f05d-showcase-stage]')?.getBoundingClientRect();
              if (src) {
                vfxDispatcher.dispatch({
                  kind: 'command_spell',
                  eventId: `showcase-cs:${Date.now()}`,
                  playerId: 'p1',
                  playerName: '卫宫切嗣',
                  sealIndex: 2,
                  effectLabel: '令咒发动',
                  sourceRect: { left: src.left, top: src.top, width: src.width, height: src.height },
                  destinationRect: dst
                    ? { left: dst.left + dst.width / 2 - 20, top: dst.top + dst.height / 2 - 20, width: 40, height: 40 }
                    : undefined,
                });
                setNotice('演示：令咒发动（绯红星芒 + 冲击纹 + 灼烧 + 红弧）');
              }
            }}
          >
            演示令咒发动
          </button>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>{notice}</span>
        </div>
      </header>

      <main
        data-f05d-showcase-stage="true"
        style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: 13 }}
      >
        战场视口占位区域（当前验收场景：{scenario}）
      </main>

      <footer className="v3-bottom-dock" aria-label="底部真实对局双牌工作台">
        <div className="v3-f05d-bottom-shell" data-f05d-layout="four-column">
          <V3MasterCoreColumn
            masterName="卫宫切嗣"
            mana={8}
            commandSpells={3}
            vp={4}
            discardCardIds={[]}
            cardsById={data.cardsById}
            deckRemaining={9}
            deckSize={12}
            onOpenMasterModal={() => setNotice('打开御主与令咒详情')}
            onOpenDeckModal={() => setNotice('打开牌库检视')}
            onInspectCard={setInspectedCard}
          />

          <V3StagingActionColumn
            stagedCards={stagedCards}
            stagedEntries={stagedCards.map((c) => ({
              cardInstanceId: c.instanceId,
              faceDown: false,
              slotKind: c.requiredAdditionalPlay ? 'additional' : 'ordinary',
            }))}
            ordinaryCount={stagedCards.filter((c) => !c.requiredAdditionalPlay).length}
            additionalCount={stagedCards.filter((c) => c.requiredAdditionalPlay).length}
            dropTargetState={null}
            onSlotDropClick={() => {}}
            onInspectCard={setInspectedCard}
            isSpectator={false}
            decisionTitle="行动阶段"
            hasPendingDecisionOrResponse={false}
            cancelStagedAction={
              stagedIds.length > 0
                ? { actionId: 'cancel', ownerPlayerId: 'p1', label: '撤回暂存', kind: 'pass' }
                : undefined
            }
            confirmStagedAction={
              stagedIds.length > 0
                ? { actionId: 'confirm', ownerPlayerId: 'p1', label: '确认出牌', kind: 'play_card' }
                : undefined
            }
            endTurnDisabled={false}
            endDecisionLabel="结束行动"
            onDispatch={(act) => {
              if (act.actionId === 'cancel') {
                setStagedIds([]);
                setNotice('已撤回暂存');
              } else if (act.actionId === 'confirm') {
                setStagedIds([]);
                setNotice('已确认出牌');
              }
            }}
            onEndTurn={() => setNotice('已点击结束行动')}
          />

          <div className="v3-f05d-col v3-f05d-central-col" data-f05d-col="central">
            <V3PlayerStatusRail rawTokens={data.tokens} ownerPlayerId="p1" maxVisible={6} />
            <div className="v3-f05d-central-lower">
              <V3DynamicHandFan cardCount={data.hand.length}>
                {(metrics) =>
                  data.hand.map((card, index) => {
                    const isStaged = stagedIds.includes(card.instanceId);
                    return (
                      <div
                        key={card.instanceId}
                        className="v3-hand-card-wrap"
                        style={{
                          width: `${metrics.cardWidth}px`,
                          marginLeft: index === 0 ? '0px' : `${-metrics.overlapPx}px`,
                          zIndex: 5 + index,
                        }}
                      >
                        <button
                          type="button"
                          data-card-id={card.instanceId}
                          className={`v3-hand-card fd-vfx-card-hover ${isStaged ? 'fd-vfx-card-selected' : ''}`}
                          aria-label={`真实手牌 ${card.name}`}
                          onClick={() => {
                            setStagedIds((prev) =>
                              prev.includes(card.instanceId)
                                ? prev.filter((id) => id !== card.instanceId)
                                : prev.length < 2
                                  ? [...prev, card.instanceId]
                                  : prev,
                            );
                          }}
                        >
                          {card.imageUrl && (
                            <FdImage src={card.imageUrl} alt={card.name} className="v3-hand-card__art" />
                          )}
                          <div className="v3-hand-card__scrim" />
                          <div className="v3-hand-card__top">
                            <span className="v3-card-pip is-cost">费 {card.cost}</span>
                            <span className="v3-card-pip is-power">威 {card.power}</span>
                          </div>
                          <div className="v3-hand-card__bottom">
                            <span className="v3-hand-card__name">{card.name}</span>
                          </div>
                        </button>
                      </div>
                    );
                  })
                }
              </V3DynamicHandFan>

              <V3Zone2CollapsiblePanel
                cards={data.residuals}
                availableActions={data.actions}
                onInspect={setInspectedCard}
                onExecuteAction={(act) => setNotice(`发动留场能力：${act.abilityLabel ?? act.label}`)}
              />
            </div>
          </div>

          <V3UnifiedSkillGrid
            servantName="弗朗西斯·德雷克"
            masterName="卫宫切嗣"
            servantSkills={data.servantSkills}
            masterSkills={data.masterSkills}
            masterAttackCards={data.masterAttackCards}
            availableActions={data.actions}
            selfMana={8}
            inActionPhase
            isSpectator={false}
            onInspectCard={setInspectedCard}
            onDispatch={(act) => {
              if (act.backendCommand?.type === 'stage_attack_card') {
                const cid = act.backendCommand.cardInstanceId;
                setStagedIds((prev) => (prev.includes(cid) ? prev : [...prev, cid]));
                setNotice(`暂存技能：${data.cardsById.get(cid)?.name ?? cid}`);
              } else {
                setNotice(`发动技能：${act.label}`);
              }
            }}
          />
        </div>
      </footer>

      {inspectedCard && (
        <div
          className="v3-inspector-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`卡牌检视：${inspectedCard.name}`}
          onClick={() => setInspectedCard(null)}
        >
          <div
            className="v3-inspector-card"
            onClick={(e) => e.stopPropagation()}
            style={{ padding: 16, maxWidth: 420, background: '#111522', border: '1px solid #c9a45c', borderRadius: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ color: '#f4d892' }}>{inspectedCard.name}</strong>
              <button type="button" className="v3-proto-switcher__btn" onClick={() => setInspectedCard(null)}>
                关闭
              </button>
            </div>
            <p style={{ margin: '0 0 8px', fontSize: 12, color: '#e2e8f0' }}>{inspectedCard.rulesSummaryZh}</p>
            <V3ResidualFourTuplePanel
              residual={inspectedCard.residual}
              playerLabelById={new Map([['p1', '你'], ['p2', '卫宫切嗣']])}
              locationLabelById={new Map([['shinto', '新都']])}
            />
          </div>
        </div>
      )}
      <V3MicroVfxOverlay />
    </div>
  );
}
