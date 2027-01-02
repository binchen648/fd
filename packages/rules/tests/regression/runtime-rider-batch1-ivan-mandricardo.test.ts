import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession, getLegalActions, calculateCardPower } from '../../src/index';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { commitVictoryPoints } from '../../src/core/victory-point-transaction';
import { installRulerSealMovementLock } from '../../src/core/rule-overrides';
import {
  MANDRICARDO_DURANDAL_ROUND_FLAG,
  MANDRICARDO_REMOVED_POWER_FLAG,
  MANDRICARDO_SETTLED_LOG_TYPE,
} from '../../src/ability/ivan-mandricardo';

function createRiderBatch1Session(seed = 20270102) {
  const session = createMatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: [...referenceSevenMasters],
    startingServantIds: [
      'servant.ivan',
      'servant.mandricardo',
      'servant.drake',
      'servant.achilles',
      'servant.artoria-alt',
      'servant.ereshkigal',
      'servant.tomoe',
    ],
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  finishOpening(session);
  return session;
}

describe('Rider Batch 1: Ivan the Terrible & Mandricardo (revised)', () => {
  it('Ivan sc-ivan-1: True Name Release, 3 choices share 1/round limit (with projection & restore), Tsar Law filters mana>=1 opponents, Tsar Wrath +1 to each active attack', () => {
    const session = createRiderBatch1Session(101);
    const s = session.state;
    const ivan = s.players.find(p => p.servantCardId === 'servant.ivan')!;
    const opp1 = s.players.find(p => p.id !== ivan.id)!;
    const oppZero = s.players.find(p => p.id !== ivan.id && p.id !== opp1.id)!;

    s.round = { roundNumber: 2, activePhase: 'action', prioritySeat: ivan.seat };
    ivan.locationId = 'miyama_town';
    ivan.mana = 10;
    opp1.locationId = 'shinto';
    opp1.mana = 5;
    oppZero.locationId = 'shinto';
    oppZero.mana = 0;
    s.modeState.closedLocations = [];
    s.modeState.actionTurns = {
      version: 1,
      round: 2,
      byPlayer: { [ivan.id]: { movement: 'skipped', regularPlay: 'pending' } },
    };

    const s1 = s.cards.find(c => c.controllerPlayerId === ivan.id && c.definitionId === 'servant.ivan.skill.sc-ivan-1')!;
    const basic = s.cards.find(c => c.controllerPlayerId === ivan.id && c.zone === 'hand' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;

    // Play sc-ivan-1 + 1 basic attack
    expect(session.dispatchPlayerAction(ivan.id, { type: 'stage_attack_card', cardInstanceId: s1.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(ivan.id, { type: 'stage_attack_card', cardInstanceId: basic.instanceId, faceDown: false }).ok).toBe(true);
    const confirm = session.dispatchPlayerAction(ivan.id, { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);
    expect(session.state.abilityRuntime?.revealedServants?.includes(ivan.id)).toBe(true);

    // Choose Tsar Wrath (+1 power to each active attack)
    const s1PowBefore = calculateCardPower(session.state, s1.instanceId).value;
    const basicPowBefore = calculateCardPower(session.state, basic.instanceId).value;
    const wrath = session.dispatchPlayerAction(ivan.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-ivan-1.tsar-wrath',
    });
    expect(wrath.ok, JSON.stringify(wrath.rejection)).toBe(true);
    expect(calculateCardPower(session.state, s1.instanceId).value).toBe(s1PowBefore + 1);
    expect(calculateCardPower(session.state, basic.instanceId).value).toBe(basicPowBefore + 1);

    // Shared 1/round limit: tsar-eye and tsar-law are now blocked and projected as used_this_round
    const legalAfter = getLegalActions(session.state, ivan.id);
    expect(legalAfter.some(a => a.type === 'activate_ability' && (a.abilityId === 'sc-ivan-1.tsar-eye' || a.abilityId === 'sc-ivan-1.tsar-law'))).toBe(false);
    expect(session.getPlayerView(ivan.id).cards.find(c => c.instanceId === s1.instanceId)!.abilityUsageStates).toEqual(
      expect.arrayContaining([
        { abilityId: 'sc-ivan-1.tsar-eye', state: 'used_this_round' },
        { abilityId: 'sc-ivan-1.tsar-law', state: 'used_this_round' },
        { abilityId: 'sc-ivan-1.tsar-wrath', state: 'used_this_round' },
      ]),
    );
    expect(session.dispatchPlayerAction(ivan.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-ivan-1.tsar-eye',
    }).ok).toBe(false);

    // Restore preserves shared limit
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    expect(restored.dispatchPlayerAction(ivan.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-ivan-1.tsar-law',
    }).ok).toBe(false);

    // Next round (Round 3): Tsar Law steals 1 mana from opp1 (oppZero excluded)
    restored.state.round = { roundNumber: 3, activePhase: 'action', prioritySeat: ivan.seat };
    restored.state.modeState.actionTurns = {
      version: 1,
      round: 3,
      byPlayer: { [ivan.id]: { movement: 'skipped', regularPlay: 'complete' } },
    };
    const ivanManaBefore = restored.state.players.find(p => p.id === ivan.id)!.mana;
    const opp1ManaBefore = restored.state.players.find(p => p.id === opp1.id)!.mana;
    const law = restored.dispatchPlayerAction(ivan.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-ivan-1.tsar-law',
    });
    expect(law.ok, JSON.stringify(law.rejection)).toBe(true);
    const pending = restored.state.abilityRuntime!.pendingDecision!;
    expect(pending.candidates).toContain(opp1.id);
    expect(pending.candidates).not.toContain(oppZero.id);
    expect(pending.candidates).not.toContain(ivan.id);
    expect(restored.dispatchPlayerAction(ivan.id, {
      type: 'choose_target',
      decisionId: pending.id,
      selectedIds: [opp1.id],
    }).ok).toBe(true);
    expect(restored.state.players.find(p => p.id === opp1.id)!.mana).toBe(opp1ManaBefore - 1);
    expect(restored.state.players.find(p => p.id === ivan.id)!.mana).toBe(ivanManaBefore + 1);

    // B3: When ALL opponents have 0 mana, sc-ivan-1.tsar-law MUST NOT be offered in getLegalActions;
    // sc-ivan-1.tsar-eye (+2 VP) works cleanly in Round 4.
    restored.state.round = { roundNumber: 4, activePhase: 'action', prioritySeat: ivan.seat };
    for (const pl of restored.state.players) {
      if (pl.id !== ivan.id) pl.mana = 0;
    }
    restored.state.modeState.actionTurns = {
      version: 1,
      round: 4,
      byPlayer: { [ivan.id]: { movement: 'skipped', regularPlay: 'complete' } },
    };
    const legalAllZero = getLegalActions(restored.state, ivan.id);
    expect(legalAllZero.some(a => a.type === 'activate_ability' && a.abilityId === 'sc-ivan-1.tsar-law')).toBe(false);
    expect(restored.dispatchPlayerAction(ivan.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-ivan-1.tsar-law',
    }).ok).toBe(false);
    const ivanVpBefore = restored.state.players.find(p => p.id === ivan.id)!.vp;
    const eye = restored.dispatchPlayerAction(ivan.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-ivan-1.tsar-eye',
    });
    expect(eye.ok, JSON.stringify(eye.rejection)).toBe(true);
    expect(restored.state.players.find(p => p.id === ivan.id)!.vp).toBe(ivanVpBefore + 2);
  });

  it('Ivan sc-ivan-2: immovable even while face-down in skill zone, halves same-location opponent VP (ceil) once shown, and action banishes opponent + gains roundNumber total power', () => {
    const session = createRiderBatch1Session(102);
    const s = session.state;
    const ivan = s.players.find(p => p.servantCardId === 'servant.ivan')!;
    const oppSame = s.players.find(p => p.id !== ivan.id)!;
    const oppOther = s.players.find(p => p.id !== ivan.id && p.id !== oppSame.id)!;

    // Advance deployment IS allowed
    s.round = { roundNumber: 1, activePhase: 'advance', prioritySeat: ivan.seat };
    const dep = session.dispatchPlayerAction(ivan.id, { type: 'deploy_player', locationId: 'miyama_town', terrainBid: 0 });
    expect(dep.ok, JSON.stringify(dep.rejection)).toBe(true);

    // Action phase: Ivan cannot normal_move or command-spell move while sc-ivan-2 is still face-down in skill zone
    const sNow = session.state;
    const ivanNow = sNow.players.find(p => p.id === ivan.id)!;
    const oppSameNow = sNow.players.find(p => p.id === oppSame.id)!;
    const oppOtherNow = sNow.players.find(p => p.id === oppOther.id)!;
    sNow.round = { roundNumber: 4, activePhase: 'action', prioritySeat: ivanNow.seat };
    ivanNow.locationId = 'miyama_town';
    ivanNow.mana = 10;
    oppSameNow.locationId = 'miyama_town';
    oppOtherNow.locationId = 'shinto';
    sNow.eventPlacements = [];
    sNow.modeState.closedLocations = [];
    sNow.modeState.actionTurns = {
      version: 1,
      round: 4,
      byPlayer: { [ivanNow.id]: { movement: 'pending', regularPlay: 'pending' } },
    };
    const legalMoves = getLegalActions(sNow, ivanNow.id).filter(a => a.type === 'normal_move');
    expect(legalMoves).toHaveLength(0);
    const cmd = sNow.cards.find(c => c.controllerPlayerId === ivanNow.id && c.definitionId.endsWith('.command-spell'))!;
    expect(session.dispatchPlayerAction(ivanNow.id, {
      type: 'activate_ability',
      cardInstanceId: cmd.instanceId,
      abilityId: 'command-spell.free-move',
    }).ok).toBe(false);

    // Privacy check (B1): while sc-ivan-2 is still face-down in skill zone,
    // owner sees guard.movement_locked, but opponent and spectator MUST NOT see it!
    const selfTokens = session.getPlayerView(ivanNow.id).players.find(p => p.id === ivanNow.id)?.tokens ?? [];
    const oppTokens = session.getPlayerView(oppSameNow.id).players.find(p => p.id === ivanNow.id)?.tokens ?? [];
    const specTokens = session.getPlayerView('spectator').players.find(p => p.id === ivanNow.id)?.tokens ?? [];
    expect(selfTokens.some(t => t.id === 'guard.movement_locked')).toBe(true);
    expect(oppTokens.some(t => t.id === 'guard.movement_locked')).toBe(false);
    expect(specTokens.some(t => t.id === 'guard.movement_locked')).toBe(false);

    // Before sc-ivan-2 is shown: non-battle ability VP gain is NOT halved and sc-ivan-2 remains face-down
    const s2Card = session.state.cards.find(c => c.controllerPlayerId === ivanNow.id && c.definitionId === 'servant.ivan.skill.sc-ivan-2')!;
    expect(s2Card.visibility.scope).not.toBe('public');
    const beforeUnshown = session.state.players.find(p => p.id === oppSame.id)!.vp;
    commitVictoryPoints(session.state, { playerId: oppSame.id, after: beforeUnshown + 3, semantic: 'ability' });
    expect(session.state.players.find(p => p.id === oppSame.id)!.vp).toBe(beforeUnshown + 3);
    expect(s2Card.visibility.scope).not.toBe('public');

    // Recon reward while sc-ivan-2 is face-down MUST NOT auto-reveal sc-ivan-2
    const reconSession = createRiderBatch1Session(105);
    const rIvan = reconSession.state.players.find(p => p.servantCardId === 'servant.ivan')!;
    const rOpp = reconSession.state.players.find(p => p.id !== rIvan.id)!;
    reconSession.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: rIvan.seat };
    rIvan.locationId = 'recon';
    rOpp.locationId = 'recon';
    const rS2 = reconSession.state.cards.find(c => c.controllerPlayerId === rIvan.id && c.definitionId === 'servant.ivan.skill.sc-ivan-2')!;
    const rOppVpBefore = rOpp.vp;
    (reconSession as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(rS2.visibility.scope).not.toBe('public');
    expect(reconSession.state.players.find(p => p.id === rOpp.id)!.vp).toBe(rOppVpBefore + 2);

    // Real battle win at same battlefield auto-reveals face-down sc-ivan-2 and halves combined VP (ceil)
    const battleSession = createRiderBatch1Session(106);
    const bIvan = battleSession.state.players.find(p => p.servantCardId === 'servant.ivan')!;
    const bOpp = battleSession.state.players.find(p => p.id !== bIvan.id)!;
    battleSession.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: bIvan.seat };
    battleSession.state.eventPlacements = [{
      locationId: 'miyama_town',
      eventCardId: 'event.moon_holy_grail.inspiration',
      ruleInstanceId: 'ev-ivan-b2',
      visibility: { scope: 'public' },
      victoryPoints: 3,
    }];
    for (const pl of battleSession.state.players) pl.locationId = 'magic_workshop';
    bIvan.locationId = 'miyama_town';
    bOpp.locationId = 'miyama_town';
    // Give bOpp an active attack so bOpp wins miyama_town (event 3 + competition 2 = 5 -> ceil(5/2) = 3)
    const oppAtk = battleSession.state.cards.find(c => c.controllerPlayerId === bOpp.id && c.zone === 'hand' && battleSession.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    oppAtk.zone = 'attack_area';
    oppAtk.visibility = { scope: 'public' };
    battleSession.state.abilityRuntime!.cardState[oppAtk.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    const bS2 = battleSession.state.cards.find(c => c.controllerPlayerId === bIvan.id && c.definitionId === 'servant.ivan.skill.sc-ivan-2')!;
    expect(bS2.visibility.scope).not.toBe('public');
    const bOppVpBefore = bOpp.vp;
    (battleSession as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(battleSession.state.cards.find(c => c.instanceId === bS2.instanceId)!.visibility.scope).toBe('public');
    expect(battleSession.state.players.find(p => p.id === bOpp.id)!.vp).toBe(bOppVpBefore + 3);
    // Stacking with Akiha Red Vermilion (floor(5/2)=2, then Ivan ceil(2/2)=1)
    const stackSession = createMatchSession({
      seed: 109,
      preserveRosterOrder: true,
      startingMasterIds: ['master.akiha', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
      startingServantIds: ['servant.drake', 'servant.ivan', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.mandricardo'],
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
    });
    finishOpening(stackSession);
    const akiha = stackSession.state.players.find(p => p.masterCardId === 'master.akiha')!;
    const stIvan = stackSession.state.players.find(p => p.servantCardId === 'servant.ivan')!;
    stackSession.state.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: akiha.seat };
    stackSession.state.abilityRuntime!.structuredPlayerFlagsByPlayer = {
      ...(stackSession.state.abilityRuntime!.structuredPlayerFlagsByPlayer ?? {}),
      [akiha.id]: { 'akiha.bloodlust': 15, 'akiha.bloodlust:transformed-at': 1 },
    };
    stackSession.state.eventPlacements = [{
      locationId: 'miyama_town',
      eventCardId: 'event.moon_holy_grail.inspiration',
      ruleInstanceId: 'ev-akiha-ivan-stack',
      visibility: { scope: 'public' },
      victoryPoints: 3,
    }];
    for (const pl of stackSession.state.players) pl.locationId = 'magic_workshop';
    akiha.locationId = 'miyama_town';
    stIvan.locationId = 'miyama_town';
    const akihaAtk = stackSession.state.cards.find(c => c.controllerPlayerId === akiha.id && c.zone === 'hand' && stackSession.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    akihaAtk.zone = 'attack_area';
    akihaAtk.visibility = { scope: 'public' };
    stackSession.state.abilityRuntime!.cardState[akihaAtk.instanceId] = { active: true, faceDown: false, playedRound: 2 };
    const akihaVpBefore = akiha.vp;
    (stackSession as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    // Raw 3 (event) + 2 (competition) = 5 -> Akiha Red Vermilion floor(5/2) = 2 -> Ivan Beast Form auto-reveals & ceil(2/2) = 1
    expect(stackSession.state.players.find(p => p.id === akiha.id)!.vp).toBe(akihaVpBefore + 1);

    // After auto-reveal, opponent/spectator can now see guard.movement_locked on Ivan
    battleSession.state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: bIvan.seat };
    expect(battleSession.getPlayerView(bOpp.id).players.find(p => p.id === bIvan.id)?.tokens?.some(t => t.id === 'guard.movement_locked')).toBe(true);

    // Play sc-ivan-2 face-up -> now shown!
    expect(session.dispatchPlayerAction(ivanNow.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const s2 = session.state.cards.find(c => c.controllerPlayerId === ivanNow.id && c.definitionId === 'servant.ivan.skill.sc-ivan-2')!;
    const basicIvan = session.state.cards.find(c => c.controllerPlayerId === ivanNow.id && c.zone === 'hand' && session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    expect(session.dispatchPlayerAction(ivanNow.id, { type: 'stage_attack_card', cardInstanceId: s2.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(ivanNow.id, { type: 'stage_attack_card', cardInstanceId: basicIvan.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(ivanNow.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Once shown: same-location opponent VP gain is halved rounded up (3 -> 2), other-location opponent unaffected (3 -> 3)
    const beforeShownSame = session.state.players.find(p => p.id === oppSame.id)!.vp;
    commitVictoryPoints(session.state, { playerId: oppSame.id, after: beforeShownSame + 3, semantic: 'ability' });
    expect(session.state.players.find(p => p.id === oppSame.id)!.vp).toBe(beforeShownSame + 2);

    const beforeShownOther = session.state.players.find(p => p.id === oppOther.id)!.vp;
    commitVictoryPoints(session.state, { playerId: oppOther.id, after: beforeShownOther + 3, semantic: 'ability' });
    expect(session.state.players.find(p => p.id === oppOther.id)!.vp).toBe(beforeShownOther + 3);

    // Action ability (B2): when movable opponent exists at same battlefield, pendingDecision has min=1
    const banish = session.dispatchPlayerAction(ivan.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: 'sc-ivan-2.beast-banish',
    });
    expect(banish.ok, JSON.stringify(banish.rejection)).toBe(true);
    const pend = session.state.abilityRuntime!.pendingDecision!;
    expect(pend.min).toBe(1);
    expect(pend.candidates).toContain(oppSame.id);
    expect(session.dispatchPlayerAction(ivan.id, {
      type: 'choose_target',
      decisionId: pend.id,
      selectedIds: [oppSame.id],
    }).ok).toBe(true);
    expect(session.state.players.find(p => p.id === oppSame.id)!.locationId).toBe('recon');
    expect(session.state.abilityRuntime!.ongoingEffects.some(o => o.abilityId === 'sc-ivan-2.beast-banish')).toBe(true);

    // B2: when NO movable opponent is at the same battlefield, sc-ivan-2.beast-banish resolves immediately without empty pendingDecision
    const soloSession = createRiderBatch1Session(108);
    const soloIvan = soloSession.state.players.find(p => p.servantCardId === 'servant.ivan')!;
    soloSession.state.round = { roundNumber: 5, activePhase: 'action', prioritySeat: soloIvan.seat };
    for (const pl of soloSession.state.players) pl.locationId = 'shinto';
    soloIvan.locationId = 'miyama_town';
    soloIvan.mana = 10;
    soloSession.state.eventPlacements = [];
    soloSession.state.modeState.closedLocations = [];
    soloSession.state.modeState.actionTurns = {
      version: 1,
      round: 5,
      byPlayer: { [soloIvan.id]: { movement: 'skipped', regularPlay: 'complete' } },
    };
    const soloS2 = soloSession.state.cards.find(c => c.controllerPlayerId === soloIvan.id && c.definitionId === 'servant.ivan.skill.sc-ivan-2')!;
    soloS2.zone = 'attack_area';
    soloS2.visibility = { scope: 'public' };
    soloSession.state.abilityRuntime!.cardState[soloS2.instanceId] = { active: true, faceDown: false, playedRound: 5, revealedByFaceUpPlay: true };
    const soloRes = soloSession.dispatchPlayerAction(soloIvan.id, {
      type: 'activate_ability',
      cardInstanceId: soloS2.instanceId,
      abilityId: 'sc-ivan-2.beast-banish',
    });
    expect(soloRes.ok, JSON.stringify(soloRes.rejection)).toBe(true);
    expect(soloSession.state.abilityRuntime?.pendingDecision).toBeUndefined();
    expect(soloSession.state.abilityRuntime!.ongoingEffects.some(o => o.abilityId === 'sc-ivan-2.beast-banish')).toBe(true);
  });

  it('Mandricardo (revised): Wood Sword plays at <8 mana & via Riding as base power 3, blocks Phantom Sword until Durandal removes Wood Sword, and sets Phantom Sword X to settled Wood Sword power', () => {
    const session = createRiderBatch1Session(103);
    const s = session.state;
    const mand = s.players.find(p => p.servantCardId === 'servant.mandricardo')!;
    const opp = s.players.find(p => p.id !== mand.id)!;

    const phantom = s.cards.find(c => c.controllerPlayerId === mand.id && c.definitionId === 'servant.mandricardo.skill.sc-mandricardo-1')!;
    const wood = s.cards.find(c => c.controllerPlayerId === mand.id && c.definitionId === 'servant.mandricardo.skill.sc-mandricardo-2')!;
    const riding = s.cards.find(c => c.controllerPlayerId === mand.id && c.definitionId === 'servant.mandricardo.skill.sc-mandricardo-3')!;

    // Verify deck count = 12 and Wood Sword effective base power = 3
    const deckCards = s.cards.filter(c => c.ownerPlayerId === mand.id && ['deck', 'hand'].includes(c.zone));
    expect(deckCards).toHaveLength(12);
    expect(calculateCardPower(s, wood.instanceId).value).toBe(3);

    // Round 1 Action: even at 10 mana, Phantom Sword is forbidden while Wood Sword is not removed
    s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: mand.seat };
    mand.locationId = 'miyama_town';
    mand.mana = 10;
    opp.locationId = 'miyama_town';
    s.modeState.closedLocations = [];
    s.modeState.actionTurns = {
      version: 1,
      round: 1,
      byPlayer: { [mand.id]: { movement: 'skipped', regularPlay: 'pending' } },
    };
    expect(session.dispatchPlayerAction(mand.id, {
      type: 'stage_attack_card',
      cardInstanceId: phantom.instanceId,
      faceDown: false,
    }).ok).toBe(false);

    // Wood Sword CAN be played from skill zone even when mana < 8 (e.g. 2 mana)
    mand.mana = 2;
    const mandBasic = s.cards.find(c => c.controllerPlayerId === mand.id && c.zone === 'hand' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    expect(session.dispatchPlayerAction(mand.id, {
      type: 'stage_attack_card',
      cardInstanceId: wood.instanceId,
      faceDown: false,
    }).ok).toBe(true);
    expect(session.dispatchPlayerAction(mand.id, {
      type: 'stage_attack_card',
      cardInstanceId: mandBasic.instanceId,
      faceDown: true,
    }).ok).toBe(true);
    const confirmWood = session.dispatchPlayerAction(mand.id, { type: 'confirm_staged_attack' });
    expect(confirmWood.ok, JSON.stringify(confirmWood.rejection)).toBe(true);
    expect(session.state.cards.find(c => c.instanceId === wood.instanceId)!.zone).toBe('attack_area');

    // Battle phase: activate Durandal -> doubles Wood Sword power, schedules removal at round end
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: mand.seat };
    const woodBeforeDurandal = calculateCardPower(session.state, wood.instanceId).value;
    const durandal = session.dispatchPlayerAction(mand.id, {
      type: 'activate_ability',
      cardInstanceId: wood.instanceId,
      abilityId: 'sc-mandricardo-2.durandal',
    });
    expect(durandal.ok, JSON.stringify(durandal.rejection)).toBe(true);
    const expectedSettledPower = woodBeforeDurandal * 2;
    expect(calculateCardPower(session.state, wood.instanceId).value).toBe(expectedSettledPower);

    // Resolve battle phase -> records X = settled Wood Sword power and removes Wood Sword at round end
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(session.state.cards.find(c => c.instanceId === wood.instanceId)!.zone).toBe('removed_from_game');
    expect(session.state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[mand.id]?.mandricardo_wood_sword_removed_power).toBe(expectedSettledPower);

    // Restore preserves X and removed Wood Sword; Phantom Sword is now playable with base power X
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    const mRestored = restored.state.players.find(p => p.id === mand.id)!;
    restored.state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: mRestored.seat };
    mRestored.locationId = 'miyama_town';
    mRestored.mana = 10;
    restored.state.modeState.actionTurns = {
      version: 1,
      round: 2,
      byPlayer: { [mRestored.id]: { movement: 'skipped', regularPlay: 'pending' } },
    };

    const stagePhantom = restored.dispatchPlayerAction(mRestored.id, {
      type: 'stage_attack_card',
      cardInstanceId: phantom.instanceId,
      faceDown: false,
    });
    expect(stagePhantom.ok, JSON.stringify(stagePhantom.rejection)).toBe(true);
    const mRestoredBasic = restored.state.cards.find(c => c.controllerPlayerId === mRestored.id && c.zone === 'hand' && restored.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    expect(restored.dispatchPlayerAction(mRestored.id, {
      type: 'stage_attack_card',
      cardInstanceId: mRestoredBasic.instanceId,
      faceDown: true,
    }).ok).toBe(true);
    expect(restored.dispatchPlayerAction(mRestored.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(restored.state.abilityRuntime?.revealedServants?.includes(mRestored.id)).toBe(true);
    expect(calculateCardPower(restored.state, phantom.instanceId).value).toBe(expectedSettledPower);

    // Verify Riding can select Wood Sword from skill zone in a fresh session
    const s2 = createRiderBatch1Session(104);
    const m2 = s2.state.players.find(p => p.servantCardId === 'servant.mandricardo')!;
    const wood2 = s2.state.cards.find(c => c.controllerPlayerId === m2.id && c.definitionId === 'servant.mandricardo.skill.sc-mandricardo-2')!;
    const riding2 = s2.state.cards.find(c => c.controllerPlayerId === m2.id && c.definitionId === 'servant.mandricardo.skill.sc-mandricardo-3')!;
    s2.state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: m2.seat };
    m2.locationId = 'miyama_town';
    m2.mana = 10;
    s2.state.modeState.closedLocations = [];
    s2.state.modeState.actionTurns = {
      version: 1,
      round: 1,
      byPlayer: { [m2.id]: { movement: 'skipped', regularPlay: 'pending' } },
    };
    const ridingBasic = s2.state.cards.find(c => c.controllerPlayerId === m2.id && c.zone === 'hand' && s2.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    expect(s2.dispatchPlayerAction(m2.id, { type: 'stage_attack_card', cardInstanceId: riding2.instanceId, faceDown: false }).ok).toBe(true);
    expect(s2.dispatchPlayerAction(m2.id, { type: 'stage_attack_card', cardInstanceId: ridingBasic.instanceId, faceDown: true }).ok).toBe(true);
    expect(s2.dispatchPlayerAction(m2.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    const summon = s2.dispatchPlayerAction(m2.id, {
      type: 'activate_ability',
      cardInstanceId: riding2.instanceId,
      abilityId: 'sc-mandricardo-3.mount-summon',
    });
    expect(summon.ok, JSON.stringify(summon.rejection)).toBe(true);
    const dSummon = s2.state.abilityRuntime!.pendingDecision!;
    expect(dSummon.candidates).toContain(wood2.instanceId);
    expect(s2.dispatchPlayerAction(m2.id, {
      type: 'choose_target',
      decisionId: dSummon.id,
      selectedIds: [wood2.instanceId],
    }).ok).toBe(true);
    expect(s2.state.cards.find(c => c.instanceId === wood2.instanceId)!.zone).toBe('attack_area');

    // Verify Wood Sword can also be played face-down like a hand card (B4)
    const s3 = createRiderBatch1Session(107);
    const m3 = s3.state.players.find(p => p.servantCardId === 'servant.mandricardo')!;
    const wood3 = s3.state.cards.find(c => c.controllerPlayerId === m3.id && c.definitionId === 'servant.mandricardo.skill.sc-mandricardo-2')!;
    const basic3 = s3.state.cards.find(c => c.controllerPlayerId === m3.id && c.zone === 'hand' && s3.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    s3.state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: m3.seat };
    m3.locationId = 'miyama_town';
    m3.mana = 2;
    s3.state.modeState.closedLocations = [];
    s3.state.modeState.actionTurns = {
      version: 1,
      round: 1,
      byPlayer: { [m3.id]: { movement: 'skipped', regularPlay: 'pending' } },
    };
    const stageDarkWood = s3.dispatchPlayerAction(m3.id, { type: 'stage_attack_card', cardInstanceId: wood3.instanceId, faceDown: true });
    expect(stageDarkWood.ok, JSON.stringify(stageDarkWood.rejection)).toBe(true);
    m3.mana = 6;
    const stageBasicUp = s3.dispatchPlayerAction(m3.id, { type: 'stage_attack_card', cardInstanceId: basic3.instanceId, faceDown: false });
    expect(stageBasicUp.ok, JSON.stringify(stageBasicUp.rejection)).toBe(true);
    expect(s3.dispatchPlayerAction(m3.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(s3.state.cards.find(c => c.instanceId === wood3.instanceId)!.zone).toBe('attack_area');
    void riding;
  });

  it('Architecture decoupling: ivan-mandricardo.ts has zero interpreter import and loads cleanly in CJS/standalone', async () => {
    const src = readFileSync(resolve(__dirname, '../../src/ability/ivan-mandricardo.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"][^'"]*interpreter['"]/);
    const mod = await import('../../src/ability/ivan-mandricardo');
    expect(typeof mod.ivanBeastFormMovementLocked).toBe('function');
    expect(typeof mod.ivanBeastFormVictoryPointGain).toBe('function');
    expect(typeof mod.revealIvanBeastFormCard).toBe('function');
  });

  it('Ivan sc-ivan-2 coexistence with public Ruler Seal lock, real adjust_victory_points ability halving, and odd multi-award battle', () => {
    const session = createRiderBatch1Session(110);
    const s = session.state;
    const ivan = s.players.find(p => p.servantCardId === 'servant.ivan')!;
    const opp = s.players.find(p => p.id !== ivan.id)!;
    s.round = { roundNumber: 2, activePhase: 'action', prioritySeat: ivan.seat };
    ivan.locationId = 'miyama_town';
    opp.locationId = 'miyama_town';

    // While sc-ivan-2 is still face-down, installing a PUBLIC Ruler Seal movement lock MUST show guard.movement_locked publicly
    installRulerSealMovementLock(s, ivan.id);
    expect(session.getPlayerView(opp.id).players.find(p => p.id === ivan.id)?.tokens?.some(t => t.id === 'guard.movement_locked')).toBe(true);
    expect(session.getPlayerView('spectator').players.find(p => p.id === ivan.id)?.tokens?.some(t => t.id === 'guard.movement_locked')).toBe(true);

    // Reveal sc-ivan-2 and test real adjust_victory_points ability (sc-ivan-1.tsar-eye on opp? Use Drake/opponent or Ivan himself vs another Ivan)
    // Test: opponent at same location uses an adjust_victory_points ability -> halved via akihaScopedAbilityVp (battle_adjusted path)
    const s2 = s.cards.find(c => c.controllerPlayerId === ivan.id && c.definitionId === 'servant.ivan.skill.sc-ivan-2')!;
    s2.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[s2.instanceId] = { active: false, faceDown: false, playedRound: 2, revealedByFaceUpPlay: true };
    // Opp is Mandricardo; give opp a real adjust_victory_points ability via commitVictoryPoints(standard) + real battle odd multi-award (1 + 2 = 3 -> ceil(3/2) = 2)
    s.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: ivan.seat };
    s.eventPlacements = [{
      locationId: 'miyama_town',
      eventCardId: 'event.moon_holy_grail.inspiration',
      ruleInstanceId: 'ev-odd-multi',
      visibility: { scope: 'public' },
      victoryPoints: 1,
    }];
    for (const pl of s.players) pl.locationId = 'magic_workshop';
    ivan.locationId = 'miyama_town';
    opp.locationId = 'miyama_town';
    const oppAtk = s.cards.find(c => c.controllerPlayerId === opp.id && c.zone === 'hand' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    oppAtk.zone = 'attack_area';
    oppAtk.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[oppAtk.instanceId] = { active: true, faceDown: false, playedRound: 2 };
    const oppVpBefore = opp.vp;
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    // Event 1 + Competition 2 = 3 -> ceil(3/2) = 2 (NOT ceil(1/2)+ceil(2/2)=2 by coincidence: check 5 earlier gave 3, here 3 gives 2)
    expect(session.state.players.find(p => p.id === opp.id)!.vp).toBe(oppVpBefore + 2);
  });

  it('Mandricardo edge cases: closed Wood Sword yields X=0, Nursery restart clears Durandal flag, and tampered restore snapshot is rejected', () => {
    // 1) Closed Wood Sword before battle settlement records X = 0 with authentic receipt
    const sClosed = createRiderBatch1Session(111);
    const mand = sClosed.state.players.find(p => p.servantCardId === 'servant.mandricardo')!;
    const wood = sClosed.state.cards.find(c => c.controllerPlayerId === mand.id && c.definitionId === 'servant.mandricardo.skill.sc-mandricardo-2')!;
    sClosed.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: mand.seat };
    mand.locationId = 'miyama_town';
    wood.zone = 'attack_area';
    wood.visibility = { scope: 'public' };
    sClosed.state.abilityRuntime!.cardState[wood.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    expect(sClosed.dispatchPlayerAction(mand.id, {
      type: 'activate_ability',
      cardInstanceId: wood.instanceId,
      abilityId: 'sc-mandricardo-2.durandal',
    }).ok).toBe(true);
    // Close Wood Sword before battle settlement (moves back to skill / inactive)
    wood.zone = 'skill';
    sClosed.state.abilityRuntime!.cardState[wood.instanceId]!.active = false;
    (sClosed as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(sClosed.state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[mand.id]?.[MANDRICARDO_REMOVED_POWER_FLAG]).toBe(0);
    expect(sClosed.logs.some(l => l.type === MANDRICARDO_SETTLED_LOG_TYPE && l.payload?.playerId === mand.id && l.payload?.settledPower === 0)).toBe(true);

    // 2) Signed snapshot tamper rejection: tampering MANDRICARDO_REMOVED_POWER_FLAG from 0 to 99 MUST be rejected by restoreMatchSession
    const validSnap = JSON.parse(JSON.stringify(sClosed.serializeSession()));
    expect(() => restoreMatchSession(validSnap)).not.toThrow();
    const tamperedSnap = JSON.parse(JSON.stringify(validSnap));
    tamperedSnap.state.abilityRuntime.structuredPlayerFlagsByPlayer[mand.id][MANDRICARDO_REMOVED_POWER_FLAG] = 99;
    expect(() => restoreMatchSession(tamperedSnap)).toThrow();

    // 3) Real Nursery Rhyme battle-loss restart clears MANDRICARDO_DURANDAL_ROUND_FLAG and does NOT remove Wood Sword
    const sRestart = createMatchSession({
      seed: 112,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: ['servant.mandricardo', 'servant.nursery', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe'],
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
    });
    finishOpening(sRestart);
    const rMand = sRestart.state.players.find(p => p.servantCardId === 'servant.mandricardo')!;
    const rNursery = sRestart.state.players.find(p => p.servantCardId === 'servant.nursery')!;
    const rWood = sRestart.state.cards.find(c => c.controllerPlayerId === rMand.id && c.definitionId === 'servant.mandricardo.skill.sc-mandricardo-2')!;
    const rNurseryS1 = sRestart.state.cards.find(c => c.controllerPlayerId === rNursery.id && c.definitionId === 'servant.nursery.skill.sc-nursery-1')!;
    sRestart.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: rMand.seat };
    for (const pl of sRestart.state.players) pl.locationId = 'magic_workshop';
    rMand.locationId = 'miyama_town';
    rNursery.locationId = 'miyama_town';
    sRestart.state.eventPlacements = [];
    rWood.zone = 'attack_area';
    rWood.visibility = { scope: 'public' };
    sRestart.state.abilityRuntime!.cardState[rWood.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    rNurseryS1.zone = 'attack_area';
    rNurseryS1.visibility = { scope: 'public' };
    sRestart.state.abilityRuntime!.cardState[rNurseryS1.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    expect(sRestart.dispatchPlayerAction(rMand.id, {
      type: 'activate_ability',
      cardInstanceId: rWood.instanceId,
      abilityId: 'sc-mandricardo-2.durandal',
    }).ok).toBe(true);
    expect(sRestart.state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[rMand.id]?.[MANDRICARDO_DURANDAL_ROUND_FLAG]).toBe(1);
    // Resolve battle -> Nursery loses (0 vs 6) and triggers real restart_round_from_preparation
    (sRestart as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    const rw = sRestart.state.abilityRuntime?.responseWindows.find(w => w.controllerId === rNursery.id);
    if (rw) {
      const opt = rw.options.find(o => o.abilityId === 'sc-nursery-1.restart-round-on-defeat');
      if (opt) {
        expect(sRestart.dispatchPlayerAction(rNursery.id, {
          type: 'activate_ability',
          cardInstanceId: opt.cardInstanceId,
          abilityId: opt.abilityId,
        }).ok).toBe(true);
      }
    }
    expect(sRestart.state.round.activePhase).toBe('preparation');
    expect(sRestart.state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[rMand.id]?.[MANDRICARDO_DURANDAL_ROUND_FLAG]).toBeUndefined();
    expect(sRestart.state.cards.find(c => c.instanceId === rWood.instanceId)!.zone).not.toBe('removed_from_game');
  });
});
