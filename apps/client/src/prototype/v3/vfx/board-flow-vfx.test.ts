import { describe, expect, it } from 'vitest';
import type { BattleResultState } from '@fd/rules/schema/game';
import { computeBoardFlowDiff, type BoardFlowRects, type BoardFlowSnapshot, type BoardFlowVisualEvent } from './board-flow-vfx';

describe('board flow VFX', () => {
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

    const transition = (seq: number, cardInstanceId: string, fromZone: string, toZone = 'hand', actorPlayerId = 'p1', transitionKind:BoardFlowVisualEvent['transitionKind'] = fromZone==='discard' ? 'transfer' : 'draw') =>
      ({ seq, eventId: `evt:${seq}`, kind: 'card_zone_transition', cardInstanceId, fromZone, toZone, actorPlayerId, transitionKind });
    const mixed = computeBoardFlowDiff({
      prev: baseSnapshot({ latestVisualEventSeq: 3, selfDeckRemaining: 0, specialDeckRemaining: 2,
        selfDiscardIds: new Set(['recover', 'recyclable']) }),
      next: baseSnapshot({ latestVisualEventSeq: 8, selfDeckRemaining: 9, specialDeckRemaining: 0,
        selfDiscardIds: new Set(), selfHandIds: new Set(['h1', 'generate', 'regular', 'special', 'recover', 'stale']) }),
      visualEvents: [
        transition(3, 'stale', 'deck'), transition(4, 'regular', 'deck'),
        transition(5, 'special', 'special_deck'), transition(6, 'recover', 'discard'),
        transition(7, 'generate', 'deck', 'hand', 'p2'), transition(9, 'stale', 'deck'),
        transition(8, 'generate', 'deck', 'hand', 'p1', 'generate'),
      ],
      battleBreakdowns: [], rects, nextSeq,
    });
    expect(mixed.events).toHaveLength(5);
    expect(mixed.events).toContainEqual(expect.objectContaining({kind:'card_zone_route',label:'新卡加入'}));
    expect(mixed.events.filter((e) => e.kind === 'card_draw')).toEqual([
      expect.objectContaining({ eventId: 'evt:4', fromRect: rects.deckRect, special: false }),
      expect.objectContaining({ eventId: 'evt:5', fromRect: rects.specialDeckRect, special: true }),
    ]);
    expect(mixed.events).toContainEqual(expect.objectContaining({
      eventId: 'evt:6', kind: 'card_zone_route', fromRect: rects.discardRect,
    }));

    const neutral = computeBoardFlowDiff({
      prev: baseSnapshot({ selfDeckRemaining: 10, specialDeckRemaining: 2,
        selfAttackIds: new Set(['removed', 'returned', 'discarded']),
        oppHandCounts: new Map([['p2', 3]]), oppDeckCounts: new Map([['p2', 9]]) }),
      next: baseSnapshot({ selfDeckRemaining: 8, specialDeckRemaining: 1,
        selfAttackIds: new Set(), selfDiscardIds: new Set(['discarded', 'unrelated']),
        selfHandIds: new Set(['h1', 'returned', 'unverified']), specialHandIds: new Set(['special']),
        oppHandCounts: new Map([['p2', 4]]), oppDeckCounts: new Map([['p2', 8]]) }),
      battleBreakdowns: [], rects, nextSeq,
    });
    expect(neutral.events).toHaveLength(4);
    expect(neutral.events.every((e) => e.kind === 'card_zone_route')).toBe(true);
    expect(neutral.events.filter((e) => e.eventId.startsWith('cleanup-'))).toEqual([
      expect.objectContaining({ toRect: rects.discardRect, label: expect.stringContaining('1') }),
    ]);
    const anonymous = (count: number, netGain: number) => computeBoardFlowDiff({
      prev: baseSnapshot({ latestVisualEventSeq: 10, oppHandCounts: new Map([['p2', 3]]),
        oppDeckCounts: new Map([['p2', 8]]) }),
      next: baseSnapshot({ latestVisualEventSeq: 12, oppHandCounts: new Map([['p2', 3 + netGain]]),
        oppDeckCounts: new Map([['p2', 15]]) }),
      visualEvents: [
        { eventId: 'old', seq: 10, kind: 'cards_drawn', actorPlayerId: 'p2', count: 7 },
        { eventId: 'fresh', seq: 11, kind: 'cards_drawn', actorPlayerId: 'p2', count },
        { eventId: 'fresh', seq: 11, kind: 'cards_drawn', actorPlayerId: 'p2', count },
      ],
      battleBreakdowns: [], rects, nextSeq,
    }).events;
    expect(anonymous(3, 1)).toEqual([
      expect.objectContaining({ kind: 'card_draw', isFaceDown: true, label: expect.stringContaining('+1') }),
    ]);
    expect(anonymous(1, 3)).toEqual([
      expect.objectContaining({ kind: 'card_draw', label: expect.stringContaining('+1') }),
      expect.objectContaining({ kind: 'card_zone_route', label: expect.stringContaining('+2') }),
    ]);
    expect(anonymous(0, 1)).toEqual([expect.objectContaining({ kind: 'card_zone_route' })]);
    expect(anonymous(2, 0)).toEqual([]);
  });
});
