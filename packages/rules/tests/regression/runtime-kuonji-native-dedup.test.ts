import { describe, expect, it } from 'vitest';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { neutralEventPowerAdds } from '../../src/ability/event-rule';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { projectCurrentPlayerPowerBreakdowns, resolveBattlefield } from '../../src/core/combat-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const KUONJI = 'event.witch_on_the_holy_night.kuonji_mansion';
const MAGIC_BULLET = 'event.witch_on_the_holy_night.magic_bullet';
const PLAYER = 'p1';
const LOCATION = 'miyama_town';
const TWIN = 'native-kuonji-twin-flowers';
const MAGECRAFT = 'native-kuonji-magecraft';
const HEROES = ['servant.musashi', 'servant.drake', 'servant.achilles', 'servant.artoria-alt',
  'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'];
const humanPlayerIds = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const auth = { persistenceSecret: 'kuonji-native-reveal-proof', persistenceScope: 'kuonji-native' };
type Session = ReturnType<typeof createMatchSession>;
type State = Session['state'];

function fixture(eventId?: string) {
  const session = afterKiritsuguSetup(createMatchSession({ ...auth, seed: 73, humanPlayerIds,
    startingServantIds: HEROES, eventPoolId: 'event-set.witch_on_the_holy_night' }));
  const state = session.state;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  Object.assign(state.modeState!, { closedLocations: [], cardPlayForbids: [], movementLocks: [] });
  for (const participant of state.players) participant.locationId = participant.id === PLAYER ? LOCATION : 'magic_workshop';
  if (eventId) {
    state.eventDeck = [eventId, ...(state.eventDeck ?? []).filter(id => id !== eventId)];
    // The production opening's draw/placement method attaches the catalogue rows
    // and registers the public event. Do not install those rows in the fixture.
    (session as unknown as { placeEvent(state: State, location: typeof LOCATION, face: 'public'): void })
      .placeEvent(state, LOCATION, 'public');
  }
  advanceAbilityPhase(state, 'action');
  state.round.prioritySeat = 1;
  state.players[0]!.mana = 14;
  for (const [instanceId, definitionId] of [[TWIN, 'card.x-musashi-twin-flowers'], [MAGECRAFT, 'basic.magecraft.3']]) {
    state.cards.push({ instanceId: instanceId!, definitionId: definitionId!, ownerPlayerId: PLAYER,
      controllerPlayerId: PLAYER, zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: PLAYER } });
  }
  const play = (command: Parameters<Session['dispatchPlayerAction']>[1]) => {
    const result = session.dispatchPlayerAction(PLAYER, command);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  };
  play({ type: 'skip_normal_move' });
  play({ type: 'stage_attack_card', cardInstanceId: TWIN });
  play({ type: 'stage_attack_card', cardInstanceId: MAGECRAFT });
  play({ type: 'confirm_staged_attack' });
  expect(state.cards.filter(card => card.instanceId === TWIN || card.instanceId === MAGECRAFT)
    .map(card => [card.zone, card.visibility.scope])).toEqual([['attack_area', 'public'], ['attack_area', 'public']]);
  return session;
}

const power = (state: State) => projectCurrentPlayerPowerBreakdowns(state, [PLAYER])[PLAYER]!.effectivePower;
const battlePower = (state: State) => {
  const battle = structuredClone(state);
  advanceAbilityPhase(battle, 'battle');
  return resolveBattlefield(battle, { battlefieldId: LOCATION }).nextState.battleResults.at(-1)
    ?.participantBreakdowns.find(participant => participant.playerId === PLAYER)?.effectivePower;
};

function canonical(state: State, eventId: string) {
  const placement = state.eventPlacements.find(row => row.eventCardId === eventId)!;
  return neutralEventPowerAdds(state, placement, PLAYER, [
    { instanceId: TWIN, tags: ['\u529b\u91cf', '\u8fc5\u6377'] },
    { instanceId: MAGECRAFT, tags: ['\u9b54\u672f'] },
  ], true, () => 0);
}

describe('native Kuonji placement adds exactly one per matching physical attack', () => {
  it('deduplicates the native four-row legacy mirror across action, restore and battle', () => {
    const control = fixture();
    const session = fixture(KUONJI);
    const placement = session.state.eventPlacements.find(row => row.eventCardId === KUONJI)!;
    expect(placement).toMatchObject({ visibility: { scope: 'public' }, ruleInstanceId: expect.any(String) });
    expect(placement.battleModifiers).toHaveLength(4);
    expect(placement.battleModifiers?.map(row => row.value)).toEqual([1, 1, 1, 1]);
    expect(power(session.state)).toBe(power(control.state) + 2);
    const expected = [{ instanceId: TWIN, amount: 1 }, { instanceId: MAGECRAFT, amount: 1 }];
    expect(canonical(session.state, KUONJI).map(({ instanceId, amount }) => ({ instanceId, amount }))).toEqual(expected);

    const loaded = restoreMatchSession(session.serializeSession(), auth);
    expect(loaded.state.eventPlacements.find(row => row.ruleInstanceId === placement.ruleInstanceId)?.battleModifiers)
      .toEqual(placement.battleModifiers);
    expect(canonical(loaded.state, KUONJI).map(({ instanceId, amount }) => ({ instanceId, amount }))).toEqual(expected);
    expect(power(loaded.state)).toBe(power(control.state) + 2);
    const baselineBattle = battlePower(control.state);
    expect(baselineBattle).toBeDefined();
    const normalBattle = battlePower(session.state);
    expect(normalBattle).toBe(baselineBattle! + 2);
    expect(battlePower(loaded.state)).toBe(normalBattle);
  });

  it('leaves a non-equivalent Kuonji legacy bundle in the legacy reader', () => {
    const control = fixture();
    const session = fixture(KUONJI);
    const placement = session.state.eventPlacements.find(row => row.eventCardId === KUONJI)!;
    const legacy = placement.battleModifiers!;
    placement.battleModifiers = legacy.map((row, index) => index === 0 ? { ...row, value: 2 } : row);
    expect(canonical(session.state, KUONJI)).toEqual([]);
    // Not an identical mirror: keep all authored legacy addends, do not replace the changed +2.
    expect(power(session.state)).toBe(power(control.state) + 4);
  });

  it('does not change the separately migrated single-row Magic Bullet reader', () => {
    const control = fixture();
    const session = fixture(MAGIC_BULLET);
    const placement = session.state.eventPlacements.find(row => row.eventCardId === MAGIC_BULLET)!;
    expect(placement.battleModifiers).toHaveLength(1);
    expect(canonical(session.state, MAGIC_BULLET).map(({ instanceId, amount }) => ({ instanceId, amount })))
      .toEqual([{ instanceId: MAGECRAFT, amount: 1 }]);
    expect(power(session.state)).toBe(power(control.state) + 1);
  });
});
