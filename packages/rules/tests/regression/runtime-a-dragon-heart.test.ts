import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { readFileSync } from 'node:fs';
import { grantMasterAscension } from '../../src/ability/master-ascension-unlock-capability';
import { describe, expect, it } from 'vitest';

import { advanceAbilityPhase, createMatchSession, loadAuthoringJson, processAbilityEvent, restoreMatchSession } from '../../src/index';

const sourceDefinitionId = 'test.dragon-heart';
const abilityId = 'test.dragon-heart.after-scoring';

const restoreOptions = { restorePackKind: 'trusted_authoring_fixture' as const };

function setup(opponentAttack: string, sourcePower = 7) {
  const session = afterKiritsuguSetup(createMatchSession({ ...restoreOptions, seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1'] }));
  const { state } = session;
  state.round.activePhase = 'battle';
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  for (const [index, player] of state.players.entries()) {
    player.status = index < 2 ? 'active' : 'eliminated';
    if (index < 2) player.locationId = 'shinto';
    else delete player.locationId;
    player.vp = 5;
  }
  const pack = loadAuthoringJson({
    schemaVersion: 'fd-card-authoring-v1', id: 'test.dragon',
    cards: [{
      id: sourceDefinitionId, name: 'Dragon Heart fixture', cardType: 'servant_attack',
      owner: { type: 'servant', id: 'test.dragon' }, cardFace: { typeLabel: '迅捷', basePower: sourcePower, attributes: ['迅捷'], cost: 0 },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      abilities: [{
        id: abilityId, kind: 'forced_trigger',
        activation: { trigger: 'after_battle_ended', requiresSourceState: 'active' },
        conditions: [{ type: 'winner_faced_stronger_matching_attack' }],
        effects: [{ type: 'adjust_victory_points', amount: -3 }],
        execution: { mode: 'automatic' },
      }],
    }],
  });
  expect(pack.report).toEqual([]);
  Object.assign(state.abilityRuntime!.pack.cards, pack.cards);
  const putAttack = (ownerId: string, definitionId: string) => {
    const card = state.cards.find((entry) => entry.ownerPlayerId === ownerId && entry.zone === 'deck')!;
    expect(state.abilityRuntime!.pack.cards[definitionId]).toBeDefined();
    card.definitionId = definitionId;
    card.zone = 'attack_area';
    card.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[card.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    return card.instanceId;
  };
  putAttack('p1', sourceDefinitionId);
  putAttack('p1', 'basic.strength.2');
  putAttack('p2', opponentAttack);
  return session;
}

function battleMethods(session: ReturnType<typeof createMatchSession>) {
  return session as unknown as { resolveBattlePhase(): void; flushPostScoringBattleEvents(): void };
}

function penalties(session: ReturnType<typeof createMatchSession>) {
  return session.state.abilityRuntime!.events.filter(event =>
    event.type === 'victory_points_adjusted' && event.abilityId === abilityId);
}

describe('Dragon Heart terminal attack comparison', () => {
  it('uses individual attack power and charges 3 VP after MatchSession scores the battle', () => {
    const session = setup('basic.strength.5');
    battleMethods(session).resolveBattlePhase();
    const scored = session.state.log.find(entry => entry.type === 'battle_scored' && entry.message === 'scored:shinto');
    expect(scored?.payload?.winnerPlayerIds).toEqual(['p1']);
    expect(penalties(session)).toEqual([expect.objectContaining({ playerId: 'p1', delta: -3, before: 9, after: 6 })]);
  });

  it.each([
    ['different attributes', 'basic.magecraft.5', 7, 'p1'],
    ['equal card power', 'basic.strength.2', 7, 'p1'],
    ['no victory', 'basic.strength.5', 1, 'p2'],
  ])('does not deduct when %s', (_, attack, sourcePower, winner) => {
    const session = setup(attack, sourcePower);
    battleMethods(session).resolveBattlePhase();
    const scored = session.state.log.find(entry => entry.type === 'battle_scored' && entry.message === 'scored:shinto');
    expect(scored?.payload?.winnerPlayerIds).toEqual([winner]);
    expect(penalties(session)).toEqual([]);
  });

  it('compares modified card power and ignores a stronger attack at another battlefield', () => {
    const session = setup('basic.strength.5');
    const { state } = session;
    const ownAttack = state.cards.find(card => card.controllerPlayerId === 'p1' && card.zone === 'attack_area' &&
      card.definitionId === 'basic.strength.2')!;
    state.abilityRuntime!.cardState[ownAttack.instanceId]!.roundPowerBonus = {
      round: state.round.roundNumber, amount: 3, sourceAbilityId: 'test.current-power-bonus',
    };
    const other = state.players.find(player => player.id === 'p3')!;
    other.status = 'active';
    other.locationId = 'miyama_town';
    const otherAttack = state.cards.find(card => card.controllerPlayerId === other.id && card.zone === 'deck')!;
    otherAttack.definitionId = 'basic.strength.5';
    otherAttack.zone = 'attack_area';
    otherAttack.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[otherAttack.instanceId] = {
      active: true, faceDown: false, playedRound: state.round.roundNumber,
      roundPowerBonus: { round: state.round.roundNumber, amount: 5, sourceAbilityId: 'test.off-field-bonus' },
    };
    battleMethods(session).resolveBattlePhase();
    expect(state.log.filter(entry => entry.type === 'battle_scored')).toHaveLength(2);
    expect(penalties(session)).toEqual([]);
  });

  it('handles a victory awarded by Return Silence without a normal power comparison', () => {
    const session = setup('basic.strength.5', 1);
    const { state } = session;
    const olga = loadAuthoringJson(readFileSync('data/authoring/masters/master.olga-marie.json', 'utf8'));
    // Preserve compiled placement metadata for the authenticated ascension grant.
    const compiledOlive = state.abilityRuntime!.pack.cards['master.olga-marie.skill.ascension']!;
    expect(compiledOlive).toMatchObject({ initialPlacement: 'outside_game' });
    Object.assign(state.abilityRuntime!.pack.cards, olga.cards, { [compiledOlive.id]: compiledOlive });
    const source = state.cards.find(card => card.controllerPlayerId === 'p1' && card.zone === 'deck')!;
    source.definitionId = 'master.olga-marie.skill.trismegistus-grief';
    source.zone = 'field';
    source.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[source.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    processAbilityEvent(state,{id:'owner-turn-prior-loss',type:'after_controller_loses_battle',playerId:'p1',battlePhaseResolutionId:'prior-phase',battleId:'prior-battle',resultId:'prior-result',battlefieldId:'shinto',battleParticipantIds:['p1','p2'],battleResult:{winners:['p2'],loserIds:['p1']}});
    // Use the printed Shakespeare unlock; normal Return Silence also defeats Olga.
    const recipient = state.players.find(player => player.id === 'p1')!;
    recipient.masterCardId = 'master.olga-marie';
    recipient.servantCardId = 'servant.shakespeare';
    const unlockSourceId = 'fixture-olga-shakespeare-role-reversal';
    const unlockDefinition = 'servant.shakespeare.skill.sc-shakespeare-2';
    state.cards.push({ instanceId: unlockSourceId, definitionId: unlockDefinition, ownerPlayerId: 'p1',
      controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } });
    const unlock = state.abilityRuntime!.pack.cards[unlockDefinition]!.abilities.find(a => a.id === 'sc-shakespeare-2.role-reversal')!;
    state.round.activePhase = 'action';
    expect(grantMasterAscension(state, { controllerId: 'p1', sourceCardId: unlockSourceId, abilityId: unlock.id, selections: {} }, unlock))
      .toBe('master-ascension:p1:master.olga-marie.skill.ascension');
    state.round.prioritySeat=1;
    advanceAbilityPhase(state,'battle',state.round.roundNumber);
    battleMethods(session).resolveBattlePhase();
    const scoredBattle = state.log.find(entry => entry.type === 'battle_scored' && entry.message === 'scored:shinto');
    expect(scoredBattle?.payload?.winnerPlayerIds).toEqual(['p1']);
    expect(penalties(session)).toEqual([expect.objectContaining({ playerId: 'p1', delta: -3 })]);
  });

  it('preserves the frozen comparison across restore and ignores a replay', () => {
    const session = setup('basic.strength.5');
    const methods = battleMethods(session);
    const flush = methods.flushPostScoringBattleEvents.bind(session);
    methods.flushPostScoringBattleEvents = () => {
      if (!session.state.abilityRuntime?.pendingBattleTerminalEvent) flush();
    };
    methods.resolveBattlePhase();
    const event = session.state.abilityRuntime?.pendingBattleTerminalEvent;
    expect(event?.battleOutcomes).toContainEqual(expect.objectContaining({
      battlefieldId: 'shinto', strongerMatchingAttackWinnerIds: ['p1'],
    }));
    expect(penalties(session)).toEqual([]);
    expect(session.state.abilityRuntime!.pendingPostBattleEvents?.length).toBeGreaterThan(0);
    const beforePrematureEvent = structuredClone(session.state);
    processAbilityEvent(session.state, event!);
    expect(session.state).toEqual(beforePrematureEvent);
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), restoreOptions);
    battleMethods(restored).resolveBattlePhase();
    expect(penalties(restored)).toHaveLength(1);
    processAbilityEvent(restored.state, event!);
    expect(penalties(restored)).toHaveLength(1);
  });
});
