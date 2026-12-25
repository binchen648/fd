import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand } from '../../src/ability/types';
import { createPostOpeningSession, humans, referenceSevenServants, rejectAtomically } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'vlad-extra-play-contract', persistenceScope: 'formal-kazikli-bey' };
const abilityId = 'sc-vlad-2.kazikli-bey';
type Room = ReturnType<typeof createPostOpeningSession>;

function send(room: Room, command: AbilityCommand) {
  const result = room.dispatchPlayerAction('p1', command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
function fixture(terrain: boolean, paidExtra = false, initialMana = 12) {
  const room = createPostOpeningSession({
    ...auth, seed: 2, preserveRosterOrder: true, humanPlayerIds: humans,
    startingServantIds: ['servant.vlad', ...referenceSevenServants.slice(1)],
  });
  const s = room.state, r = s.abilityRuntime!;
  // Bounded round-two action state, official roster, seed and naturally drawn opening hand.
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for (const p of s.players) { p.locationId = p.seat <= 2 ? 'shinto' : 'magic_workshop'; p.mana = initialMana; }
  advanceAbilityPhase(s, 'action', 2);
  s.round.prioritySeat = 1;
  s.modeState!.terrainAssignments = terrain ? { shinto: ['p1', null] } : {};
  initializeActionTurns(s);
  const own = (definitionId: string, zone: string) => s.cards.find(c =>
    c.ownerPlayerId === 'p1' && c.definitionId === definitionId && c.zone === zone)!;
  const np = own('servant.vlad.skill.sc-vlad-2', 'skill');
  const first = own('card.cardb2', 'hand');
  const companion = own('card.cardq2', 'hand');
  const extra = paidExtra ? own('card.cardq4', 'deck') : own('card.cardb1', 'hand');
  if (paidExtra) {
    // Simulate one prior ordinary draw of the actual top card, not a generated definition.
    expect(s.cards.find(c => c.ownerPlayerId === 'p1' && c.zone === 'deck')).toBe(extra);
    extra.zone = 'hand'; extra.visibility = { scope: 'owner_only', ownerPlayerId: 'p1' };
    expect(r.pack.cards[extra.definitionId]).toMatchObject({ id: 'card.cardq4' });
  }
  for (const c of [np, first, companion, extra]) expect(c).toBeDefined();
  send(room, { type: 'skip_normal_move' });
  send(room, { type: 'stage_attack_card', cardInstanceId: np.instanceId });
  send(room, { type: 'stage_attack_card', cardInstanceId: companion.instanceId });
  send(room, { type: 'confirm_staged_attack' });
  expect(s.players[0]!.mana).toBe(initialMana - 3);
  expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({
    type: 'activate_ability', abilityId, cardInstanceId: np.instanceId,
  }));
  send(room, { type: 'activate_ability', cardInstanceId: np.instanceId, abilityId });
  const d = room.getPlayerView('p1').pendingDecision!;
  expect(d).toMatchObject({ min: 1, max: 1 });
  expect(d.candidates).toContain(first.instanceId);
  send(room, { type: 'choose_target', decisionId: d.id, selectedIds: [first.instanceId] });
  return { room, first: first.instanceId, extra: extra.instanceId };
}

function assertPlayed(room: Room, id: string, power: number) {
  const r = room.state.abilityRuntime!;
  expect(room.state.cards.find(c => c.instanceId === id)).toMatchObject({ zone: 'attack_area', visibility: { scope: 'public' } });
  expect(r.cardState[id]).toMatchObject({ active: true, faceDown: false, playedRound: 2 });
  expect(r.attackPlayFacts?.filter(f => f.instanceId === id)).toEqual([
    expect.objectContaining({ instanceId: id, playerId: 'p1', round: 2, faceDown: false }),
  ]);
  for (const viewer of ['p1', 'p2', 'observer']) {
    expect(room.getPlayerView(viewer).cards.find(c => c.instanceId === id)).toMatchObject({
      zone: 'attack_area', publiclyVisible: true, currentPower: power,
    });
  }
}

function assertExtraWindow(room: Room, first: string, extra: string) {
  const d = room.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('extra');
  expect(d).toMatchObject({ min: 0, max: 1 });
  expect(d.candidates).not.toContain(first);
  expect(d.candidates).toContain(extra);
  expect(d.context.branchTrace).toHaveLength(1);
  expect(d.remainingEffects.map(e => e.type)).toEqual(['move_card', 'play_selected_cards']);
  expect(room.getPlayerView('p1').pendingDecision?.id).toBe(d.id);
  for (const viewer of ['p2', 'observer']) {
    expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
    expect(room.getPlayerView(viewer).cards.find(c => c.instanceId === extra)).toBeUndefined();
  }
  return d.id;
}

it('commits first red 3 before asking for optional second play; confirmed empty preserves it and never pays extra mana', () => {
  const { room, first, extra } = fixture(true);
  const id = assertExtraWindow(room, first, extra);
  assertPlayed(room, first, 3);
  expect(room.state.players[0]!.mana).toBe(9);
  const restored = restoreMatchSession(room.serializeSession(), auth);
  expect(assertExtraWindow(restored, first, extra)).toBe(id);
  assertPlayed(restored, first, 3);
  const count = restored.state.abilityRuntime!.events.length;
  send(restored, { type: 'choose_target', decisionId: id, selectedIds: [] });
  assertPlayed(restored, first, 3);
  expect(restored.state.cards.find(c => c.instanceId === extra)?.zone).toBe('hand');
  expect(restored.state.players[0]!.mana).toBe(9);
  expect(restored.state.abilityRuntime!.events.slice(count).filter(e => e.type === 'mana_adjusted')).toEqual([]);
  expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: id, selectedIds: [] }).ok).toBe(false);
  assertPlayed(restored, first, 3);
  expect(restored.state.players[0]!.mana).toBe(9);
}, 30000);

it('restores the optional second choice and pays both the supplemental two mana and its own printed one-mana price exactly once', () => {
  const { room, first, extra } = fixture(true, true);
  const id = assertExtraWindow(room, first, extra);
  assertPlayed(room, first, 3);
  const restored = restoreMatchSession(room.serializeSession(), auth);
  expect(assertExtraWindow(restored, first, extra)).toBe(id);
  const count = restored.state.abilityRuntime!.events.length;
  send(restored, { type: 'choose_target', decisionId: id, selectedIds: [extra] });
  assertPlayed(restored, first, 3);
  assertPlayed(restored, extra, 5);
  expect(restored.state.players[0]!.mana).toBe(6);
  expect(restored.state.abilityRuntime!.events.slice(count).filter(e => e.type === 'mana_adjusted').map(e => e.delta)).toEqual([-2, -1]);
  expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: id, selectedIds: [extra] }).ok).toBe(false);
  assertPlayed(restored, first, 3); assertPlayed(restored, extra, 5);
  expect(restored.state.players[0]!.mana).toBe(6);
}, 30000);

it('commits the first selected play without opening an extra window when terrain is not held', () => {
  const { room, first, extra } = fixture(false);
  assertPlayed(room, first, 3);
  expect(room.state.cards.find(c => c.instanceId === extra)?.zone).toBe('hand');
  expect(room.state.players[0]!.mana).toBe(9);
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
}, 30000);



it('rejects another player’s command and an unaffordable extra play without rolling back the committed red 3', () => {
  // Three mana for the noble phantasm leaves two, sufficient for the surcharge
  // alone but not the additional one-mana attack. This is a reachable balance,
  // not a mutated pending snapshot.
  const { room, first, extra } = fixture(true, true, 5);
  const d = room.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('extra');
  expect(d.min).toBe(0);
  assertPlayed(room, first, 3);
  expect(room.state.players[0]!.mana).toBe(2);
  const command = { type: 'choose_target', decisionId: d.id, selectedIds: [extra] } as const;
  rejectAtomically(room, 'p2', { ...command, selectedIds: [extra] });
  rejectAtomically(room, 'p1', { ...command, selectedIds: [extra] });
  expect(room.state.abilityRuntime!.pendingDecision?.id).toBe(d.id);
  assertPlayed(room, first, 3);
  expect(room.state.cards.find(c => c.instanceId === extra)?.zone).toBe('hand');
  expect(room.state.players[0]!.mana).toBe(2);
  send(room, { type: 'choose_target', decisionId: d.id, selectedIds: [] });
  assertPlayed(room, first, 3);
  expect(room.state.players[0]!.mana).toBe(2);
}, 30000);
