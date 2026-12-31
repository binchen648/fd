import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns, skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { CHLOE_S1, CHLOE_S2, CHLOE_PROJECTION_ABILITY, hasChloeProjectionMagicActive } from '../../src/ability/chloe-abilities';
import { isHistoricalAmakusaCopiedSource } from '../../src/ability/amakusa-linked-copy';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { finishOpening, humans, dispatch, playPair, activate, choose } from '../acceptance/seven-roster-test-helpers';
import { clean } from './roche-draw-test-helpers';

type Session = ReturnType<typeof createMatchSession>;
function action(room: Session, actor: string, round: number) {
  const state = room.state;
  advanceAbilityPhase(state, 'action', round);
  state.round.prioritySeat = state.players.find(p => p.id === actor)!.seat;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  delete state.currentSituationCardId;
  delete state.currentSituationColorToken;
  Object.assign(state.modeState!, { cardPlayForbids: [], closedLocations: [] });
  delete state.modeState?.actionTurns;
  for (const p of state.players) {
    p.locationId = p.id === actor ? 'shinto' : 'magic_workshop';
    p.mana = 16;
  }
  refreshDerivedCardPlayForbids(state);
  initializeActionTurns(state);
  dispatch(room, actor, { type: 'skip_normal_move' });
}

it('Amakusa can actually activate the full-text copy of Projection Magic from a revealed Chloe', () => {
  const room = createMatchSession({
    seed: 17, preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: humans,
    startingMasterIds: ['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds: ['servant.achilles','servant.chloe','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea'],
  });
  finishOpening(room); clean(room);
  const state = room.state;
  expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(1);
  action(room, 'p2', 1);
  playPair(room, 'p2', 'p2-' + CHLOE_S1); clean(room);
  const original = state.cards.find(c => c.instanceId === 'p2-' + CHLOE_S2)!;
  expect(original.zone).toBe('skill');
  expect(skillCurrentlyFaceUp(state, original)).toBe(true);
  action(room, 'p1', 2);
  const leader = 'p1-master.amakusa.skill.s1a';
  activate(room, 'p1', leader, 'amakusa.s1a.copy');
  expect(state.abilityRuntime!.pendingDecision?.candidates).toContain(original.instanceId);
  choose(room, 'p1', [original.instanceId]);
  const copy = state.cards.find(c => c.definitionId === CHLOE_S2 && c.generatedBy === leader)!;
  expect(copy).toBeDefined();
  playPair(room, 'p1', copy.instanceId); clean(room);
  expect(isHistoricalAmakusaCopiedSource(state,'p1',copy.instanceId,CHLOE_S2,2,state.abilityRuntime!.events.length)).toBe(true);
  activate(room, 'p1', copy.instanceId, CHLOE_PROJECTION_ABILITY);
  expect(hasChloeProjectionMagicActive(state, 'p1')).toBe(true);
  expect(hasChloeProjectionMagicActive(state, 'p2')).toBe(false);
}, 60000);
