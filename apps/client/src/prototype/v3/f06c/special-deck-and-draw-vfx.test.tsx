import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { BattleResultState } from '@fd/rules/schema/game';
import { buildMasterSpecialDeckView } from '../../../state/master-special-deck';
import { V3MasterCoreColumn } from '../f05d/V3MasterCoreColumn';
import { V3RuleVfxOverlay } from './V3RuleVfxOverlay';
import { VfxDispatcher } from '../vfx/VfxDispatcher';
import { AnimationManager } from '../vfx/AnimationManager';
import { computeBoardFlowDiff, type BoardFlowRects, type BoardFlowSnapshot } from '../vfx/board-flow-vfx';
import type { CardFlightVfxItem } from '../vfx/vfx-types';

describe('Master Special Deck UI & Draw / Shuffle / Board-Flow VFX', () => {
  it('projects Nrvnqsr Chaos beast side deck, Kiritsugu/Kayneth independent decks, and omits ordinary masters', () => {
    const chaos = buildMasterSpecialDeckView({
      masterId: 'master.chaos',
      viewerId: 'p1',
      visibleCards: [
        { instanceId: 'chaos-1', definitionId: 'master.chaos.skill.s2', ownerPlayerId: 'p1', zone: 'definition_side_hand' },
        { instanceId: 'chaos-2', definitionId: 'master.chaos.skill.s3', ownerPlayerId: 'p1', zone: 'definition_side_discard' },
      ],
      exactSideDeckRemaining: 13,
    });
    expect(chaos).toMatchObject({
      key: 'master.chaos.beasts',
      labelZh: '兽群牌堆',
      handCardIds: ['chaos-1'],
      discardCardIds: ['chaos-2'],
      deckRemaining: 13,
      deckTotal: 15,
    });

    const kiritsugu = buildMasterSpecialDeckView({
      masterId: 'master.kiritsugu',
      viewerId: 'p1',
      visibleCards: [],
      exactIndependentDeckRemaining: 1,
    });
    expect(kiritsugu?.labelZh).toBe('御主独立牌堆');
    expect(kiritsugu?.deckTotal).toBe(1);
    expect(kiritsugu?.staticEntries?.[0]?.cardId).toBe('master.kiritsugu.deck.origin-bullet');

    const kayneth = buildMasterSpecialDeckView({
      masterId: 'master.kayneth',
      viewerId: 'p1',
      visibleCards: [],
    });
    expect(kayneth?.labelZh).toBe('御主独立牌堆');
    expect((kayneth?.staticEntries?.length ?? 0)).toBeGreaterThan(0);

    const ordinary = buildMasterSpecialDeckView({
      masterId: 'master.waver',
      viewerId: 'p1',
      visibleCards: [],
    });
    expect(ordinary).toBeUndefined();
  });

  it('renders Master Special Deck button in V3MasterCoreColumn and triggers modal callback', () => {
    const onOpenSpecial = vi.fn();
    render(
      <V3MasterCoreColumn
        masterName="尼禄·卡欧斯"
        mana={4}
        commandSpells={0}
        vp={2}
        discardCardIds={[]}
        cardsById={new Map()}
        deckRemaining={7}
        deckSize={12}
        masterSpecialDeck={{
          key: 'master.chaos.beasts',
          labelZh: '兽群牌堆',
          handCardIds: ['b1', 'b2'],
          discardCardIds: [],
          deckRemaining: 13,
          deckTotal: 15,
        }}
        onOpenMasterModal={() => {}}
        onOpenDeckModal={() => {}}
        onOpenSpecialDeckModal={onOpenSpecial}
        onInspectCard={() => {}}
      />,
    );

    const btn = screen.getByRole('button', { name: /查看兽群牌堆/ });
    expect(btn.textContent).toContain('兽群牌堆');
    expect(btn.textContent).toContain('手2');
    expect(btn.textContent).toContain('牌13');
    fireEvent.click(btn);
    expect(onOpenSpecial).toHaveBeenCalledTimes(1);
  });

  it('routes card_draw, special_draw, and deck_shuffle into AnimationManager card flights with stagger delay', () => {
    const anim = new AnimationManager();
    const dispatcher = new VfxDispatcher(anim);
    const flights: CardFlightVfxItem[] = [];
    anim.onCardFlight((f) => flights.push(f));

    const rect = { left: 10, top: 20, width: 60, height: 84 };
    dispatcher.dispatch({
      kind: 'card_draw',
      eventId: 'draw-1',
      fromRect: rect,
      toRect: { left: 200, top: 20, width: 60, height: 84 },
      delayMs: 75,
    });
    dispatcher.dispatch({
      kind: 'card_draw',
      eventId: 'special-draw-1',
      fromRect: rect,
      toRect: { left: 260, top: 20, width: 60, height: 84 },
      special: true,
      label: '兽群牌堆 +1',
      delayMs: 80,
    });
    dispatcher.dispatch({
      kind: 'deck_shuffle',
      eventId: 'shuffle-1',
      fromRect: rect,
      toRect: { left: 80, top: 20, width: 60, height: 84 },
    });

    expect(flights).toHaveLength(3);
    expect(flights[0]).toMatchObject({ kind: 'draw', delayMs: 75 });
    expect(flights[1]).toMatchObject({ kind: 'special_draw', label: '兽群牌堆 +1', delayMs: 80 });
    expect(flights[2]).toMatchObject({ kind: 'shuffle', label: '洗牌' });
  });

  it('renders merged pulses without clobbering and deduplicates already-seen pulse IDs in V3RuleVfxOverlay', () => {
    const firstBatch = [
      {
        kind: 'phase_banner' as const,
        level: 'L1' as const,
        defaultDurationMs: 420,
        id: 'phase-1',
        round: 1,
        phaseLabel: '准备阶段',
      },
      {
        kind: 'situation_event_flip' as const,
        level: 'L1' as const,
        defaultDurationMs: 420,
        id: 'sit-1',
        anchorSelector: '.non-existent',
        labelZh: '局势揭示 · 完美的流动',
      },
    ];
    const { rerender } = render(<V3RuleVfxOverlay incomingPulses={firstBatch} />);
    expect(screen.getByText(/准备阶段/)).toBeTruthy();
    expect(screen.getByText(/局势揭示 · 完美的流动/)).toBeTruthy();

    // Re-passing the same pulse IDs alongside a new one must not duplicate existing items
    rerender(
      <V3RuleVfxOverlay
        incomingPulses={[
          ...firstBatch,
          {
            kind: 'situation_event_flip',
            level: 'L1',
            defaultDurationMs: 420,
            id: 'sit-2',
            anchorSelector: '.non-existent',
            labelZh: '局势揭示 · 转机',
          },
        ]}
      />,
    );
    expect(screen.getAllByText(/局势揭示 · 完美的流动/)).toHaveLength(1);
    expect(screen.getByText(/局势揭示 · 转机/)).toBeTruthy();
  });

  it('consumes authoritative projectedSpecialDecks and remote visibleCards fallback for Kiritsugu/Kayneth', () => {
    const kaynethAuthoritative = buildMasterSpecialDeckView({
      masterId: 'master.kayneth',
      viewerId: 'p1',
      visibleCards: [],
      projectedSpecialDecks: [
        { key: 'independent-p1-kayneth', labelZh: '月灵髓液牌堆', deckCount: 0, discardCount: 3 },
      ],
    });
    expect(kaynethAuthoritative).toMatchObject({
      key: 'independent-p1-kayneth',
      labelZh: '月灵髓液牌堆',
      deckRemaining: 0,
    });

    const kiritsuguRemoteBefore = buildMasterSpecialDeckView({
      masterId: 'master.kiritsugu',
      viewerId: 'p1',
      visibleCards: [],
    });
    expect(kiritsuguRemoteBefore?.deckRemaining).toBe(1);

    const kiritsuguRemoteAfterDraw = buildMasterSpecialDeckView({
      masterId: 'master.kiritsugu',
      viewerId: 'p1',
      visibleCards: [
        {
          instanceId: 'ob-1',
          definitionId: 'master.kiritsugu.deck.origin-bullet',
          ownerPlayerId: 'p1',
          zone: 'hand',
        },
      ],
    });
    expect(kiritsuguRemoteAfterDraw?.deckRemaining).toBe(0);
  });

  it('fixes PR #749 review issues: battleBreakdowns victory crest, remote independent deck draw, and strict hand-source classification', () => {
    const rects: BoardFlowRects = {
      deckRect: { left: 10, top: 400, width: 60, height: 84 },
      discardRect: { left: 90, top: 400, width: 60, height: 84 },
      handAreaRect: { left: 260, top: 500, width: 500, height: 110 },
      specialDeckRect: { left: 170, top: 400, width: 60, height: 84 },
      measureCardRect: () => ({ left: 360, top: 510, width: 72, height: 98 }),
      measurePlayerSeatRect: () => ({ left: 40, top: 40, width: 140, height: 48 }),
      measureLocationRect: () => ({ left: 300, top: 180, width: 200, height: 140 }),
    };

    const baseSnapshot = (overrides: Partial<BoardFlowSnapshot> = {}): BoardFlowSnapshot => ({
      viewerId: 'p1',
      round: 3,
      selfHandIds: new Set(['h1']),
      selfHandDefinitionById: new Map(),
      selfStagedIds: new Set(),
      selfAttackIds: new Set(),
      selfDiscardIds: new Set(['d1']),
      selfDeckRemaining: 10,
      specialHandIds: new Set(),
      specialDeckRemaining: 1,
      specialDeckLabelZh: '御主独立牌堆',
      specialDeckDefinitionIds: new Set(['master.kiritsugu.deck.origin-bullet']),
      oppHandCounts: new Map([['p2', 3]]),
      oppDeckCounts: new Map([['p2', 9]]),
      playerLocations: new Map([['p1', 'miyama_town']]),
      playerNames: new Map([['p1', '你']]),
      selfLocation: 'miyama_town',
      situationCardId: 'situation.furious',
      situationName: '怒不可遏',
      battleBreakdownsCount: 0,
      ...overrides,
    });

    let seq = 0;
    const nextSeq = () => ++seq;

    // Issue 1: battleBreakdowns triggers battle_victory_crown for solo & co-winner ties, and skips no-winner battles
    const battles: BattleResultState[] = [
      {
        battlefieldId: 'miyama_town',
        winnerPlayerIds: ['p1'],
        tied: false,
        winnerPlayerId: 'p1',
        margin: 4,
        vpReward: 2,
        participantBreakdowns: [],
      },
      {
        battlefieldId: 'shinto',
        winnerPlayerIds: ['p1', 'p2'],
        tied: true,
        winnerPlayerId: null,
        margin: 0,
        vpReward: 1,
        participantBreakdowns: [],
      },
      {
        battlefieldId: 'magic_workshop',
        winnerPlayerIds: [],
        tied: true,
        winnerPlayerId: null,
        margin: 0,
        vpReward: 0,
        participantBreakdowns: [],
      },
    ];
    const battleDiff = computeBoardFlowDiff({
      prev: baseSnapshot({ battleBreakdownsCount: 0 }),
      next: baseSnapshot({ battleBreakdownsCount: 3 }),
      battleBreakdowns: battles,
      rects,
      nextSeq,
    });
    expect(battleDiff.pulses).toHaveLength(2);
    expect(battleDiff.pulses[0]).toMatchObject({
      kind: 'battle_victory_crown',
      locationId: 'miyama_town',
      winnerPlayerIds: ['p1'],
    });
    expect(battleDiff.pulses[1]).toMatchObject({
      kind: 'battle_victory_crown',
      locationId: 'shinto',
      winnerPlayerIds: ['p1', 'p2'],
    });

    // Issue 2: Kiritsugu remote independent deck draw fires special_draw once and does NOT double-fire regular card_draw
    const specialDrawDiff = computeBoardFlowDiff({
      prev: baseSnapshot({ specialDeckRemaining: 1 }),
      next: baseSnapshot({
        selfHandIds: new Set(['h1', 'ob-1']),
        selfHandDefinitionById: new Map([['ob-1', 'master.kiritsugu.deck.origin-bullet']]),
        specialDeckRemaining: 0,
      }),
      battleBreakdowns: [],
      rects,
      nextSeq,
    });
    expect(specialDrawDiff.events).toHaveLength(1);
    expect(specialDrawDiff.events[0]).toMatchObject({
      kind: 'card_draw',
      special: true,
      fromRect: rects.specialDeckRect,
      label: '御主独立牌堆 +1',
    });

    // Issue 3a: Discard recovery into hand does NOT fire card_draw from deckRect
    const discardRecoverDiff = computeBoardFlowDiff({
      prev: baseSnapshot({ selfHandIds: new Set(['h1']), selfDiscardIds: new Set(['d1']), selfDeckRemaining: 10 }),
      next: baseSnapshot({ selfHandIds: new Set(['h1', 'd1']), selfDiscardIds: new Set(), selfDeckRemaining: 10 }),
      battleBreakdowns: [],
      rects,
      nextSeq,
    });
    expect(discardRecoverDiff.events).toHaveLength(1);
    expect(discardRecoverDiff.events[0]).toMatchObject({
      kind: 'card_zone_route',
      fromRect: rects.discardRect,
      label: '回收手牌',
    });

    // Issue 3b: Unverified hand gain (deck remaining unchanged) fires neutral "获得手牌", never deck card_draw
    const unknownGainDiff = computeBoardFlowDiff({
      prev: baseSnapshot({ selfHandIds: new Set(['h1']), selfDeckRemaining: 10 }),
      next: baseSnapshot({ selfHandIds: new Set(['h1', 'gen-1']), selfDeckRemaining: 10 }),
      battleBreakdowns: [],
      rects,
      nextSeq,
    });
    expect(unknownGainDiff.events).toHaveLength(1);
    expect(unknownGainDiff.events[0]).toMatchObject({
      kind: 'card_zone_route',
      label: '获得手牌',
    });
    expect(unknownGainDiff.events.some((e) => e.kind === 'card_draw')).toBe(false);

    // Issue 3c: Confirmed regular deck draw (deck remaining decreases by 2) fires card_draw from deckRect
    const confirmedDrawDiff = computeBoardFlowDiff({
      prev: baseSnapshot({ selfHandIds: new Set(['h1']), selfDeckRemaining: 10 }),
      next: baseSnapshot({ selfHandIds: new Set(['h1', 'h2', 'h3']), selfDeckRemaining: 8 }),
      battleBreakdowns: [],
      rects,
      nextSeq,
    });
    expect(confirmedDrawDiff.events).toHaveLength(2);
    expect(confirmedDrawDiff.events[0]).toMatchObject({
      kind: 'card_draw',
      fromRect: rects.deckRect,
      label: '补牌 +2',
    });

    // Issue 3d: Opponent hand gain with unchanged oppDeckCount uses neutral "获得手牌 +1"
    const oppNeutralDiff = computeBoardFlowDiff({
      prev: baseSnapshot({ oppHandCounts: new Map([['p2', 3]]), oppDeckCounts: new Map([['p2', 9]]) }),
      next: baseSnapshot({ oppHandCounts: new Map([['p2', 4]]), oppDeckCounts: new Map([['p2', 9]]) }),
      battleBreakdowns: [],
      rects,
      nextSeq,
    });
    expect(oppNeutralDiff.events).toHaveLength(1);
    expect(oppNeutralDiff.events[0]).toMatchObject({
      kind: 'card_zone_route',
      label: '获得手牌 +1',
    });
  });
});
