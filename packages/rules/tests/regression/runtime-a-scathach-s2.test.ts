import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { describe, expect, it } from 'vitest';

import { createMatchSession, dispatchAbilityCommand, loadAuthoringJson, processAbilityEvent, projectAbilityState, restoreMatchSession } from '../../src/index';
import { stageBattleTerminalEvent } from '../../src/ability/battle-terminal';

const cardId = 'test.scathach.s2-source';
const abilityId = 'sc-scathach-2.death-omen-victory';
const persistence = {
  restorePackKind: 'trusted_authoring_fixture' as const,
  persistenceSecret: 'fb2-49-persistence-secret:' + '54'.repeat(32),
  persistenceScope: 'fb2-49-persistence-scope:' + '25'.repeat(32),
};

function reload(session: ReturnType<typeof createMatchSession>) {
  return restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), persistence);
}

const deathOmen = {
  id: abilityId, kind: 'forced_trigger',
  activation: { trigger: 'after_controller_wins_battle', requiresSourceState: 'active' },
  conditions: [{ type: 'controller_won_battle' }],
  effects: [{ type: 'adjust_victory_points', amount: { op: 'var', var: 'battle_opponent_count' } }],
  execution: { mode: 'automatic' },
};

function loadFixtureAbility(ability: object) {
  return loadAuthoringJson({
    schemaVersion: 'fd-card-authoring-v1', id: 'test.scathach',
    cards: [{
      id: cardId, name: 'Scathach S2 fixture', cardType: 'servant_skill', owner: { type: 'servant', id: 'test.scathach' }, playTiming: { phase: 'action', window: 'controller_play_card_window' },
      cardFace: { cost: 0, basePower: 0, typeLabel: '宝具', attributes: ['宝具'] }, abilities: [ability],
    }],
  });
}

function addAbilitySource(session: ReturnType<typeof createMatchSession>, ability: object): string {
  const { state } = session;
  const pack = loadFixtureAbility(ability);
  expect(pack.report).toEqual([]);
  const source = state.cards.find((card) => card.ownerPlayerId === 'p1' && card.zone === 'hand')!;
  state.abilityRuntime!.pack.cards[cardId] = pack.cards[cardId]!;
  source.definitionId = cardId;
  source.zone = 'field';
  source.visibility = { scope: 'public' };
  state.abilityRuntime!.cardState[source.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
  return source.instanceId;
}

describe('Scathach S2 Death Omen', () => {
  it('rejects an activation limit on the repeatable victory-event reward', () => {
    const pack = loadFixtureAbility({ ...deathOmen, limit: { type: 'per_game', uses: 1, scope: 'this_card' } });
    expect(pack.report).toContainEqual(expect.objectContaining({ path: 'effects[0].amount.var', status: 'unsupported' }));
  });

  it.each([1, 2])('awards one VP per actual opponent at the MatchSession battle settlement (%i)', (count) => {
    const session = afterKiritsuguSetup(createMatchSession({ seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1'] }));
    const { state } = session;
    state.round.activePhase = 'battle';
    state.eventPlacements = [];
    state.currentSituationModifiers = [];
    for (const [index, player] of state.players.entries()) {
      player.status = index <= count ? 'active' : 'eliminated';
      if (index <= count) player.locationId = 'shinto';
      else delete player.locationId;
      player.vp = 0;
    }
    const attack = state.cards.find((card) => card.ownerPlayerId === 'p1' && card.zone === 'deck')!;
    attack.definitionId = 'basic.strength.5';
    attack.zone = 'attack_area';
    attack.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[attack.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    addAbilitySource(session, deathOmen);
    (session as unknown as { resolveBattlePhase: () => void }).resolveBattlePhase();

    const results = Object.values(state.abilityRuntime!.trustedBattleResultSnapshots ?? {});
    expect(results.find((result) => result.battlefieldId === 'shinto')?.winners).toEqual(['p1']);
    expect(state.abilityRuntime!.events).toContainEqual(expect.objectContaining({
      type: 'victory_points_adjusted', abilityId, playerId: 'p1', delta: count,
    }));
  });

  it('counts participants whose battle-loss effects were suppressed', () => {
    const session = afterKiritsuguSetup(createMatchSession({ seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1'] }));
    addAbilitySource(session, deathOmen);
    session.state.round.activePhase = 'battle';
    const initialVp = session.state.players[0]!.vp;
    const resultId = 'battle-phase:1:battle:shinto:1:result';
    stageBattleTerminalEvent(session.state, {
      battlePhaseResolutionId: 'battle-phase:1', battleIds: ['battle-phase:1:battle:shinto:1'], resultIds: [resultId],
      scoringReceiptIds: ['battle-phase:1:score:shinto'], battleParticipantIds: ['p1', 'p2', 'p3'],
      battleOutcomes: [{ battlefieldId: 'shinto', participantPlayerIds: ['p1', 'p2', 'p3'], winnerPlayerIds: ['p1'] }],
    });
    processAbilityEvent(session.state, {
      id: resultId, type: 'after_battle_result_determined', battlePhaseResolutionId: 'battle-phase:1',
      battleId: 'battle-phase:1:battle:shinto:1', resultId, battlefieldId: 'shinto',
      battleParticipantIds: ['p1', 'p2'], battleResult: { winners: ['p1'], loserIds: ['p2'] },
    });
    expect(session.state.players[0]!.vp).toBe(initialVp + 2);
  });

  it('uses each trusted victory once across restore and ignores standalone win events and losses', () => {
    const original = afterKiritsuguSetup(createMatchSession({ ...persistence, seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1'] }));
    addAbilitySource(original, deathOmen);
    original.state.round.activePhase = 'battle';
    const baseVp = original.state.players[0]!.vp;
    const participants = ['p1', 'p2', 'p3'];
    const resultEvent = (id: string, winners: string[]) => ({
      id, resultId: id, type: 'after_battle_result_determined' as const, battlefieldId: 'shinto',
      battleId: id + ':battle', battlePhaseResolutionId: 'battle-phase:1', battleParticipantIds: participants,
      battleResult: { winners, loserIds: participants.filter((id) => !winners.includes(id)) },
    });
    const loss = resultEvent('loss', ['p2']);
    processAbilityEvent(original.state, loss);
    const win = resultEvent('win', ['p1']);
    const beforeRejectedWin = structuredClone(original.state);
    processAbilityEvent(original.state, { ...win, type: 'after_controller_wins_battle', id: 'win:win:p1', playerId: 'p1' });
    expect(original.state).toEqual(beforeRejectedWin);
    expect(original.state.players[0]!.vp).toBe(baseVp);
    processAbilityEvent(original.state, win);
    expect(original.state.players[0]!.vp).toBe(baseVp + 2);
    const restored = reload(original);
    processAbilityEvent(restored.state, win);
    processAbilityEvent(restored.state, { ...win, type: 'after_controller_wins_battle', id: 'win:win:p1', playerId: 'p1' });
    expect(restored.state.players[0]!.vp).toBe(baseVp + 2);
    processAbilityEvent(restored.state, resultEvent('next-win', ['p1']));
    expect(restored.state.players[0]!.vp).toBe(baseVp + 4);
  });
});
const closeAbilityId = 'sc-scathach-2.piercing-spear-close';
const closeAbility = {
  id: closeAbilityId, kind: 'phase_action',
  activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
  conditions: [
    { type: 'phase_is', phase: 'combat' },
    { type: 'target_count_equals', scope: 'same_battlefield_opponents', count: 1 },
  ],
  effects: [{ type: 'opponent_close_one_non_residual' }],
  execution: { mode: 'automatic' },
  markers: ['m50_structured_v1'],
};

function setupClose(count: number, opponentCount = 1) {
  const session = afterKiritsuguSetup(createMatchSession({ ...persistence, seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'] }));
  const { state } = session;
  state.modeState={...state.modeState,cardPlayForbids:[]};
  state.round.activePhase = 'battle';
  state.round.prioritySeat = state.players[0]!.seat;
  for (const [index, player] of state.players.entries()) {
    player.status = index <= opponentCount ? 'active' : 'eliminated';
    if (index <= opponentCount) player.locationId = 'shinto';
    else delete player.locationId;
  }
  const sourceId = addAbilitySource(session, closeAbility);
  const attacks = state.cards.filter((card) => card.ownerPlayerId === 'p2' && card.zone === 'deck').slice(0, count);
  expect(attacks).toHaveLength(count);
  for (const attack of attacks) {
    attack.definitionId = 'basic.strength.5';
    attack.zone = 'attack_area';
    attack.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[attack.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
  }
  const activate = () => dispatchAbilityCommand(state, 'p1', { type: 'activate_ability', cardInstanceId: sourceId, abilityId: closeAbilityId });
  return { session, state, attacks, activate };
}

describe('Scathach S2 forced close', () => {
  it('lets the sole opponent choose exactly one of their own non-residual attacks to close', () => {
    const { state, attacks, activate } = setupClose(2);
    expect(activate().ok).toBe(true);
    const pending = state.abilityRuntime!.pendingDecision!;
    expect(pending.controllerId).toBe('p2');
    expect(pending.candidates).toEqual(attacks.map((attack) => attack.instanceId));
    const command = { type: 'choose_target' as const, decisionId: pending.id, selectedIds: [attacks[1]!.instanceId] };
    expect(dispatchAbilityCommand(state, 'p1', command).ok).toBe(false);
    expect(dispatchAbilityCommand(state, 'p2', command).ok).toBe(true);
    expect(state.abilityRuntime!.cardState[attacks[0]!.instanceId]?.active).toBe(true);
    expect(state.abilityRuntime!.cardState[attacks[1]!.instanceId]?.active).toBe(false);
    expect(dispatchAbilityCommand(state, 'p2', command).ok).toBe(false);
  });

  it('does not open a choice with two opponents, no attack, or only residual attacks', () => {
    const two = setupClose(2, 2);
    expect(two.activate().ok).toBe(false);
    expect(two.state.abilityRuntime!.pendingDecision).toBeUndefined();
    const empty = setupClose(0);
    expect(empty.activate().ok).toBe(false);
    expect(empty.state.abilityRuntime!.pendingDecision).toBeUndefined();
    const residual = setupClose(1);
    const pack = residual.state.abilityRuntime!.pack;
    const attack = pack.cards['basic.strength.5']!;
    pack.cards['test.residual'] = { ...attack, id: 'test.residual', abilities: [{
      ...pack.cards[cardId]!.abilities[0]!, kind: 'residual', effects: [], conditions: [], lifecycle: { cleanup: 'remain_active' },
    }] };
    residual.attacks[0]!.definitionId = 'test.residual';
    expect(residual.activate().ok).toBe(false);
    expect(residual.state.abilityRuntime!.pendingDecision).toBeUndefined();
  });

  it('keeps a single card choice private, restores it, and rejects the same choice if the attack becomes invalid', () => {
    const { session, state, attacks, activate } = setupClose(1);
    expect(activate().ok).toBe(true);
    const pending = state.abilityRuntime!.pendingDecision!;
    const selectedId = attacks[0]!.instanceId;
    const command = { type: 'choose_target' as const, decisionId: pending.id, selectedIds: [selectedId] };
    const restored = reload(session);
    expect(projectAbilityState(restored.state, 'p1').pendingDecision).toBeUndefined();
    expect(projectAbilityState(restored.state, 'p2').pendingDecision?.candidates).toEqual([selectedId]);
    restored.state.abilityRuntime!.cardState[selectedId]!.active = false;
    const before = structuredClone(restored.state);
    expect(dispatchAbilityCommand(restored.state, 'p2', command).ok).toBe(false);
    expect(restored.state).toEqual(before);
    restored.state.abilityRuntime!.cardState[selectedId]!.active = true;
    expect(dispatchAbilityCommand(restored.state, 'p2', command).ok).toBe(true);
    expect(restored.state.abilityRuntime!.cardState[selectedId]).toMatchObject({ active: false, faceDown: true });
  });
});
