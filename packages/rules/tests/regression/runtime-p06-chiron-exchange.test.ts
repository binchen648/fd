import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { active, createPostOpeningSession, dispatch, humans, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const role = 'servant.chiron';
const sourceDef = role + '.skill.sc-chiron-2';
const abilityId = 'sc-chiron-2.exchange';
const auth = { persistenceSecret: 'p06-chiron-exchange', persistenceScope: 'p06-chiron-exchange' };
const viewers = ['p1', 'p2', 'spectator:p06'];

function facts(m: Session, viewer: string) {
  return m.projectToClientState(viewer).logs
    .flatMap(log => (log.payload?.tableJournal ?? []) as Record<string, unknown>[])
    .filter(row => row.kind === 'cards_exchanged');
}

function setupBattle() {
  const m = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingServantIds: [role, ...referenceSevenServants.slice(1)], ...auth });
  const s = m.state;
  expect(s.players[0]?.servantCardId).toBe(role);
  Object.assign(s.round, { activePhase: 'battle', prioritySeat: 1 });
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  for (const p of s.players) { p.locationId = ['p1','p2'].includes(p.id) ? 'shinto' : 'magic_workshop'; p.vp = 20; }
  const source = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === sourceDef)!;
  expect(source.zone).toBe('skill');
  expect(s.abilityRuntime!.cardState[source.instanceId]?.active).not.toBe(true);
  const attacks = (playerId: string, definitions: readonly string[]) => {
    const physical = s.cards.filter(c => c.ownerPlayerId === playerId && ['hand','deck'].includes(c.zone) &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' && c.definitionId !== 'basic.preparation').slice(0, 2);
    expect(physical).toHaveLength(2);
    return definitions.map((definitionId, index) => {
      const card = physical[index]!;
      card.definitionId = definitionId;
      active(m, card.instanceId);
      return card.instanceId;
    });
  };
  const [ownStrength, ownAgility] = attacks('p1', ['basic.strength.5', 'basic.agility.5']);
  const [otherStrength, otherAgility] = attacks('p2', ['basic.strength.5', 'basic.agility.5']);
  return { m, s, source, ownStrength: ownStrength!, ownAgility: ownAgility!, otherStrength: otherStrength!, otherAgility: otherAgility! };
}

function declare(m: Session, source: Session['state']['cards'][number]) {
  const action = m.getPlayerView('p1').legalActions.find(a =>
    a.type === 'activate_ability' && a.cardInstanceId === source.instanceId && a.abilityId === abilityId);
  expect(action, JSON.stringify(m.getPlayerView('p1').legalActions)).toBeDefined();
  dispatch(m, 'p1', action!);
}

it('declares once per combat round and exchanges any actual same-attribute pair after the result', () => {
  const { m, s, source, ownAgility, otherStrength, otherAgility } = setupBattle();
  const declarations = m.getPlayerView('p1').legalActions.filter(a =>
    a.type === 'activate_ability' && a.abilityId.startsWith('sc-chiron-2.exchange'));
  expect(declarations).toHaveLength(1);
  declare(m, source);
  expect(m.getPlayerView('p1').legalActions.some(a =>
    a.type === 'activate_ability' && a.abilityId.startsWith('sc-chiron-2.exchange'))).toBe(false);
  expect(m.dispatchPlayerAction('p1', {
    type: 'activate_ability', cardInstanceId: source.instanceId, abilityId,
  } as never).ok).toBe(false);
  expect(m.dispatchPlayerAction('p1', {
    type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: 'sc-chiron-2.exchange.quick',
  } as never).ok).toBe(false);

  (m as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  const own = m.getPlayerView('p1').pendingDecision!;
  expect(own.candidates).toEqual(expect.arrayContaining([ownAgility]));
  dispatch(m, 'p1', { type: 'choose_target', decisionId: own.id, selectedIds: [ownAgility] });
  const other = m.getPlayerView('p1').pendingDecision!;
  expect(other.candidates).toEqual([otherAgility]);
  expect(other.candidates).not.toContain(otherStrength);
  expect(m.dispatchPlayerAction('p1', {
    type: 'choose_target', decisionId: other.id, selectedIds: [otherStrength],
  }).ok).toBe(false);
  expect(m.getPlayerView('p1').pendingDecision?.id).toBe(other.id);
  dispatch(m, 'p1', { type: 'choose_target', decisionId: other.id, selectedIds: [otherAgility] });

  expect(s.cards.find(c => c.instanceId === ownAgility)).toMatchObject({ ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'hand' });
  expect(s.cards.find(c => c.instanceId === otherAgility)).toMatchObject({ ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand' });
  const restored = restoreMatchSession(m.serializeSession(), auth);
  expect(restored.state.cards.find(c => c.instanceId === ownAgility)).toMatchObject({ ownerPlayerId: 'p2', controllerPlayerId: 'p2' });
  for (const viewer of viewers) {
    const actual = facts(m, viewer);
    expect(actual).toEqual([{ kind: 'cards_exchanged', actor: 'p1', players: ['p1','p2'], count: 1 }]);
    expect(facts(restored, viewer)).toEqual(actual);
    const visual = m.projectToClientState(viewer).recentVisualEvents.filter(e => String(e.kind) === 'cards_exchanged');
    expect(visual).toHaveLength(1);
    expect(visual[0]).toMatchObject({ actorPlayerId:'p1', targetPlayerIds:['p1','p2'], count:1 });
    for (const id of [ownAgility, otherAgility]) expect(JSON.stringify(visual)).not.toContain(id);
  }
});

it('allows refusing the post-result exchange without moving cards or opening a response window', () => {
  const { m, s, source, ownStrength, otherStrength } = setupBattle();
  declare(m, source);
  (m as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  expect(m.getPlayerView('p1').responseWindow).toBeUndefined();
  const decision = m.getPlayerView('p1').pendingDecision!;
  expect(decision.min).toBe(0);
  dispatch(m, 'p1', { type: 'choose_target', decisionId: decision.id, selectedIds: [] });
  expect(m.getPlayerView('p1').pendingDecision).toBeUndefined();
  expect(s.cards.find(c => c.instanceId === ownStrength)).toMatchObject({ ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area' });
  expect(s.cards.find(c => c.instanceId === otherStrength)).toMatchObject({ ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area' });
  expect(facts(m, 'p1')).toEqual([]);
  const restored = restoreMatchSession(m.serializeSession(), auth);
  expect(facts(restored, 'p1')).toEqual([]);
  expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
});

import { addPhaseSeal } from './phase-gate-fixture';

it('shared gate rejects a stale exchange declaration before settlement without moving cards', () => {
  const { m, s, source, ownStrength, otherStrength } = setupBattle();
  addPhaseSeal(s, 'p1');
  expect(m.getPlayerView('p1').legalActions.some(a =>
    a.type === 'activate_ability' && a.cardInstanceId === source.instanceId && a.abilityId === abilityId)).toBe(false);
  expect(m.dispatchPlayerAction('p1', {
    type: 'activate_ability', cardInstanceId: source.instanceId, abilityId,
  } as never).ok).toBe(false);
  (m as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  expect(m.getPlayerView('p1').pendingDecision).toBeUndefined();
  expect(s.cards.find(c => c.instanceId === ownStrength)?.ownerPlayerId).toBe('p1');
  expect(s.cards.find(c => c.instanceId === otherStrength)?.ownerPlayerId).toBe('p2');
});
