import { describe, expect, it } from 'vitest';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';

import {
  advanceAbilityPhase,
  applyBattleScoring,
  isDeferredAbilityRuntimeProvenanceValidForRestore,
  processAbilityEvent,
  restoreMatchSession,
  resolveBattlefield,
} from '../../src/index';
import { createPostOpeningSession as createMatchSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const OLGA_PLAYER_ID = 'p4';
const ASTRONOMY_ID = 'master.olga-marie.skill.astronomical-science';
const ASTRONOMY_ABILITY_ID = 'astronomical-science.first-loss';
const TRISMEGISTUS_ID = 'master.olga-marie.skill.trismegistus-grief';

type Session = ReturnType<typeof createMatchSession>;

function activateAttack(session: Session, ownerPlayerId: string, definitionId = 'basic.strength.5'): void {
  const card = session.state.cards.find((candidate) =>
    candidate.ownerPlayerId === ownerPlayerId && ['hand', 'deck'].includes(candidate.zone));
  if (!card) throw new Error(`Missing attack fixture card for ${ownerPlayerId}`);
  card.definitionId = definitionId;
  card.zone = 'attack_area';
  card.visibility = { scope: 'public' };
  session.state.abilityRuntime!.cardState[card.instanceId] = {
    active: true,
    faceDown: false,
    playedRound: session.state.round.roundNumber,
  };
}

function prepareBattleSession(): { session: Session; astronomyInstanceId: string; trismegistusInstanceId: string } {
  const session = createMatchSession({ seed: 20260904, humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'] });
  const pairing = session.pairings.find((candidate) => candidate.playerId === OLGA_PLAYER_ID);
  expect(pairing?.master.id).toBe('master.olga-marie');

  session.state.round.activePhase = 'battle';
  session.state.eventPlacements = [];
  session.state.currentSituationModifiers = [];
  session.state.battleResults = [];
  session.battleHistory = [];
  session.logs = [];
  session.state.abilityRuntime!.hostRequests = [];
  session.state.abilityRuntime!.responseWindows = [];
  session.state.abilityRuntime!.pendingPostBattleEvents = [];
  session.state.abilityRuntime!.pendingDelayedActivations = [];
  delete session.state.abilityRuntime!.pendingBattleTerminalEvent;
  delete session.state.abilityRuntime!.pendingDecision;

  const active = new Set(['p1', 'p2', 'p3', OLGA_PLAYER_ID]);
  for (const player of session.state.players) {
    player.status = active.has(player.id) ? 'active' : 'eliminated';
    player.vp = 0;
    player.militaryResult = 0;
    if (player.id === 'p1' || player.id === 'p2') player.locationId = 'miyama_town';
    else if (player.id === 'p3' || player.id === OLGA_PLAYER_ID) player.locationId = 'shinto';
    else delete player.locationId;
  }

  for (const card of session.state.cards) {
    if (card.zone === 'field' || card.zone === 'attack_area') {
      card.zone = 'discard';
      card.visibility = { scope: 'owner_only', ownerPlayerId: card.ownerPlayerId };
      if (session.state.abilityRuntime!.cardState[card.instanceId]) {
        session.state.abilityRuntime!.cardState[card.instanceId]!.active = false;
      }
    }
  }

  const astronomy = session.state.cards.find((card) =>
    card.ownerPlayerId === OLGA_PLAYER_ID && card.definitionId === ASTRONOMY_ID);
  const trismegistus = session.state.cards.find((card) =>
    card.ownerPlayerId === OLGA_PLAYER_ID && card.definitionId === TRISMEGISTUS_ID);
  expect(astronomy).toBeTruthy();
  expect(trismegistus).toBeTruthy();
  astronomy!.zone = 'skill';
  astronomy!.controllerPlayerId = OLGA_PLAYER_ID;
  astronomy!.visibility = { scope: 'owner_only', ownerPlayerId: OLGA_PLAYER_ID };
  trismegistus!.zone = 'skill';
  trismegistus!.controllerPlayerId = OLGA_PLAYER_ID;
  trismegistus!.visibility = { scope: 'owner_only', ownerPlayerId: OLGA_PLAYER_ID };
  session.state.abilityRuntime!.cardState[trismegistus!.instanceId] = {
    active: false,
    faceDown: false,
    playedRound: 0,
  };

  activateAttack(session, 'p2');
  activateAttack(session, 'p3');
  return {
    session,
    astronomyInstanceId: astronomy!.instanceId,
    trismegistusInstanceId: trismegistus!.instanceId,
  };
}

function resolveAndScoreTwoBattles(session: Session) {
  const resolvedBattles: typeof session.state.battleResults = [];
  for (const battlefieldId of ['miyama_town', 'shinto']) {
    const before = session.state.battleResults.length;
    Object.assign(session.state, resolveBattlefield(session.state, { battlefieldId, revealHiddenEvents: true }).nextState);
    if (session.state.battleResults.length > before) {
      resolvedBattles.push(structuredClone(session.state.battleResults.at(-1)!));
    }
  }
  expect(resolvedBattles).toHaveLength(2);
  const scoringLogStart = session.state.log.length;
  Object.assign(session.state, applyBattleScoring(session.state).nextState);
  return {
    resolvedBattles,
    freshScoringLogs: session.state.log.slice(scoringLogStart),
  };
}

function battleBridge(session: Session) {
  return session as unknown as {
    queuePostScoringBattleEvents(
      battles: typeof session.state.battleResults,
      freshScoringLogs: typeof session.state.log,
      akihaRemainders: ReadonlyMap<number, ReadonlyMap<string, 0 | 1>>,
    ): void;
    flushPostScoringBattleEvents(): void;
  };
}

function activatedCount(session: Session): number {
  return session.state.abilityRuntime!.events.filter((entry) =>
    entry.type === 'card_activated' &&
    entry.playerId === OLGA_PLAYER_ID &&
    entry.abilityId === ASTRONOMY_ABILITY_ID).length;
}

describe('P3-B17 Olga first-loss ACTIVATE TO14 recertification', () => {
  it('stages exactly once only after both scoring receipts, keeps full first-loss provenance, and activates only at round_end', () => {
    const { session, astronomyInstanceId, trismegistusInstanceId } = prepareBattleSession();
    const { resolvedBattles, freshScoringLogs } = resolveAndScoreTwoBattles(session);
    const bridge = battleBridge(session);

    expect(freshScoringLogs.filter((entry) => entry.type === 'battle_scored').map((entry) => entry.payload?.battlefieldId))
      .toEqual(expect.arrayContaining(['miyama_town', 'shinto']));
    expect(session.state.cards.find((card) => card.instanceId === trismegistusInstanceId)?.zone).toBe('skill');
    expect(activatedCount(session)).toBe(0);

    bridge.queuePostScoringBattleEvents(resolvedBattles, freshScoringLogs, new Map());

    const queuedRestored = restoreMatchSession(session.serializeSession());
    expect(queuedRestored.state.abilityRuntime!.pendingPostBattleEvents).toEqual(session.state.abilityRuntime!.pendingPostBattleEvents);
    expect(queuedRestored.state.abilityRuntime!.pendingBattleTerminalEvent).toEqual(session.state.abilityRuntime!.pendingBattleTerminalEvent);

    const firstLoss = session.state.abilityRuntime!.pendingPostBattleEvents!.find((event) =>
      event.type === 'after_controller_first_loses_battle' && event.playerId === OLGA_PLAYER_ID);
    expect(firstLoss).toMatchObject({
      id: 'battle-phase:1:battle:shinto:2:result:first-loss:p4',
      type: 'after_controller_first_loses_battle',
      battlePhaseResolutionId: 'battle-phase:1',
      battleId: 'battle-phase:1:battle:shinto:2',
      resultId: 'battle-phase:1:battle:shinto:2:result',
      battleParticipantIds: expect.arrayContaining(['p3', OLGA_PLAYER_ID]),
      battlefieldId: 'shinto',
      playerId: OLGA_PLAYER_ID,
      lossOrdinal: 1,
    });
    expect(session.state.abilityRuntime!.pendingDelayedActivations).toHaveLength(0);
    expect(activatedCount(session)).toBe(0);

    bridge.flushPostScoringBattleEvents();

    const barrierIndex = session.logs.findIndex((entry) => entry.type === 'battle_post_scoring_barrier_open');
    const firstLossIndex = session.logs.findIndex((entry) =>
      entry.type === 'battle_first_loss_event_dispatched' && entry.payload?.playerId === OLGA_PLAYER_ID);
    const terminalIndex = session.logs.findIndex((entry) => entry.type === 'battle_terminal_event_dispatched');
    expect(barrierIndex).toBeGreaterThanOrEqual(0);
    expect(firstLossIndex).toBeGreaterThan(barrierIndex);
    expect(terminalIndex).toBeGreaterThan(firstLossIndex);
    expect(session.logs[barrierIndex]?.payload).toMatchObject({
      battlePhaseResolutionId: 'battle-phase:1',
      scoredBattlefieldIds: expect.arrayContaining(['miyama_town', 'shinto']),
    });
    expect(session.logs[firstLossIndex]?.payload).toMatchObject({
      battlePhaseResolutionId: 'battle-phase:1',
      battleId: 'battle-phase:1:battle:shinto:2',
      resultId: 'battle-phase:1:battle:shinto:2:result',
      battlefieldId: 'shinto',
      playerId: OLGA_PLAYER_ID,
    });
    expect(session.state.abilityRuntime!.pendingDelayedActivations).toEqual([
      expect.objectContaining({
        controllerId: OLGA_PLAYER_ID,
        sourceCardId: astronomyInstanceId,
        abilityId: ASTRONOMY_ABILITY_ID,
        definitionId: TRISMEGISTUS_ID,
        triggerEventId: firstLoss!.id,
        round: 1,
      }),
    ]);
    expect(session.state.cards.find((card) => card.instanceId === trismegistusInstanceId)?.zone).toBe('skill');
    expect(activatedCount(session)).toBe(0);

    const durable = session.serializeSession();
    const restored = restoreMatchSession(durable);
    expect(restored.state.abilityRuntime!.pendingDelayedActivations).toEqual(session.state.abilityRuntime!.pendingDelayedActivations);
    const forged: any = structuredClone(durable);
    forged.state.abilityRuntime.pendingDelayedActivations[0].triggerEventId = 'review-unrelated-event';
    forged.state.abilityRuntime.processedEvents.push('review-unrelated-event');
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged.state)).toBe(false);
    expect(() => restoreMatchSession(forged)).toThrow('Invalid MatchSession state container');

    const wrongOwner: any = structuredClone(durable);
    wrongOwner.state.cards.find((card: any) => card.instanceId === astronomyInstanceId).ownerPlayerId = 'p1';
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(wrongOwner.state)).toBe(false);
    expect(() => restoreMatchSession(wrongOwner)).toThrow('Invalid MatchSession state container');

    const stagedSnapshot = JSON.stringify(session.state.abilityRuntime!.pendingDelayedActivations);
    processAbilityEvent(session.state, structuredClone(firstLoss!));
    expect(JSON.stringify(session.state.abilityRuntime!.pendingDelayedActivations)).toBe(stagedSnapshot);
    expect(activatedCount(session)).toBe(0);

    advanceAbilityPhase(session.state, 'round_end', 1);
    expect(session.state.abilityRuntime!.pendingDelayedActivations).toEqual([]);
    expect(session.state.cards.find((card) => card.instanceId === trismegistusInstanceId)).toMatchObject({
      zone: 'field',
      controllerPlayerId: OLGA_PLAYER_ID,
      visibility: { scope: 'public' },
    });
    expect(activatedCount(session)).toBe(1);

    advanceAbilityPhase(session.state, 'round_end', 1);
    expect(activatedCount(session)).toBe(1);
  });

  it('ignores retired military payloads and keeps the same-battle first-loss activation', () => {
    const { session, trismegistusInstanceId } = prepareBattleSession();
    session.state.players.find((player) => player.id === OLGA_PLAYER_ID)!.militaryResult = -7;
    const { resolvedBattles, freshScoringLogs } = resolveAndScoreTwoBattles(session);
    expect(session.state.players.find((player) => player.id === OLGA_PLAYER_ID)?.status).toBe('active');

    const bridge = battleBridge(session);
    bridge.queuePostScoringBattleEvents(resolvedBattles, freshScoringLogs, new Map());
    bridge.flushPostScoringBattleEvents();

    expect(session.state.abilityRuntime!.pendingDelayedActivations).toHaveLength(1);
    expect(session.state.abilityRuntime!.pendingDelayedActivations[0]).toMatchObject({
      controllerId: OLGA_PLAYER_ID,
      abilityId: ASTRONOMY_ABILITY_ID,
      definitionId: TRISMEGISTUS_ID,
      round: 1,
    });
    expect(session.state.cards.find((card) => card.instanceId === trismegistusInstanceId)?.zone).toBe('skill');
    expect(activatedCount(session)).toBe(0);
  });

  it('does not reactivate the native skill removed by Return Silence when its first loss also stages Astronomy', () => {
    const { session, trismegistusInstanceId } = prepareBattleSession();
    const target = session.state.cards.find(card => card.instanceId === trismegistusInstanceId)!;
    target.zone = 'field';
    target.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[target.instanceId]!.active = true;
    processAbilityEvent(session.state,{id:'owner-turn-prior-loss',type:'after_controller_loses_battle',playerId:'p4',battlePhaseResolutionId:'prior-phase',battleId:'prior-battle',resultId:'prior-result',battlefieldId:'shinto',battleParticipantIds:['p4','p3'],battleResult:{winners:['p3'],loserIds:['p4']}});
    session.state.round.activePhase='action';
    session.state.round.prioritySeat=4;
    advanceAbilityPhase(session.state,'battle',session.state.round.roundNumber);
    const { resolvedBattles, freshScoringLogs } = resolveAndScoreTwoBattles(session);
    expect(session.state.cards.find(c => c.instanceId === target.instanceId)?.zone).toBe('removed_from_game');
    const bridge = battleBridge(session);
    bridge.queuePostScoringBattleEvents(resolvedBattles, freshScoringLogs, new Map());
    bridge.flushPostScoringBattleEvents();
    const restored = restoreMatchSession(session.serializeSession());
    for (const match of [session, restored]) {
      advanceAbilityPhase(match.state, 'round_end', 1);
      expect(match.state.abilityRuntime!.pendingDelayedActivations).toEqual([]);
      expect(match.state.cards.find(c => c.instanceId === target.instanceId)?.zone).toBe('removed_from_game');
      expect(activatedCount(match)).toBe(0);
    }
  });
  it('continues the R10 battle pass with normal Olga and Drake and two public events', () => {
    const session = createMatchSession({
      seed: 73, preserveRosterOrder: true, humanPlayerIds: humans,
      eventPoolId: 'event-set.witch_on_the_holy_night',
      startingMasterIds: ['shinji', 'kayneth', 'olga-marie', 'maiya', 'akiha', 'irisviel', 'gatou'].map(id => 'master.' + id),
      startingServantIds: [referenceSevenServants[0]!, referenceSevenServants[2]!, 'servant.drake', ...referenceSevenServants.slice(3)],
    });
    const state = session.state;
    const runtime = state.abilityRuntime!;
    Object.assign(state.round, { roundNumber: 10, activePhase: 'battle', startingSeat: 1, prioritySeat: 3 });
    state.currentSituationModifiers = [];
    state.eventPlacements = [];
    state.closedLocations = ['shinto', 'recon'];
    for (const p of state.players) {
      p.status = ['p1', 'p3', 'p5'].includes(p.id) ? 'active' : 'eliminated';
      if (p.status === 'active') p.locationId = p.id === 'p1' ? 'magic_workshop' : 'miyama_town';
      else delete p.locationId;
      p.vp = p.id === 'p1' ? 34 : p.id === 'p3' ? 10 : 39;
      p.mana = 9;
    }
    const grief = state.cards.find(c => c.ownerPlayerId === 'p3' && c.definitionId === TRISMEGISTUS_ID)!;
    grief.zone = 'field';
    grief.visibility = { scope: 'public' };
    runtime.cardState[grief.instanceId] = { active: true, faceDown: false, playedRound: 10 };
    processAbilityEvent(state,{id:'owner-turn-prior-loss',type:'after_controller_loses_battle',playerId:'p3',battlePhaseResolutionId:'prior-phase',battleId:'prior-battle',resultId:'prior-result',battlefieldId:'miyama_town',battleParticipantIds:['p3','p5'],battleResult:{winners:['p5'],loserIds:['p3']}});
    state.round.activePhase='action';
    state.round.prioritySeat=3;
    advanceAbilityPhase(state,'battle',state.round.roundNumber);
    activateAttack(session, 'p5');
    for (const name of ['howl_at_moon', 'witch_on_the_holy_night']) {
      const eventCardId = 'event.witch_on_the_holy_night.' + name;
      const event = listEventRuleCandidates(state, runtime.pack, ['event_deck']).find(c => c.eventCardId === eventCardId)!;
      moveEventRuleCandidates(state, runtime.pack, [event.token], 'event_battlefield', { locationId: 'miyama_town', visibility: 'public' });
    }
    expect(session.passPriority('p3').ok).toBe(true);
    expect(session.passPriority('p5').ok).toBe(true);
    expect(session.state.log.some(l => l.message === 'return_silence:miyama_town' && l.payload?.sourceCardId === grief.instanceId)).toBe(true);
    expect(session.state.cards.find(c => c.instanceId === grief.instanceId)?.zone).toBe('removed_from_game');
    expect(session.state.abilityRuntime!.pendingDelayedActivations).toEqual([]);
    expect(activatedCount(session)).toBe(0);
  });
  it('does not settle a registered first loss after its source retires, including after restore', () => {
    const { session, astronomyInstanceId, trismegistusInstanceId } = prepareBattleSession();
    const { resolvedBattles, freshScoringLogs } = resolveAndScoreTwoBattles(session);
    const bridge = battleBridge(session);
    bridge.queuePostScoringBattleEvents(resolvedBattles, freshScoringLogs, new Map());
    bridge.flushPostScoringBattleEvents();
    expect(session.state.abilityRuntime!.pendingDelayedActivations).toHaveLength(1);
    session.state.cards.find(c => c.instanceId === astronomyInstanceId)!.zone = 'removed_from_game';
    for (const match of [session, restoreMatchSession(session.serializeSession())]) {
      advanceAbilityPhase(match.state, 'round_end', 1);
      expect(match.state.abilityRuntime!.pendingDelayedActivations).toEqual([]);
      expect(match.state.cards.find(c => c.instanceId === trismegistusInstanceId)?.zone).toBe('skill');
      expect(activatedCount(match)).toBe(0);
    }
  });

  it('rejects a removed target without a native Return Silence receipt', () => {
    const { session, trismegistusInstanceId } = prepareBattleSession();
    const { resolvedBattles, freshScoringLogs } = resolveAndScoreTwoBattles(session);
    const bridge = battleBridge(session);
    bridge.queuePostScoringBattleEvents(resolvedBattles, freshScoringLogs, new Map());
    bridge.flushPostScoringBattleEvents();
    session.state.cards.find(c => c.instanceId === trismegistusInstanceId)!.zone = 'removed_from_game';
    const before = structuredClone(session.state);
    expect(() => advanceAbilityPhase(session.state, 'round_end', 1)).toThrow(/must be in skill/);
    expect(session.state).toEqual(before);
  });

  it('fails missing-target round_end atomically after a valid authoritative first-loss stage', () => {
    const { session, trismegistusInstanceId } = prepareBattleSession();
    const { resolvedBattles, freshScoringLogs } = resolveAndScoreTwoBattles(session);
    const bridge = battleBridge(session);
    bridge.queuePostScoringBattleEvents(resolvedBattles, freshScoringLogs, new Map());
    bridge.flushPostScoringBattleEvents();
    expect(session.state.abilityRuntime!.pendingDelayedActivations).toHaveLength(1);

    session.state.cards = session.state.cards.filter((card) => card.instanceId !== trismegistusInstanceId);
    const before = structuredClone(session.state);
    expect(() => advanceAbilityPhase(session.state, 'round_end', 1)).toThrow(/Missing owned activation target/);
    expect(session.state).toEqual(before);
  });
});
