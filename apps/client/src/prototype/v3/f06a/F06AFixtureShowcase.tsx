import { useMemo, useRef, useState } from 'react';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import '../v3-tokens.css';
import '../v3-table.css';
import '../f05b/v3-f05b.css';
import './v3-f06a.css';
import type {
  F06ABattleSettlementRecord,
  F06ACombatSpotlightModel,
  F06APendingDecisionModel,
  F06ARoundSummaryRecord,
  F06ATraceableLogEntry,
} from './f06a-types';
import { V3PendingDecisionBar } from './V3PendingDecisionBar';
import { V3InlineBattlefieldDetail } from './V3InlineBattlefieldDetail';
import { V3ActionLogTrace } from './V3ActionLogTrace';

type ViewerRole = 'playerA' | 'playerB' | 'spectator';
type PendingScenario = 'optional_self' | 'mandatory_multi' | 'waiting_other';

function makePublicCard(
  id: string,
  name: string,
  power: number,
  rules: string,
  cardType = '基础攻击',
): InspectableCard {
  return {
    instanceId: id,
    definitionId: id,
    name,
    cardType,
    ownerLabel: '公用/展示',
    visibility: '公开',
    power,
    currentPower: power,
    cost: 1,
    rulesSummaryZh: rules,
  };
}

/**
 * F06-A Deterministic Fixture Showcase (`?prototype=f06a-showcase`).
 * Strictly marked as test fixture data (never substitutes for live Runtime state).
 */
export function F06AFixtureShowcase() {
  const [viewer, setViewer] = useState<ViewerRole>('playerA');
  const [pendingScenario, setPendingScenario] = useState<PendingScenario>('optional_self');
  const [selectedLocId, setSelectedLocId] = useState<string | null>('shinto');
  const [inspectedCard, setInspectedCard] = useState<InspectableCard | null>(null);
  const [traceHighlight, setTraceHighlight] = useState<{ locationId?: string; playerId?: string } | null>(null);
  const [lastActionNote, setLastActionNote] = useState<string | null>(null);
  const traceTimerRef = useRef<number | null>(null);

  const publicCards = useMemo(() => {
    const excalibur = makePublicCard(
      'card-excalibur',
      '誓约胜利之剑',
      9,
      '宝具：本回合战斗获得 +3 威力；若胜出则额外触发事件结算。',
      '宝具',
    );
    const gaeBolg = makePublicCard(
      'card-gaebolg',
      '刺穿死棘之枪',
      6,
      '技能：使目标效果败北（不等于整局淘汰）。',
      '从者技能',
    );
    const strikeA = makePublicCard('card-strike-a', '力量攻击 5', 5, '基础力量攻击。');
    const strikeB = makePublicCard('card-strike-b', '敏捷攻击 6', 6, '基础敏捷攻击。');
    const eventHoly = makePublicCard(
      'event-holy-leyline',
      '灵脉觉醒',
      0,
      '事件：本场胜出者额外获得 +2 事件战果。',
      '事件牌',
    );
    const residualShield = makePublicCard(
      'res-aegis',
      '炽天覆七重圆环',
      0,
      '留场：本回合免疫一次败北效果。',
      '从者技能',
    );
    // Private card belonging to Player A — ONLY projected when viewer === 'playerA'
    const playerASecret = makePublicCard(
      'card-p1-secret',
      '隐秘奇袭·暗杀剑',
      7,
      '【仅玩家 A 可见】暗置出牌，揭示前不对其他玩家与观战者公开。',
      '从者技能',
    );
    // Private card belonging to Player B — ONLY projected when viewer === 'playerB'
    const playerBSecret = makePublicCard(
      'card-p2-secret',
      '秘匿魔术·结界反制',
      4,
      '【仅玩家 B 可见】暗置出牌，揭示前不对其他玩家与观战者公开。',
      '御主技能',
    );
    return {
      excalibur,
      gaeBolg,
      strikeA,
      strikeB,
      eventHoly,
      residualShield,
      playerASecret,
      playerBSecret,
    };
  }, []);

  // Viewer-projected battlefield models (7 players + NPC at Shinto, 1 player at Miyama)
  const battlefields = useMemo<Record<string, F06ACombatSpotlightModel>>(() => {
    const shinto: F06ACombatSpotlightModel = {
      locationId: 'shinto',
      locationName: '新都',
      round: 2,
      phaseLabel: '战斗阶段',
      contestVp: 3,
      events: [{ id: 'ev-1', label: '灵脉觉醒', card: publicCards.eventHoly }],
      participants: [
        {
          playerId: 'p1',
          displayName: viewer === 'playerA' ? '奥尔加玛丽（你）' : 'P1 奥尔加玛丽',
          seat: 1,
          isSelf: viewer === 'playerA',
          publicAttackCards:
            viewer === 'playerA'
              ? [publicCards.excalibur, publicCards.playerASecret]
              : [publicCards.excalibur],
          hiddenCardCount: viewer === 'playerA' ? 0 : 1,
          basePower: 9,
          terrainBonus: 2,
          totalModifier: 3,
          effectivePower: 14,
          effectDefeated: false,
          ineligibleReasonZh: '因「绝望之壁」效果本场失去胜出资格',
          immuneOrNegated: ['胜出资格受限'],
          residualCards: [publicCards.residualShield],
        },
        {
          playerId: 'p2',
          displayName: viewer === 'playerB' ? '远坂凛（你）' : 'P2 远坂凛',
          seat: 2,
          isSelf: viewer === 'playerB',
          publicAttackCards:
            viewer === 'playerB'
              ? [publicCards.strikeB, publicCards.playerBSecret]
              : [publicCards.strikeB],
          hiddenCardCount: viewer === 'playerB' ? 0 : 1,
          basePower: 6,
          terrainBonus: 0,
          totalModifier: 5,
          effectivePower: 11,
          effectDefeated: false,
          residualCards: [],
        },
        {
          playerId: 'p3',
          displayName: 'P3 卫宫士郎',
          seat: 3,
          publicAttackCards: [publicCards.gaeBolg, publicCards.strikeA],
          hiddenCardCount: 0,
          basePower: 11,
          totalModifier: 2,
          effectivePower: 13,
          effectDefeated: true,
          immuneOrNegated: ['败北后仍获 +2 威力'],
          residualCards: [],
        },
        {
          playerId: 'p4',
          displayName: 'P4 间桐樱',
          seat: 4,
          publicAttackCards: [publicCards.strikeA],
          hiddenCardCount: 1,
          basePower: 5,
          totalModifier: 0,
          effectivePower: 5,
          effectDefeated: false,
          immuneOrNegated: ['能力已被无效'],
          residualCards: [],
        },
        {
          playerId: 'p5',
          displayName: 'P5 伊莉雅',
          seat: 5,
          publicAttackCards: [],
          hiddenCardCount: 2,
          effectDefeated: false,
          residualCards: [],
        },
        {
          playerId: 'p6',
          displayName: 'P6 韦伯',
          seat: 6,
          publicAttackCards: [publicCards.strikeA],
          hiddenCardCount: 0,
          basePower: 5,
          totalModifier: 1,
          effectivePower: 6,
          effectDefeated: false,
          residualCards: [],
        },
        {
          playerId: 'p7',
          displayName: 'P7 肯尼斯',
          seat: 7,
          publicAttackCards: [publicCards.strikeB],
          hiddenCardCount: 0,
          basePower: 6,
          totalModifier: 0,
          effectivePower: 6,
          effectDefeated: false,
          residualCards: [],
        },
        {
          playerId: 'npc-golem',
          displayName: 'NPC 魔像守卫',
          isNpc: true,
          publicAttackCards: [],
          hiddenCardCount: 0,
          basePower: 4,
          totalModifier: 0,
          effectivePower: 4,
          effectDefeated: false,
          residualCards: [],
        },
      ],
    };

    const miyama: F06ACombatSpotlightModel = {
      locationId: 'miyama_town',
      locationName: '深山町',
      round: 2,
      phaseLabel: '战斗阶段',
      contestVp: 2,
      events: [],
      participants: [
        {
          playerId: 'p2',
          displayName: viewer === 'playerB' ? '远坂凛（你）' : 'P2 远坂凛',
          seat: 2,
          isSelf: viewer === 'playerB',
          publicAttackCards: [publicCards.strikeB],
          hiddenCardCount: 0,
          effectDefeated: false,
          residualCards: [],
        },
      ],
    };

    return { shinto, miyama_town: miyama };
  }, [publicCards, viewer]);

  const battleRecords = useMemo<F06ABattleSettlementRecord[]>(
    () => [
      {
        id: 'settle-r2-shinto',
        round: 2,
        battlefieldId: 'shinto',
        battlefieldName: '新都',
        phaseLabel: '战斗结算',
        summaryNoteZh: 'P1 虽具最高合计威力（14），但因规则失去胜出资格；P2 胜出并同时获得事件 +2 与竞争 +3 战果；P3 效果败北后后续仍获得 +2 威力且未整局淘汰。',
        participants: [
          {
            playerId: 'p2',
            displayName: 'P2 远坂凛',
            publicCards: [publicCards.strikeB],
            hiddenCardCount: 0,
            basePower: 6,
            terrainBonus: 0,
            abilityModifier: 5,
            effectivePower: 11,
            modifiers: [{ label: '宝石魔术', value: 5 }],
            eligibleToWin: true,
            outcomeKind: 'winner',
            vpGained: 5,
            vpSources: [
              { kind: 'event', label: '事件·灵脉觉醒', value: 2 },
              { kind: 'contest', label: '竞争战果', value: 3 },
            ],
          },
          {
            playerId: 'p1',
            displayName: 'P1 奥尔加玛丽',
            publicCards: [publicCards.excalibur],
            hiddenCardCount: 0,
            basePower: 9,
            terrainBonus: 2,
            abilityModifier: 3,
            effectivePower: 14,
            modifiers: [{ label: '誓约胜利之剑', value: 3, sourceCardId: 'card-excalibur' }],
            eligibleToWin: false,
            ineligibleReasonZh: '受「绝望之壁」影响本场失去胜出资格',
            outcomeKind: 'non_winner',
            statusTags: ['最高威无胜出资格'],
            vpGained: 0,
            vpSources: [],
          },
          {
            playerId: 'p3',
            displayName: 'P3 卫宫士郎',
            publicCards: [publicCards.gaeBolg, publicCards.strikeA],
            hiddenCardCount: 0,
            basePower: 11,
            abilityModifier: 2,
            effectivePower: 13,
            modifiers: [{ label: '败北后追加投影', value: 2 }],
            eligibleToWin: false,
            outcomeKind: 'effect_defeated',
            statusTags: ['效果败北（未淘汰）'],
            vpGained: 0,
            vpSources: [],
            notes: ['效果败北不等于整局淘汰，后续威力变化与攻击牌仍正常保留。'],
          },
          {
            playerId: 'npc-golem',
            displayName: 'NPC 魔像守卫',
            isNpc: true,
            publicCards: [],
            hiddenCardCount: 0,
            eligibleToWin: true,
            outcomeKind: 'non_winner',
            vpGained: 0,
            vpSources: [],
          },
        ],
      },
      {
        id: 'settle-r1-miyama',
        round: 1,
        battlefieldId: 'miyama_town',
        battlefieldName: '深山町',
        phaseLabel: '战斗结算',
        participants: [
          {
            playerId: 'p1',
            displayName: 'P1 奥尔加玛丽',
            publicCards: [publicCards.strikeA],
            hiddenCardCount: 0,
            effectivePower: 7,
            eligibleToWin: true,
            outcomeKind: 'winner',
            vpGained: 2,
            vpSources: [{ kind: 'contest', label: '竞争战果', value: 2 }],
          },
        ],
      },
    ],
    [publicCards],
  );

  const pendingModel = useMemo<F06APendingDecisionModel>(() => {
    const isSelfA = viewer === 'playerA';
    if (pendingScenario === 'mandatory_multi') {
      return {
        windowId: 'win-mandatory-multi',
        kind: 'target',
        title: '强制多目标选择：指定 2 名参战者承受魔力逆流',
        actorPlayerId: 'p1',
        actorLabel: isSelfA ? '奥尔加玛丽（你）' : 'P1 奥尔加玛丽',
        isSelfController: isSelfA,
        isMandatory: true,
        sourceCardId: publicCards.excalibur.instanceId,
        sourceCard: publicCards.excalibur,
        minSelections: 2,
        maxSelections: 2,
        selectedCount: 1,
        candidateCount: 4,
      };
    }
    if (pendingScenario === 'waiting_other') {
      return {
        windowId: 'win-response-p2',
        kind: 'response',
        title: '响应窗口：P2 远坂凛正在决定是否发动反制能力',
        actorPlayerId: 'p2',
        actorLabel: viewer === 'playerB' ? '远坂凛（你）' : 'P2 远坂凛',
        isSelfController: viewer === 'playerB',
        isMandatory: false,
        sourceCardId: publicCards.gaeBolg.instanceId,
        sourceCard: publicCards.gaeBolg,
        selectedCount: 0,
        candidateCount: 1,
        declineAction:
          viewer === 'playerB'
            ? {
                actionId: 'decline-p2',
                label: '放弃本次响应',
                kind: 'pass',
                ownerPlayerId: 'p2',
                backendCommand: { type: 'decline_this_window' } as never,
              }
            : undefined,
      };
    }
    return {
      windowId: 'win-optional-self',
      kind: 'mode',
      title: '可选阶段能力：是否发动「誓约胜利之剑」额外效果？',
      actorPlayerId: 'p1',
      actorLabel: isSelfA ? '奥尔加玛丽（你）' : 'P1 奥尔加玛丽',
      isSelfController: isSelfA,
      isMandatory: false,
      sourceCardId: publicCards.excalibur.instanceId,
      sourceCard: publicCards.excalibur,
      selectedCount: 0,
      candidateCount: 1,
      declineAction: isSelfA
        ? {
            actionId: 'decline-self',
            label: '放弃本次能力',
            kind: 'pass',
            ownerPlayerId: 'p1',
            backendCommand: { type: 'decline_this_window' } as never,
          }
        : undefined,
    };
  }, [pendingScenario, publicCards, viewer]);

  const traceableLogs = useMemo<F06ATraceableLogEntry[]>(
    () => [
      {
        id: 'log-r1-1',
        round: 1,
        phase: 'combat',
        type: 'battle_resolved',
        message: '深山町结算：P1 奥尔加玛丽胜出，获得竞争战果 +2 VP。',
        actorPlayerId: 'p1',
        actorLabel: 'P1 奥尔加玛丽',
        locationId: 'miyama_town',
        locationLabel: '深山町',
        deltaSummary: 'VP +2',
      },
      {
        id: 'log-r2-1',
        round: 2,
        phase: 'action',
        type: 'ability_negated',
        message: 'P4 间桐樱的能力已被反制无效（来源：炽天覆七重圆环）。',
        actorPlayerId: 'p1',
        actorLabel: 'P1 奥尔加玛丽',
        sourceCardId: publicCards.residualShield.instanceId,
        sourceCard: publicCards.residualShield,
        locationId: 'shinto',
        locationLabel: '新都',
        targetPlayerIds: ['p4'],
      },
      {
        id: 'log-r2-2',
        round: 2,
        phase: 'combat',
        type: 'ability_activated',
        message: 'P3 卫宫士郎被「刺穿死棘之枪」施加效果败北，随后仍因投影效果获得 +2 威力。',
        actorPlayerId: 'p3',
        actorLabel: 'P3 卫宫士郎',
        sourceCardId: publicCards.gaeBolg.instanceId,
        sourceCard: publicCards.gaeBolg,
        locationId: 'shinto',
        locationLabel: '新都',
        deltaSummary: '威力 +2',
      },
      {
        id: 'log-r2-3',
        round: 2,
        phase: 'combat',
        type: 'play_hidden',
        message: 'P1 奥尔加玛丽在新都暗置出牌 1 张。',
        actorPlayerId: 'p1',
        actorLabel: 'P1 奥尔加玛丽',
        locationId: 'shinto',
        locationLabel: '新都',
        // Privacy guard: sourceCard is ONLY attached for the owning player A
        sourceCardId: viewer === 'playerA' ? publicCards.playerASecret.instanceId : undefined,
        sourceCard: viewer === 'playerA' ? publicCards.playerASecret : undefined,
      },
    ],
    [publicCards, viewer],
  );

  const roundSummaries = useMemo<F06ARoundSummaryRecord[]>(
    () => [
      {
        round: 2,
        vpChanges: [
          {
            playerId: 'p2',
            displayName: 'P2 远坂凛',
            delta: 5,
            sources: ['事件·灵脉觉醒 +2', '竞争战果 +3'],
          },
        ],
        battles: battleRecords.filter((b) => b.round === 2),
        residualChanges: [{ id: 'rc-1', label: 'P1 炽天覆七重圆环留场' }],
        tokenChanges: [],
        keyAbilityLogs: traceableLogs.filter((l) => l.round === 2),
        eliminations: [],
      },
      {
        round: 1,
        vpChanges: [
          {
            playerId: 'p1',
            displayName: 'P1 奥尔加玛丽',
            delta: 2,
            sources: ['竞争战果 +2'],
          },
        ],
        battles: battleRecords.filter((b) => b.round === 1),
        residualChanges: [],
        tokenChanges: [],
        keyAbilityLogs: traceableLogs.filter((l) => l.round === 1),
        eliminations: [],
      },
    ],
    [battleRecords, traceableLogs],
  );

  const handleTraceLocate = (target: { locationId?: string; playerId?: string }) => {
    setTraceHighlight(target);
    if (target.locationId && battlefields[target.locationId]) {
      setSelectedLocId(target.locationId);
    }
    if (traceTimerRef.current !== null) window.clearTimeout(traceTimerRef.current);
    traceTimerRef.current = window.setTimeout(() => {
      setTraceHighlight(null);
      traceTimerRef.current = null;
    }, 1450);
  };

  return (
    <div
      className="v3-table-root"
      data-prototype-version="f06a-showcase"
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateRows: 'auto 1fr',
        background: '#080b12',
        color: '#f3efe6',
      }}
    >
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '8px 14px',
          borderBottom: '1px solid rgba(212, 175, 55, 0.28)',
          background: 'rgba(12, 16, 26, 0.94)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <strong style={{ color: '#e6c87a', fontSize: 13 }}>
            FD F06-A 规则交互·战斗结算·效果溯源 验收工作台（Fixture）
          </strong>
          {lastActionNote && (
            <span className="v3-f06a-pill is-cyan" role="status">
              {lastActionNote}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(['playerA', 'playerB', 'spectator'] as const).map((role) => (
            <button
              key={role}
              type="button"
              className={`v3-f06a-round-pill ${viewer === role ? 'is-active' : ''}`}
              onClick={() => setViewer(role)}
            >
              {role === 'playerA' ? '视角：玩家 A' : role === 'playerB' ? '视角：玩家 B' : '视角：观战者'}
            </button>
          ))}
          <span style={{ opacity: 0.35 }}>|</span>
          {(['optional_self', 'mandatory_multi', 'waiting_other'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              className={`v3-f06a-round-pill ${pendingScenario === sc ? 'is-active' : ''}`}
              onClick={() => setPendingScenario(sc)}
            >
              {sc === 'optional_self'
                ? '待决：可选能力'
                : sc === 'mandatory_multi'
                  ? '待决：强制多目标'
                  : '待决：等待他人响应'}
            </button>
          ))}
        </div>
      </header>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) clamp(320px, 28vw, 420px)',
          gap: 12,
          padding: 12,
          minHeight: 0,
        }}
      >
        <main style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
          <V3PendingDecisionBar
            model={pendingModel}
            onInspectCard={(card) => setInspectedCard(card)}
            onFocusPanel={() => setLastActionNote('已聚焦当前待决面板')}
            onDecline={(act) => setLastActionNote(`已派发权威命令：${act.label}`)}
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 10,
            }}
          >
            {Object.values(battlefields).map((bf) => {
              const isSelected = selectedLocId === bf.locationId;
              const isTraced = traceHighlight?.locationId === bf.locationId;
              return (
                <section
                  key={bf.locationId}
                  className={[
                    'v3-loc-card',
                    isSelected ? 'is-f06a-selected' : '',
                    isTraced ? 'is-f06a-trace-highlight' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  data-location-id={bf.locationId}
                  data-f06a-selected={isSelected ? 'true' : 'false'}
                  style={{
                    minHeight: 220,
                    padding: 12,
                    borderRadius: 10,
                    background: 'linear-gradient(180deg, rgba(20, 26, 40, 0.92), rgba(11, 15, 24, 0.96))',
                    border: '1px solid rgba(148, 163, 184, 0.24)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                  }}
                  onClick={() => setSelectedLocId((prev) => (prev === bf.locationId ? null : bf.locationId))}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>{bf.locationId}</div>
                      <h2 style={{ margin: 0, fontSize: 16, color: '#f8f4e8' }}>{bf.locationName}</h2>
                    </div>
                    <span className="v3-f06a-settled-badge">
                      {bf.locationId === 'shinto' ? 'R2 · 胜：P2 远坂凛' : 'R1 · 胜：P1 奥尔加玛丽'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1' }}>
                    参战方：{bf.participants.length} 名（点击卡片切换右侧战场详情）
                  </div>
                </section>
              );
            })}
          </div>

          {inspectedCard && (
            <section
              aria-label="检视卡牌预览"
              style={{
                padding: 12,
                borderRadius: 8,
                background: 'rgba(15, 20, 32, 0.95)',
                border: '1px solid rgba(212, 175, 55, 0.45)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ color: '#e6c87a' }}>
                  检视：{inspectedCard.name}（{inspectedCard.cardType}）
                </strong>
                <button
                  type="button"
                  className="v3-f06a-close-btn"
                  onClick={() => setInspectedCard(null)}
                >
                  ✕
                </button>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 12, color: '#e2e8f0' }}>
                {inspectedCard.rulesSummaryZh}
              </p>
            </section>
          )}
        </main>

        <aside
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            padding: 10,
            borderRadius: 10,
            background: 'rgba(12, 16, 25, 0.94)',
            border: '1px solid rgba(212, 175, 55, 0.25)',
            overflowY: 'auto',
            maxHeight: 'calc(100vh - 76px)',
          }}
        >
          {selectedLocId && battlefields[selectedLocId] && (
            <V3InlineBattlefieldDetail
              spotlight={battlefields[selectedLocId]}
              onClearSelection={() => setSelectedLocId(null)}
              onInspectCard={(card) => setInspectedCard(card)}
            />
          )}
          <V3ActionLogTrace
            logs={traceableLogs}
            passiveLogs={[]}
            battleRecords={battleRecords}
            roundSummaries={roundSummaries}
            freshLogIds={new Set(['log-r2-2'])}
            onInspectCard={(card) => setInspectedCard(card)}
            onTraceLocate={handleTraceLocate}
          />
        </aside>
      </div>
    </div>
  );
}
