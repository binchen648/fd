import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import { calculateCardPower, createMatchSession, dispatchAbilityCommand, initializeAbilityRuntime, initializeActionTurns, isProtectedFromOpponentEffects, playAbilityCardBatch, projectAbilityState, restoreMatchSession } from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { projectCurrentPlayerPowers } from '../../src/core/combat-resolver';

const archive = readFileSync(new URL('../fixtures/b56-siegfried.json', import.meta.url), 'utf8');

describe('Siegfried B56 historical typed fields', () => {
  it('loads the scoped S1 and S3 contracts on the current A baseline', () => {
    const loaded = loadAuthoringJson(archive);
    const affected = new Set([
      'sc-siegfried-1.play-vp-loss',
      'sc-siegfried-1.invisibility-cloak',
      'sc-siegfried-3.reveal-hand-power',
    ]);
    expect(loaded.report.filter(entry => affected.has(entry.abilityId ?? '') && entry.status === 'unsupported')).toEqual([]);
    expect(Object.values(loaded.cards).flatMap(card => card.abilities)
      .filter(ability => affected.has(ability.id) && ability.execution.mode === 'automatic')).toHaveLength(affected.size);
  });

  it('fails closed when the play-loss clause is duplicated under creates', () => {
    const raw = JSON.parse(archive);
    const ability = raw.cards[0].abilities[0];
    ability.creates.push(structuredClone(ability.effects[0]));
    expect(loadAuthoringJson(raw).report).toContainEqual(expect.objectContaining({
      abilityId: 'sc-siegfried-1.play-vp-loss', status: 'unsupported',
    }));
  });

  it('reveals a one-shot hand snapshot and counts printed formula power before modifiers', () => {
    const pack = loadAuthoringJson(archive);
    const state = createSeededGameState({ activeSeats: [1, 2] });
    state.cards = [];
    state.round.activePhase = 'action';
    state.round.prioritySeat = 1;
    state.round.roundNumber = 4;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    const sword = 'servant.siegfried.skill.sc-siegfried-3';
    for (const [id, basePower] of [['formula', { op: 'var', name: 'round.number' }], ['three', 3], ['four', 4]] as const) {
      pack.cards[id] = { ...pack.cards[sword]!, id, cardType: 'basic_attack', abilities: [], cardFace: { attributes: ['力量'], basePower, cost: 0 } };
    }
    initializeAbilityRuntime(state, pack);
    const put = (id: string, zone: 'attack_area' | 'hand') => {
      const active = zone === 'attack_area';
      state.cards.push({ instanceId: id, definitionId: id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone,
        visibility: active ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: 'p1' } });
      state.abilityRuntime!.cardState[id] = { active, faceDown: false, playedRound: 4 };
    };
    put(sword, 'attack_area');
    for (const id of ['formula', 'three', 'four']) put(id, 'hand');
    const before = projectCurrentPlayerPowers(state, ['p1']).p1!;
    const command = { type: 'activate_ability' as const, cardInstanceId: sword, abilityId: 'sc-siegfried-3.reveal-hand-power' };
    const result = dispatchAbilityCommand(state, 'p1', command);
    expect(result, JSON.stringify(result.ok ? null : result.rejection)).toMatchObject({ ok: true });
    expect(projectAbilityState(state, 'p2').lastHandReveal?.cards.map(entry => entry.definitionId)).toEqual(['formula', 'three', 'four']);
    expect(projectCurrentPlayerPowers(state, ['p1']).p1).toBe(before + 4);
    expect(projectAbilityState(state, 'p2').cards.filter(card => card.zone === 'hand').every(card => !card.definitionId)).toBe(true);
    expect(dispatchAbilityCommand(state, 'p1', command).ok).toBe(false);
    const session = createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    session.state = state;
    session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
    initializeActionTurns(state);
    const restored = restoreMatchSession(session.serializeSession(), { restorePackKind: 'trusted_authoring_fixture' });
    expect(projectCurrentPlayerPowers(restored.state, ['p1']).p1).toBe(before + 4);
    expect(projectAbilityState(restored.state, 'p2').lastHandReveal?.cards.map(entry => entry.definitionId)).toEqual(['formula', 'three', 'four']);
    state.abilityRuntime!.cardState[sword]!.active = false;
    expect(projectCurrentPlayerPowers(state, ['p1']).p1).toBe(0);
  });

  it('counts only successful plays of the physical cloak and restores its temporary location protection', () => {
    const session = createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    const state = createSeededGameState({ activeSeats: [1, 2] });
    const cloak = 'servant.siegfried.skill.sc-siegfried-1';
    state.cards = [{ instanceId: cloak, definitionId: cloak, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } }];
    state.round.activePhase = 'action';
    state.round.prioritySeat = 1;
    state.players[0]!.servantCardId = 'servant.siegfried';
    Object.assign(state.players[0]!, { mana: 15, vp: 8, locationId: 'miyama_town' });
    state.players[1]!.locationId = 'miyama_town';
    initializeAbilityRuntime(state, loadAuthoringJson(archive));
    const play = () => playAbilityCardBatch(state, 'p1', [{ cardInstanceId: cloak }]);
    play();
    expect(state.players[0]!.vp).toBe(7);
    expect(() => play()).toThrow();
    expect(state.players[0]!.vp).toBe(7);
    state.cards[0]!.zone = 'skill';
    state.abilityRuntime!.cardState[cloak]!.active = false;
    play();
    expect(state.players[0]!.vp).toBe(5);
    expect(state.abilityRuntime!.cardPlayCountByInstance?.[cloak]).toBe(2);

    state.abilityRuntime!.revealedServants.push('p1');
    const result = dispatchAbilityCommand(state, 'p1', { type: 'activate_ability', cardInstanceId: cloak, abilityId: 'sc-siegfried-1.invisibility-cloak' });
    expect(result.ok).toBe(true);
    expect(state.abilityRuntime!.revealedServants).not.toContain('p1');
    expect(isProtectedFromOpponentEffects(state, 'p1', 'p2')).toBe(true);
    const beforePower = calculateCardPower(state, cloak).value;
    const runtime = state.abilityRuntime!;
    const modifier = { sourceCardId: cloak, controllerId: 'p2', definition: {
      rule: 'card.currentPower', operation: 'add', scope: { subject: 'explicit_ids', playerIds: ['p1'] }, value: -3,
    } };
    const opponentEffect = { id: 'fixture-opponent-power', sourceCardId: cloak, controllerId: 'p2', abilityId: 'fixture',
      starts: 'immediate', duration: 'this_round', startRound: state.round.roundNumber, publicZones: [], ruleModifiers: [modifier] };
    runtime.ongoingEffects.push(opponentEffect);
    expect(calculateCardPower(state, cloak).value).toBe(beforePower);
    state.players[1]!.locationId = 'shinto';
    expect(isProtectedFromOpponentEffects(state, 'p1', 'p2')).toBe(false);
    expect(calculateCardPower(state, cloak).value).toBe(beforePower - 3);
    runtime.ongoingEffects.pop();

    session.state = state;
    session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
    initializeActionTurns(state);
    const restored = restoreMatchSession(session.serializeSession(), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.abilityRuntime!.cardPlayCountByInstance?.[cloak]).toBe(2);
    expect(restored.state.abilityRuntime!.revealedServants).not.toContain('p1');
    restored.state.round.activePhase = 'round_end';
    restored.runUntilHumanInputOrRoundEnd();
    expect(restored.state.abilityRuntime!.revealedServants).toContain('p1');
  });
});
