import { beforeAll, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import {
  SEI,
  SEI_PILLOW_BOOK_ABILITY,
  SEI_S1,
  SEI_S2,
  SEI_S3,
  isHistoricalSeiSource,
} from '../../src/ability/sei-shonagon-abilities';
import { finishOpening, humans, dispatch, playPair } from '../acceptance/seven-roster-test-helpers';
import { targetNativeLateServant } from '../acceptance/late-servant-seed';

const auth = { persistenceSecret: 'sei-book-native-history', persistenceScope: 'sei-book-native-history' };

function action(room: ReturnType<typeof createMatchSession>, round: number) {
  const s = room.state;
  advanceAbilityPhase(s, 'action', round);
  s.round.prioritySeat = 1;
  s.round.startingSeat = 1;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
  s.currentSituationCardId = 'situation.turning_point';
  delete s.currentSituationColorToken;
  refreshDerivedCardPlayForbids(s);
  for (const p of s.players) {
    p.vp = p.id === 'p2' ? 35 : 13;
    p.locationId = 'magic_workshop';
  }
  s.players[0]!.locationId = 'miyama_town';
  s.players[0]!.mana = 20;
  if (round === 7) s.players[0]!.commandSpells = 1;
  initializeActionTurns(s);
}

function settle(room: ReturnType<typeof createMatchSession>) {
  const s = room.state;
  Object.assign(s.round, { activePhase: 'battle', startingSeat: 1, prioritySeat: 7 });
  for (const p of s.players) p.locationId = 'magic_workshop';
  expect(room.passPriority('p7').ok).toBe(true);
  expect(room.state.round.activePhase).toBe('round_end');
}

let replaced: ReturnType<ReturnType<typeof createMatchSession>['serializeSession']>;

beforeAll(() => {
  const r = targetNativeLateServant(SEI, 77, seed => {
    const room = createMatchSession({
      ...auth,
      seed,
      preserveRosterOrder: true,
      randomizeInitialSeats: false,
      humanPlayerIds: humans,
      startingMasterIds: ['master.shinji', 'master.sakura', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
      startingServantIds: ['servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.tomoe', 'servant.kintoki', 'servant.jeanne', 'servant.medea'],
    });
    finishOpening(room);
    action(room, 7);
    dispatch(room, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'p1-master.shinji.command-spell',
      abilityId: 'command-spell.gain-mana',
    });
    return room;
  }, settle);
  expect(r.state.players[0]!.servantCardId).toBe(SEI);
  replaced = r.serializeSession();
});

it('authenticates genuine Book replacement into Sei Shonagon for S1/S2/S3, rejects forged slots, and activates Pillow Book', () => {
  const r = restoreMatchSession(replaced, auth);
  const s1 = r.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === SEI_S1)!;
  const s2 = r.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === SEI_S2)!;
  const s3 = r.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === SEI_S3)!;
  expect(s1.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);
  expect(s2.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);
  expect(s3.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);

  expect(isHistoricalSeiSource(r.state, s3.instanceId, SEI_S3, 'p1', 8, r.state.abilityRuntime!.events.length)).toBe(true);
  expect(isHistoricalSeiSource(r.state, s3.instanceId, SEI_S3, 'p2', 8, r.state.abilityRuntime!.events.length)).toBe(false);

  const bad = structuredClone(r.state);
  const forged = bad.abilityRuntime!.events.find(e => e.type === 'servant_replaced' && e.details?.servantDefinitionId === SEI)!;
  const slots = JSON.parse(forged.details!.skillInstances!);
  slots[2][0] = 'servant-replace-skill-999999';
  forged.details!.skillInstances = JSON.stringify(slots);
  expect(isHistoricalSeiSource(bad, s3.instanceId, SEI_S3, 'p1', 8, bad.abilityRuntime!.events.length)).toBe(false);

  action(r, 8);
  r.state.players[0]!.locationId = 'miyama_town';
  r.state.players[1]!.locationId = 'miyama_town';
  dispatch(r, 'p1', { type: 'skip_normal_move' });
  playPair(r, 'p1', s3.instanceId);

  advanceAbilityPhase(r.state, 'combat', 8);
  r.state.round.prioritySeat = 1;
  const res = r.dispatchPlayerAction('p1', {
    type: 'activate_ability',
    cardInstanceId: s3.instanceId,
    abilityId: SEI_PILLOW_BOOK_ABILITY,
  });
  expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  expect(r.state.cards.some(c => c.ownerPlayerId === 'p2' && c.definitionId === SEI_S1 && c.zone === 'skill')).toBe(true);
}, 15_000);
