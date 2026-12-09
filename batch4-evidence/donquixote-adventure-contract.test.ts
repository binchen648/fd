import { expect, it } from 'vitest';
import { evaluateFormula } from '../packages/rules/src/ability/interpreter';
import { resolveBattlefield } from '../packages/rules/src/core/combat-resolver';
import { createMatchSession } from '../packages/rules/src/match-session';

const events = [
  { id: 'keian_ceremony', printedVp: 1 },
  { id: 'akasaka', printedVp: 2 },
  { id: 'beautiful_thing', printedVp: 2 },
  { id: 'banquet', printedVp: 3 },
  { id: 'resistance', printedVp: 4 },
] as const;
type Event = (typeof events)[number];

function board(eventCards: Event[]) {
  const m = createMatchSession({
    seed: 20261206, humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
  });
  const s = m.state;
  s.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1, startingSeat: 1 };
  s.modeState = {};
  s.currentSituationModifiers = [];
  s.players.forEach((p, i) => { p.locationId = i < 2 ? 'shinto' : 'magic_workshop'; });
  s.cards = [];
  s.eventPlacements = eventCards.map(({ id, printedVp }) => ({
    eventCardId: 'event.waxing_moon_ritual.' + id, locationId: 'shinto',
    visibility: { scope: 'public' }, victoryPoints: printedVp,
  }));
  return s;
}

const expectedPrintedDelta = (rows: Event[]) => rows.reduce(
  (a, { printedVp }) => a + (printedVp <= 2 ? 2 : printedVp >= 4 ? -2 : 0), 0);

it('same native result and same card count cannot distinguish the two printed rewards', () => {
  const left = [events[0], events[1], events[4]];
  const right = [events[1], events[2], events[3]];
  const facts = (rows: Event[]) => {
    const s = board(rows);
    // This probe isolates the production scoring facts, not a full Session turn.
    delete s.abilityRuntime;
    const result = resolveBattlefield(s, { battlefieldId: 'shinto', participants: [{ playerId: 'p1', totalPower: 8 }, { playerId: 'p2', totalPower: 8 }] }).nextState.battleResults[0]!;
    return { count: s.eventPlacements.length, eventVp: result.eventVpPool,
      ordinaryVp: result.baseVpPerWinner, winners: result.winnerPlayerIds };
  };
  expect(facts(left)).toEqual(facts(right));
  expect(facts(left)).toMatchObject({ count: 3, eventVp: 7, winners: ['p1', 'p2'] });
  expect([expectedPrintedDelta(left), expectedPrintedDelta(right)]).toEqual([2, 4]);
});

it('existing count_cards never visits battlefield event placements', () => {
  const s = board([events[0], events[1], events[4]]);
  const n = s.eventPlacements.length;
  const ownerCount = { op: 'count_cards', zone: 'event_battlefield', owner: 'controller', constraints: [] };
  const publicCount = { op: 'count_cards', scope: 'public_board', constraints: [] };
  expect(evaluateFormula(ownerCount, s, 'p1', 'probe').value).toBe(0);
  expect(evaluateFormula(publicCount, s, 'p1', 'probe').value).toBe(0);
  expect(s.eventPlacements).toHaveLength(n);
});
