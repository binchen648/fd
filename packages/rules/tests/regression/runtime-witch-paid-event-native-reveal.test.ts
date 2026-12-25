import { describe, expect, it } from 'vitest';
import { createPostOpeningSession } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { neutralEventPowerAdds } from '../../src/ability/event-rule';
import { WITCH_EVENT_UPGRADE, witchPaidPowerSpec } from '../../src/ability/witch-paid-event-power';
import { projectCurrentPlayerPowerBreakdowns, resolveBattlefield } from '../../src/core/combat-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const humanPlayerIds = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const startingServantIds = ['servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt',
  'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'];
const auth = { persistenceSecret: 'witch-real-reveal-regression', persistenceScope: 'witch-native' };
type Session = ReturnType<typeof createMatchSession>;
type Placement = Session['state']['eventPlacements'][number];
type Row = NonNullable<Placement['battleModifiers']>[number];

function choose(session: Session, command: Parameters<Session['dispatchPlayerAction']>[1]) {
  const result = session.dispatchPlayerAction('p1', command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}

function nativeFixture(slug: string, attackPrefix: string, hiddenAtActionStart = false) {
  const session = createPostOpeningSession({ ...auth, seed: 73, humanPlayerIds,
    startingServantIds, eventPoolId: 'event-set.witch_on_the_holy_night' });
  const state = session.state;
  if (hiddenAtActionStart) advanceAbilityPhase(state, 'advance', state.round.roundNumber, undefined, 'advance_entry');
  const player = state.players.find(participant => participant.id === 'p1')!;
  const location = hiddenAtActionStart ? 'shinto' : 'miyama_town';
  for (const participant of state.players) participant.locationId = participant.id === player.id ? location : 'magic_workshop';
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  Object.assign(state.modeState!, { closedLocations: [], cardPlayForbids: [], movementLocks: [] });
  const eventId = 'event.witch_on_the_holy_night.' + slug;
  state.eventDeck = [eventId, ...(state.eventDeck ?? []).filter(id => id !== eventId)];
  // Use the actual production draw/placement path: it attaches the legacy catalogue
  // modifier and registers the compiled instance. Do not construct the duplicate.
  const runtime = session as unknown as {
    placeEvent(state: Session['state'], location: 'miyama_town' | 'shinto', visibility: 'public' | 'hidden'): void;
    finishActionReveal(): void;
  };
  runtime.placeEvent(state, location, hiddenAtActionStart ? 'hidden' : 'public');
  if (hiddenAtActionStart) {
    expect(state.eventPlacements[0]?.visibility.scope).toBe('hidden_until_trigger');
    expect(session.getClientProjection('spectator:witch').view.legalActions).toEqual([]);
    advanceAbilityPhase(state, 'action', state.round.roundNumber, undefined, 'action_reveal_entry');
    runtime.finishActionReveal();
    // Action entry now exposes the real Chaldeas response; keep the drawn event.
    const olga = state.players.find(participant => participant.masterCardId === 'master.olga-marie')!;
    const decline = session.getPlayerView(olga.id).legalActions.find(action => action.type === 'decline_this_window');
    expect(decline).toBeDefined();
    const result = session.dispatchPlayerAction(olga.id, decline!);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  } else advanceAbilityPhase(state, 'action');
  state.round.prioritySeat = player.seat;
  let placed = state.eventPlacements.find(row => row.eventCardId === eventId)!;
  expect(placed).toMatchObject({ visibility: { scope: 'public' }, locationId: location,
    ruleInstanceId: expect.any(String) });
  const spec = witchPaidPowerSpec(state.abilityRuntime!.pack.eventRules?.[eventId])!;
  expect(spec).toBeDefined();
  const mirror = { sourceId: eventId, targetTag: spec.attribute, value: 1, condition: 'has_attribute' } as const;
  expect(placed.battleModifiers).toEqual([mirror]);

  // Seed two legal printed attacks into the hand; activate them using the
  // same public stage/confirm commands used by an ordinary player.
  const attacks = [2, 3].map((power, index) => ({
    instanceId: 'native-witch-attack-' + index, definitionId: 'basic.' + attackPrefix + '.' + power,
    ownerPlayerId: player.id, controllerPlayerId: player.id, zone: 'hand' as const,
    visibility: { scope: 'owner_only' as const, ownerPlayerId: player.id },
  }));
  for (const card of attacks) expect(state.abilityRuntime!.pack.cards[card.definitionId]).toBeDefined();
  state.cards.push(...attacks);
  player.mana = 14;
  choose(session, { type: 'skip_normal_move' });
  for (const card of attacks) choose(session, { type: 'stage_attack_card', cardInstanceId: card.instanceId });
  choose(session, { type: 'confirm_staged_attack' });
  state.players.find(current => current.id === player.id)!.mana = 4;
  placed = state.eventPlacements.find(row => row.eventCardId === eventId)!;
  expect(attacks.map(card => state.cards.find(current => current.instanceId === card.instanceId)?.zone)).toEqual(['attack_area', 'attack_area']);
  return { session, placed, mirror, spec, eventId, attacks, power: (match: Session) =>
    projectCurrentPlayerPowerBreakdowns(match.state, ['p1']).p1!.effectivePower };
}

const offered = (session: Session, viewer = 'p1') => session.getClientProjection(viewer).view.legalActions.filter(action =>
  action.type === 'activate_ability' && action.abilityId === WITCH_EVENT_UPGRADE);
const mana = (session: Session) => session.state.players.find(player => player.id === 'p1')!.mana;

describe('native Witch event placement and paid power share one additive authority', () => {
  it.each([
    ['magic_bullet', 'magecraft', false],
    ['seam_rip', 'strength', false],
    ['side_kick', 'agility', true],
  ] as const)('%s offers two physical attacks and pays one exact +1→+3 delta', (slug, prefix, hiddenAtActionStart) => {
    const { session, placed, attacks, spec, eventId, power } = nativeFixture(slug, prefix, hiddenAtActionStart);
    const ids = attacks.map(card => card.instanceId).sort();
    const before = power(session);
    const withoutEvent = projectCurrentPlayerPowerBreakdowns({ ...session.state, eventPlacements: [] }, ['p1']).p1!.effectivePower;
    expect(before).toBe(withoutEvent + 2);
    const battlefieldPower = (match: Session) => {
      const state = structuredClone(match.state);
      const battlefieldId = placed.locationId;
      if (battlefieldId !== 'miyama_town' && battlefieldId !== 'shinto') throw Error('unexpected event fixture battlefield');
      advanceAbilityPhase(state, 'battle');
      return resolveBattlefield(state, { battlefieldId }).nextState.battleResults.at(-1)
        ?.participantBreakdowns.find(participant => participant.playerId === 'p1')?.effectivePower;
    };
    const beforeBattle = battlefieldPower(session);
    expect(beforeBattle).toBeDefined();
    const rows = offered(session);
    expect(rows.map(row => row.type === 'activate_ability' ? row.eventSource?.attackInstanceId : '').sort()).toEqual(ids);
    for (const viewer of ['p2', 'spectator:witch']) expect(offered(session, viewer)).toEqual([]);
    const selected = rows.find(row => row.type === 'activate_ability' && row.eventSource?.attackInstanceId === ids[0])!;
    expect(session.dispatchPlayerAction('p2', selected).ok).toBe(false);
    expect(mana(session)).toBe(4);
    const amounts = (match: Session) => neutralEventPowerAdds(match.state,
      match.state.eventPlacements.find(row => row.eventCardId === eventId)!, 'p1',
      ids.map(instanceId => ({ instanceId, tags: [spec.attribute] })), true, () => 0)
      .filter(row => row.modifierId === spec.modifierId).map(row => row.amount);
    expect(amounts(session)).toEqual([1, 1]);
    choose(session, selected);
    expect(mana(session)).toBe(3);
    expect(power(session)).toBe(before + 2);
    expect(amounts(session)).toEqual([3, 1]);
    expect(session.dispatchPlayerAction('p1', selected).ok).toBe(false);
    expect(mana(session)).toBe(3);

    const restored = restoreMatchSession(session.serializeSession(), auth);
    expect(restored.state.eventPlacements.find(row => row.ruleInstanceId === placed.ruleInstanceId)?.battleModifiers)
      .toEqual(placed.battleModifiers);
    expect(amounts(restored)).toEqual([3, 1]);
    expect(power(restored)).toBe(before + 2);
    expect(battlefieldPower(restored)).toBe(beforeBattle! + 2);
    expect(mana(restored)).toBe(3);
    expect(restored.dispatchPlayerAction('p1', selected).ok).toBe(false);
    expect(offered(restored).map(row => row.type === 'activate_ability' && row.eventSource?.attackInstanceId)).toEqual([ids[1]]);
  });

  it.each(['wrong-tag', 'wrong-amount', 'extra-row', 'extra-key', 'missing-canonical'] as const)(
    'leaves a non-equivalent %s legacy placement on its existing path', variation => {
      const { session, placed, mirror, attacks, spec, eventId, power } = nativeFixture('magic_bullet', 'magecraft');
      const base = projectCurrentPlayerPowerBreakdowns({ ...session.state, eventPlacements: [] }, ['p1']).p1!.effectivePower;
      const rt = session.state.abilityRuntime!;
      let expectedLegacyAdd = 2;
      let rows: Row[] = [mirror];
      if (variation === 'wrong-tag') { rows = [{ ...mirror, targetTag: 'other' }]; expectedLegacyAdd = 0; }
      if (variation === 'wrong-amount') { rows = [{ ...mirror, value: 2 }]; expectedLegacyAdd = 4; }
      if (variation === 'extra-row') { rows = [mirror, { ...mirror, value: 2 }]; expectedLegacyAdd = 6; }
      if (variation === 'extra-key') rows = [{ ...mirror, futureMeaning: true } as Row];
      if (variation === 'missing-canonical') delete rt.pack.eventRules![eventId];
      placed.battleModifiers = rows;
      expect(offered(session)).toEqual([]);
      expect(neutralEventPowerAdds(session.state, placed, 'p1',
        attacks.map(card => ({ instanceId: card.instanceId, tags: [spec.attribute] })), true, () => 0)).toEqual([]);
      expect(power(session)).toBe(base + expectedLegacyAdd);
    });
});

import { addPhaseSeal } from './phase-gate-fixture';

it.each([['magic_bullet','magecraft'], ['seam_rip','strength'], ['side_kick','agility']])(
  'shared gate prevents stale %s upgrades without spending mana', (slug, prefix) => {
    const { session } = nativeFixture(slug, prefix);
    const command = offered(session)[0]!;
    expect(command).toBeDefined();
    addPhaseSeal(session.state, 'p1');
    const before = structuredClone(session.state);
    expect(offered(session)).toEqual([]);
    expect(session.dispatchPlayerAction('p1', command).ok).toBe(false);
    expect(session.state).toEqual(before);
  });
