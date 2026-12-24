import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand } from '../../src/ability/types';
import { createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'jin-and-departure-projection', persistenceScope: 'formal-pending-contract' };
type Room = ReturnType<typeof createPostOpeningSession>;
function send(m: Room, actor: string, command: AbilityCommand) {
  const result = m.dispatchPlayerAction(actor, command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
function fixture(servant: string) {
  const m = createPostOpeningSession({ ...auth, seed: 20260907, preserveRosterOrder: true,
    humanPlayerIds: humans, startingServantIds: [servant, ...referenceSevenServants.slice(1)] });
  const s = m.state;
  // Bounded action-phase state after real opening, never manufacture the pending or source.
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], terrainAssignments: {} });
  for (const p of s.players) { p.locationId = p.seat <= 2 ? 'shinto' : 'magic_workshop'; p.mana = 12; }
  advanceAbilityPhase(s, 'action', 2); s.round.prioritySeat = 1; initializeActionTurns(s);
  return m;
}
function activate(m: Room, sourceId: string, abilityId: string) {
  send(m, 'p1', { type: 'activate_ability', cardInstanceId: sourceId, abilityId });
}
function assertWindow(m: Room, targetId: string, min: number, expectation?: string[]) {
  const d = m.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe(targetId);
  expect(d).toMatchObject({ controllerId: 'p1', min, max: 1 });
  if (expectation) expect(d.candidates).toEqual(expectation);
  expect(d.candidates.length).toBeGreaterThan(0);
  const owner = m.getPlayerView('p1');
  const legal = owner.legalActions.find(a => a.type === 'choose_target' && a.decisionId === d.id);
  expect(legal).toMatchObject({ candidates: d.candidates, min, max: 1 });
  expect(owner.pendingDecision).toMatchObject({ id: d.id, candidates: d.candidates, min, max: 1 });
  for (const viewer of ['p2', 'spectator:jin-slayer']) {
    const other = m.getPlayerView(viewer);
    expect(other.pendingDecision).toBeUndefined();
    expect(other.legalActions.some(a => a.type === 'choose_target' && a.decisionId === d.id)).toBe(false);
  }
  return d;
}
function choose(m: Room, decisionId: string, selectedIds: string[]) {
  send(m, 'p1', { type: 'choose_target', decisionId, selectedIds });
}
function signedWindow(m: Room, targetId: string, min: number, expectation?: string[]) {
  const original = assertWindow(m, targetId, min, expectation);
  const restored = restoreMatchSession(m.serializeSession(), auth);
  expect(assertWindow(restored, targetId, min, expectation).id).toBe(original.id);
  return { restored, d: restored.state.abilityRuntime!.pendingDecision! };
}

it('projects all three native Li Shuwen choices through their actual declaration, signed restore and legal submission', () => {
  let m = fixture('servant.lishuwen');
  const source = m.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.lishuwen.skill.sc-lishuwen-2')!;
  activate(m, source.instanceId, 'sc-lishuwen-2.baji');
  expect(m.state.players[0]!.mana).toBe(9);
  send(m, 'p1', { type: 'skip_normal_move' });
  activate(m, source.instanceId, 'sc-lishuwen-2.set-jin');
  const first = signedWindow(m, 'li-jin-choose', 0);
  m = first.restored;
  const red5 = m.state.cards.find(c => first.d.candidates.includes(c.instanceId) && c.definitionId === 'card.cardb4')!;
  expect(red5).toBeDefined();
  expect(m.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: first.d.id, selectedIds: [red5.instanceId] }).ok).toBe(false);
  choose(m, first.d.id, [red5.instanceId]);
  expect(m.state.cards.find(c => c.instanceId === red5.instanceId)).toMatchObject({
    zone: 'looked_cards', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
  });

  // Observe the combat choice, then the compulsory signed numeric choice.
  m.state.round.activePhase = 'battle'; m.state.round.prioritySeat = 1;
  activate(m, source.instanceId, 'sc-lishuwen-2.release-jin');
  const second = signedWindow(m, 'li-jin-resolve', 1, ['discard', 'reveal-remove']);
  m = second.restored;
  const alternate = restoreMatchSession(m.serializeSession(), auth);
  choose(alternate, second.d.id, ['discard']);
  expect(alternate.state.cards.find(c => c.instanceId === red5.instanceId)?.zone).toBe('discard');
  choose(m, second.d.id, ['reveal-remove']);
  expect(m.state.cards.find(c => c.instanceId === red5.instanceId)).toMatchObject({
    zone: 'removed_from_game', visibility: { scope: 'public' },
  });
  const third = signedWindow(m, 'li-jin-amount', 1, Array.from({ length: 11 }, (_, k) => String(k - 5)));
  m = third.restored;
  expect(m.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: third.d.id, selectedIds: [] }).ok).toBe(false);
  const beforePower = m.getPlayerView('p1').players.find(p => p.id === 'p1')!.totalPower!;
  choose(m, third.d.id, ['5']);
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(m.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: third.d.id, selectedIds: ['5'] }).ok).toBe(false);
  expect(m.getPlayerView('p1').players.find(p => p.id === 'p1')!.totalPower).toBe(beforePower + 5);
}, 30000);

function izouFixture() {
  const m = fixture('servant.izou'), s = m.state;
  const source = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.izou.skill.sc-izou-2')!;
  const card = s.cards.find(c => c.ownerPlayerId === 'p1' && c.zone === 'hand')!;
  send(m, 'p1', { type: 'skip_normal_move' });
  send(m, 'p1', { type: 'stage_attack_card', cardInstanceId: source.instanceId });
  send(m, 'p1', { type: 'stage_attack_card', cardInstanceId: card.instanceId, faceDown: true });
  send(m, 'p1', { type: 'confirm_staged_attack' });
  expect(s.abilityRuntime!.cardState[source.instanceId]).toMatchObject({ active: true, faceDown: false });
  // Actual p2 seal movement, not an artificial departure or response window.
  s.round.prioritySeat = 2;
  const move = m.getPlayerView('p2').legalActions.find(a => a.type === 'activate_ability' && a.abilityId === 'command-spell.free-move')!;
  expect(move).toBeDefined(); send(m, 'p2', move);
  const decision = m.getPlayerView('p2').pendingDecision!;
  expect(decision.candidates).toContain('miyama_town');
  send(m, 'p2', { type: 'choose_target', decisionId: decision.id, selectedIds: ['miyama_town'] });
  expect(s.players[1]!.locationId).toBe('miyama_town');
  return m;
}

it('projects both real Izou departure windows, permits extra attack and optional defeat decision via the same owner candidates', () => {
  const m = izouFixture();
  const first = signedWindow(m, 'izou-leave-choice', 0);
  const attack = first.restored.state.cards.find(c => first.d.candidates.includes(c.instanceId) && c.zone === 'hand')!;
  expect(attack).toBeDefined();
  expect(first.restored.dispatchPlayerAction('p2', {
    type: 'choose_target', decisionId: first.d.id, selectedIds: [attack.instanceId],
  }).ok).toBe(false);
  const accepted = restoreMatchSession(m.serializeSession(), auth);
  choose(accepted, first.d.id, [attack.instanceId]);
  expect(accepted.state.cards.find(c => c.instanceId === attack.instanceId)).toMatchObject({
    zone: 'attack_area', visibility: { scope: 'public' },
  });
  expect(accepted.state.abilityRuntime!.pendingDecision).toBeUndefined();

  choose(first.restored, first.d.id, []);
  const second = signedWindow(first.restored, 'izou-leave-choice', 1, ['defeat', 'decline']);
  expect(second.restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: second.d.id, selectedIds: [] }).ok).toBe(false);
  const acceptedDefeat = restoreMatchSession(second.restored.serializeSession(), auth);
  choose(acceptedDefeat, second.d.id, ['defeat']);
  expect(acceptedDefeat.state.abilityRuntime!.pendingDecision).toBeUndefined();
  choose(second.restored, second.d.id, ['decline']);
  expect(second.restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
}, 30000);
