import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { describe, expect, it } from 'vitest';
import {
  calculateCardPower, createMatchSession, dispatchAbilityCommand, getLegalActions, initializeAbilityRuntime, initializeActionTurns,
  loadAuthoringJson, playAbilityCardBatch, restoreMatchSession,
} from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { GameState } from '../../src/schema/game';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

const archive = readFileSync(new URL('../fixtures/b33-tezcat.json', import.meta.url), 'utf8');
const owner = 'servant.tezcat';
const skill = (number: number) => owner + '.skill.sc-tezcat-' + number;
const basic = 'fixture.joint.basic';

function setup(): GameState {
  const loaded = loadAuthoringJson(archive);
  loaded.cards[basic] = {
    id: basic, name: 'Fixture basic attack', cardType: 'basic_attack', printedText: '',
    cardFace: { attributes: ['力量'], cost: 2, basePower: 2 }, playTiming: { phase: 'action' },
    playRequirements: [], abilities: [], mode: 'automatic',
  } as (typeof loaded.cards)[string];
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  state.cards = [];
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  state.players[0]!.servantCardId = owner;
  for (const [seat, player] of state.players.entries()) {
    Object.assign(player, { mana: 12, vp: 4, commandSpells: 1, locationId: seat < 2 ? 'miyama_town' : 'shinto' });
  }
  initializeAbilityRuntime(state, loaded);
  return state;
}

function put(state: GameState, instanceId: string, definitionId: string, playerId: string, zone: 'hand' | 'skill' | 'attack_area') {
  const active = zone === 'attack_area';
  state.cards.push({ instanceId, definitionId, zone, ownerPlayerId: playerId, controllerPlayerId: playerId,
    visibility: active ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: playerId } });
  state.abilityRuntime!.cardState[instanceId] = { active, faceDown: false, playedRound: state.round.roundNumber };
}

describe('Tezcat frozen authoring Runtime', () => {
  it('loads all three cards without disabling any of the six authored abilities', () => {
    const loaded = loadAuthoringJson(archive);

    expect(loaded.report.filter(entry => entry.status === 'unsupported')).toEqual([]);
    expect(Object.values(loaded.cards).flatMap(card => card.abilities).map(ability => ability.id)).toEqual([
      'sc-tezcat-1.required-additional', 'sc-tezcat-1.joint-other-modifier',
      'sc-tezcat-2.battlefield-offer', 'sc-tezcat-3.true-name-release',
      'sc-tezcat-3.seal-play-cost', 'sc-tezcat-3.defeat-engaged',
    ]);
  });

  it('compiles the real Tezcat roster while excluding the historical S2 action offer', () => {
    const source = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
    const library = compileLoadedPlaytestPack(source).library;

    const pack = compileExecutableCardPack(library);
    expect(pack.characters[owner]?.cardIds).toEqual([skill(1), skill(2), skill(3)]);
    expect(pack.decks[owner]).toHaveLength(12);
    expect(pack.cards[skill(2)]?.abilities.map(a=>a.id)).toEqual(['sc-tezcat-2.charm-of-conflict']);
    expect(pack.cards[skill(2)]?.cardFace).toMatchObject({basePower:5,cost:2});
    expect([skill(1), skill(2), skill(3)].map(id => pack.cards[id]?.mode)).toEqual(['automatic', 'automatic', 'automatic']);
  });

  it('fails closed when the frozen joint or invite parameters are widened', () => {
    const altered = JSON.parse(archive);
    altered.cards[0].abilities[1].effects[0].manaCostIncrease = 1;
    altered.cards[1].abilities[0].effects[0].lossVp = 3;
    const issues = loadAuthoringJson(altered).report.filter(entry => entry.path === 'jointBattlefieldAttack.gateway');
    expect(issues.map(entry => entry.abilityId)).toEqual(['sc-tezcat-1.joint-other-modifier', 'sc-tezcat-2.battlefield-offer']);
  });

  it('requires a same-batch companion and charges and powers only other jointly played attacks', () => {
    const state = setup();
    put(state, 'source', skill(1), 'p1', 'skill');
    put(state, 'older', basic, 'p1', 'attack_area');
    for (const id of ['a', 'b']) put(state, id, basic, 'p1', 'hand');
    const play = (ids: string[]) => playAbilityCardBatch(state, 'p1', ids.map(cardInstanceId => ({ cardInstanceId })));
    expect(() => play(['source'])).toThrow();
    state.players[0]!.mana = 7;
    expect(() => play(['source', 'a', 'b'])).toThrow();
    expect(state.players[0]!.mana).toBe(7);
    expect(state.cards.find(card => card.instanceId === 'a')?.zone).toBe('hand');

    state.players[0]!.mana = 12;
    play(['source', 'a', 'b']);
    expect(state.players[0]!.mana).toBe(4);
    expect(state.abilityRuntime!.cardState.a?.paidManaOnPlay).toBe(4);
    expect(['source', 'older', 'a', 'b'].map(id => calculateCardPower(state, id).value)).toEqual([3, 2, 3, 3]);
    state.abilityRuntime!.cardState.source!.active = false;
    expect(calculateCardPower(state, 'a').value).toBe(2);
    expect(state.abilityRuntime!.cardState.a?.paidManaOnPlay).toBe(4);
    state.round.roundNumber++;
    expect(calculateCardPower(state, 'a').value).toBe(2);
  });

  it('pays one Seal atomically, reveals the servant, and applies native effect defeat only to opponents in the battle', () => {
    const state = setup();
    put(state, 'sun', skill(3), 'p1', 'skill');
    Object.assign(state.players[0]!, { commandSpells: 0 });
    expect(() => playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'sun' }])).toThrow();
    expect(state.players[0]).toMatchObject({ mana: 12, commandSpells: 0 });
    expect(state.cards[0]!.zone).toBe('skill');

    Object.assign(state.players[0]!, { commandSpells: 1 });
    playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'sun' }]);
    expect(state.players[0]).toMatchObject({ mana: 7, commandSpells: 0 });
    expect(state.abilityRuntime!.revealedServants).toContain('p1');
    expect(state.abilityRuntime!.normalCommandSealUseHistory ?? []).toEqual([]);
    state.round.activePhase = 'battle';
    const command = { type: 'activate_ability' as const, cardInstanceId: 'sun', abilityId: 'sc-tezcat-3.defeat-engaged' };
    const activated = dispatchAbilityCommand(state, 'p1', command);
    expect(activated, JSON.stringify(activated)).toMatchObject({ ok: true });
    expect(state.abilityRuntime!.effectDefeats).toMatchObject([{ targetPlayerIds: ['p2'] }]);
  });

  it('offers a real paid attack in seat order and keeps each player’s eligible cards private', () => {
    const state = setup();
    put(state, 'offer', skill(2), 'p1', 'attack_area');
    for (const owner of ['p1', 'p2', 'p3']) put(state, owner + '-basic', basic, owner, 'hand');
    const command = { type: 'activate_ability' as const, cardInstanceId: 'offer', abilityId: 'sc-tezcat-2.battlefield-offer' };
    const activated = dispatchAbilityCommand(state, 'p1', command);
    expect(activated, JSON.stringify(activated)).toMatchObject({ ok: true });
    expect(getLegalActions(state, 'p2')).toEqual([]);
    const ownChoice = getLegalActions(state, 'p1')[0];
    expect(ownChoice).toMatchObject({ type: 'choose_target', candidates: ['p1-basic'], min: 0, max: 1 });
    if (ownChoice?.type !== 'choose_target') throw new Error('Missing own offer');
    const decline = dispatchAbilityCommand(state, 'p1', { type: 'choose_target', decisionId: ownChoice.decisionId, selectedIds: [] });
    expect(decline, JSON.stringify(decline)).toMatchObject({ ok: true });
    const next = getLegalActions(state, 'p2')[0];
    expect(next).toMatchObject({ type: 'choose_target', candidates: ['p2-basic'] });
    if (next?.type !== 'choose_target') throw new Error('Missing next offer');
    const choose = (selectedIds: string[]) => dispatchAbilityCommand(state, 'p2', { type: 'choose_target', decisionId: next.decisionId, selectedIds });
    expect(choose(['p3-basic']).ok).toBe(false);
    expect(state.players[1]!.mana).toBe(12);
    expect(choose(['p2-basic']).ok).toBe(true);
    expect(state.players[1]!.mana).toBe(10);
    expect(state.cards.find(card => card.instanceId === 'p2-basic')?.zone).toBe('attack_area');
    expect(choose(['p2-basic']).ok).toBe(false);
    expect(dispatchAbilityCommand(state, 'p1', command).ok).toBe(false);
  });

  it('uses the round starter for offer order even when the source acts later', () => {
    const state = setup();
    state.round.startingSeat = 2;
    state.players[2]!.locationId = 'miyama_town';
    put(state, 'offer', skill(2), 'p1', 'attack_area');
    for (const owner of ['p1', 'p2', 'p3']) put(state, owner + '-basic', basic, owner, 'hand');
    const command = { type: 'activate_ability' as const, cardInstanceId: 'offer', abilityId: 'sc-tezcat-2.battlefield-offer' };
    expect(dispatchAbilityCommand(state, 'p1', command).ok).toBe(true);
    for (const playerId of ['p2', 'p3', 'p1']) {
      const decision = getLegalActions(state, playerId)[0];
      expect(decision).toMatchObject({ type: 'choose_target', candidates: [playerId + '-basic'] });
      if (decision?.type !== 'choose_target') throw new Error('Missing ordered offer');
      expect(dispatchAbilityCommand(state, playerId, { type: 'choose_target', decisionId: decision.decisionId, selectedIds: [] }).ok).toBe(true);
    }
  });

  it('records the accepted player when an on-play trigger replaces the Runtime transaction', () => {
    const state = setup();
    state.players[2]!.locationId = 'miyama_town';
    const playing = state.abilityRuntime!.pack.cards[basic]!;
    playing.abilities.push({
      id: 'fixture-play-transaction', printedClause: '', kind: 'forced_trigger', activation: { trigger: 'on_card_played' },
      conditions: [], targets: [], effects: [{ type: 'adjust_victory_points', amount: 1 }, { type: 'play_selected_cards', target: 'empty' }],
      cost: [], ruleModifiers: [], creates: [], lifecycle: {}, responseWindow: {}, limit: {}, visibility: {},
      execution: { mode: 'automatic', allowedOperations: [] },
    });
    put(state, 'offer', skill(2), 'p1', 'attack_area');
    put(state, 'p2-basic', basic, 'p2', 'hand');
    put(state, 'p3-basic', basic, 'p3', 'hand');
    const opened = dispatchAbilityCommand(state, 'p1', { type: 'activate_ability', cardInstanceId: 'offer', abilityId: 'sc-tezcat-2.battlefield-offer' });
    expect(opened.ok).toBe(true);
    const decision = getLegalActions(state, 'p2')[0];
    if (decision?.type !== 'choose_target') throw new Error('Missing first eligible offer');
    const result = dispatchAbilityCommand(state, 'p2', { type: 'choose_target', decisionId: decision.decisionId, selectedIds: ['p2-basic'] });
    expect(result, JSON.stringify(result.rejection)).toMatchObject({ ok: true });
    expect(state.players[1]).toMatchObject({ vp: 5, mana: 10 });
    expect(state.abilityRuntime!.pendingBattlefieldAttackOfferTransaction?.playedPlayerIds).toEqual(['p2']);
    expect(getLegalActions(state, 'p3')[0]).toMatchObject({ type: 'choose_target', candidates: ['p3-basic'] });
  });

  it('keeps a declined AI offer private in MatchSession projected logs', () => {
    const session = createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1'] });
    const state = setup();
    session.state = state;
    session.logs = []; session.replay = []; session.replaySnapshots = [];
    put(state, 'offer', skill(2), 'p1', 'attack_area');
    put(state, 'private-ai-card', basic, 'p2', 'hand');
    initializeActionTurns(state);
    const command = { type: 'activate_ability' as const, cardInstanceId: 'offer', abilityId: 'sc-tezcat-2.battlefield-offer' };
    expect(session.dispatchPlayerAction('p1', command).ok).toBe(true);
    expect(session.autoResolveNonInteractiveWindows()).toBeUndefined();
    expect(session.logs.some(entry => entry.type === 'ai_decision')).toBe(true);
    expect(state.cards.find(card => card.instanceId === 'private-ai-card')?.zone).toBe('hand');
    expect(JSON.stringify(session.projectToClientState('p1').logs)).not.toContain('private-ai-card');
  });

  it('restores the pending and completed offer, then charges only the actual loser in MatchSession', () => {
    const session = createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    const state = setup();
    session.state = state;
    session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
    put(state, 'offer', skill(2), 'p1', 'attack_area');
    put(state, 'choice-p2', basic, 'p2', 'hand');
    initializeActionTurns(state);

    const command = { type: 'activate_ability' as const, cardInstanceId: 'offer', abilityId: 'sc-tezcat-2.battlefield-offer' };
    const opened = session.dispatchPlayerAction('p1', command);
    expect(opened, JSON.stringify(opened.rejection)).toMatchObject({ ok: true });
    const restore = (snapshot: ReturnType<typeof session.serializeSession>) => restoreMatchSession(snapshot, { restorePackKind: 'trusted_authoring_fixture' });
    const pending = session.serializeSession();
    const continued = restore(pending);
    const decision = getLegalActions(continued.state, 'p2')[0];
    expect(decision).toMatchObject({ type: 'choose_target', candidates: ['choice-p2'] });
    if (decision?.type !== 'choose_target') throw new Error('Missing restored offer');
    const chosen = continued.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: decision.decisionId, selectedIds: ['choice-p2'] });
    expect(chosen, JSON.stringify(chosen.rejection)).toMatchObject({ ok: true });

    const completed = continued.serializeSession();
    const corrupt = structuredClone(completed);
    corrupt.state.abilityRuntime!.battlefieldAttackOfferSettlements![0]!.playedPlayerIds = ['p3'];
    expect(() => restore(corrupt)).toThrow();
    const combat = restore(completed);
    combat.state.round.activePhase = 'battle';
    combat.state.round.prioritySeat = 3;
    combat.advanceToNextDecision();
    const events = combat.state.abilityRuntime!.events.filter(event => event.abilityId === command.abilityId);
    expect(events.filter(event => event.type === 'victory_points_adjusted')).toEqual([
      expect.objectContaining({ playerId: 'p2', delta: -2 }),
      expect.objectContaining({ playerId: 'p1', delta: 2 }),
    ]);
    expect(combat.state.abilityRuntime!.battlefieldAttackOfferSettlements).toEqual([]);
  });
});
