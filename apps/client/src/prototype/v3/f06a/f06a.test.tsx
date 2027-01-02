import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
} from '../../../state/playtest-fixture-loader';
import {
  adaptBattleHistoryRecords,
  adaptTraceableLogs,
  buildPendingDecisionModel,
  buildRoundSummaries,
} from './f06a-types';
import { V3PendingDecisionBar } from './V3PendingDecisionBar';
import { V3InlineBattlefieldDetail } from './V3InlineBattlefieldDetail';
import { V3InlineSettlementCard } from './V3InlineSettlementCard';
import { V3ActionLogTrace } from './V3ActionLogTrace';
import { F06AFixtureShowcase } from './F06AFixtureShowcase';

function makeCard(id: string, name: string, extra: Partial<InspectableCard> = {}): InspectableCard {
  return {
    instanceId: id,
    definitionId: `def:${id}`,
    name,
    cardType: '基础攻击',
    ownerLabel: '测试玩家',
    visibility: '公开',
    power: 5,
    currentPower: 5,
    cost: 1,
    rulesSummaryZh: `${name} 规则说明`,
    ...extra,
  };
}

describe('FD F06-A Rule Interaction, Battle Settlement & Effect Traceability', () => {
  it('A1: strictly distinguishes mandatory vs optional pending decisions and hides decline when Runtime forbids it', () => {
    const srcCard = makeCard('c-src', '誓约胜利之剑', { cardType: '宝具', power: 9 });
    const cardsById = new Map<string, InspectableCard>([[srcCard.instanceId, srcCard]]);
    const playerLabelById = new Map([
      ['p1', 'P1 奥尔加玛丽'],
      ['p2', 'P2 远坂凛'],
    ]);

    const mandatoryWindow: ClientInteractionWindow = {
      id: 'win-mandatory',
      kind: 'target',
      title: '强制选择 2 名目标',
      controllerId: 'p1',
      sourceCardInstanceId: 'c-src',
      min: 2,
      max: 2,
      candidates: [
        { id: 'p2', label: 'P2', kind: 'player' },
        { id: 'p3', label: 'P3', kind: 'player' },
        { id: 'p4', label: 'P4', kind: 'player' },
      ],
      actions: [],
    };

    const mandatoryModel = buildPendingDecisionModel({
      interactionWindows: [mandatoryWindow],
      availableActions: [],
      cardsById,
      playerLabelById,
      viewerPlayerId: 'p1',
      isSpectator: false,
      selectedTargetsByWindow: { 'win-mandatory': ['p2'] },
    });

    expect(mandatoryModel).not.toBeNull();
    expect(mandatoryModel!.isMandatory).toBe(true);
    expect(mandatoryModel!.declineAction).toBeUndefined();
    expect(mandatoryModel!.selectedCount).toBe(1);

    const onDispatch = vi.fn();
    const { rerender } = render(
      <V3PendingDecisionBar
        model={mandatoryModel}
        onInspectCard={vi.fn()}
        onFocusPanel={onDispatch}
      />,
    );
    expect(screen.getByText('必须选择')).toBeTruthy();
    expect(screen.getByText('目标 1 / 2')).toBeTruthy();
    expect(screen.queryByText('放弃本次能力')).toBeNull();

    // Optional window with legal decline_this_window
    const declineAction: ClientAvailableAction = {
      actionId: 'act-decline',
      label: '放弃本次能力',
      kind: 'pass',
      ownerPlayerId: 'p1',
      backendCommand: { type: 'decline_this_window', windowId: 'win-opt' },
    };
    const optionalModel = buildPendingDecisionModel({
      interactionWindows: [{ ...mandatoryWindow, id: 'win-opt', actions: [declineAction] }],
      availableActions: [declineAction],
      cardsById,
      playerLabelById,
      viewerPlayerId: 'p1',
      isSpectator: false,
      selectedTargetsByWindow: {},
    });

    expect(optionalModel!.isMandatory).toBe(false);
    expect(optionalModel!.declineAction).toBeDefined();

    rerender(
      <V3PendingDecisionBar
        model={optionalModel}
        onInspectCard={vi.fn()}
        onFocusPanel={onDispatch}
      />,
    );
    expect(screen.queryByRole('button', { name: '放弃本次能力' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '查看可选项' }));
    expect(onDispatch).toHaveBeenCalledTimes(1);

    // Waiting for another player's response: hides decline button even if actions exist
    const waitingModel = buildPendingDecisionModel({
      interactionWindows: [{ ...mandatoryWindow, id: 'win-wait', controllerId: 'p2', actions: [declineAction] }],
      availableActions: [declineAction],
      cardsById,
      playerLabelById,
      viewerPlayerId: 'p1',
      isSpectator: false,
      selectedTargetsByWindow: {},
    });
    expect(waitingModel!.isSelfController).toBe(false);
    expect(waitingModel!.declineAction).toBeUndefined();
  });

  it('never treats an optional variable cost as a gate or borrows a different window’s decline', () => {
    const variable: ClientAvailableAction = { actionId: 'a', kind: 'play_card', ownerPlayerId: 'p1', label: '支付',
      backendCommand: { type: 'activate_ability', cardInstanceId: 'c', abilityId: 'a',
        variableCosts: [{ name: 'X', min: 0, max: 4 }] } };
    const payment: ClientInteractionWindow = { kind: 'payment', id: 'pay', title: '支付', controllerId: 'p1', actions: [variable] };
    const props = { viewerPlayerId: 'p1', priorityPlayerId: 'p1', isSpectator: false, selectedTargetsByWindow: {},
      cardsById: new Map(), playerLabelById: new Map(), interactionWindows: [payment], availableActions: [variable] };
    expect(buildPendingDecisionModel(props)).toBeNull();
    expect(buildPendingDecisionModel({ ...props, pendingRevealName: '揭牌' })?.isSelfController).toBe(false);
    const model = buildPendingDecisionModel({ ...props,
      interactionWindows: [payment, { id: 'w', kind: 'response', controllerId: 'p1', actions: [], title: '响应' }],
      availableActions: [{ ...variable, backendCommand: { type: 'decline_this_window', windowId: 'other' } }] });
    expect(model?.windowId).toBe('w');
    expect(model?.declineAction).toBeUndefined();
  });

  it('A2 & A3: separates highest-power ineligible, dual Event+Contest VP, effect-defeated (non-eliminated), and missing breakdown notice', () => {
    const excalibur = makeCard('c-ex', '誓约胜利之剑', { power: 9 });
    const gaeBolg = makeCard('c-gb', '刺穿死棘之枪', { power: 6 });

    const record = {
      id: 'settle-test-1',
      round: 2,
      battlefieldId: 'shinto',
      battlefieldName: '新都',
      phaseLabel: '战斗结算',
      participants: [
        {
          playerId: 'p2',
          displayName: 'P2 远坂凛',
          publicCards: [makeCard('c-s2', '敏捷攻击 6', { power: 6 })],
          hiddenCardCount: 0,
          basePower: 6,
          abilityModifier: 5,
          effectivePower: 11,
          eligibleToWin: true,
          outcomeKind: 'winner' as const,
          vpGained: 5,
          vpSources: [
            { kind: 'event' as const, label: '事件·灵脉觉醒', value: 2 },
            { kind: 'contest' as const, label: '竞争战果', value: 3 },
          ],
        },
        {
          playerId: 'p1',
          displayName: 'P1 奥尔加玛丽',
          publicCards: [excalibur],
          hiddenCardCount: 0,
          basePower: 9,
          terrainBonus: 2,
          abilityModifier: 3,
          effectivePower: 14,
          eligibleToWin: false,
          ineligibleReasonZh: '受「绝望之壁」影响失去胜出资格',
          outcomeKind: 'non_winner' as const,
          vpGained: 0,
          vpSources: [],
        },
        {
          playerId: 'p3',
          displayName: 'P3 卫宫士郎',
          publicCards: [gaeBolg],
          hiddenCardCount: 0,
          basePower: 6,
          abilityModifier: 2,
          effectivePower: 8,
          eligibleToWin: false,
          outcomeKind: 'effect_defeated' as const,
          vpGained: 0,
          vpSources: [],
        },
        {
          playerId: 'p4',
          displayName: 'P4 间桐樱',
          publicCards: [],
          hiddenCardCount: 0,
          eligibleToWin: true,
          outcomeKind: 'non_winner' as const,
          vpGained: 0,
          vpSources: [],
        },
      ],
    };

    const onInspect = vi.fn();
    render(
      <V3InlineSettlementCard
        record={record}
        defaultExpanded
        onInspectCard={onInspect}
        onLocateBattlefield={vi.fn()}
      />,
    );

    // Winner with Event + Contest VP
    expect(screen.getByText('胜出')).toBeTruthy();
    expect(screen.getByText('事件·灵脉觉醒 +2')).toBeTruthy();
    expect(screen.getByText('竞争战果 +3')).toBeTruthy();

    // Highest power (14) explicitly shown as ineligible & non-winner
    expect(screen.getAllByText('无资格').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('威 14')).toBeTruthy();

    // Effect defeated retains attack card & power (never freezes or eliminates)
    expect(screen.getByText('效果败北')).toBeTruthy();
    const gaeBtn = screen.getByRole('button', { name: /刺穿死棘之枪/ });
    fireEvent.click(gaeBtn);
    expect(onInspect).toHaveBeenCalledWith(gaeBolg);

    // Expanding p4 (missing breakdown) explicitly states unavailable (never fabricates 0)
    const detailBtns = screen.getAllByRole('button', { name: '明细' });
    fireEvent.click(detailBtns[detailBtns.length - 1]!);
    expect(screen.getByText(/暂无威力组成明细，仅显示已结算的合计威力/)).toBeTruthy();
  });

  it('A5 & Privacy: adaptTraceableLogs never leaks hidden card identities across viewers', () => {
    const hiddenCard = makeCard('c-hidden', '绝密宝具·不可泄露', { visibility: '暗置', power: 10 });
    const publicCard = makeCard('c-pub', '力量攻击 5', { visibility: '公开', power: 5 });
    const cardsById = new Map<string, InspectableCard>([
      [hiddenCard.instanceId, hiddenCard],
      [publicCard.instanceId, publicCard],
    ]);
    const playerLabelById = new Map([['p1', 'P1 奥尔加玛丽']]);
    const locationLabelById = new Map([['shinto', '新都']]);

    const adapted = adaptTraceableLogs({
      rawLogs: [
        {
          id: 'l1',
          round: 2,
          phase: 'action',
          type: 'play_hidden',
          playerId: 'p1',
          message: 'P1 暗置出牌 1 张',
          payload: { cardInstanceId: 'c-hidden', locationId: 'shinto' },
        },
        {
          id: 'l2',
          round: 2,
          phase: 'action',
          type: 'play_public',
          playerId: 'p1',
          message: 'P1 明置打出力量攻击 5',
          payload: { cardInstanceId: 'c-pub', locationId: 'shinto', vpDelta: 2 },
        },
      ],
      cardsById,
      playerLabelById,
      locationLabelById,
    });

    expect(adapted[0]!.sourceCard).toBeUndefined();
    expect(adapted[0]!.sourceCardId).toBeUndefined();
    expect(adapted[1]!.sourceCard?.name).toBe('力量攻击 5');
    expect(adapted[1]!.deltaSummary).toBe('战果 +2');
  });

  it('A3 adapter & A4 round summaries preserve authoritative battleHistory without re-computing winners', () => {
    const playerLabelById = new Map([
      ['p1', 'P1'],
      ['p2', 'P2'],
    ]);
    const locationLabelById = new Map([['shinto', '新都']]);
    const records = adaptBattleHistoryRecords({
      rawBattleHistory: [
        {
          round: 1,
          battlefieldId: 'shinto',
          winnerPlayerIds: ['p2'],
          excludedPlayerIds: ['p1'],
          participantBreakdowns: [
            { playerId: 'p1', basePower: 10, totalModifier: 4, effectivePower: 14 },
            { playerId: 'p2', basePower: 8, totalModifier: 1, effectivePower: 9 },
          ],
        },
      ],
      playerLabelById,
      locationLabelById,
      cardsById: new Map(),
      playersById: new Map(),
    });

    expect(records).toHaveLength(1);
    const p1 = records[0]!.participants.find((p) => p.playerId === 'p1')!;
    const p2 = records[0]!.participants.find((p) => p.playerId === 'p2')!;
    expect(p1.effectivePower).toBe(14);
    expect(p1.eligibleToWin).toBe(false);
    expect(p1.outcomeKind).toBe('non_winner');
    expect(p2.outcomeKind).toBe('winner');

    const summaries = buildRoundSummaries({ currentRound: 2, battles: records, logs: [] });
    expect(summaries.map((s) => s.round)).toEqual([2, 1]);
  });

  it('Showcase: renders 7 players + NPC, switches Player A / Player B / Spectator perspectives with strict privacy isolation, and filters round history', () => {
    render(<F06AFixtureShowcase />);

    // 7 players + NPC = 8 combatants at Shinto
    expect(screen.getByText('新都（8 方）')).toBeTruthy();
    expect(screen.getByText('NPC 魔像守卫')).toBeTruthy();

    // Player A sees their own secret card, does NOT see Player B's secret card
    expect(screen.getAllByRole('button', { name: /隐秘奇袭·暗杀剑/ }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/秘匿魔术·结界反制/)).toBeNull();

    // Switch to Player B: sees Player B's secret card, Player A's secret card disappears from DOM
    fireEvent.click(screen.getByRole('button', { name: '视角：玩家 B' }));
    expect(screen.getAllByRole('button', { name: /秘匿魔术·结界反制/ }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/隐秘奇袭·暗杀剑/)).toBeNull();

    // Switch to Spectator: neither private card leaks into DOM
    fireEvent.click(screen.getByRole('button', { name: '视角：观战者' }));
    expect(screen.queryByText(/隐秘奇袭·暗杀剑/)).toBeNull();
    expect(screen.queryByText(/秘匿魔术·结界反制/)).toBeNull();

    // Round filter & summary toggle
    fireEvent.click(screen.getByRole('button', { name: /R2 总结/ }));
    expect(screen.getByText('第 2 回合简要总结')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'R1' }));
    expect(screen.getByText('第 1 回合简要总结')).toBeTruthy();
  });

  it('A2 & A5: inline battlefield detail and action log trace callbacks work without mutating state', () => {
    const onTrace = vi.fn();
    const onClear = vi.fn();
    const card = makeCard('c-1', '炽天覆七重圆环', { cardType: '从者技能', power: 0 });
    render(
      <>
        <V3InlineBattlefieldDetail
          spotlight={{
            locationId: 'shinto',
            locationName: '新都',
            round: 2,
            phaseLabel: '战斗阶段',
            events: [],
            participants: [],
          }}
          onClearSelection={onClear}
          onInspectCard={vi.fn()}
        />
        <V3ActionLogTrace
          logs={[
            {
              id: 'log-1',
              round: 2,
              type: 'ability_activated',
              message: '发动炽天覆七重圆环',
              actorPlayerId: 'p1',
              actorLabel: 'P1',
              sourceCardId: card.instanceId,
              sourceCard: card,
              locationId: 'shinto',
              locationLabel: '新都',
            },
          ]}
          passiveLogs={[]}
          battleRecords={[]}
          roundSummaries={[]}
          freshLogIds={new Set()}
          onInspectCard={vi.fn()}
          onTraceLocate={onTrace}
        />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: '地点：新都' }));
    expect(onTrace).toHaveBeenCalledWith({ locationId: 'shinto' });
    fireEvent.click(screen.getByRole('button', { name: '收起选中战场详情' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

it('keeps confirming an empty choice separate from declining a response', () => {
  render(<V3PendingDecisionBar model={{ windowId:'w',kind:'target',title:'选择目标',actorPlayerId:'p1',actorLabel:'你',
    isSelfController:true,isMandatory:true,minSelections:0,maxSelections:2,selectedCount:0,candidateCount:2 }}
    onInspectCard={vi.fn()} onFocusPanel={vi.fn()} />);
  expect(screen.getByText('必须选择')).toBeTruthy();
  expect(screen.getByText('也可空选')).toBeTruthy();
  expect(screen.queryByText('可选响应')).toBeNull();
});

it('live battlefield itemizes authoritative zero, negative and absent subtotal fields separately', () => {
  const participant = {playerId:'p1',displayName:'P1',publicAttackCards:[],hiddenCardCount:0,residualCards:[],
    effectDefeated:false,basePower:9,effectivePower:10,terrainBonus:0,abilityModifier:-2,otherModifier:3,totalModifier:1};
  const spot={locationId:'shinto',locationName:'新都',round:2,phaseLabel:'战斗',events:[]};
  const detail=(p: typeof participant | Omit<typeof participant, 'terrainBonus'|'abilityModifier'|'otherModifier'>) =>
    <V3InlineBattlefieldDetail spotlight={{...spot,participants:[p]}} onClearSelection={()=>{}} onInspectCard={()=>{}}/>;
  const {rerender}=render(detail(participant));
  for(const text of ['地利 0','能力 -2','其他 +3','总修正 +1']) expect(screen.getByText(text)).toBeTruthy();
  const {terrainBonus,abilityModifier,otherModifier,...legacy}=participant;
  rerender(detail(legacy));
  for(const text of ['地利 —','能力 —','其他 —','总修正 +1']) expect(screen.getByText(text)).toBeTruthy();
});

it('never applies current defeat to a previous battle and distinguishes an exclusion from defeat',()=>{
  const rows=adaptBattleHistoryRecords({
    rawBattleHistory:[{round:1,battlefieldId:'shinto',winnerPlayerIds:['p2'],excludedPlayerIds:['p1'],
      verdicts:[{playerId:'p1',kind:'cannot_win'}],participantBreakdowns:[{playerId:'p1',effectivePower:19}]}],
    playerLabelById:new Map([['p1','甲'],['p2','乙']]),locationLabelById:new Map([['shinto','新都']]),
    cardsById:new Map(),playersById:new Map([['p1',{effectDefeated:true} as never]])
  });
  const seat=rows[0].participants[0];
  expect(seat.outcomeKind).toBe('non_winner');
  expect(seat.ineligibleReasonZh).toContain('本回合不能获胜');
});
