import { expect, it } from 'vitest';
import type { GameState } from '../src/schema/game';
import { WITCH_RANK_EVENT, witchRankAmount, witchRankPower } from '../src/ability/event-witch-rank';

it('shares bottom competition ranks and only reads an automatic public physical event', () => {
  const state = {
    round: { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 },
    players: [
      { id: 'a', vp: 1, status: 'active' },
      { id: 'b', vp: 1, status: 'active' },
      { id: 'c', vp: 3, status: 'active' },
      { id: 'd', vp: 4, status: 'active' },
      { id: 'e', vp: 0, status: 'eliminated' },
    ],
    abilityRuntime: { pack: { eventRules: { [WITCH_RANK_EVENT]: { cardType: 'event', mode: 'automatic' } } } },
  } as unknown as GameState;
  expect(state.players.map(p => witchRankAmount(state, p.id))).toEqual([3, 3, 1, 0, 0]);
  const source = {
    eventCardId: WITCH_RANK_EVENT, ruleInstanceId: 'source1', visibility: { scope: 'public' },
  } as GameState['eventPlacements'][number];
  expect(witchRankPower(state, source, 'c')).toBe(1);
  expect(witchRankPower(state, { ...source, ruleInstanceId: undefined }, 'c')).toBe(0);
  expect(witchRankPower(state, { ...source, eventCardId: 'other' }, 'c')).toBe(0);
});
