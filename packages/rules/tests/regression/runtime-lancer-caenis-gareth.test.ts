import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  restoreMatchSession,
  getLegalActions,
  calculateCardPower,
  getEffectiveCardAttributes,
  projectCurrentPlayerPowers,
} from '../../src/index';
import { currentDeploymentBonus } from '../../src/core/terrain-advantage';
import { installRulerSealMovementLock } from '../../src/core/rule-overrides';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

function createBatch3Session(seed = 20261231) {
  const session = createMatchSession({
    seed,
    startingMasterIds: [...referenceSevenMasters],
    startingServantIds: [
      'servant.caenis',
      'servant.gareth',
      'servant.artoriac',
      'servant.drake',
      'servant.achilles',
      'servant.artoria-alt',
      'servant.ereshkigal',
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
    ...(s as { modeState?: Record<string, unknown> }).modeState,
    actionTurns: { version: 1, round, byPlayer: { [p.id]: { movement: 'skipped', regularPlay: 'pending' } } },
  };
}

function stageAndConfirmSkill(session: ReturnType<typeof createMatchSession>, playerId: string, skillCardId: string) {
  const stage1 = session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: skillCardId, faceDown: false });
  expect(stage1.ok, JSON.stringify(stage1.rejection)).toBe(true);
  if (!getLegalActions(session.state, playerId).some(a => a.type === 'confirm_staged_attack')) {
    const second = getLegalActions(session.state, playerId).find(a => a.type === 'stage_attack_card' && a.faceDown === true && a.cardInstanceId !== skillCardId);
    if (second && second.type === 'stage_attack_card') {
      expect(session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: second.cardInstanceId, faceDown: true }).ok).toBe(true);
    }
  }
  const confirm = session.dispatchPlayerAction(playerId, { type: 'confirm_staged_attack' });
  expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);
}

describe('Lancer Batch 3: Caenis (凯妮丝) & Gareth (加雷斯)', () => {
  it('Caenis sc-caenis-1 grants unrestricted movement in skill zone, shifts to male form as residual, and closes in advance for +3 mana + replay ban', () => {
    const session = createBatch3Session(101);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.caenis')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const s1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.caenis.skill.sc-caenis-1')!.instanceId;

    // Skill-zone passive: bypasses card movement lock (enter_or_leave_current_battlefield)
    for (const pl of session.state.players) pl.locationId = 'recon';
    playerOf(session, p1Id).locationId = 'magic_workshop';
    playerOf(session, p2Id).locationId = 'shinto';
    const p2Skill = session.state.cards.find(c => c.controllerPlayerId === p2Id && c.zone === 'skill')!;
    p2Skill.zone = 'attack_area';
    session.state.abilityRuntime!.cardState[p2Skill.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };
    session.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-lock-shinto',
      sourceCardId: p2Skill.instanceId,
      abilityId: 'test-lock',
      controllerId: p2Id,
      starts: 'immediate',
      startRound: 1,
      duration: 'this_round',
      expiresAtRound: 2,
      cleanup: 'expire_after_duration',
      publicZones: ['attack_area'],
      sourceMustRemainActive: true,
      ruleModifiers: [{
        sourceCardId: p2Skill.instanceId,
        controllerId: p2Id,
        definition: { id: 'lock-all', rule: 'enter_or_leave_current_battlefield', operation: 'forbid', scope: { subject: 'all_players' } },
      }],
    });
    // Caenis has sc-caenis-1 in skill zone -> can still normal_move from magic_workshop into locked shinto!
    session.state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: playerOf(session, p1Id).seat };
    (session.state as { modeState?: Record<string, unknown> }).modeState = {
      actionTurns: { version: 1, round: 1, byPlayer: { [p1Id]: { movement: 'pending', regularPlay: 'pending' } } },
    };
    playerOf(session, p1Id).mana = 10;
    const legalMoves = getLegalActions(session.state, p1Id).filter(a => a.type === 'normal_move' && a.locationId === 'shinto');
    expect(legalMoves.length).toBeGreaterThan(0);

    // Play sc-caenis-1 -> residual shifts Caenis to male form (gender: 'male' + public token)
    setActionTurn(session, p1Id, 1);
    session.state.abilityRuntime!.revealedServants.push(p1Id);
    stageAndConfirmSkill(session, p1Id, s1Id);
    for (const view of [session.getPlayerView(p1Id), session.getPlayerView(p2Id), session.getPlayerView(undefined)]) {
      const vp1 = view.players.find(pl => pl.id === p1Id)!;
      expect(vp1.tokens?.some(t => t.id === 'caenis_male_form')).toBe(true);
      expect(vp1.servantPackage?.publicInformation?.gender).toBe('male');
    }

    // Advance phase: close sc-caenis-1 -> +3 mana, reverts to female form, cannot replay this round
    session.state.round = { roundNumber: 2, activePhase: 'advance', prioritySeat: playerOf(session, p1Id).seat };
    playerOf(session, p1Id).mana = 5;
    const closeAct = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s1Id,
      abilityId: 'sc-caenis-1.advance-close-mana',
    });
    expect(closeAct.ok, JSON.stringify(closeAct.rejection)).toBe(true);
    expect(playerOf(session, p1Id).mana).toBe(8);
    expect(session.state.abilityRuntime!.cardState[s1Id]?.active).toBe(false);
    // B1: closeOwnAttack naturally returns sc-caenis-1 to skill zone and restores unrestricted movement
    expect(cardOf(session, s1Id).zone).toBe('skill');
    expect(session.getPlayerView(p1Id).players.find(pl => pl.id === p1Id)!.tokens?.some(t => t.id === 'caenis_male_form')).toBeFalsy();

    // Same round replay is forbidden even though sc-caenis-1 is back in skill zone
    playerOf(session, p1Id).mana = 10;
    setActionTurn(session, p1Id, 2);
    const replay = session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s1Id, faceDown: false });
    expect(replay.ok).toBe(false);

    // B2: sc-caenis-1 in skill zone respects closedLocations (situation closure) and rulerSealMovementLocked,
    // while bypassing card movement locks during normal movement
    playerOf(session, p1Id).locationId = 'magic_workshop';
    const mode2 = (session.state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {};
    mode2.actionTurns = {
      version: 1,
      round: 2,
      byPlayer: Object.fromEntries(session.state.players.map(pl => [pl.id, { movement: 'pending', regularPlay: 'pending' }])),
    };
    mode2.closedLocations = ['miyama_town'];
    (session.state as unknown as { modeState: Record<string, unknown> }).modeState = mode2;
    expect(getLegalActions(session.state, p1Id).some(a => a.type === 'normal_move' && a.locationId === 'miyama_town')).toBe(false);
    delete mode2.closedLocations;
    session.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-card-move-lock',
      sourceCardId: s1Id,
      abilityId: 'test.move-lock',
      controllerId: p2Id,
      starts: 'immediate',
      startRound: 2,
      duration: 'this_round',
      expiresAtRound: 3,
      cleanup: 'expire_after_duration',
      publicZones: ['attack_area'],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: s1Id,
        controllerId: p2Id,
        definition: { type: 'movement_restriction', rule: 'movement', operation: 'forbid', scope: { subject: 'all_players' } },
      }],
    });
    expect(getLegalActions(session.state, p1Id).some(a => a.type === 'normal_move' && a.locationId === 'miyama_town')).toBe(true);
    installRulerSealMovementLock(session.state, p1Id);
    expect(getLegalActions(session.state, p1Id).some(a => a.type === 'normal_move' && a.locationId === 'miyama_town')).toBe(false);
  });

  it('Caenis sc-caenis-2 & sc-caenis-3 split female/male effects, strip terrain, swap with recon (respecting protection), and debuff non-Magic attacks', () => {
    const session = createBatch3Session(101);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.caenis')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const p3Id = session.state.players.find(p => p.servantCardId === 'servant.drake')!.id;
    const s1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.caenis.skill.sc-caenis-1')!.instanceId;
    const s2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.caenis.skill.sc-caenis-2')!.instanceId;
    const s3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.caenis.skill.sc-caenis-3')!.instanceId;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'recon';
    playerOf(session, p3Id).locationId = 'shinto';

    // Ensure neutral situation so situation.longing_for_future does not forbid Noble Phantasm ability
    session.state.currentSituationCardId = 'situation.winter_morning';
    // Female form: sc-caenis-2 action moves to any location & boosts sc-caenis-3 by +9 (7 -> 16)
    playerOf(session, p1Id).mana = 12;
    setActionTurn(session, p1Id, 1);
    stageAndConfirmSkill(session, p1Id, s2Id);
    cardOf(session, s3Id).zone = 'attack_area';
    cardOf(session, s3Id).visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[s3Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 2 };

    const wingsAct = session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: s2Id, abilityId: 'sc-caenis-2.golden-wings-action' });
    expect(wingsAct.ok, JSON.stringify(wingsAct.rejection)).toBe(true);
    const destDec = session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: destDec.id, selectedIds: ['shinto'] }).ok).toBe(true);
    expect(playerOf(session, p1Id).locationId).toBe('shinto');
    expect(calculateCardPower(session.state, s3Id, 0).value).toBe(16);

    // Female form: sc-caenis-3 swaps with p2 at recon
    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: s3Id, abilityId: 'sc-caenis-3.swap-recon' }).ok).toBe(true);
    const swapDec = session.state.abilityRuntime!.pendingDecision!;
    expect(swapDec.candidates).toEqual([p2Id]);
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: swapDec.id, selectedIds: [p2Id] }).ok).toBe(true);
    expect(playerOf(session, p1Id).locationId).toBe('recon');
    expect(playerOf(session, p2Id).locationId).toBe('shinto');

    // Male form: sc-caenis-2 on-play gives +5 total power & strips terrain; sc-caenis-3 debuffs non-Magic attacks by (3 - terrain)
    const maleSession = createBatch3Session(203);
    const mp1 = maleSession.state.players.find(p => p.servantCardId === 'servant.caenis')!.id;
    const mp2 = maleSession.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const ms1 = maleSession.state.cards.find(c => c.controllerPlayerId === mp1 && c.definitionId === 'servant.caenis.skill.sc-caenis-1')!.instanceId;
    const ms2 = maleSession.state.cards.find(c => c.controllerPlayerId === mp1 && c.definitionId === 'servant.caenis.skill.sc-caenis-2')!.instanceId;
    const ms3 = maleSession.state.cards.find(c => c.controllerPlayerId === mp1 && c.definitionId === 'servant.caenis.skill.sc-caenis-3')!.instanceId;
    for (const pl of maleSession.state.players) pl.locationId = 'magic_workshop';
    playerOf(maleSession, mp1).locationId = 'miyama_town';
    playerOf(maleSession, mp2).locationId = 'miyama_town';
    (maleSession.state as { modeState?: Record<string, unknown> }).modeState = {
      terrainAssignments: { miyama_town: [mp1, mp2] }, // mp1 has +3, mp2 has +1
    };
    expect(currentDeploymentBonus(maleSession.state, mp1)).toBe(3);

    // Activate sc-caenis-1 residual -> male form
    cardOf(maleSession, ms1).zone = 'attack_area';
    cardOf(maleSession, ms1).visibility = { scope: 'public' };
    maleSession.state.abilityRuntime!.cardState[ms1] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };

    // Play sc-caenis-2 while male -> +5 total power and terrain becomes 0
    playerOf(maleSession, mp1).mana = 10;
    setActionTurn(maleSession, mp1, 1);
    stageAndConfirmSkill(maleSession, mp1, ms2);
    expect(currentDeploymentBonus(maleSession.state, mp1)).toBe(0);
    expect(projectCurrentPlayerPowers(maleSession.state, [mp1])[mp1]).toBeGreaterThanOrEqual(12); // 2 + 5 + 5 total

    // Place ms3 and p2 non-Magic basic attack (card.cardb4, base 5) at miyama_town (p2 terrain = 1 -> debuff = -(3-1) = -2 -> 3)
    cardOf(maleSession, ms3).zone = 'attack_area';
    cardOf(maleSession, ms3).visibility = { scope: 'public' };
    maleSession.state.abilityRuntime!.cardState[ms3] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 3 };
    const p2Buster = maleSession.state.cards.find(c => c.controllerPlayerId === mp2 && (c.definitionId.startsWith('card.cardb') || c.definitionId.startsWith('card.cardq')))!;
    const p2BasePower = calculateCardPower(maleSession.state, p2Buster.instanceId, 0).value;
    p2Buster.zone = 'attack_area';
    p2Buster.visibility = { scope: 'public' };
    maleSession.state.abilityRuntime!.cardState[p2Buster.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 4 };

    maleSession.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(maleSession, mp1).seat };
    expect(maleSession.dispatchPlayerAction(mp1, { type: 'activate_ability', cardInstanceId: ms3, abilityId: 'sc-caenis-3.maelstrom-debuff' }).ok).toBe(true);
    // p2 non-Magic attack reduced by 3 - 1 = 2
    expect(calculateCardPower(maleSession.state, p2Buster.instanceId, 0).value).toBe(Math.max(0, p2BasePower - 2));
    // ms3 itself is Magic -> NOT reduced (stays 7)
    expect(calculateCardPower(maleSession.state, ms3, 0).value).toBe(7);

    // Gate 5: tampered caenis_no_terrain_round (> current round) rejected on restore
    const tampered = JSON.parse(JSON.stringify(maleSession.serializeSession()));
    tampered.state.abilityRuntime.structuredPlayerFlagsByPlayer[mp1].caenis_no_terrain_round = 99;
    expect(() => restoreMatchSession(tampered, { restorePackKind: 'production_executable' })).toThrow();
  });

  it('Gareth sc-gareth-1 reveals for +1 VP on win, hides true name on play, and moves adjacent for 2 mana while hidden', () => {
    const session = createBatch3Session(303);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.gareth')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const g1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.gareth.skill.sc-gareth-1')!.instanceId;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 10;

    // While hidden: Nameless Knight pays 2 mana to move adjacent
    setActionTurn(session, p1Id, 1);
    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: g1Id, abilityId: 'sc-gareth-1.nameless-knight' }).ok).toBe(true);
    const moveDec = session.state.abilityRuntime!.pendingDecision!;
    expect(moveDec.candidates.length).toBeGreaterThan(0);
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: moveDec.id, selectedIds: [moveDec.candidates[0]!] }).ok).toBe(true);
    expect(playerOf(session, p1Id).mana).toBe(8);

    // Win a battle at miyama_town while hidden -> Crown of Glory reveals Gareth and grants +1 VP!
    playerOf(session, p1Id).locationId = 'miyama_town';
    const bCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardb2')!;
    bCard.zone = 'attack_area';
    bCard.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[bCard.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };
    const vpBefore = playerOf(session, p1Id).vp;
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1Id);
    expect(playerOf(session, p1Id).vp).toBeGreaterThanOrEqual(vpBefore + 3); // contest +2 + Crown +1 (plus event)

    // While revealed: Nameless Knight is blocked; playing sc-gareth-1 hides true name again!
    playerOf(session, p1Id).mana = 10;
    setActionTurn(session, p1Id, 2);
    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: g1Id, abilityId: 'sc-gareth-1.nameless-knight' }).ok).toBe(false);
    stageAndConfirmSkill(session, p1Id, g1Id);
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(p1Id);
  });

  it('Gareth sc-gareth-2 Wolf Sleepless draws/plays per extra opponent, reduces contest VP & banks next draw on face-down, and sc-gareth-3 requires Magic basic discard + Mana Overload', () => {
    const session = createBatch3Session(404);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.gareth')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const p3Id = session.state.players.find(p => p.servantCardId === 'servant.drake')!.id;
    const g2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.gareth.skill.sc-gareth-2')!.instanceId;
    const g3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.gareth.skill.sc-gareth-3')!.instanceId;

    // sc-gareth-3 Aether Charge: blocked without Magic basic in hand, opens discard choice with Magic basic in hand
    for (const c of session.state.cards.filter(c => c.controllerPlayerId === p1Id && c.zone === 'hand')) c.zone = 'deck';
    playerOf(session, p1Id).mana = 10;
    setActionTurn(session, p1Id, 1);
    expect(session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: g3Id, faceDown: false }).ok).toBe(false);

    const magicBasic = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.carda1')!;
    const secondBasic = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardb1')!;
    magicBasic.zone = 'hand';
    secondBasic.zone = 'hand';
    // B3: sc-gareth-3 never advertises face-up play_card (must use stage_attack_card), and direct play_card is rejected
    expect(getLegalActions(session.state, p1Id).some(a => a.type === 'play_card' && a.cardInstanceId === g3Id && !a.faceDown)).toBe(false);
    expect(session.dispatchPlayerAction(p1Id, { type: 'play_card', cardInstanceId: g3Id, faceDown: false }).ok).toBe(false);
    expect(session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: g3Id, faceDown: false }).ok).toBe(true);
    const lanceDec = session.state.abilityRuntime!.pendingDecision!;
    expect(lanceDec.target.id).toBe('gareth-lance-discard');
    expect(lanceDec.candidates).toEqual([magicBasic.instanceId]);
    // Gate 5: gareth-lance-discard survives save/restore
    const restoredLance = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'production_executable' });
    expect(restoredLance.state.abilityRuntime?.pendingDecision?.target.id).toBe('gareth-lance-discard');

    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: lanceDec.id, selectedIds: [magicBasic.instanceId] }).ok).toBe(true);
    // Stage a second card face-down to complete the 2-card regular play batch
    const stage2 = session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: secondBasic.instanceId, faceDown: true });
    expect(stage2.ok, JSON.stringify({ rej: stage2.rejection, legal: getLegalActions(session.state, p1Id), staged: (session.state.abilityRuntime as unknown as { stagedAttacksByPlayer?: unknown }).stagedAttacksByPlayer })).toBe(true);
    expect(session.dispatchPlayerAction(p1Id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(cardOf(session, magicBasic.instanceId).zone).toBe('discard');
    expect(cardOf(session, g3Id).zone).toBe('attack_area');

    // sc-gareth-3 Mana Overload: pay 2 VP -> target Magic basic gains Strength +2 power and removeAtRoundEnd
    const magicAtk = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.carda1' && c.instanceId !== magicBasic.instanceId)!;
    magicAtk.zone = 'attack_area';
    magicAtk.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[magicAtk.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 5 };
    playerOf(session, p1Id).vp = 3;
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: g3Id, abilityId: 'sc-gareth-3.mana-overload' }).ok).toBe(true);
    const overloadDec = session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: overloadDec.id, selectedIds: [magicAtk.instanceId] }).ok).toBe(true);
    expect(playerOf(session, p1Id).vp).toBe(1);
    expect(getEffectiveCardAttributes(session.state, magicAtk.instanceId)).toContain('力量');
    expect(calculateCardPower(session.state, magicAtk.instanceId, 0).value).toBe(4); // base 2 + 2
    expect(session.state.abilityRuntime!.cardState[magicAtk.instanceId]?.removeAtRoundEnd).toBe(true);

    // sc-gareth-2 Wolf Sleepless: 2 opponents at miyama_town -> 1 draw, play face-down -> contest VP -1 & next extra +1
    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p3Id).locationId = 'miyama_town';
    cardOf(session, g2Id).zone = 'attack_area';
    cardOf(session, g2Id).visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[g2Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 6 };

    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: g2Id, abilityId: 'sc-gareth-2.wolf-sleepless' }).ok).toBe(true);
    const wolfDec = session.state.abilityRuntime!.pendingDecision!;
    expect(wolfDec.target.id).toBe('gareth-wolf-play');
    // Gate 6 privacy: opponent & spectator do NOT see gareth-wolf-play
    expect(session.projectToClientState(p2Id).interactionWindows.some(w => w.kind === 'target')).toBe(false);
    expect(session.projectToClientState('spectator').interactionWindows.some(w => w.kind === 'target')).toBe(false);
    // Gate 5 restore: gareth-wolf-play survives save/restore
    const restoredWolf = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'production_executable' });
    expect(restoredWolf.state.abilityRuntime?.pendingDecision?.target.id).toBe('gareth-wolf-play');

    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: wolfDec.id, selectedIds: ['face_down'] }).ok).toBe(true);
    expect(session.getPlayerView(p2Id).players.find(pl => pl.id === p1Id)!.tokens?.find(t => t.id === 'gareth_wolf_next_extra')?.stacks).toBe(1);

    // Resolve battle at miyama_town: competitionVpPool reduced from 2 -> 1!
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    const miyamaRes = session.state.battleResults.find(b => b.battlefieldId === 'miyama_town')
      ?? (session.state.log.find(l => l.type === 'battle_resolved' && l.message === 'battlefield:miyama_town')?.payload as { competitionVpPool?: number } | undefined);
    expect(miyamaRes?.competitionVpPool, JSON.stringify({ br: session.state.battleResults, round: session.state.round, pending: session.state.abilityRuntime?.pendingDecision?.target.id, rw: session.state.abilityRuntime?.responseWindows.length })).toBe(1);

    // Gate 5 tamper guard: injecting gareth_wolf_next_extra onto non-Gareth player fails restore
    const tamperedWolf = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedWolf.state.abilityRuntime.structuredPlayerFlagsByPlayer = {
      ...(tamperedWolf.state.abilityRuntime.structuredPlayerFlagsByPlayer ?? {}),
      [p2Id]: { gareth_wolf_next_extra: 2 },
    };
    expect(() => restoreMatchSession(tamperedWolf, { restorePackKind: 'production_executable' })).toThrow();

    // B4 Gate 5 tamper guards: forged garethOverloadStrengthRound, excessive gareth_wolf_next_extra, and stale garethWolfContestVpReductionByBattlefield
    const tamperedOverload = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedOverload.state.abilityRuntime.cardState[secondBasic.instanceId] = {
      active: true, faceDown: false, playedRound: 1, garethOverloadStrengthRound: 1,
    };
    expect(() => restoreMatchSession(tamperedOverload, { restorePackKind: 'production_executable' })).toThrow();

    const tamperedHugeExtra = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedHugeExtra.state.abilityRuntime.structuredPlayerFlagsByPlayer = {
      ...(tamperedHugeExtra.state.abilityRuntime.structuredPlayerFlagsByPlayer ?? {}),
      [p1Id]: { gareth_wolf_next_extra: 999 },
    };
    expect(() => restoreMatchSession(tamperedHugeExtra, { restorePackKind: 'production_executable' })).toThrow();

    const tamperedStaleVp = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedStaleVp.state.round.roundNumber = 3;
    tamperedStaleVp.state.modeState = {
      ...(tamperedStaleVp.state.modeState ?? {}),
      garethWolfContestVpReductionByBattlefield: { miyama_town: { round: 1, amount: 1 } },
    };
    expect(() => restoreMatchSession(tamperedStaleVp, { restorePackKind: 'production_executable' })).toThrow();
  });

  it('B3/B5: sc-caenis-3.maelstrom-debuff requires battlefield and applies via battleLocation; swap-recon filters protected targets without wasting uses', () => {
    const session = createBatch3Session(505);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.caenis')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const s1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.caenis.skill.sc-caenis-1')!.instanceId;
    const s3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.caenis.skill.sc-caenis-3')!.instanceId;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'magic_workshop';
    playerOf(session, p2Id).locationId = 'recon';
    cardOf(session, s1Id).zone = 'attack_area';
    cardOf(session, s1Id).visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[s1Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };
    cardOf(session, s3Id).zone = 'attack_area';
    cardOf(session, s3Id).visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[s3Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 2 };

    // B3: maelstrom-debuff is NOT activatable while Caenis is at magic_workshop (not a battlefield)
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: s3Id, abilityId: 'sc-caenis-3.maelstrom-debuff' }).ok).toBe(false);

    // Move Caenis to shinto -> maelstrom-debuff succeeds; applies to p2's non-Magic attack when battleLocation === 'shinto' even if p2 body is elsewhere (Alice phantom scenario)
    playerOf(session, p1Id).locationId = 'shinto';
    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: s3Id, abilityId: 'sc-caenis-3.maelstrom-debuff' }).ok).toBe(true);
    const p2Atk = session.state.cards.find(c => c.controllerPlayerId === p2Id && c.definitionId.startsWith('card.cardq'))!;
    const p2BasePower = calculateCardPower(session.state, p2Atk.instanceId, 0, 'miyama_town').value;
    p2Atk.zone = 'attack_area';
    p2Atk.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[p2Atk.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 3 };
    // B1: Alice dual-battlefield scenario — body at miyama_town with +3 terrain, phantom at shinto with 0 terrain:
    // 1) At shinto (Caenis's battlefield): uses shinto terrain (0), NOT miyama_town body terrain (+3) -> debuff = -(3 - 0) = -3
    // 2) At miyama_town (NOT Caenis's battlefield): MUST NOT leak debuff even when phantom is at shinto!
    playerOf(session, p2Id).locationId = 'miyama_town';
    (session.state as unknown as { modeState?: Record<string, unknown> }).modeState = {
      ...((session.state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {}),
      terrainAssignments: { miyama_town: [p2Id, null], shinto: [p1Id, null] },
      alicePhantoms: { [p2Id]: { round: 1, location: 'shinto' } },
    };
    expect(calculateCardPower(session.state, p2Atk.instanceId, 0, 'shinto').value).toBe(p2BasePower - 3);
    expect(calculateCardPower(session.state, p2Atk.instanceId, 0, 'miyama_town').value).toBe(p2BasePower);
    // F2 negative: when p2 is NOT at shinto (no body & no phantom there), calling calculateCardPower with 'shinto' does NOT debuff p2
    delete ((session.state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {}).alicePhantoms;
    expect(calculateCardPower(session.state, p2Atk.instanceId, 0, 'shinto').value).toBe(p2BasePower);

    // F1: swap-recon filters protected targets in canActivate/candidates without wasting per-round uses
    const p3Id = session.state.players.find(p => p.id !== p1Id && p.id !== p2Id)!.id;
    cardOf(session, s1Id).zone = 'skill';
    session.state.abilityRuntime!.cardState[s1Id]!.active = false;
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'recon';
    playerOf(session, p3Id).locationId = 'magic_workshop';
    setActionTurn(session, p1Id, 1);
    session.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-p2-protect-swap',
      sourceCardId: s3Id,
      abilityId: 'test.protect',
      controllerId: p2Id,
      starts: 'immediate',
      startRound: 1,
      duration: 'this_round',
      expiresAtRound: 2,
      cleanup: 'expire_after_duration',
      publicZones: ['attack_area'],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: s3Id,
        controllerId: p2Id,
        definition: { type: 'protection', rule: 'opponent_ability_effects', operation: 'ignore', scope: { subject: 'controller' } },
      }],
    });
    // Only recon player (p2) is protected -> swap-recon is NOT activatable and does NOT waste its per-round use
    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: s3Id, abilityId: 'sc-caenis-3.swap-recon' }).ok).toBe(false);
    // Replace with unprotected recon player (p3) -> swap-recon activates cleanly (proving per-round use was NOT wasted)
    playerOf(session, p2Id).locationId = 'magic_workshop';
    playerOf(session, p3Id).locationId = 'recon';
    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: s3Id, abilityId: 'sc-caenis-3.swap-recon' }).ok).toBe(true);
    const swapDec = session.state.abilityRuntime!.pendingDecision!;
    expect(swapDec.candidates).toEqual([p3Id]);
  });

  it('F1: Gareth sc-gareth-2 Wolf Sleepless handles multi-opponent draws (remaining > 0) and empty-deck automatic recycle continuation + restore', () => {
    const session = createBatch3Session(606);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.gareth')!.id;
    const opponents = session.state.players.filter(p => p.id !== p1Id).slice(0, 3);
    const g2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.gareth.skill.sc-gareth-2')!.instanceId;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    for (const opp of opponents) opp.locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 10;

    // Empty Gareth's deck so draw #1 triggers automatic recycle of discard pile, then continues to draw #2 (3 opponents -> 2 draws)
    const deckCards = session.state.cards.filter(c => c.ownerPlayerId === p1Id && c.zone === 'deck');
    for (const c of deckCards) c.zone = 'discard';
    cardOf(session, g2Id).zone = 'attack_area';
    cardOf(session, g2Id).visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[g2Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };

    expect(session.dispatchPlayerAction(p1Id, { type: 'activate_ability', cardInstanceId: g2Id, abilityId: 'sc-gareth-2.wolf-sleepless' }).ok).toBe(true);
    // Step 1: deck recycled automatically, first draw opens gareth-wolf-play with remaining === 1
    const dec1 = session.state.abilityRuntime!.pendingDecision!;
    expect(dec1.target.id).toBe('gareth-wolf-play');
    expect(dec1.context.variables.remaining).toBe(1);
    const restored1 = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'production_executable' });
    expect(restored1.state.abilityRuntime?.pendingDecision?.target.id).toBe('gareth-wolf-play');
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: dec1.id, selectedIds: ['face_down'] }).ok).toBe(true);

    // Step 2: automatically advances to second draw with remaining === 0
    const dec2 = session.state.abilityRuntime!.pendingDecision!;
    expect(dec2.target.id).toBe('gareth-wolf-play');
    expect(dec2.context.variables.remaining).toBe(0);
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: dec2.id, selectedIds: ['face_down'] }).ok).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(session.getPlayerView(opponents[0]!.id).players.find(pl => pl.id === p1Id)!.tokens?.find(t => t.id === 'gareth_wolf_next_extra')?.stacks).toBe(2);
  });
});
