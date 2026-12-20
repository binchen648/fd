import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { actionTurnProgress, initializeAbilityRuntime, initializeActionTurns } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession, MatchSession, restoreMatchSession } from '../../src/match-session';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { CardInstance } from '../../src/schema/card';

const CARD = 'servant.melusine.skill.sc-melusine-2';
const BASIC = 'basic.strength.2';
const SYNTHETIC_ATTACK = 'basic.strength.1';
const BERSERKER = 'card.cardb5';
const eventPoolId = 'event-set.midsummer' as const;
const restoreOptions = { restorePackKind: 'trusted_authoring_fixture', persistenceSecret: 'peri-dancer-fixture' } as const;

it.each([
  { moved: false, route: 'normal', recycle: false, decline: false },
  { moved: true, route: 'normal', recycle: false, decline: false },
  { moved: true, route: 'moved', recycle: false, decline: false },
  { moved: true, route: 'moved', recycle: true, decline: false },
  { moved: true, route: 'moved', recycle: false, decline: true },
])('Peri Dancer $route after movement=$moved recycle=$recycle decline=$decline', ({ moved, route, recycle, decline }) => {
  const raw = readFileSync(new URL('../fixtures/a-b64-melusine-s2.json', import.meta.url), 'utf8');
  const pack = loadAuthoringJson(raw);
  expect(pack.report).toEqual([]);
  const compiled = createMatchSession({ seed: 641, eventPoolId }).state.abilityRuntime!.pack.cards;
  const basic = compiled[BASIC]!;
  expect(basic.cardType).toBe('basic_attack');
  pack.cards[basic.id] = basic;
  for (const id of [SYNTHETIC_ATTACK, BERSERKER]) {
    expect(compiled[id]?.cardType).toBe('servant_deck_card');
    pack.cards[id] = compiled[id]!;
  }
  const paidBasicId = 'fixture.paid-basic';
  pack.cards[paidBasicId] = { ...basic, id: paidBasicId, cardFace: { ...basic.cardFace, cost: 2 } };
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  state.players[0]!.locationId = 'magic_workshop';
  state.players[0]!.mana = 9;
  state.cards = [];
  initializeAbilityRuntime(state, pack);
  initializeActionTurns(state);
  function add(instanceId: string, definitionId: string, zone: CardInstance['zone']) {
    state.cards.push({ instanceId, definitionId, zone, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      visibility: zone === 'field' ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: 'p1' } });
  }
  add('source', CARD, 'field');
  state.abilityRuntime!.cardState.source = { active: true, faceDown: false, playedRound: 1 };
  add('old-1', basic.id, 'hand');
  add('old-2', basic.id, 'hand');
  add('old-3', basic.id, 'hand');
  add('new-1', paidBasicId, recycle ? 'discard' : 'deck');
  add('non-basic', CARD, 'hand');
  add('non-basic-power-one', SYNTHETIC_ATTACK, 'hand');
  add('non-basic-berserker', BERSERKER, 'hand');
  let session = new MatchSession({ ...restoreOptions, eventPoolId, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'] }, false);
  session.state = state;
  const action = { type: 'activate_ability', cardInstanceId: 'source', abilityId: 'sc-melusine-2.peri-dancer' } as const;
  if (moved) {
    const move = session.getPlayerView('p1').legalActions.find(action => action.type === 'normal_move');
    expect(move).toBeDefined();
    expect(session.dispatchPlayerAction('p1', move!).ok).toBe(true);
  }
  const activation = session.dispatchPlayerAction('p1', action);
  expect(activation.rejection).toBeUndefined();
  const options = session.getPlayerView('p1').pendingDecision!;
  expect(options.candidates).toEqual(moved ? ['normal', 'moved'] : ['normal']);
  const choose = (selectedIds: string[]) => session.dispatchPlayerAction('p1', {
    type: 'choose_target', decisionId: session.getPlayerView('p1').pendingDecision!.id, selectedIds,
  });
  if (!moved) {
    const beforeInvalid = structuredClone(session.state);
    expect(choose(['moved']).ok).toBe(false);
    expect(session.state).toEqual(beforeInvalid);
  }
  expect(choose([route]).ok).toBe(true);
  session = restoreMatchSession(session.serializeSession(), restoreOptions);
  const target = session.getPlayerView('p1').pendingDecision!;
  expect(target.candidates.sort()).toEqual(route === 'moved' ? ['new-1','old-1','old-2','old-3'] : ['old-1','old-2','old-3']);
  expect(target.max).toBe(route === 'moved' ? 3 : 2);
  expect(session.getClientProjection('p1').interactionWindows.find(window => window.id === target.id)?.controllerId).toBe('p1');
  expect(session.getClientProjection('p2').interactionWindows.some(window => window.id === target.id)).toBe(false);
  const beforeInvalid = structuredClone(session.state);
  expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: target.id, selectedIds: ['old-1'] }).ok).toBe(false);
  expect(session.state).toEqual(beforeInvalid);
  for (const id of ['non-basic','non-basic-power-one','non-basic-berserker']) expect(choose([id]).ok).toBe(false);
  expect(choose(target.candidates).ok).toBe(false);
  expect(session.state).toEqual(beforeInvalid);
  const runtimeBefore = session.state.abilityRuntime!;
  const declarations = runtimeBefore.playCounters.attacksDeclaredByPlayer.p1 ?? 0;
  const cardsPlayed = runtimeBefore.playCounters.cardsPlayedByPlayer.p1 ?? 0;
  const spent = runtimeBefore.manaSpentThisRound?.p1 ?? 0;
  const regularPlay = actionTurnProgress(session.state, 'p1')?.regularPlay;
  const manaBeforePlay = session.state.players[0]!.mana;
  const command = { type: 'choose_target', decisionId: target.id, selectedIds: decline ? [] : route === 'moved' ? ['new-1','old-1','old-2'] : ['old-1','old-2'] } as const;
  expect(session.dispatchPlayerAction('p1', { ...command, selectedIds: [...command.selectedIds] }).ok).toBe(true);
  for (const id of command.selectedIds) expect(session.state.cards.find(card => card.instanceId === id)?.zone).toBe('attack_area');
  const cost = !decline && route === 'moved' ? 2 : 0;
  expect(session.state.players[0]!.mana).toBe(manaBeforePlay - cost);
  const runtimeAfter = session.state.abilityRuntime!;
  expect(runtimeAfter.manaSpentThisRound?.p1 ?? 0).toBe(spent + cost);
  if (cost) expect(runtimeAfter.cardState['new-1']?.paidManaOnPlay).toBe(2);
  if (decline) expect(session.state.cards.find(card => card.instanceId === 'new-1')?.zone).toBe('hand');
  expect((runtimeAfter.attackPlayFacts ?? []).map(fact => fact.instanceId)).toEqual(command.selectedIds);
  expect(runtimeAfter.playCounters.cardsPlayedByPlayer.p1 ?? 0).toBe(cardsPlayed + command.selectedIds.length);
  expect(runtimeAfter.playCounters.attacksDeclaredByPlayer.p1 ?? 0).toBe(declarations);
  expect(actionTurnProgress(session.state, 'p1')?.regularPlay).toBe(regularPlay);
  const settled = structuredClone(session.state);
  expect(session.dispatchPlayerAction('p1', { ...command, selectedIds: [...command.selectedIds] }).ok).toBe(false);
  expect(session.state).toEqual(settled);
  expect(session.getPlayerView('p1').legalActions).not.toContainEqual(action);
});

it.each([
  { type: 'gt', left: { var: 'controller.movement_distance_this_round' }, right: 0 },
  [{ type: 'exists_target', targetRef: 'route' }],
  [{ type: 'unknown_option_condition' }],
])('rejects malformed or unsupported choice-option gates at load time', (conditions) => {
  const raw = JSON.parse(readFileSync(new URL('../fixtures/a-b64-melusine-s2.json', import.meta.url), 'utf8'));
  raw.cards[0].abilities[0].targets[0].options[1].conditions = conditions;
  expect(loadAuthoringJson(raw).report).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: expect.stringContaining('options'), status: 'unsupported' }),
  ]));
});