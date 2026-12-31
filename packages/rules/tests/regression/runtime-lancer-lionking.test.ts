import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  restoreMatchSession,
  getLegalActions,
  calculateCardPower,
  projectCurrentPlayerPowers,
} from '../../src/index';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { commitVictoryPoints } from '../../src/core/victory-point-transaction';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

function createLionKingSession(seed = 20261229) {
  const session = createMatchSession({
    seed,
    startingMasterIds: [
      'master.shinji',
      'master.kayneth',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.olga-marie',
    ],
    startingServantIds: [
      'servant.lionking',
      'servant.artoriac',
      'servant.drake',
      'servant.achilles',
      'servant.artoria-alt',
      'servant.ereshkigal',
      'servant.tomoe',
    ],
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
    preserveRosterOrder: true,
  });
  finishOpening(session);
  return session;
}

const playerOf = (session: ReturnType<typeof createMatchSession>, id: string) =>
  session.state.players.find(pl => pl.id === id)!;

const cardOf = (session: ReturnType<typeof createMatchSession>, id: string) =>
  session.state.cards.find(c => c.instanceId === id)!;

function setActionTurn(session: ReturnType<typeof createMatchSession>, playerId: string, round = 1) {
  const s = session.state;
  const p = playerOf(session, playerId);
  s.round = { roundNumber: round, activePhase: 'action', prioritySeat: p.seat };
  (s as { modeState?: Record<string, unknown> }).modeState = {
    actionTurns: { version: 1, round, byPlayer: { [p.id]: { movement: 'skipped', regularPlay: 'pending' } } },
  };
}

function finishCombatToNextRound(session: ReturnType<typeof createMatchSession>, targetRound: number) {
  (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  for (let guard = 0; guard < 60 && session.state.round.roundNumber < targetRound; guard++) {
    const s = session.state;
    const responseWindow = s.abilityRuntime?.responseWindows?.[0];
    const actor = responseWindow
      ? playerOf(session, responseWindow.controllerId)
      : s.players.find(pl => pl.seat === s.round.prioritySeat)!;
    const legal = getLegalActions(s, actor.id);
    const next =
      legal.find(a => a.type === 'decline_this_window') ??
      legal.find(a => a.type === 'pass_priority') ??
      legal.find(a => a.type === 'advance_phase');
    if (next) {
      const res = session.dispatchPlayerAction(actor.id, next as Parameters<typeof session.dispatchPlayerAction>[1]);
      if (res.ok) continue;
    }
    session.advanceToNextDecision();
    if (session.state.round.activePhase === 'round_end') {
      const started = (session as unknown as { startNextRound(): boolean }).startNextRound();
      if (started) continue;
    }
    if (session.state.round.roundNumber === s.round.roundNumber && session.state.round.activePhase === s.round.activePhase) break;
  }
}

describe('Lancer Batch 2: Lion King (伦戈米尼亚德)', () => {
  it('sc-lionking-1 grants Luck all attributes & unreducible power, and Blessing of World End gives +1 mana, +3 total power, and blocks VP gain this round', () => {
    const session = createLionKingSession(101);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.lionking')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 5;
    playerOf(session, p1Id).vp = 2;

    // Place a Luck card active in attack_area -> has all 5 attributes & cannot have power reduced
    const luckCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'basic.luck')!;
    luckCard.zone = 'attack_area';
    luckCard.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[luckCard.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };

    const attrs = getEffectiveCardAttributes(session.state, luckCard.instanceId);
    expect(attrs).toEqual(expect.arrayContaining(['力量', '迅捷', '魔术', '特殊', '宝具']));

    const baseLuckPower = calculateCardPower(session.state, luckCard.instanceId, 0).value;
    // Negative environmental power cannot reduce Luck
    expect(calculateCardPower(session.state, luckCard.instanceId, -3).value).toBe(baseLuckPower);
    // Opponent power reduction modifier cannot reduce Luck
    session.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-reduce-luck',
      sourceCardId: luckCard.instanceId,
      abilityId: 'test',
      controllerId: p2Id,
      starts: 'immediate',
      startRound: 1,
      duration: 'this_round',
      expiresAtRound: 2,
      cleanup: 'expire_after_duration',
      publicZones: ['attack_area'],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: luckCard.instanceId,
        controllerId: p2Id,
        definition: { id: 'test-opp-reduce', rule: 'attack.currentPower', operation: 'add', value: -5, scope: { object: 'attack_card', controller: 'engaged_opponents_same_battlefield' } },
      }],
    });
    expect(calculateCardPower(session.state, luckCard.instanceId, 0).value).toBe(baseLuckPower);

    // Activate Blessing of World End in advance phase
    const s1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.lionking.skill.sc-lionking-1')!.instanceId;
    session.state.round = { roundNumber: 1, activePhase: 'advance', prioritySeat: playerOf(session, p1Id).seat };
    const totalBefore = projectCurrentPlayerPowers(session.state, [p1Id])[p1Id] ?? 0;

    const bless = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s1Id,
      abilityId: 'sc-lionking-1.blessing-of-world-end',
    });
    expect(bless.ok, JSON.stringify(bless.rejection)).toBe(true);
    expect(playerOf(session, p1Id).mana).toBe(6);
    expect((projectCurrentPlayerPowers(session.state, [p1Id])[p1Id] ?? 0) - totalBefore).toBe(3);

    // In Round 1: VP gain is blocked, but VP cost payment is still allowed
    const blockedGain = commitVictoryPoints(session.state, { playerId: p1Id, after: playerOf(session, p1Id).vp + 3, semantic: 'ability' });
    expect(blockedGain.delta).toBe(0);
    expect(playerOf(session, p1Id).vp).toBe(2);

    // Win the battle in Round 1 -> battle VP gain is also blocked (stays 2)
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    finishCombatToNextRound(session, 2);
    expect(session.state.round.roundNumber).toBe(2);
    expect(playerOf(session, p1Id).vp).toBe(2);

    // Round 2: VP block expired -> gaining VP works normally again
    const r2Gain = commitVictoryPoints(session.state, { playerId: p1Id, after: playerOf(session, p1Id).vp + 2, semantic: 'ability' });
    expect(r2Gain.delta).toBe(2);
    expect(playerOf(session, p1Id).vp).toBe(4);

    // B3: moving sc-lionking-1 out of skill zone to discard stops granting Luck all attributes
    const s1CardB3 = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.lionking.skill.sc-lionking-1')!;
    const luckCardB3 = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'basic.luck')!;
    luckCardB3.zone = 'attack_area';
    session.state.abilityRuntime!.cardState[luckCardB3.instanceId] = { active: true, faceDown: false, playedRound: 2, playedAtSequence: 1 };
    expect(getEffectiveCardAttributes(session.state, luckCardB3.instanceId)).toContain('宝具');
    s1CardB3.zone = 'discard';
    expect(getEffectiveCardAttributes(session.state, luckCardB3.instanceId)).not.toContain('宝具');
  });

  it('sc-lionking-2 keeps >=8 mana gate, supports alternative 2-VP play cost, Battle Continuation move, and Riding (basePower <= 3)', () => {
    const session = createLionKingSession(202);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.lionking')!.id;
    playerOf(session, p1Id).locationId = 'magic_workshop';
    playerOf(session, p1Id).vp = 5;

    const s2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.lionking.skill.sc-lionking-2')!.instanceId;

    // With 6 mana (below 8 even with +1 mana loan), cannot stage sc-lionking-2 even though VP=5
    playerOf(session, p1Id).mana = 6;
    setActionTurn(session, p1Id, 1);
    const blocked = session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s2Id, faceDown: false });
    expect(blocked.ok).toBe(false);

    // With 8 mana, staging sc-lionking-2 opens payment choice ('mana' | 'vp' | 'cancel')
    playerOf(session, p1Id).mana = 8;
    const stageOpen = session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s2Id, faceDown: false });
    expect(stageOpen.ok, JSON.stringify(stageOpen.rejection)).toBe(true);
    const payDecision = session.state.abilityRuntime!.pendingDecision!;
    expect(payDecision.candidates).toEqual(['mana', 'vp', 'cancel']);

    // Save/restore while lionking-stallion-payment is pending preserves the exact decision
    const restoredPending = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(restoredPending.state.abilityRuntime?.pendingDecision?.candidates).toEqual(['mana', 'vp', 'cancel']);

    // Cancel leaves zero side effects
    expect(restoredPending.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: payDecision.id, selectedIds: ['cancel'] }).ok).toBe(true);
    expect(playerOf(restoredPending, p1Id).vp).toBe(5);
    expect(playerOf(restoredPending, p1Id).mana).toBe(8);

    // B1 regression: cross-card mana cost increase (> 8 mana) still allows staging via 2-VP payment at 8 mana!
    const taxSource = restoredPending.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'basic.luck')!;
    taxSource.zone = 'attack_area';
    restoredPending.state.abilityRuntime!.cardState[taxSource.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1, boardLocationId: 'magic_workshop' };
    restoredPending.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-cost-increase',
      sourceCardId: taxSource.instanceId,
      abilityId: 'test',
      controllerId: p1Id,
      starts: 'immediate',
      startRound: 1,
      duration: 'this_round',
      expiresAtRound: 2,
      cleanup: 'expire_after_duration',
      publicZones: ['attack_area'],
      sourceMustRemainActive: true,
      ruleModifiers: [{
        sourceCardId: taxSource.instanceId,
        controllerId: p1Id,
        definition: { id: 'test-tax', rule: 'card.manaCost', operation: 'add', value: 6, scope: { subject: 'controller', location: 'source_location', zone: ['skill'] } },
      }],
    });
    const stageUnderTax = restoredPending.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s2Id, faceDown: false });
    expect(stageUnderTax.ok, JSON.stringify(stageUnderTax.rejection)).toBe(true);
    expect(restoredPending.state.abilityRuntime?.pendingDecision?.candidates).toEqual(['vp', 'cancel']);

    // B2 regression: fabricated lionking_removed_event_vp / lionking_no_vp_round on non-Lion-King player is rejected on restore
    const nonLkId = session.state.players.find(p => p.id !== p1Id)!.id;
    const tamperedFlags = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedFlags.state.abilityRuntime.structuredPlayerFlagsByPlayer = {
      ...(tamperedFlags.state.abilityRuntime.structuredPlayerFlagsByPlayer ?? {}),
      [nonLkId]: { lionking_removed_event_vp: 12 },
    };
    expect(() => restoreMatchSession(tamperedFlags, { restorePackKind: 'production_executable' })).toThrow();
    const tamperedRound = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedRound.state.abilityRuntime.structuredPlayerFlagsByPlayer = {
      ...(tamperedRound.state.abilityRuntime.structuredPlayerFlagsByPlayer ?? {}),
      [p1Id]: { lionking_no_vp_round: 99 },
    };
    expect(() => restoreMatchSession(tamperedRound, { restorePackKind: 'production_executable' })).toThrow();

    // Choose 'vp' (2 VP instead of 4 mana) on the live session
    const pickVp = session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: payDecision.id, selectedIds: ['vp'] });
    expect(pickVp.ok, JSON.stringify(pickVp.rejection)).toBe(true);

    // Stage a second face-down card if needed to satisfy 2-card regular action play
    if (!getLegalActions(session.state, p1Id).some(a => a.type === 'confirm_staged_attack')) {
      const second = getLegalActions(session.state, p1Id).find(a => a.type === 'stage_attack_card' && a.faceDown === true && a.cardInstanceId !== s2Id);
      if (second && second.type === 'stage_attack_card') {
        expect(session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: second.cardInstanceId, faceDown: true }).ok).toBe(true);
      }
    }
    const confirm = session.dispatchPlayerAction(p1Id, { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);

    // Paid 2 VP (5 -> 3) and 0 mana (still 8)!
    expect(playerOf(session, p1Id).vp).toBe(3);
    expect(playerOf(session, p1Id).mana).toBe(8);
    expect(cardOf(session, s2Id).zone).toBe('attack_area');

    // Battle Continuation: move to a battlefield (miyama_town)
    const bc = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-lionking-2.battle-continuation',
    });
    expect(bc.ok, JSON.stringify(bc.rejection)).toBe(true);
    const bcDec = session.state.abilityRuntime!.pendingDecision!;
    expect(bcDec.candidates).toContain('miyama_town');
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: bcDec.id, selectedIds: ['miyama_town'] }).ok).toBe(true);
    expect(playerOf(session, p1Id).locationId).toBe('miyama_town');

    // Riding: put one <=3 power card and one 4-power card into hand; only <=3 is offered
    const lowCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardb1' && c.zone !== 'attack_area')!;
    const highCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardb4' && c.zone !== 'attack_area')!;
    lowCard.zone = 'hand';
    highCard.zone = 'hand';
    const riding = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-lionking-2.riding',
    });
    expect(riding.ok, JSON.stringify(riding.rejection)).toBe(true);
    const rideDec = session.state.abilityRuntime!.pendingDecision!;
    expect(rideDec.candidates).toContain(lowCard.instanceId);
    expect(rideDec.candidates).not.toContain(highCard.instanceId);
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: rideDec.id, selectedIds: [lowCard.instanceId] }).ok).toBe(true);
    expect(cardOf(session, lowCard.instanceId).zone).toBe('attack_area');
  });

  it('sc-lionking-3 removes battlefield events from the game on win and triggers unstoppable victory when cumulative removed printed VP > 12', () => {
    const session = createLionKingSession(303);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.lionking')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';

    const s3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.lionking.skill.sc-lionking-3')!.instanceId;
    const s3 = cardOf(session, s3Id);
    s3.zone = 'attack_area';
    s3.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[s3Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };

    // Set existing removed event VP to 9, and ensure miyama_town has a 4-VP event -> 9 + 4 = 13 > 12
    const flags = (session.state.abilityRuntime!.structuredPlayerFlagsByPlayer ??= {});
    (flags[p1Id] ??= {}).lionking_removed_event_vp = 9;
    const existingMiyamaEvents = session.state.eventPlacements.filter(e => e.locationId === 'miyama_town');
    if (existingMiyamaEvents.length) {
      existingMiyamaEvents[0]!.victoryPoints = 4;
      for (const extra of existingMiyamaEvents.slice(1)) extra.victoryPoints = 0;
    } else {
      session.state.eventPlacements.push({
        eventCardId: 'event.miyama.test',
        locationId: 'miyama_town',
        victoryPoints: 4,
        visibility: { scope: 'public' },
      });
    }
    const removedEventIds = session.state.eventPlacements.filter(e => e.locationId === 'miyama_town').map(e => e.eventCardId);

    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();

    // Events removed from miyama_town and NOT placed in eventDiscardPile
    expect(session.state.eventPlacements.filter(e => e.locationId === 'miyama_town')).toHaveLength(0);
    for (const evId of removedEventIds) {
      expect((session.state.eventDiscardPile ?? []).some(e => e.eventCardId === evId)).toBe(false);
    }

    // Public token shows 13 removed VP across self, opponent, and spectator perspectives
    for (const view of [session.getPlayerView(p1Id), session.getPlayerView(p2Id), session.getPlayerView(undefined)]) {
      const p1View = view.players.find(pl => pl.id === p1Id)!;
      expect(p1View.tokens?.find(t => t.id === 'lionking_removed_event_vp')?.stacks).toBe(13);
    }

    // Unstoppable game victory immediately halts match and survives save/restore
    const clientState = session.projectToClientState(p1Id);
    expect(clientState.stopReason).toBe('match_complete');
    expect(clientState.outcome).toEqual({
      kind: 'winner',
      round: 1,
      reason: 'lionking_rhongomyniad',
      winnerPlayerId: p1Id,
      tiedTopPlayerIds: [p1Id],
    });

    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(restored.projectToClientState(p1Id).outcome?.reason).toBe('lionking_rhongomyniad');

    // Negative B2: tampered save with fabricated lionkingRhongomyniadVictory is rejected by restore
    const tampered = JSON.parse(JSON.stringify(session.serializeSession()));
    tampered.state.modeState.lionkingRhongomyniadVictory.resultId = 'battle-phase:1:battle:miyama_town:999:result';
    expect(() => restoreMatchSession(tampered, { restorePackKind: 'production_executable' })).toThrow();
  });

  it('sc-lionking-3 does NOT trigger if retained from a prior round (B3) and does NOT win at exactly 12 removed VP', () => {
    const session = createLionKingSession(404);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.lionking')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';

    const s3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.lionking.skill.sc-lionking-3')!.instanceId;
    const s3 = cardOf(session, s3Id);
    s3.zone = 'attack_area';
    s3.visibility = { scope: 'public' };
    // Prior round play (playedRound: 1 while current round is 2) -> must NOT remove events or increment counter
    session.state.abilityRuntime!.cardState[s3Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };
    const miyamaIdsBefore = session.state.eventPlacements.filter(e => e.locationId === 'miyama_town').map(e => e.eventCardId);
    expect(miyamaIdsBefore.length).toBeGreaterThan(0);

    session.state.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(session.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.[p1Id]?.lionking_removed_event_vp ?? 0).toBe(0);
    expect(session.state.abilityRuntime!.events.some(e => e.type === 'lionking_removed_event_vp_updated')).toBe(false);

    // Exactly 12 removed VP (played this round) -> removes events, does NOT trigger victory
    const session12 = createLionKingSession(405);
    const lp1 = session12.state.players.find(p => p.servantCardId === 'servant.lionking')!.id;
    const lp2 = session12.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    for (const pl of session12.state.players) pl.locationId = 'magic_workshop';
    playerOf(session12, lp1).locationId = 'miyama_town';
    playerOf(session12, lp2).locationId = 'miyama_town';
    const ls3Id = session12.state.cards.find(c => c.controllerPlayerId === lp1 && c.definitionId === 'servant.lionking.skill.sc-lionking-3')!.instanceId;
    cardOf(session12, ls3Id).zone = 'attack_area';
    cardOf(session12, ls3Id).visibility = { scope: 'public' };
    session12.state.abilityRuntime!.cardState[ls3Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };
    const flags12 = (session12.state.abilityRuntime!.structuredPlayerFlagsByPlayer ??= {});
    (flags12[lp1] ??= {}).lionking_removed_event_vp = 8;
    const miyamaEvs = session12.state.eventPlacements.filter(e => e.locationId === 'miyama_town');
    if (miyamaEvs.length) {
      miyamaEvs[0]!.victoryPoints = 4;
      for (const extra of miyamaEvs.slice(1)) extra.victoryPoints = 0;
    }
    session12.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session12, lp1).seat };
    (session12 as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(session12.getPlayerView(lp1).players.find(pl => pl.id === lp1)!.tokens?.find(t => t.id === 'lionking_removed_event_vp')?.stacks).toBe(12);
    expect(session12.projectToClientState(lp1).outcome).toBeUndefined();

    // Cross-card interop: opposing battlefield event protection blocks sc-lionking-3 from removing events
    const protSession = createLionKingSession(406);
    const pp1 = protSession.state.players.find(p => p.servantCardId === 'servant.lionking')!.id;
    const pp2 = protSession.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    for (const pl of protSession.state.players) pl.locationId = 'magic_workshop';
    playerOf(protSession, pp1).locationId = 'miyama_town';
    playerOf(protSession, pp2).locationId = 'miyama_town';
    const ps3Id = protSession.state.cards.find(c => c.controllerPlayerId === pp1 && c.definitionId === 'servant.lionking.skill.sc-lionking-3')!.instanceId;
    cardOf(protSession, ps3Id).zone = 'attack_area';
    cardOf(protSession, ps3Id).visibility = { scope: 'public' };
    protSession.state.abilityRuntime!.cardState[ps3Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };
    const p2Skill = protSession.state.cards.find(c => c.controllerPlayerId === pp2 && c.zone === 'skill')!.instanceId;
    protSession.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-event-protection',
      sourceCardId: p2Skill,
      abilityId: 'test',
      controllerId: pp2,
      starts: 'immediate',
      startRound: 1,
      duration: 'this_round',
      expiresAtRound: 2,
      cleanup: 'expire_after_duration',
      publicZones: ['skill'],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: p2Skill,
        controllerId: pp2,
        definition: {
          id: 'test-ev-prot',
          rule: 'opponent_card_zone_protection',
          operation: 'forbid',
          scope: { subject: 'controller', zones: ['event_battlefield'] },
        },
      }],
    });
    const evCountBefore = protSession.state.eventPlacements.filter(e => e.locationId === 'miyama_town').length;
    expect(evCountBefore).toBeGreaterThan(0);
    protSession.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(protSession, pp1).seat };
    (protSession as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    // Blocked by opposing event protection: Lion King does NOT remove events from the game or gain counter
    expect(protSession.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.[pp1]?.lionking_removed_event_vp ?? 0).toBe(0);
    expect(protSession.state.abilityRuntime!.events.some(e => e.type === 'lionking_removed_event_vp_updated')).toBe(false);
    expect((protSession.state.eventDiscardPile ?? []).length).toBeGreaterThanOrEqual(evCountBefore);
  });
});
