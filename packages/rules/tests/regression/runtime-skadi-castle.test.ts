import { projectAbilityState } from '../../src/ability/interpreter';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import * as rules from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';

const frozen = () => JSON.parse(readFileSync('packages/rules/tests/fixtures/b21-skadi.json', 'utf8'));

it('accepts the frozen Castle fields without semantic lowering', () => {
  const archive = frozen();
  const pack = rules.loadAuthoringJson(archive);
  expect(pack.report).toEqual([]);
  for (const raw of archive.cards[0].abilities.slice(1)) {
    expect(pack.cards[archive.cards[0].id]?.abilities.find(ability => ability.id === raw.id)?.effects).toEqual(raw.effects);
  }
});

it('strictly compiles the frozen S3 abilities unchanged', () => {
  const archive = frozen();
  const skill = archive.cards[0];
  const {library} = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {
    workspaceRoot: process.cwd(),
  }));
  const compiled = compileExecutableCardPack(library).cards[skill.id]!;
  for (const raw of skill.abilities) {
    expect(compiled.abilities.find(ability => ability.id === raw.id)?.effects).toEqual(raw.effects);
  }
});

const CASTLE = 'servant.skadi.skill.sc-skadi-3';
function setup() {
  const pack = rules.loadAuthoringJson(frozen());
  expect(pack.report).toEqual([]);
  const state = createSeededGameState({activeSeats: [1, 2, 3]});
  const definitions = [
    ['castle', CASTLE, 'p1'],
    ['own-basic', 'fixture.basic', 'p1'],
    ['local-basic', 'fixture.basic', 'p2'],
    ['remote-basic', 'fixture.basic', 'p3'],
    ['wrong-basic', 'fixture.other', 'p2'],
  ] as const;
  pack.cards['fixture.basic'] = {...pack.cards[CASTLE]!, id: 'fixture.basic', cardType: 'basic_attack',
    abilities: [], cardFace: {basePower: 3, cost: 0, attributes: ['迅捷']}};
  pack.cards['fixture.other'] = {...pack.cards['fixture.basic'], id: 'fixture.other',
    cardFace: {basePower: 3, cost: 0, attributes: ['力量']}};
  state.cards = definitions.map(([instanceId, definitionId, ownerPlayerId]) => ({
    instanceId, definitionId, ownerPlayerId, controllerPlayerId: ownerPlayerId, zone: 'attack_area',
    visibility: {scope: 'public'},
  }));
  state.round.activePhase = 'advance';
  state.round.prioritySeat = 1;
  state.players.forEach((player, index) => {
    player.locationId = index === 2 ? 'shinto' : 'miyama_town';
    player.mana = 4;
  });
  rules.initializeAbilityRuntime(state, pack);
  for (const card of state.cards) {
    state.abilityRuntime!.cardState[card.instanceId] = {active: true, faceDown: false, playedRound: state.round.roundNumber};
  }
  return state;
}

it('blocks only same-location opponents through the canonical mana grant', () => {
  const state = setup();
  const blocked = (id: string) => projectAbilityState(state, id).players.find(p => p.id === id)?.tokens
    ?.find(t => t.id === 'aura.skadi.forbid_mana');
  expect(blocked('p2')?.summaryZh).toContain('P1《通往死亡满溢的魔境之门》');
  expect(blocked('p1')).toBeUndefined();
  expect(blocked('p3')).toBeUndefined();
  expect(rules.grantMana(state, 'p1', 2).actualAmount).toBe(2);
  expect(rules.grantMana(state, 'p2', 2).actualAmount).toBe(0);
  expect(rules.grantMana(state, 'p3', 2).actualAmount).toBe(2);
  expect(state.abilityRuntime!.manaGainedThisRound.byPlayer.p2).toBeUndefined();
  state.players[0]!.locationId = 'shinto';
  expect(rules.grantMana(state, 'p2', 2).actualAmount).toBe(2);
  expect(rules.grantMana(state, 'p3', 2).actualAmount).toBe(0);
  expect(blocked('p2')).toBeUndefined();
  expect(blocked('p3')).toBeDefined();
  state.abilityRuntime!.cardState.castle!.faceDown = true;
  expect(blocked('p3')).toBeUndefined();
  expect(rules.grantMana(state, 'p3', 2).actualAmount).toBe(2);
});

it('restores the choice, doubles only matching base power in the live battlefield and expires next round', () => {
  let state = setup();
  const activate = {type: 'activate_ability' as const, cardInstanceId: 'castle', abilityId: 'sc-skadi-3.castle-power'};
  expect(rules.dispatchAbilityCommand(state, 'p1', activate).ok).toBe(true);
  const session = rules.createMatchSession({humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture'});
  session.state = state; session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
  state = rules.restoreMatchSession(session.serializeSession(), {restorePackKind: 'trusted_authoring_fixture'}).state;
  const id = state.abilityRuntime!.pendingDecision!.id;
  const choose = (attribute: string) => rules.dispatchAbilityCommand(state, 'p1', {type: 'choose_target', decisionId: id, selectedIds: [attribute]});
  const before = structuredClone(state);
  expect(choose('宝具').ok).toBe(false);
  expect(state).toEqual(before);
  const stale = structuredClone(state);
  stale.abilityRuntime!.cardState.castle!.active = false;
  const staleBefore = structuredClone(stale);
  expect(rules.dispatchAbilityCommand(stale, 'p1', {type: 'choose_target', decisionId: id, selectedIds: ['迅捷']}).ok).toBe(false);
  expect(stale).toEqual(staleBefore);
  expect(choose('迅捷').ok).toBe(true);
  expect(choose('迅捷').ok).toBe(false);
  session.state = state;
  const settled = session.serializeSession();
  const forged = structuredClone(settled);
  forged.state.abilityRuntime!.cardState.castle!.sourceLocationBasicBasePowerMultiplier!.controllerId = 'p3';
  expect(() => rules.restoreMatchSession(forged, {restorePackKind: 'trusted_authoring_fixture'})).toThrow();
  state = rules.restoreMatchSession(settled, {restorePackKind: 'trusted_authoring_fixture'}).state;
  expect(rules.calculateCardPower(state, 'own-basic', 2).value).toBe(8);
  expect(rules.calculateCardPower(state, 'local-basic', 2).value).toBe(8);
  expect(rules.calculateCardPower(state, 'remote-basic', 2).value).toBe(5);
  expect(rules.calculateCardPower(state, 'wrong-basic', 2).value).toBe(5);
  state.players[0]!.locationId = 'shinto';
  expect(rules.calculateCardPower(state, 'local-basic', 2).value).toBe(5);
  expect(rules.calculateCardPower(state, 'remote-basic', 2).value).toBe(8);
  rules.advanceAbilityPhase(state, 'advance', state.round.roundNumber + 1);
  expect(rules.calculateCardPower(state, 'remote-basic', 2).value).toBe(5);
});

it('rejects Castle nodes embedded outside the exact top-level effect', () => {
  const archive = frozen();
  const ability = archive.cards[0].abilities.find((entry: {id: string}) => entry.id === 'sc-skadi-3.castle-power');
  ability.creates = ability.effects;
  ability.effects = [];
  expect(rules.loadAuthoringJson(archive).report).toContainEqual(expect.objectContaining({
    abilityId: ability.id, path: 'sourceLocationCastle.gateway',
  }));
});
