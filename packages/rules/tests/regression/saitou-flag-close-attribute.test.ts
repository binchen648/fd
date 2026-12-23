import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import {
  advanceAbilityPhase,
  dispatchAbilityCommand,
  initializeAbilityRuntime,
  initializeActionTurns,
  isCanonicalGenericPendingDecisionForRestore,
} from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession, type MatchSession } from '../../src/match-session';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { GameState } from '../../src/schema/game';
import type { CardInstance } from '../../src/schema/card';

const raw = JSON.parse(readFileSync(new URL('../../../../data/authoring/servants/servant.saitou.playtest.json', import.meta.url), 'utf8'));
const library = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8'));
const flagId = raw.cards.find((card: { id: string }) => card.id.endsWith('sc-saitou-2')).id as string;
const run = (cardInstanceId: string, abilityId: string) => ({ type: 'activate_ability' as const, cardInstanceId, abilityId });

function physical(instanceId: string, definitionId: string, zone: CardInstance['zone'], id = 'p1'): CardInstance {
  return {
    instanceId,
    definitionId,
    zone,
    ownerPlayerId: id,
    controllerPlayerId: id,
    visibility: zone === 'attack_area' ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: id },
  };
}

function setup(): GameState {
  const pack = loadAuthoringJson(raw);
  expect(pack.report).toEqual([]);
  for (const id of ['card.cardb3', 'card.cardq2', 'card.carda2', 'basic.agility.3']) pack.cards[id] = library.rules.cards[id];
  const s = createSeededGameState({ activeSeats: [1, 2, 3] });
  s.cards = [];
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.round.activePhase = 'advance';
  s.round.prioritySeat = 1;
  for (const player of s.players.slice(0, 3)) {
    player.locationId = 'shinto';
    player.mana = 10;
  }
  s.players[0]!.servantCardId = 'servant.saitou';
  initializeAbilityRuntime(s, pack);
  return s;
}

function ready(): GameState {
  const s = setup();
  s.cards = [
    physical('flag', flagId, 'attack_area'),
    physical('old-power', 'card.cardb3', 'attack_area'),
    physical('old-swift', 'card.cardq2', 'attack_area'),
    physical('old-legacy', 'basic.agility.3', 'attack_area'),
    physical('old-magic', 'card.carda2', 'attack_area'),
    physical('opp-power', 'card.cardb3', 'attack_area', 'p2'),
    physical('hand-power', 'card.cardb3', 'hand'),
    physical('hand-swift', 'card.cardq2', 'hand'),
    physical('hand-legacy', 'basic.agility.3', 'hand'),
    physical('hand-magic', 'card.carda2', 'hand'),
    physical('drawn-1', 'card.carda2', 'deck'),
    physical('drawn-2', 'card.carda2', 'deck'),
  ];
  for (const id of ['flag', 'old-power', 'old-swift', 'old-legacy', 'old-magic', 'opp-power']) {
    s.abilityRuntime!.cardState[id] = { active: true, faceDown: false, playedRound: 1 };
  }
  s.players[0]!.mana = 0;
  advanceAbilityPhase(s, 'action');
  initializeActionTurns(s);
  expect(dispatchAbilityCommand(s, 'p1', { type: 'skip_normal_move' }).ok).toBe(true);
  return s;
}

function activateFlag(s: GameState) {
  const result = dispatchAbilityCommand(s, 'p1', run('flag', 'sc-saitou-2.flag'));
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}

function inSession(s: GameState): MatchSession {
  const session = createMatchSession({ seed: 20261223, humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture' });
  session.state = s;
  session.logs = [];
  session.replay = [];
  session.replaySnapshots = [];
  session.battleHistory = [];
  return session;
}

it('plays both Strength and Swift basic attacks shown for free, then only closes the chosen attribute', () => {
  const s = ready();
  activateFlag(s);

  for (const id of ['hand-power', 'hand-swift', 'hand-legacy']) {
    expect(s.cards.find(card => card.instanceId === id)?.zone, id).toBe('attack_area');
    expect(s.abilityRuntime!.cardState[id]).toMatchObject({ active: true, paidManaOnPlay: 0 });
  }
  expect(s.cards.find(card => card.instanceId === 'hand-magic')?.zone).toBe('hand');
  expect(s.players[0]!.mana).toBe(0);

  const pending = s.abilityRuntime!.pendingDecision;
  expect(pending?.target.id).toBe('saitou-flag-close-attribute');
  expect([...pending!.candidates].sort()).toEqual(['力量', '迅捷']);
  expect(s.abilityRuntime!.cardState['old-power']!.active).toBe(true);
  expect(s.abilityRuntime!.cardState['old-swift']!.active).toBe(true);

  const choice = dispatchAbilityCommand(s, 'p1', { type: 'choose_target', decisionId: pending!.id, selectedIds: ['力量'] });
  expect(choice.ok, JSON.stringify(choice.rejection)).toBe(true);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  for (const id of ['old-power', 'hand-power']) expect(s.abilityRuntime!.cardState[id]!.active, id).toBe(false);
  for (const id of ['old-swift', 'hand-swift', 'old-legacy', 'hand-legacy', 'old-magic', 'opp-power']) {
    expect(s.abilityRuntime!.cardState[id]!.active, id).toBe(true);
  }
});

it('closing Swift includes legacy Agility-named basic attacks and leaves Strength active', () => {
  const s = ready();
  activateFlag(s);
  const pending = s.abilityRuntime!.pendingDecision!;
  const choice = dispatchAbilityCommand(s, 'p1', { type: 'choose_target', decisionId: pending.id, selectedIds: ['迅捷'] });
  expect(choice.ok, JSON.stringify(choice.rejection)).toBe(true);
  for (const id of ['old-swift', 'hand-swift', 'old-legacy', 'hand-legacy']) {
    expect(s.abilityRuntime!.cardState[id]!.active, id).toBe(false);
  }
  for (const id of ['old-power', 'hand-power', 'old-magic', 'opp-power']) {
    expect(s.abilityRuntime!.cardState[id]!.active, id).toBe(true);
  }
});

it.each([
  ['only Strength', ['old-swift', 'old-legacy', 'hand-swift', 'hand-legacy'], ['old-power', 'hand-power']],
  ['only legacy Agility-named Swift', ['old-power', 'hand-power'], ['old-swift', 'hand-swift', 'old-legacy', 'hand-legacy']],
] as const)('with %s closes that sole attribute without an extra decision', (_label, removedIds, closedIds) => {
  const s = ready();
  for (const card of s.cards) if (removedIds.includes(card.instanceId)) card.zone = 'removed_from_game';
  activateFlag(s);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  for (const id of closedIds) expect(s.abilityRuntime!.cardState[id]!.active, id).toBe(false);
});

it('produces no decision and closes nothing when no matching basic attack exists', () => {
  const s = ready();
  for (const id of ['old-power', 'old-swift', 'old-legacy', 'hand-power', 'hand-swift', 'hand-legacy']) {
    s.cards.find(card => card.instanceId === id)!.zone = 'removed_from_game';
  }
  activateFlag(s);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(s.abilityRuntime!.cardState['old-magic']!.active).toBe(true);
  expect(s.abilityRuntime!.cardState['opp-power']!.active).toBe(true);
});

it('rejects an invalid attribute and a repeated choice atomically after restore', () => {
  const s = ready();
  activateFlag(s);
  const pending = s.abilityRuntime!.pendingDecision!;

  const beforeInvalid = JSON.parse(JSON.stringify(s));
  const invalid = dispatchAbilityCommand(s, 'p1', { type: 'choose_target', decisionId: pending.id, selectedIds: ['魔术'] });
  expect(invalid.ok).toBe(false);
  expect(JSON.parse(JSON.stringify(s))).toEqual(beforeInvalid);

  const session = inSession(s);
  const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
  const restoredPending = restored.state.abilityRuntime!.pendingDecision!;
  expect(isCanonicalGenericPendingDecisionForRestore(restored.state, restoredPending)).toBe(true);
  const ownView = restored.getClientProjection('p1');
  const window = ownView.interactionWindows.find(entry => entry.id === restoredPending.id);
  expect(window?.title).toBe('诚之旗：选择要关闭的基础攻击属性（力量或迅捷）');
  expect(window?.candidates).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: '力量', label: '力量' }),
    expect.objectContaining({ id: '迅捷', label: '迅捷' }),
  ]));
  expect(ownView.view.legalActions.some(action => action.type === 'choose_target' && action.decisionId === restoredPending.id)).toBe(true);
  const opponentView = restored.getClientProjection('p2');
  expect(opponentView.view.pendingDecision).toBeUndefined();
  expect(opponentView.interactionWindows.some(entry => entry.id === restoredPending.id)).toBe(false);
  const beforeOpponent = JSON.parse(JSON.stringify(restored.getState()));
  const opponentChoice = restored.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: restoredPending.id, selectedIds: ['力量'] });
  expect(opponentChoice.ok).toBe(false);
  expect(restored.getState()).toEqual(beforeOpponent);

  const chosen = restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: restoredPending.id, selectedIds: ['迅捷'] });
  expect(chosen.ok, JSON.stringify(chosen.rejection)).toBe(true);
  const beforeRepeat = JSON.parse(JSON.stringify(restored.getState()));
  const repeat = restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: restoredPending.id, selectedIds: ['迅捷'] });
  expect(repeat.ok).toBe(false);
  expect(restored.getState()).toEqual(beforeRepeat);
});
