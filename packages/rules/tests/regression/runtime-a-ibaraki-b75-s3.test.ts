import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns, resolveTargetCandidates } from '../../src/ability/interpreter';
import { deriveBattleParticipantsFromState, getTotalPowerBreakdowns } from '../../src/core/combat-resolver';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const selector = { type: 'player', selector: 'opponents_encountered_on_battlefield_this_round' };
const restorePackKind = 'trusted_authoring_fixture' as const;

it.each([
  { settle: false, publicFirst: false },
  { settle: true, publicFirst: false },
  { settle: true, publicFirst: true },
])('targets actual encounters (settle=$settle, public first=$publicFirst)', ({ settle, publicFirst }) => {
  let session = afterKiritsuguSetup(createMatchSession({ seed: 751, startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, humanPlayerIds: ['p1', 'p2', 'p3'] }));
  const state = session.state;
  state.round.activePhase = 'action';
  state.round.prioritySeat = 2;
  state.currentSituationModifiers = [];
  state.eventPlacements = [];
  state.modeState = {};
  for (const player of state.players) {
    player.locationId = 'magic_workshop';
    player.mana = 12;
  }
  state.players[0]!.locationId = 'miyama_town';
  initializeActionTurns(state);
  const move = session.dispatchPlayerAction('p2', { type: 'normal_move', locationId: 'miyama_town' });
  expect(move.rejection).toBeUndefined();

  state.round.prioritySeat = 1;
  state.ruleOverrides = { ...state.ruleOverrides, ignoreEngagementForMovementPlayerIds: ['p1'] };
  const separate = session.dispatchPlayerAction('p1', { type: 'normal_move', locationId: 'shinto' });
  expect(separate.rejection).toBeUndefined();
  state.round.prioritySeat = 3;
  const laterVisit = session.dispatchPlayerAction('p3', { type: 'normal_move', locationId: 'miyama_town' });
  expect(laterVisit.rejection).toBeUndefined();

  const snapshot = session.serializeSession();
  const forged = structuredClone(snapshot);
  forged.state.abilityRuntime!.battlefieldEncountersThisRound!.round++;
  expect(() => restoreMatchSession(forged, { restorePackKind })).toThrow();
  session = restoreMatchSession(snapshot, { restorePackKind });
  const before = session.getState();
  expect(resolveTargetCandidates(session.state, 'p1', '', selector)).toEqual(['p2']);
  expect(session.getState()).toEqual(before);
  if (settle) {
    const sourceId = 'servant.ibaraki.skill.sc-ibaraki-3';
    const abilityId = 'sc-ibaraki-3.rashomon';
    const pack = loadAuthoringJson({
      schemaVersion: 'fd-card-authoring-v1', id: 'servant.ibaraki', name: '茨木童子', class: 'Berserker',
      cards: [{
        id: sourceId, name: '罗生门大怨起', cardType: 'servant_skill', owner: { type: 'servant', id: 'servant.ibaraki' },
        cardFace: { typeLabel: '力量/宝具', attributes: ['力量', '宝具'], cost: 5, basePower: 9 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [],
        abilities: [{
          id: abilityId, kind: 'phase_action', printedClause: '将曾同场对手移至本人所在战场，随机弃一张后降低同场对手威力。',
          activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
          targets: [{ ...selector, id: 'opponent', count: { min: 1, max: 1 } }],
          conditions: [{ type: 'exists_target', targetRef: 'opponent' }],
          effects: [{ type: 'move_encountered_opponent_and_reduce_power_by_discard', targetRef: 'opponent' }],
          execution: { mode: 'automatic', allowedOperations: [] },
        }],
      }],
    });
    expect(pack.report).toEqual([]);
    const board = session.state;
    const runtime = board.abilityRuntime!;
    runtime.pack.cards[sourceId] = pack.cards[sourceId]!;
    const alternate = runtime.pack.cards['basic.strength.5']!;
    const basic = { ...alternate, id: 'fixture.discard-power-nine', cardFace: { ...alternate.cardFace, basePower: 9 } };
    runtime.pack.cards[basic.id] = basic;
    board.cards.push({ instanceId: 'rashomon', definitionId: sourceId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'field', visibility: { scope: 'public' } });
    runtime.cardState.rashomon = { active: true, faceDown: false, playedRound: board.round.roundNumber };
    for (const card of board.cards.filter(card => card.ownerPlayerId === 'p2' && card.zone === 'hand')) {
      card.zone = 'discard';
      card.visibility = { scope: 'public' };
    }
    for (const [id, owner, visible] of [['discard-1', 'p2', publicFirst], ['discard-2', 'p2', !publicFirst], ['other-hand', 'p4', false]] as const) {
      board.cards.push({ instanceId: id, definitionId: (id === 'discard-2') === publicFirst ? alternate.id : basic.id, ownerPlayerId: owner, controllerPlayerId: owner,
        zone: 'hand', visibility: visible ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: owner } });
    }
    board.players[3]!.locationId = 'shinto';
    advanceAbilityPhase(board, 'battle');
    board.round.prioritySeat = 1;

    const action = { type: 'activate_ability', cardInstanceId: 'rashomon', abilityId } as const;
    expect(session.dispatchPlayerAction('p1', action).rejection).toBeUndefined();
    const pending = session.getPlayerView('p1').pendingDecision!;
    expect(pending.candidates).toEqual(['p2']);
    session = restoreMatchSession(session.serializeSession(), { restorePackKind });
    const command = { type: 'choose_target', decisionId: pending.id, selectedIds: ['p2'] } as const;
    const blocked = restoreMatchSession(session.serializeSession(), { restorePackKind });
    blocked.state.eventPlacements.push({ locationId: 'shinto', eventCardId: 'event.waxing_moon_ritual.vengeful_spirit_barrier',
      visibility: { scope: 'public' }, battleModifiers: [] });
    const beforeBlocked = blocked.getState();
    expect(blocked.dispatchPlayerAction('p1', { ...command, selectedIds: ['p2'] }).ok).toBe(false);
    expect(blocked.getState()).toEqual(beforeBlocked);
    const protectedSession = restoreMatchSession(session.serializeSession(), { restorePackKind });
    const protectedBoard = protectedSession.state;
    const shield = 'fixture.opponent-protection';
    protectedBoard.abilityRuntime!.pack.cards[shield] = {
      ...basic, id: shield,
      abilities: [{ ...pack.cards[sourceId]!.abilities[0]!, id: 'shield', activation: { trigger: 'while_active' },
        kind: 'passive', conditions: [], targets: [], effects: [],
        ruleModifiers: [{ rule: 'opponent_ability_effects', operation: 'ignore', scope: { subject: 'controller' } }] }],
    };
    protectedBoard.cards.push({ instanceId: 'shield', definitionId: shield, ownerPlayerId: 'p2', controllerPlayerId: 'p2',
      zone: 'field', visibility: { scope: 'public' } });
    const beforeProtection = protectedSession.getState();
    expect(protectedSession.dispatchPlayerAction('p1', { ...command, selectedIds: ['p2'] }).ok).toBe(false);
    expect(protectedSession.getState()).toEqual(beforeProtection);

    const unblockedFork = restoreMatchSession(session.serializeSession(), { restorePackKind });
    const beforeInvalid = session.getState();
    expect(session.dispatchPlayerAction('p1', { ...command, selectedIds: ['p3'] }).ok).toBe(false);
    expect(session.getState()).toEqual(beforeInvalid);
    expect(session.dispatchPlayerAction('p1', { ...command, selectedIds: ['p2'] }).rejection).toBeUndefined();
    expect(session.state.players[1]?.locationId).toBe('shinto');
    const discarded = session.state.cards.filter(card => card.instanceId.startsWith('discard-') && card.zone === 'discard');
    expect(discarded).toHaveLength(1);
    const discardedId = discarded[0]!.instanceId;
    expect(['discard-1', 'discard-2']).toContain(discardedId);
    const wasPublic = discardedId === 'discard-1' ? publicFirst : !publicFirst;
    expect(beforeInvalid.cards.find(card => card.instanceId === discardedId)?.visibility.scope).toBe(wasPublic ? 'public' : 'owner_only');
    expect(discarded[0]!.visibility.scope).toBe('public');
    // The live RNG may select either hand card, but the same signed fork must select the same physical card.
    expect(unblockedFork.dispatchPlayerAction('p1', { ...command, selectedIds: ['p2'] }).rejection).toBeUndefined();
    expect(unblockedFork.state.cards.filter(card => card.instanceId.startsWith('discard-') && card.zone === 'discard').map(card => card.instanceId)).toEqual([discardedId]);
    const actualPower = discarded[0]!.definitionId === basic.id ? 9 : 5;
    expect(session.state.cards.find(card => card.instanceId === 'other-hand')?.zone).toBe('hand');
    const total = session.state.abilityRuntime!.ongoingEffects.flatMap(effect => effect.ruleModifiers.map(modifier => modifier.definition))
      .find(modifier => modifier.rule === 'battle.totalPower' && (modifier.scope as { playerIds?: string[] })?.playerIds?.includes('p2'));
    expect(total).toMatchObject({ value: -actualPower, scope: { playerIds: ['p2', 'p4'] } });
    const participants = deriveBattleParticipantsFromState(session.state, 'shinto');
    for (const participant of participants) {
      const applied = getTotalPowerBreakdowns(session.state, participant).filter(modifier => modifier.value === -actualPower);
      expect(applied.map(modifier => modifier.value)).toEqual(participant.playerId === 'p1' ? [] : [-actualPower]);
    }
    const settled = session.getState();
    expect(session.dispatchPlayerAction('p1', { ...command, selectedIds: ['p2'] }).ok).toBe(false);
    expect(session.getState()).toEqual(settled);
  }
  advanceAbilityPhase(session.state, 'battle', state.round.roundNumber + 1);
  expect(resolveTargetCandidates(session.state, 'p1', '', selector)).toEqual(settle ? ['p2', 'p4'] : []);
});

it('records an actual deployment encounter before either player moves away', () => {
  const session = afterKiritsuguSetup(createMatchSession({ seed: 752, startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, humanPlayerIds: ['p1', 'p2'] }));
  const state = session.state;
  state.round.activePhase = 'advance';
  state.round.prioritySeat = 2;
  state.currentSituationModifiers = [];
  state.eventPlacements = [];
  state.modeState = {};
  for (const player of state.players) {
    player.locationId = 'magic_workshop';
    player.mana = 12;
  }
  state.players[0]!.locationId = 'miyama_town';
  delete state.players[1]!.locationId;
  const deployed = session.dispatchPlayerAction('p2', { type: 'deploy_player', locationId: 'miyama_town' });
  expect(deployed.rejection).toBeUndefined();
  advanceAbilityPhase(state, 'action');
  initializeActionTurns(state);
  state.round.prioritySeat = 1;
  state.ruleOverrides = { ...state.ruleOverrides, ignoreEngagementForMovementPlayerIds: ['p1'] };
  const separate = session.dispatchPlayerAction('p1', { type: 'normal_move', locationId: 'recon' });
  expect(separate.rejection).toBeUndefined();
  expect(resolveTargetCandidates(state, 'p1', '', selector)).toEqual(['p2']);
  expect(resolveTargetCandidates(state, 'p2', '', selector)).toEqual(['p1']);
});