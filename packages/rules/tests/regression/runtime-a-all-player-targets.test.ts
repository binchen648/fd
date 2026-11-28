import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { initializeAbilityRuntime, loadAuthoringJson } from '../../src/index';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { MatchSession, restoreMatchSession, createMatchSession } from '../../src/match-session';

const owner = 'servant.ibaraki';
const card = owner + '.skill.sc-ibaraki-2';
const ability = 'sc-ibaraki-2.mana-burn';

it.each([
  { eligible: true, changesEligibility: false },
  { eligible: false, changesEligibility: false },
  { eligible: true, changesEligibility: true },
])('Mana Burn settles full target sets (eligible: $eligible, changes eligibility: $changesEligibility)', ({ eligible, changesEligibility }) => {
  const archive = JSON.parse(readFileSync('packages/rules/tests/fixtures/a-b65-ibaraki-mana-burn.json', 'utf8'));
  const loaded = loadAuthoringJson(archive);
  expect(loaded.report).toEqual([]);
  expect(loaded.cards[card]?.mode).toBe('automatic');
  if (changesEligibility) {
    const phaseAbility = loaded.cards[card]!.abilities.find(entry => entry.id === ability)!;
    phaseAbility.targets.unshift({ ...phaseAbility.targets[0]!, id: 'initial-high-mana' });
    phaseAbility.effects = [{ type: 'adjust_mana', targetRef: 'initial-high-mana', amount: -1 }, ...phaseAbility.effects.flatMap(effect => (effect.branches as Array<{ then: typeof phaseAbility.effects }>).flatMap(branch => branch.then))];
  }

  const seats = ['p1', 'p2', 'p3', 'p4'];
  const session = createMatchSession({ seed: 20261121, humanPlayerIds: seats });
  const state = session.state;
  for (const player of state.players) {
    if (!seats.includes(player.id)) {
      player.status = 'eliminated';
      continue;
    }
    player.locationId = player.id === 'p3' ? 'miyama_town' : 'shinto';
    player.mana = eligible && ['p2', 'p3'].includes(player.id) ? 8 : 7;
    player.vp = 6;
  }
  const controller = state.players[0]!;
  controller.servantCardId = owner;
  state.servantOwnership = { ...state.servantOwnership, [owner]: 'p1' };
  state.modeState = {};
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: controller.seat };
  initializeActionTurns(state);
  state.cards = [];
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  const pack = state.abilityRuntime!.pack;
  expect(pack.cards[card]).toBeUndefined();
  const basic = Object.values(pack.cards).find((def) =>
    def.cardType === 'basic_attack' && def.cardFace.cost === 0 && def.cardFace.attributes.includes('力量'))!;
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
  state.cards.push(
    { instanceId: 'burn-skill', definitionId: card, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'basic', definitionId: basic.id, zone: 'hand', ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  );
  expect(session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
  const stage = { type: 'stage_attack_card', cardInstanceId: 'burn-skill', faceDown: false } as const;
  state.players[0]!.mana = 8;
  const beforeIllegalPlay = structuredClone(state);
  expect(session.dispatchPlayerAction('p1', stage).ok).toBe(false);
  expect(state).toEqual(beforeIllegalPlay);
  state.players[0]!.mana = 7;
  expect(session.dispatchPlayerAction('p1', stage)).toMatchObject({ ok: true });
  expect(session.dispatchPlayerAction('p1', { ...stage, cardInstanceId: 'basic' }).ok).toBe(true);
  expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
  expect(state.players[0]!.mana).toBe(5);

  const action = { type: 'activate_ability', cardInstanceId: 'burn-skill', abilityId: ability } as const;
  expect(session.dispatchPlayerAction('p1', action).ok).toBe(false);
  state.round.activePhase = 'battle';
  expect(session.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(action));
  const result = session.dispatchPlayerAction('p1', action);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(state.players.slice(0, 4).map((player) => player.vp)).toEqual(eligible && !changesEligibility ? [6, 4, 5, 6] : [6, 6, 6, 6]);
  const settled = structuredClone(state);
  expect(session.dispatchPlayerAction('p1', action).ok).toBe(false);
  expect(state).toEqual(settled);
});

it.each([false, true])('Red Lotus validates the battlefield after save and restore (closed: %s)', (closed) => {
  const archive = JSON.parse(readFileSync('packages/rules/tests/fixtures/a-b63-jeanne-red-lotus.json', 'utf8'));
  const pack = loadAuthoringJson(archive);
  expect(pack.report).toEqual([]);
  const state = createSeededGameState({ activeSeats: [1, 2, 3, 4] });
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  state.players.forEach((p, i) => {
    p.locationId = i === 2 ? 'recon' : 'miyama_town';
    if (i === 3) p.status = 'eliminated';
    p.mana = 8;
  });
  const cardInstanceId = 'red-lotus';
  state.cards = [{ instanceId: cardInstanceId, definitionId: 'servant.jeanne.skill.sc-jeanne-3',
    ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } }];
  initializeAbilityRuntime(state, pack);
  const options = { restorePackKind: 'trusted_authoring_fixture', persistenceSecret: 'all-targets-test' } as const;
  let session = new MatchSession({ ...options, humanPlayerId: 'p1', humanPlayerIds: state.players.map(p => p.id) }, false);
  session.state = state;
  expect(session.dispatchPlayerAction('p1', { type: 'play_card', cardInstanceId }).ok).toBe(true);
  expect(state.players[0]?.mana).toBe(2);
  const activation = { type: 'activate_ability', cardInstanceId, abilityId: 'sc-jeanne-3.red-lotus' } as const;
  const before = structuredClone(state);
  expect(session.dispatchPlayerAction('p1', activation).ok).toBe(false);
  expect(state).toEqual(before);
  advanceAbilityPhase(state, 'battle');
  state.round.prioritySeat = 1;
  session = restoreMatchSession(session.serializeSession(), options);
  if (closed) session.state.modeState = { ...session.state.modeState, closedLocations: ['miyama_town'] };
  const preActivation = structuredClone(session.state);
  const result = session.dispatchPlayerAction('p1', activation);
  if (closed) {
    expect(result.ok).toBe(false);
    expect(session.state).toEqual(preActivation);
    return;
  }
  expect(result.rejection).toBeUndefined();
  expect(result.ok).toBe(true);
  expect(session.state.abilityRuntime?.pendingDecision).toBeUndefined();
  expect(session.state.abilityRuntime?.effectDefeats).toMatchObject([{ targetPlayerIds: ['p1', 'p2'] }]);
  expect(session.dispatchPlayerAction('p1', activation).ok).toBe(false);
});
