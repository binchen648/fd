import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { loadAuthoringJson } from '../../src/ability/loader';
import { calculateCardPower, cardManaCost, createMatchSession, getLegalActions, initializeAbilityRuntime, initializeActionTurns, isCanonicalGenericPendingDecisionForRestore, projectAbilityState, restoreMatchSession } from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { GameState } from '../../src/schema/game';

const archive = readFileSync(new URL('../fixtures/b20-valkyrie.json', import.meta.url), 'utf8');
const skill = (n: number) => 'servant.valkyrie.skill.sc-valkyrie-' + n;
const skillInstance = (n: number) => 'p1-' + skill(n);
const commanders = ['ortlinde', 'hildr', 'thrud'].map(name => 'card.x-commander' + name);

function setup(phase: GameState['round']['activePhase']) {
  const session = createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
  const state = createSeededGameState({ activeSeats: [1, 2] });
  state.round.activePhase = phase;
  state.round.prioritySeat = 1;
  state.players[0]!.servantCardId = 'servant.valkyrie';
  state.players[0]!.mana = 12;
  state.cards = [];
  session.state = state;
  session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
  const source = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
  const compiled = compileExecutableCardPack(compileLoadedPlaytestPack(source).library);
  initializeAbilityRuntime(state, compiled);
  initializeActionTurns(state);
  return session;
}

function put(state: GameState, id: string, zone: 'skill' | 'attack_area' | 'removed_from_game' | 'discard' | 'deck') {
  const active = zone === 'attack_area';
  const instanceId = id.startsWith('servant.valkyrie.skill.') ? 'p1-' + id : id;
  state.cards.push({ instanceId, definitionId: id, zone, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
    visibility: active ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: 'p1' } });
  state.abilityRuntime!.cardState[instanceId] = { active, faceDown: false, playedRound: state.round.roundNumber };
}

function activation(cardInstanceId: string, abilityId: string) {
  return { type: 'activate_ability' as const, cardInstanceId, abilityId };
}

describe('Valkyrie frozen authoring Runtime', () => {
  it('loads the three Commander lifecycle abilities on the cumulative Runtime', () => {
    const loaded = loadAuthoringJson(archive);
    expect(loaded.report.filter(entry => entry.status === 'unsupported')).toEqual([]);
    expect(Object.values(loaded.cards).flatMap(card => card.abilities.map(ability => ability.id))).toEqual(expect.arrayContaining([
      'sc-valkyrie-1.maiden-descent', 'sc-valkyrie-2.steel-shield', 'false-gungnir-retrigger-commanders',
    ]));
  });

  it('strictly compiles the frozen servant and its three Commander definitions', () => {
    const source = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
    const library = compileLoadedPlaytestPack(source).library;

    const compiled = compileExecutableCardPack(library);
    expect(compiled.characters['servant.valkyrie']?.cardIds).toEqual(expect.arrayContaining([skill(1), skill(2), skill(3)]));
    expect(commanders.map(id => compiled.cards[id]?.mode)).toEqual(['automatic', 'automatic', 'automatic']);
  });

  it('rejects a Commander count outside the accepted ability shape', () => {
    const raw = JSON.parse(archive);
    raw.cards[2].abilities[0].effects = [{ type: 'adjust_victory_points', amount: 1 }];
    raw.cards[2].abilities[0].conditions = [{ type: 'card_count_at_least' }];
    const loaded = loadAuthoringJson(raw);
    expect(loaded.report).toContainEqual(expect.objectContaining({
      abilityId: 'false-gungnir-retrigger-commanders', status: 'unsupported',
    }));
  });

  it('rejects ordinary play and restores the private advance relocation once without producing play facts', () => {
    const session = setup('action');
    put(session.state, skill(1), 'skill');
    for (const [index, zone] of (['removed_from_game', 'discard', 'deck'] as const).entries()) {
      put(session.state, commanders[index]!, zone);
    }
    const before = structuredClone(session.state);
    expect(getLegalActions(session.state, 'p1').some(action => action.type === 'play_card' && action.cardInstanceId === skillInstance(1))).toBe(false);
    expect(session.dispatchPlayerAction('p1', { type: 'play_card', cardInstanceId: skillInstance(1) }).ok).toBe(false);
    expect(session.state).toEqual(before);

    session.state.round.activePhase = 'advance';
    session.state.players[0]!.mana = 1;
    const start = activation(skillInstance(1), 'sc-valkyrie-1.maiden-descent');
    const opened = session.dispatchPlayerAction('p1', start);
    expect(opened, JSON.stringify(opened.rejection)).toMatchObject({ ok: true });
    const restored = restoreMatchSession(session.serializeSession(), { restorePackKind: 'trusted_authoring_fixture' });
    expect(getLegalActions(restored.state, 'p2')).toEqual([]);
    const decision = restored.state.abilityRuntime!.pendingDecision!;
    const stale = structuredClone(restored.state);
    stale.cards[1]!.controllerPlayerId = 'p2';
    expect(isCanonicalGenericPendingDecisionForRestore(stale, decision)).toBe(false);
    const select = (selectedIds: string[]) => restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: decision.id, selectedIds });
    expect(select([commanders[0] + '::hand', commanders[0] + '::attack_area', commanders[1] + '::hand']).ok).toBe(false);
    const selected = commanders.map((id, index) => id + (index === 1 ? '::hand' : '::attack_area'));
    const resolved = select(selected);
    expect(resolved, JSON.stringify(resolved.rejection)).toMatchObject({ ok: true });
    expect(restored.state.cards.slice(1).map(card => card.zone)).toEqual(['attack_area', 'hand', 'attack_area']);
    expect(restored.state.abilityRuntime!.attackPlayFacts ?? []).toEqual([]);
    expect(restored.state.players[0]!.mana).toBe(1);
    expect(select(selected).ok).toBe(false);
    expect(restored.dispatchPlayerAction('p1', start).ok).toBe(false);
    expect(restored.state.cards[0]!.zone).toBe('skill');
    restored.state.round.activePhase = 'round_end';
    restored.runUntilHumanInputOrRoundEnd();
    expect(restored.state.cards[0]!.zone).toBe('removed_from_game');
    expect(restored.state.abilityRuntime!.attackPlayFacts ?? []).toEqual([]);
  });

  it('quotes and charges Steel Shield current mana once and rejects an unavailable recalled target', () => {
    const session = setup('battle');
    const state = session.state;
    put(state, skill(2), 'skill');
    put(state, commanders[0]!, 'attack_area');
    const start = activation(skillInstance(2), 'sc-valkyrie-2.steel-shield');
    const cost = cardManaCost(state, skillInstance(2));
    expect(cost).toBeGreaterThan(0);
    state.players[0]!.mana = cost - 1;
    expect(session.dispatchPlayerAction('p1', start).ok).toBe(false);
    state.players[0]!.mana = cost;
    const opened = session.dispatchPlayerAction('p1', start);
    expect(opened, JSON.stringify(opened.rejection)).toMatchObject({ ok: true });
    expect(state.players[0]!.mana).toBe(cost);
    const decision = state.abilityRuntime!.pendingDecision!;
    expect(decision.candidates).toEqual([commanders[0]]);
    expect(projectAbilityState(state, 'p1').pendingDecision?.playBudget).toEqual({
      mana: cost, costs: { [commanders[0]!]: cost },
    });
    expect(projectAbilityState(state, 'p2').pendingDecision).toBeUndefined();
    const choice = { type: 'choose_target' as const, decisionId: decision.id, selectedIds: [commanders[0]!] };
    expect(session.dispatchPlayerAction('p1', { ...choice, selectedIds: [commanders[1]!] }).ok).toBe(false);
    expect(state.players[0]!.mana).toBe(cost);
    state.players[0]!.mana = cost - 1;
    expect(session.dispatchPlayerAction('p1', choice).ok).toBe(false);
    expect(state.cards.map(card => card.zone)).toEqual(['skill', 'attack_area']);
    state.players[0]!.mana = cost;
    expect(session.dispatchPlayerAction('p1', choice).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(0);
    expect(state.cards.map(card => card.zone)).toEqual(['attack_area', 'hand']);
    expect(state.abilityRuntime!.attackPlayFacts ?? []).toEqual([]);
    expect(session.dispatchPlayerAction('p1', choice).ok).toBe(false);
  });

  it('reuses only the live Commanders’ own on-play effects without recording a fresh play', () => {
    const session = setup('action');
    const state = session.state;
    put(state, skill(3), 'skill');
    commanders.forEach(id => put(state, id, 'attack_area'));
    state.abilityRuntime!.cardState[commanders[1]!]!.faceDown = true;
    const starting = commanders.map(id => calculateCardPower(state, id).value);
    const command = activation(skillInstance(3), 'false-gungnir-retrigger-commanders');
    expect(session.dispatchPlayerAction('p1', command).ok).toBe(false);
    state.cards[0]!.zone = 'attack_area';
    state.cards[0]!.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[skillInstance(3)]!.active = true;
    const result = session.dispatchPlayerAction('p1', command);
    expect(result, JSON.stringify(result.rejection)).toMatchObject({ ok: true });
    expect(commanders.map((id, i) => calculateCardPower(state, id).value - starting[i]!)).toEqual([2, 0, 6]);
    expect(state.abilityRuntime!.attackPlayFacts ?? []).toEqual([]);
    expect(state.abilityRuntime!.cardPlayCountByInstance ?? {}).toEqual({});
  });
});
