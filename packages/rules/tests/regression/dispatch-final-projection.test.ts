import { expect, it, vi } from 'vitest';
import { createMatchSession, type MatchSession } from '../../src/match-session';
import { projectAbilityState } from '../../src/ability/interpreter';
import * as attributes from '../../src/ability/card-instance-state';
import * as sourceState from '../../src/core/card-source-state';
import { sameColorTokenAttribute } from '../../src/ability/color-token';

it('projects a committed opening choice once after final Session state is settled', () => {
  const session = createMatchSession({
    seed: 20260914,
    preserveRosterOrder: true,
    startingMasterIds: ['master.kiritsugu', 'master.kayneth', 'master.shinji', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: ['servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'],
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
  });
  const opening = session.state.abilityRuntime!.pendingDecision!;
  expect(opening.context.abilityId).toBe('magus-killer.setup');
  const actor = opening.controllerId;
  const other = session.state.players.find(player => player.id !== actor)!.id;
  const action = session.getPlayerView(actor).legalActions.find(a => a.type === 'choose_target' && a.decisionId === opening.id);
  expect(action?.type).toBe('choose_target');
  if (action?.type !== 'choose_target') throw Error('Opening choice not offered');
  for (const viewer of [other, 'spectator:projection-regression']) {
    expect(session.getPlayerView(viewer).legalActions.some(a => a.type === 'choose_target' && a.decisionId === opening.id)).toBe(false);
  }

  const revision = session.state.abilityRuntime!.revision;
  const refused = session.dispatchPlayerAction(actor, {
    type: 'choose_target', decisionId: opening.id, selectedIds: ['nonexistent-opening-card'],
  });
  expect(refused.ok).toBe(false);
  expect(session.state.abilityRuntime!.revision).toBe(revision);
  expect(session.state.abilityRuntime!.pendingDecision?.id).toBe(opening.id);

  // Observe the actual Session projection boundary, not a replacement/mock DTO.
  // The successful wrapper owns its final view after safe undo finalization.
  const projection = vi.spyOn(session as unknown as {
    projectAbilityView(playerId: string): ReturnType<MatchSession['getPlayerView']>;
  }, 'projectAbilityView');
  const result = session.dispatchPlayerAction(actor, {
    type: 'choose_target', decisionId: opening.id, selectedIds: action.candidates.slice(0, action.min),
  });
  expect(result.ok).toBe(true);
  expect(session.state.abilityRuntime!.revision).toBeGreaterThan(revision);
  expect(projection).toHaveBeenCalledTimes(1);
  projection.mockRestore();

  const state = JSON.stringify(session.state);
  const logs = session.logs.length;
  const replayCount = session.replaySnapshots.length;
  expect(result.view).toEqual(session.getPlayerView(actor));
  for (const viewer of [other, 'spectator:projection-regression']) {
    expect(session.getPlayerView(viewer).legalActions.some(a => a.type === 'choose_target' && a.decisionId === opening.id)).toBe(false);
  }
  expect(JSON.stringify(session.state)).toBe(state);
  expect(session.logs).toHaveLength(logs);
  expect(session.replaySnapshots).toHaveLength(replayCount);
});

// Bounded projection-only fixture: use the real production pack and cards, with
// an isolated public discard's current attribute state. No new rule or restore
// provenance is claimed for the controlled DTO input.
function attributeProjectionFixture() {
  const session = createMatchSession({
    seed: 20260914, preserveRosterOrder: true,
    startingMasterIds: ['master.kiritsugu', 'master.kayneth', 'master.shinji', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: ['servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'],
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
  });
  const state = session.state;
  const rt = state.abilityRuntime!;
  const card = state.cards.find(c => c.ownerPlayerId === 'p2' && c.zone === 'deck' &&
    rt.pack.cards[c.definitionId]?.cardType === 'basic_attack' && rt.pack.cards[c.definitionId]!.abilities.length === 0)!;
  expect(card).toBeDefined();
  card.zone = 'discard';
  card.visibility = { scope: 'public' };
  rt.cardState[card.instanceId] = { ...rt.cardState[card.instanceId], attributeOverrides: ['\u9b54\u672f'] };
  return { state, rt, card };
}

it('reads the same public card attributes once per viewer projection without sharing mutable arrays or revealing hidden faces', () => {
  const { state, rt, card } = attributeProjectionFixture();
  const id = card.instanceId;
  const before = JSON.stringify(state);
  const spy = vi.spyOn(attributes, 'getEffectiveCardAttributes');
  const views = ['p2', 'p3', 'spectator:attributes'].map(viewer => {
    spy.mockClear();
    const projection = projectAbilityState(state, viewer).cards.find(c => c.instanceId === id)!;
    const reads = spy.mock.calls.filter(([s, cardId]) => s === state && cardId === id).length;
    return { projection, reads };
  });
  spy.mockRestore();
  for (const { projection, reads } of views) {
    expect(projection.definitionId).toBe(card.definitionId);
    expect(projection.attributeOverrides).toEqual(['\u9b54\u672f']);
    expect(reads).toBe(1);
  }
  expect(views[0]!.projection.attributeOverrides).not.toBe(views[1]!.projection.attributeOverrides);
  views[0]!.projection.attributeOverrides!.push('client-only mutation');
  expect(views[1]!.projection.attributeOverrides).toEqual(['\u9b54\u672f']);
  expect(JSON.stringify(state)).toBe(before);

  // Same physical entity changes visibility; no cached authorized face may cross viewers.
  card.zone = 'attack_area';
  card.visibility = { scope: 'owner_only', ownerPlayerId: card.ownerPlayerId };
  rt.cardState[id]!.faceDown = true;
  rt.cardState[id]!.active = false;
  const hiddenBefore = JSON.stringify(state);
  const hiddenSpy = vi.spyOn(attributes, 'getEffectiveCardAttributes');
  const spectator = projectAbilityState(state, 'spectator:attributes');
  const hiddenReads = hiddenSpy.mock.calls.filter(([s, cardId]) => s === state && cardId === id).length;
  hiddenSpy.mockRestore();
  expect(hiddenReads).toBe(0);
  for (const projection of [spectator, projectAbilityState(state, 'p3')]) {
    expect(projection.cards.some(c => c.instanceId === id)).toBe(false);
    const opaque = projection.cards.find(c => c.instanceId === `hidden-field-${state.cards.indexOf(card)}`)!;
    expect(opaque.definitionId).toBeUndefined();
    expect(opaque.attributeOverrides).toBeUndefined();
  }
  expect(projectAbilityState(state, 'p2').cards.find(c => c.instanceId === id)?.attributeOverrides).toEqual(['\u9b54\u672f']);
  expect(JSON.stringify(state)).toBe(hiddenBefore);
});

it('reads active-source qualification once for an unchanged physical attribute query', () => {
  const { state, card } = attributeProjectionFixture();
  const before = JSON.stringify(state);
  const spy = vi.spyOn(sourceState, 'isActiveCardSource');
  const attrs = attributes.getEffectiveCardAttributes(state, card.instanceId);
  const calls = spy.mock.calls.filter(([s, id]) => s === state && id === card.instanceId).length;
  spy.mockRestore();
  expect(attrs).toEqual(['\u9b54\u672f']);
  expect(calls).toBe(1);
  expect(JSON.stringify(state)).toBe(before);
});


it('keeps temporary attack attribute DTO arrays independent of attribute overrides', () => {
  const { state, rt, card } = attributeProjectionFixture();
  // Bounded DTO fixture, not acceptance of a temporary-attack creation rule.
  const source = state.cards.find(c => c.ownerPlayerId === card.ownerPlayerId && c.zone === 'skill' &&
    rt.pack.cards[c.definitionId]?.abilities.length)!;
  const ability = rt.pack.cards[source.definitionId]!.abilities[0]!;
  rt.cardState[card.instanceId]!.active = true;
  rt.cardState[card.instanceId]!.temporaryAttack = {
    version: 1, sourceCardId: source.instanceId, sourceDefinitionId: source.definitionId,
    creatorPlayerId: card.ownerPlayerId, abilityId: ability.id, createdRound: state.round.roundNumber,
    basePower: 2, attributes: ['\u529b\u91cf'], basic: true,
  };
  const before = JSON.stringify(state);
  const dto = projectAbilityState(state, card.ownerPlayerId).cards.find(c => c.instanceId === card.instanceId)!;
  expect(dto.temporaryAttack?.attributes).toEqual(['\u9b54\u672f']);
  expect(dto.attributeOverrides).toEqual(['\u9b54\u672f']);
  expect(dto.temporaryAttack!.attributes).not.toBe(dto.attributeOverrides);
  dto.temporaryAttack!.attributes.push('client-only mutation');
  expect(dto.attributeOverrides).toEqual(['\u9b54\u672f']);
  expect(JSON.stringify(state)).toBe(before);
});


it('preserves the exact Noble Phantasm display predicate through the shared attribute comparison', () => {
  // Other canonical attributes and their established aliases must never turn
  // into an NP marker; the only currently canonical NP spelling is 宝具.
  for (const attr of ['力量', '迅捷', '敏捷', '魔术', '魔法', '特殊', '宝具', 'np', 'NP', 'unrelated']) {
    expect(sameColorTokenAttribute(attr, '宝具')).toBe(attr === '宝具');
  }
});
