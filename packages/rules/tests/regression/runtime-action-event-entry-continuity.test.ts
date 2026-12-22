import { describe, expect, it } from 'vitest';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { neutralEventPowerAdds, TURNING_FORTUNE_ACTION } from '../../src/ability/event-rule';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { SUPERIOR_COPY } from '../../src/ability/superior-firepower';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const HUMAN_SEATS = ['p1','p2','p3','p4','p5','p6','p7'];
const SERVANTS = ['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt',
  'servant.ereshkigal','servant.tomoe','servant.kintoki'];
const SUPERIOR = 'event.moon_holy_grail.superior_firepower';
const FORTUNE = 'event.moon_holy_grail.turning_fortune';
const SWIFT = 'event.midsummer.swift_writing';
const SAINT = 'event.midsummer.my_favorite_saint';
type Session = ReturnType<typeof createMatchSession>;
const PLAYER = 'p1';
const OPPONENT = 'p2';
const SPECTATOR = 'spectator:event-continuity';
const targetId = 'continuity-print-attack';
const privateId = 'continuity-private-special';

function setupEvent(eventId: string) {
  const auth = { persistenceSecret: 'native-action-event-continuity', persistenceScope: eventId };
  const eventPoolId = eventId.startsWith('event.midsummer.') ? 'event-set.midsummer' : 'event-set.moon_holy_grail';
  const session = afterKiritsuguSetup(createMatchSession({ ...auth, seed: 73, humanPlayerIds: HUMAN_SEATS,
    startingServantIds: SERVANTS, eventPoolId }));
  const state = session.state;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  Object.assign(state.modeState!, { closedLocations: [], cardPlayForbids: [], movementLocks: [] });
  for (const player of state.players) player.locationId = player.id === PLAYER ? 'miyama_town' : 'magic_workshop';
  state.eventDeck = [eventId, ...(state.eventDeck ?? []).filter(id => id !== eventId)];
  // Use the same draw, catalogue mirror and instance registration as a real opening.
  (session as unknown as { placeEvent(state: Session['state'], location: 'miyama_town', face: 'public'): void })
    .placeEvent(state, 'miyama_town', 'public');
  advanceAbilityPhase(state, 'action');
  state.round.prioritySeat = 1;
  const placement = state.eventPlacements.find(candidate => candidate.eventCardId === eventId)!;
  expect(placement).toMatchObject({ locationId: 'miyama_town', visibility: { scope: 'public' }, battleModifiers: [] });
  expect(placement.ruleInstanceId).toBeTruthy();
  return { session, auth, ruleId: placement.ruleInstanceId! };
}

function addCard(session: Session, instanceId: string, definitionId: string, zone: 'hand' | 'deck' | 'attack_area') {
  const state = session.state;
  state.cards.push({ instanceId, definitionId, ownerPlayerId: PLAYER, controllerPlayerId: PLAYER, zone,
    visibility: zone === 'attack_area' ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: PLAYER } });
  if (zone === 'attack_area') state.abilityRuntime!.cardState[instanceId] =
    { active: true, faceDown: false, playedRound: state.round.roundNumber, playedAtSequence: 100 };
}

type Activation = Extract<ReturnType<Session['getClientProjection']>['view']['legalActions'][number], { type: 'activate_ability' }>;
function offers(session: Session, viewer: string, abilityId: string): Activation[] {
  return session.getClientProjection(viewer).view.legalActions.filter((action): action is Activation =>
    action.type === 'activate_ability' && action.abilityId === abilityId);
}
function onlyOwnerOffer(session: Session, abilityId: string, ruleId: string): Activation {
  const commands = offers(session, PLAYER, abilityId);
  expect(commands).toHaveLength(1);
  expect(commands[0]).toMatchObject({ cardInstanceId: ruleId, eventSource: { locationId: 'miyama_town' } });
  for (const viewer of [OPPONENT, SPECTATOR]) expect(offers(session, viewer, abilityId)).toEqual([]);
  expect(session.dispatchPlayerAction(OPPONENT, commands[0]!).ok).toBe(false);
  return commands[0]!;
}
function assertSpent(session: Session, action: Activation) {
  expect(offers(session, PLAYER, action.abilityId)).toEqual([]);
  expect(session.dispatchPlayerAction(PLAYER, action).ok).toBe(false);
}

describe('formal action events keep their authority through signed restore', () => {
  it('copies one printed special basic attack via Superior Firepower and does not replay the copy', () => {
    const { session, auth, ruleId } = setupEvent(SUPERIOR);
    addCard(session, targetId, 'basic.luck', 'attack_area');
    session.state.abilityRuntime!.cardState[targetId]!.permanentPowerBonus = 7;
    const command = onlyOwnerOffer(session, SUPERIOR_COPY, ruleId);
    expect(command.eventSource?.attackInstanceId).toBe(targetId);
    const mana = () => session.state.players[0]!.mana;
    const beforeMana = mana();
    expect(session.dispatchPlayerAction(PLAYER, command).ok).toBe(true);
    expect(mana()).toBe(beforeMana);

    const getCopies = (match: Session) => match.state.cards.filter(card => card.generatedBy === ruleId);
    const copies = getCopies(session);
    expect(copies).toHaveLength(1);
    const copy = copies[0]!;
    expect(copy).toMatchObject({ definitionId: 'basic.luck', ownerPlayerId: PLAYER, zone: 'attack_area' });
    expect(copy.instanceId).not.toBe(targetId);
    const restored = restoreMatchSession(session.serializeSession(), auth);
    const physical = restored.state.abilityRuntime!.cardState[copy.instanceId]!;
    expect(physical).toMatchObject({ active: true, paidManaOnPlay: 0, temporaryAttack: { basePower: 4, copiedFrom: targetId, basic: true } });
    expect(physical.permanentPowerBonus).toBeUndefined();
    assertSpent(restored, command);
    expect(getCopies(restored)).toEqual(copies);
  });

  it('draws then discards once via Turning Fortune and preserves the +2 through signed restore', () => {
    const { session, auth, ruleId } = setupEvent(FORTUNE);
    const state = session.state;
    for (const card of state.cards) if (card.ownerPlayerId === PLAYER && card.zone === 'hand') card.zone = 'deck';
    addCard(session, 'continuity-fortune-hand', 'basic.magecraft.2', 'hand');
    addCard(session, 'continuity-fortune-draw', 'basic.magecraft.3', 'deck');
    // The next card comes from the first eligible physical deck entry.
    state.cards.unshift(state.cards.pop()!);
    addCard(session, targetId, 'basic.magecraft.3', 'attack_area');
    const command = onlyOwnerOffer(session, TURNING_FORTUNE_ACTION, ruleId);
    expect(session.dispatchPlayerAction(PLAYER, command).ok).toBe(true);
    const restored = restoreMatchSession(session.serializeSession(), auth);
    const chosen = restored.state.cards.filter(card =>
      ['continuity-fortune-hand', 'continuity-fortune-draw'].includes(card.instanceId));
    expect(chosen.map(card => card.zone).sort()).toEqual(['discard', 'hand']);
    const effects = (match: Session) => neutralEventPowerAdds(match.state,
      match.state.eventPlacements.find(row => row.ruleInstanceId === ruleId)!, PLAYER,
      [{ instanceId: targetId, tags: ['\u9b54\u672f'] }], true, () => 0);
    expect(effects(restored).map(effect => effect.amount)).toEqual([2]);
    const stock = restored.state.cards.map(card => [card.instanceId, card.zone]);
    assertSpent(restored, command);
    expect(restored.state.cards.map(card => [card.instanceId, card.zone])).toEqual(stock);
    expect(effects(restored).map(effect => effect.amount)).toEqual([2]);
  });

  it.each([
    [SWIFT, SWIFT + '.exchange-special-basic-for-preparation', 'basic.luck', 'basic.preparation'],
    [SAINT, SAINT + '.exchange-special-basic-for-luck', 'basic.preparation', 'basic.luck'],
  ] as const)('%s recovers the private choice once and cannot exchange again', (eventId, abilityId, original, reward) => {
    const { session, auth, ruleId } = setupEvent(eventId);
    addCard(session, privateId, original, 'hand');
    addCard(session, 'continuity-second-eligible-card', original, 'hand');
    const command = onlyOwnerOffer(session, abilityId, ruleId);
    expect(session.dispatchPlayerAction(PLAYER, command).ok).toBe(true);
    const pending = session.state.abilityRuntime!.pendingDecision!;
    expect(pending).toMatchObject({ controllerId: PLAYER, candidates: expect.arrayContaining([privateId]) });
    for (const viewer of [OPPONENT, SPECTATOR]) {
      const raw = JSON.stringify(session.getClientProjection(viewer));
      expect(raw).not.toContain(privateId);
      expect(raw).not.toContain('continuity-second-eligible-card');
    }
    const restored = restoreMatchSession(session.serializeSession(), auth);
    const choice = restored.state.abilityRuntime!.pendingDecision!;
    expect(choice.id).toBe(pending.id);
    const select = { type: 'choose_target', decisionId: choice.id, selectedIds: [privateId] } as const;
    const commandChoice = { ...select, selectedIds: [...select.selectedIds] };
    expect(restored.dispatchPlayerAction(OPPONENT, commandChoice).ok).toBe(false);
    expect(restored.dispatchPlayerAction(PLAYER, commandChoice).ok).toBe(true);

    const after = restoreMatchSession(restored.serializeSession(), auth);
    expect(after.state.cards.find(card => card.instanceId === privateId)?.zone).toBe('removed_from_game');
    expect(after.state.cards.find(card => card.instanceId === 'continuity-second-eligible-card')?.zone).toBe('hand');
    const rewards = () => after.state.cards.filter(card => card.generatedBy === ruleId && card.definitionId === reward);
    expect(rewards()).toHaveLength(1);
    expect(rewards()[0]?.zone).toBe('hand');
    expect(after.dispatchPlayerAction(PLAYER, commandChoice).ok).toBe(false);
    assertSpent(after, command);
    expect(rewards()).toHaveLength(1);
  });
});

import { addPhaseSeal } from './phase-gate-fixture';

it('shared gate rechecks a summer exchange before spending and allows cancellation', () => {
  const { session, ruleId } = setupEvent(SWIFT);
  addCard(session, privateId, 'basic.luck', 'hand');
  const command = onlyOwnerOffer(session, SWIFT + '.exchange-special-basic-for-preparation', ruleId);
  expect(session.dispatchPlayerAction(PLAYER, command).ok).toBe(true);
  const decisionId = session.getPlayerView(PLAYER).pendingDecision!.id;
  addPhaseSeal(session.state, PLAYER);
  const before = structuredClone(session.state);
  const choice = { type: 'choose_target' as const, decisionId, selectedIds: [privateId] };
  expect(session.dispatchPlayerAction(PLAYER, choice).ok).toBe(false);
  expect(session.state).toEqual(before);
  expect(session.dispatchPlayerAction(PLAYER, { ...choice, selectedIds: [] }).ok).toBe(true);
  expect(offers(session, PLAYER, command.abilityId)).toEqual([]);
  expect(session.dispatchPlayerAction(PLAYER, command).ok).toBe(false);
});

it.each([
  [SUPERIOR, SUPERIOR_COPY],
  [FORTUNE, TURNING_FORTUNE_ACTION],
  [SAINT, SAINT + '.exchange-special-basic-for-luck'],
  [SWIFT, SWIFT + '.exchange-special-basic-for-preparation'],
])('shared gate removes the %s offer and blocks direct submission', (event, ability) => {
  const { session, ruleId } = setupEvent(event);
  addCard(session, privateId, event === SAINT ? 'basic.preparation' : 'basic.luck', 'hand');
  addCard(session, targetId, event === SUPERIOR ? 'basic.luck' : 'basic.magecraft.3', 'attack_area');
  const command = onlyOwnerOffer(session, ability, ruleId);
  addPhaseSeal(session.state, PLAYER);
  const before = structuredClone(session.state);
  expect(offers(session, PLAYER, ability)).toEqual([]);
  expect(session.dispatchPlayerAction(PLAYER, command).ok).toBe(false);
  expect(session.state).toEqual(before);
});

it('Superior Firepower only targets special basic attacks (rejects non-special basic attacks and non-basic cards)', () => {
  const { session, ruleId } = setupEvent(SUPERIOR);
  addCard(session, targetId + ':mage', 'basic.magecraft.3', 'attack_area');
  expect(offers(session, PLAYER, SUPERIOR_COPY)).toEqual([]);
  const nonBasic = session.state.cards.find(c => c.ownerPlayerId === PLAYER && c.definitionId.includes('.skill.'));
  if (nonBasic) {
    nonBasic.zone = 'attack_area';
    nonBasic.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[nonBasic.instanceId] = { active: true, faceDown: false, playedRound: session.state.round.roundNumber, playedAtSequence: 101 };
    expect(offers(session, PLAYER, SUPERIOR_COPY)).toEqual([]);
  }
  addCard(session, targetId, 'basic.luck', 'attack_area');
  const cmd = onlyOwnerOffer(session, SUPERIOR_COPY, ruleId);
  expect(cmd.eventSource?.attackInstanceId).toBe(targetId);
});
