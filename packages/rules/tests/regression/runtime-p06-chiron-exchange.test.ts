import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { active, createPostOpeningSession, dispatch, humans, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const role = 'servant.chiron';
const sourceDef = role + '.skill.sc-chiron-2';
const auth = { persistenceSecret: 'p06-chiron-exchange', persistenceScope: 'p06-chiron-exchange' };
const viewers = ['p1', 'p2', 'spectator:p06'];

function facts(m: Session, viewer: string) {
  return m.projectToClientState(viewer).logs
    .flatMap(log => (log.payload?.tableJournal ?? []) as Record<string, unknown>[])
    .filter(row => row.kind === 'cards_exchanged');
}

it.each([true, false])('Chiron only records one completed exchange with both players (%s)', (commit) => {
  const m = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingServantIds: [role, ...referenceSevenServants.slice(1)], ...auth });
  const s = m.state;
  expect(s.players[0]?.servantCardId).toBe(role);
  Object.assign(s.round, { activePhase: 'battle', prioritySeat: 1 });
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  for (const p of s.players) { p.locationId = ['p1','p2'].includes(p.id) ? 'shinto' : 'magic_workshop'; p.vp = 20; }
  const source = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === sourceDef)!;
  // Battle-ready checkpoint: two physical basic attacks, same printed power and attribute.
  const ids = ['p1', 'p2'].map(p => {
    const physical = s.cards.find(c => c.ownerPlayerId === p && c.zone === 'hand' &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    physical.definitionId = 'basic.strength.5';
    active(m, physical.instanceId);
    return physical.instanceId;
  });
  (m as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  const actions = m.getPlayerView('p1').legalActions;
  const response = actions.find(a => a.type === 'resolve_response' && a.cardInstanceId === source.instanceId && a.abilityId.endsWith('.strength'));
  expect(response).toBeDefined();
  if (commit) {
    dispatch(m, 'p1', response!);
    for (const id of ids) {
      const d = m.getPlayerView('p1').pendingDecision!;
      expect(d.candidates).toContain(id);
      dispatch(m, 'p1', { type: 'choose_target', decisionId: d.id, selectedIds: [id] });
    }
    for (const [i, id] of ids.entries()) {
      const recipient = i === 0 ? 'p2' : 'p1';
      expect(s.cards.find(c => c.instanceId === id)).toMatchObject({ ownerPlayerId: recipient, controllerPlayerId: recipient, zone: 'hand' });
      for (const viewer of viewers) {
        expect(m.projectToClientState(viewer).view.cards.some(c => c.instanceId === id), viewer).toBe(viewer === recipient);
      }
    }
  } else {
    const decline = actions.find(a => a.type === 'decline_this_window');
    expect(decline).toBeDefined();
    dispatch(m, 'p1', decline!);
    for (const [i,id] of ids.entries()) expect(s.cards.find(c => c.instanceId === id)?.ownerPlayerId).toBe(i === 0 ? 'p1' : 'p2');
  }

  const restored = restoreMatchSession(m.serializeSession(), auth);
  for (const [i,id] of ids.entries()) {
    const recipient = i === (commit ? 0 : 1) ? 'p2' : 'p1';
    expect(restored.state.cards.find(c => c.instanceId === id)?.ownerPlayerId).toBe(recipient);
  }
  for (const viewer of viewers) {
    const actual = facts(m, viewer);
    expect.soft(actual, viewer).toEqual(commit ? [{ kind: 'cards_exchanged', actor: 'p1', players: ['p1','p2'], count: 1 }] : []);
    expect(facts(restored, viewer)).toEqual(actual);
    const visual = m.projectToClientState(viewer).recentVisualEvents.filter(e => String(e.kind) === 'cards_exchanged');
    expect.soft(visual, viewer + ' visual').toHaveLength(commit ? 1 : 0);
    if (commit) {
      expect.soft(visual[0]).toMatchObject({ actorPlayerId:'p1', targetPlayerIds:['p1','p2'], count:1 });
      expect(visual[0]).not.toHaveProperty('cardInstanceId');
      expect(visual[0]).not.toHaveProperty('targetCardInstanceIds');
      for (const id of ids) expect(JSON.stringify(visual)).not.toContain(id);
    }
    for (const id of ids) expect(JSON.stringify(actual)).not.toContain(id);
  }
});

import { addPhaseSeal } from './phase-gate-fixture';

it('shared gate rejects a stale exchange without moving cards', () => {
  const m = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingServantIds: [role, ...referenceSevenServants.slice(1)], ...auth });
  const s = m.state;
  expect(s.players[0]?.servantCardId).toBe(role);
  Object.assign(s.round, { activePhase: 'battle', prioritySeat: 1 });
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  for (const p of s.players) { p.locationId = ['p1','p2'].includes(p.id) ? 'shinto' : 'magic_workshop'; p.vp = 20; }
  const source = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === sourceDef)!;
  // Battle-ready checkpoint: two physical basic attacks, same printed power and attribute.
  const ids = ['p1', 'p2'].map(p => {
    const physical = s.cards.find(c => c.ownerPlayerId === p && c.zone === 'hand' &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    physical.definitionId = 'basic.strength.5';
    active(m, physical.instanceId);
    return physical.instanceId;
  });
  (m as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  const actions = m.getPlayerView('p1').legalActions;
  const response = actions.find(a => a.type === 'resolve_response' && a.cardInstanceId === source.instanceId && a.abilityId.endsWith('.strength'));
  expect(response).toBeDefined();
  addPhaseSeal(s, 'p1');
  const before = structuredClone(s);
  expect(m.dispatchPlayerAction('p1', response!).ok).toBe(false);
  expect(m.state).toEqual(before);
  expect(m.getPlayerView('p1').legalActions).not.toContainEqual(response);
});
