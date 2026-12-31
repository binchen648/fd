import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  restoreMatchSession,
  getLegalActions,
  cardManaCost,
  calculateCardPower,
  projectCurrentPlayerPowers,
} from '../../src/index';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';

const cardPower = (s: Parameters<typeof calculateCardPower>[0], id: string, env?: number) => calculateCardPower(s, id, env).value;
const playerTotalCombatPower = (s: Parameters<typeof projectCurrentPlayerPowers>[0], id: string) => projectCurrentPlayerPowers(s, [id])[id] ?? 0;
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

function createLancerBatch1Session(seed = 20261229) {
  const session = createMatchSession({
    seed,
    startingMasterIds: [...referenceSevenMasters],
    startingServantIds: [
      'servant.karna',
      'servant.elizabeth',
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
    actionTurns: { version: 1, round, byPlayer: { [p.id]: { movement: 'skipped', regularPlay: 'pending' } } },
  };
}

function stageAndConfirmSkill(session: ReturnType<typeof createMatchSession>, playerId: string, skillCardId: string) {
  const stage1 = session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: skillCardId, faceDown: false });
  expect(stage1.ok, JSON.stringify(stage1.rejection)).toBe(true);
  if (!getLegalActions(session.state, playerId).some(a => a.type === 'confirm_staged_attack')) {
    const second = getLegalActions(session.state, playerId).find(a => a.type === 'stage_attack_card' && a.faceDown === true && a.cardInstanceId !== skillCardId);
    if (second && second.type === 'stage_attack_card') {
      const stage2 = session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: second.cardInstanceId, faceDown: true });
      expect(stage2.ok, JSON.stringify(stage2.rejection)).toBe(true);
    }
  }
  const confirm = session.dispatchPlayerAction(playerId, { type: 'confirm_staged_attack' });
  expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);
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

describe('Lancer Batch 1: Karna (迦尔纳) & Elizabeth Bathory (伊丽莎白·巴托里)', () => {
  it('Karna sc-karna-1 spends 1..5 VP for +1 mana and +3 card power each, with Chinese choice labels and 0-VP guard', () => {
    const session = createLancerBatch1Session(101);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.karna')!.id;
    const p2Id = session.state.players.find(p => p.id !== p1Id)!.id;

    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 10;
    playerOf(session, p1Id).vp = 4;
    setActionTurn(session, p1Id);

    const s1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.karna.skill.sc-karna-1')!.instanceId;
    stageAndConfirmSkill(session, p1Id, s1Id);

    // True name released on declaration, paid 5 mana (10 -> 5)
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1Id);
    expect(playerOf(session, p1Id).mana).toBe(5);
    expect(cardPower(session.state, s1Id)).toBe(3);

    // Activate sc-karna-1.heart-and-flame -> offers 1..4 (capped by VP=4)
    const act = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s1Id,
      abilityId: 'sc-karna-1.heart-and-flame',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const decision = session.state.abilityRuntime!.pendingDecision!;
    expect(decision.candidates).toEqual(['1', '2', '3', '4']);

    const clientState = session.projectToClientState(p1Id);
    const decisionWindow = clientState.interactionWindows.find(w => w.kind === 'target');
    const projectedChoice = decisionWindow?.candidates?.find(c => c.id === '3');
    expect(projectedChoice?.label).toBe('花费 3 点战果（+3 魔力，此牌 +9 威力）');
    // F3: opponent and spectator views do NOT expose karna-vp-spend candidates
    const oppId = session.state.players.find(p => p.id !== p1Id)!.id;
    expect(session.projectToClientState(oppId).interactionWindows.some(w => w.kind === 'target')).toBe(false);
    expect(session.projectToClientState('spectator').interactionWindows.some(w => w.kind === 'target')).toBe(false);
    // B2: karna-vp-spend pendingDecision survives save/restore
    const restoredPending = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(restoredPending.state.abilityRuntime?.pendingDecision?.candidates).toEqual(['1', '2', '3', '4']);
    // B2: tampering elizabeth_volume onto a non-Elizabeth player is rejected by restoreMatchSession
    const tamperedVolume = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedVolume.state.abilityRuntime.structuredPlayerFlagsByPlayer = {
      ...(tamperedVolume.state.abilityRuntime.structuredPlayerFlagsByPlayer ?? {}),
      [p1Id]: { elizabeth_volume: 3 },
    };
    expect(() => restoreMatchSession(tamperedVolume, { restorePackKind: 'production_executable' })).toThrow();
    // B1: tampering karnaNextRoundDefeats with bogus targetPlayerId is rejected by restoreMatchSession
    const tamperedKarna = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedKarna.state.abilityRuntime.karnaNextRoundDefeats = [{
      controllerId: p1Id,
      targetPlayerId: 'nonexistent-player',
      sourceCardId: s1Id,
      sourceDefinitionId: 'servant.karna.skill.sc-karna-3',
      abilityId: 'sc-karna-3.vasavi-shakti.settle',
      originRound: 1,
      dueRound: 2,
      triggerEventId: 'forged-event',
    }];
    expect(() => restoreMatchSession(tamperedKarna, { restorePackKind: 'production_executable' })).toThrow();

    // Invalid choice '5' rejected without mutating VP or mana
    const bad = session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: decision.id, selectedIds: ['5'] });
    expect(bad.ok).toBe(false);
    expect(playerOf(session, p1Id).vp).toBe(4);
    expect(playerOf(session, p1Id).mana).toBe(5);

    // Valid choice '3': VP 4 -> 1, mana 5 -> 8, card power 3 -> 12
    const pick = session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: decision.id, selectedIds: ['3'] });
    expect(pick.ok, JSON.stringify(pick.rejection)).toBe(true);
    expect(playerOf(session, p1Id).vp).toBe(1);
    expect(playerOf(session, p1Id).mana).toBe(8);
    expect(cardPower(session.state, s1Id)).toBe(12);

    // 0-VP guard in a fresh round: sc-karna-1.heart-and-flame is unavailable when VP === 0
    const sZero = createLancerBatch1Session(102);
    const zp1 = sZero.state.players.find(p => p.servantCardId === 'servant.karna')!.id;
    playerOf(sZero, zp1).locationId = 'miyama_town';
    playerOf(sZero, zp1).mana = 10;
    playerOf(sZero, zp1).vp = 0;
    setActionTurn(sZero, zp1);
    const zs1 = sZero.state.cards.find(c => c.controllerPlayerId === zp1 && c.definitionId === 'servant.karna.skill.sc-karna-1')!.instanceId;
    stageAndConfirmSkill(sZero, zp1, zs1);
    const zeroAct = sZero.dispatchPlayerAction(zp1, {
      type: 'activate_ability',
      cardInstanceId: zs1,
      abilityId: 'sc-karna-1.heart-and-flame',
    });
    expect(zeroAct.ok).toBe(false);
  });

  it('Karna sc-karna-2 locks sc-karna-3 until removed in advance phase, and zeroes engaged opponent basic attacks for 1 mana/opponent', () => {
    const session = createLancerBatch1Session(202);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.karna')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const p3Id = session.state.players.find(p => p.servantCardId === 'servant.drake')!.id;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p3Id).locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 12;
    setActionTurn(session, p1Id);

    const s2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.karna.skill.sc-karna-2')!.instanceId;
    const s3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.karna.skill.sc-karna-3')!.instanceId;

    // While sc-karna-2 is face-down in skill zone, sc-karna-3 is forbidden
    const blocked = session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s3Id, faceDown: false });
    expect(blocked.ok).toBe(false);
    expect(blocked.rejection?.code).toBe('play_forbidden');

    // Play sc-karna-2 face-up (cost 2, power 6)
    stageAndConfirmSkill(session, p1Id, s2Id);
    expect(playerOf(session, p1Id).mana).toBe(10);

    // Put a basic attack and a skill attack into p2's attack area
    const p2Basic = session.state.cards.find(c => c.controllerPlayerId === p2Id && session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' && (session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower ?? 0) > 0)!;
    const p2Skill = session.state.cards.find(c => c.controllerPlayerId === p2Id && session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'servant_skill' && (session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower ?? 0) > 0)!;
    p2Basic.zone = 'attack_area';
    p2Basic.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[p2Basic.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 10 };
    p2Skill.zone = 'attack_area';
    p2Skill.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[p2Skill.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 11 };
    const p2BasicPowerBefore = cardPower(session.state, p2Basic.instanceId);
    const p2SkillPowerBefore = cardPower(session.state, p2Skill.instanceId);
    expect(p2BasicPowerBefore).toBeGreaterThan(0);
    expect(p2SkillPowerBefore).toBeGreaterThan(0);

    // In combat with 2 opponents: requires 2 mana. With 1 mana -> rejected cleanly.
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    playerOf(session, p1Id).mana = 1;
    const cantAfford = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-karna-2.kavacha-kundala',
    });
    expect(cantAfford.ok).toBe(false);
    expect(playerOf(session, p1Id).mana).toBe(1);

    // With 3 mana -> pays 2 mana (3 -> 1), opponent basic attack power becomes 0, opponent skill attack unchanged
    playerOf(session, p1Id).mana = 3;
    const okArmor = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-karna-2.kavacha-kundala',
    });
    expect(okArmor.ok, JSON.stringify(okArmor.rejection)).toBe(true);
    expect(playerOf(session, p1Id).mana).toBe(1);
    expect(cardPower(session.state, p2Basic.instanceId)).toBe(0);
    expect(cardPower(session.state, p2Skill.instanceId)).toBe(p2SkillPowerBefore);

    // Next round: sc-karna-2 can be replayed in Round 2 (NOT once-per-game!) when still in skill zone
    const s2 = cardOf(session, s2Id);
    s2.zone = 'skill';
    s2.visibility = { scope: 'owner_only', ownerPlayerId: p1Id };
    session.state.abilityRuntime!.cardState[s2Id] = { active: false, faceDown: true };
    playerOf(session, p1Id).mana = 10;
    setActionTurn(session, p1Id, 2);
    stageAndConfirmSkill(session, p1Id, s2Id);
    expect(playerOf(session, p1Id).mana).toBe(8);

    // 0-opponent guard: when Karna is alone on battlefield, kavacha-kundala cannot activate
    for (const pl of session.state.players) if (pl.id !== p1Id) pl.locationId = 'magic_workshop';
    session.state.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    const noOppArmor = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-karna-2.kavacha-kundala',
    });
    expect(noOppArmor.ok).toBe(false);

    // Round 3 advance phase: move sc-karna-2 back to skill zone face-down and shed it
    const s2r3 = cardOf(session, s2Id);
    s2r3.zone = 'skill';
    s2r3.visibility = { scope: 'owner_only', ownerPlayerId: p1Id };
    session.state.abilityRuntime!.cardState[s2Id] = { active: false, faceDown: true };
    session.state.round = { roundNumber: 3, activePhase: 'advance', prioritySeat: playerOf(session, p1Id).seat };

    const shed = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-karna-2.shed-armor',
    });
    expect(shed.ok, JSON.stringify(shed.rejection)).toBe(true);
    expect(cardOf(session, s2Id).zone).toBe('removed_from_game');

    // Now sc-karna-3 is unlocked in action phase!
    playerOf(session, p1Id).mana = 12;
    setActionTurn(session, p1Id, 3);
    stageAndConfirmSkill(session, p1Id, s3Id);
    expect(playerOf(session, p1Id).mana).toBe(2);
    expect(cardPower(session.state, s3Id, 0)).toBe(15);

    // sc-karna-3 IS once-per-game: attempting a second play in Round 4 is rejected with card_limit_reached
    const s3r4 = cardOf(session, s3Id);
    s3r4.zone = 'skill';
    s3r4.visibility = { scope: 'owner_only', ownerPlayerId: p1Id };
    session.state.abilityRuntime!.cardState[s3Id] = { active: false, faceDown: true };
    playerOf(session, p1Id).mana = 12;
    setActionTurn(session, p1Id, 4);
    const replayS3 = session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s3Id, faceDown: false });
    expect(replayS3.ok).toBe(false);
    expect(replayS3.rejection?.code).toBe('card_limit_reached');
  });

  it('Karna sc-karna-3 arms next-round start defeat on losers even on a shared co-win, and persists across restore', () => {
    const session = createLancerBatch1Session(303);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.karna')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const p3Id = session.state.players.find(p => p.servantCardId === 'servant.drake')!.id;

    // Remove sc-karna-2 so sc-karna-3 can be played
    const s2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.karna.skill.sc-karna-2')!.instanceId;
    cardOf(session, s2Id).zone = 'removed_from_game';
    const s3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.karna.skill.sc-karna-3')!.instanceId;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p3Id).locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 12;
    setActionTurn(session, p1Id, 1);

    stageAndConfirmSkill(session, p1Id, s3Id);

    // Give p2 equal total combat power (15) to force a co-win between p1 & p2, while p3 has 0 power (loser)
    const p1Total = playerTotalCombatPower(session.state, p1Id);
    session.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-p2-tie-power',
      sourceCardId: s3Id,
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
        sourceCardId: s3Id,
        controllerId: p2Id,
        definition: { id: 'test-tie', rule: 'battle.totalPower', operation: 'add', value: p1Total, scope: { subject: 'explicit_ids', playerIds: [p2Id] } },
      }],
    });

    // Combat phase: activate sc-karna-3.vasavi-shakti
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    const declareVs = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s3Id,
      abilityId: 'sc-karna-3.vasavi-shakti',
    });
    expect(declareVs.ok, JSON.stringify(declareVs.rejection)).toBe(true);

    finishCombatToNextRound(session, 2);

    expect(session.state.round.roundNumber).toBe(2);
    // Co-winner p2 is NOT defeated; loser p3 IS defeated at round 2 start
    expect(hasEffectDefeat(session.state, p1Id)).toBe(false);
    expect(hasEffectDefeat(session.state, p2Id)).toBe(false);
    expect(hasEffectDefeat(session.state, p3Id)).toBe(true);

    // Save & restore preserves p3's round-start defeat cleanly
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(hasEffectDefeat(restored.state, p3Id)).toBe(true);
    expect(hasEffectDefeat(restored.state, p2Id)).toBe(false);

    // Advancing past Round 2 clears p3's Round-2 defeat obligation in Round 3
    for (const pl of restored.state.players) pl.locationId = 'magic_workshop';
    restored.state.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: playerOf(restored, p1Id).seat };
    finishCombatToNextRound(restored, 3);
    expect(restored.state.round.roundNumber).toBe(3);
    expect(hasEffectDefeat(restored.state, p3Id)).toBe(false);
  });

  it('Elizabeth volume lifecycle: sc-elizabeth-2 gains volume & boosts self, decays when uncontested, sc-elizabeth-1 caps +15 total power and loses 3 on defeat only when active', () => {
    const session = createLancerBatch1Session(404);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.elizabeth')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const p3Id = session.state.players.find(p => p.servantCardId === 'servant.drake')!.id;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p3Id).locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 12;
    setActionTurn(session, p1Id, 1);

    const e1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.elizabeth.skill.sc-elizabeth-1')!.instanceId;
    const e2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.elizabeth.skill.sc-elizabeth-2')!.instanceId;

    // Play sc-elizabeth-2 (cost 3, power 3)
    stageAndConfirmSkill(session, p1Id, e2Id);
    expect(playerOf(session, p1Id).mana).toBe(9);

    // Combat phase: Heavenly Voice with 2 engaged opponents -> +2 volume (0 -> 2), card power 3 -> 5
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    const hv = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: e2Id,
      abilityId: 'sc-elizabeth-2.heavenly-voice',
    });
    expect(hv.ok, JSON.stringify(hv.rejection)).toBe(true);
    expect(cardPower(session.state, e2Id)).toBe(5);

    // Token projected publicly in self/opponent/spectator views
    for (const view of [session.getPlayerView(p1Id), session.getPlayerView(p2Id), session.getPlayerView(undefined)]) {
      const p1View = view.players.find(pl => pl.id === p1Id)!;
      const volToken = p1View.tokens?.find(t => t.id === 'elizabeth_volume');
      expect(volToken?.labelZh).toBe('音量');
      expect(volToken?.stacks).toBe(2);
    }

    // Set volume to 6, activate sc-elizabeth-1 in combat -> caps total combat power bonus at +15
    const e1 = cardOf(session, e1Id);
    e1.zone = 'attack_area';
    e1.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[e1Id] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 20 };
    const beforeTotal = playerTotalCombatPower(session.state, p1Id);
    const flags = (session.state.abilityRuntime!.structuredPlayerFlagsByPlayer ??= {});
    (flags[p1Id] ??= {}).elizabeth_volume = 6;
    const stagePower = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: e1Id,
      abilityId: 'sc-elizabeth-1.stage-power',
    });
    expect(stagePower.ok, JSON.stringify(stagePower.rejection)).toBe(true);
    expect(playerTotalCombatPower(session.state, p1Id) - beforeTotal).toBe(15);

    // Give p2 huge power so p1 loses the battle with sc-elizabeth-1 active -> loses 3 volume (6 -> 3)
    session.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-p2-win',
      sourceCardId: e1Id,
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
        sourceCardId: e1Id,
        controllerId: p2Id,
        definition: { id: 'test-win', rule: 'battle.totalPower', operation: 'add', value: 40, scope: { subject: 'explicit_ids', playerIds: [p2Id] } },
      }],
    });
    finishCombatToNextRound(session, 2);
    expect(session.state.round.roundNumber).toBe(2);
    const p1AfterR1 = session.getPlayerView(p1Id).players.find(pl => pl.id === p1Id)!;
    expect(p1AfterR1.tokens?.find(t => t.id === 'elizabeth_volume')?.stacks).toBe(3);

    // Round 2: Elizabeth stays in magic_workshop (uncontested) -> loses 1 volume (3 -> 2) after battle ends
    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    session.state.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    finishCombatToNextRound(session, 3);
    expect(session.state.round.roundNumber).toBe(3);
    const p1AfterR2 = session.getPlayerView(p1Id).players.find(pl => pl.id === p1Id)!;
    expect(p1AfterR2.tokens?.find(t => t.id === 'elizabeth_volume')?.stacks).toBe(2);

    // Round 3 negative case (Ruling 5): Elizabeth loses a battle WITHOUT sc-elizabeth-1 active -> volume stays 2 (no -3 penalty)
    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    session.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-p2-win-r3',
      sourceCardId: e1Id,
      abilityId: 'test',
      controllerId: p2Id,
      starts: 'immediate',
      startRound: 3,
      duration: 'this_round',
      expiresAtRound: 4,
      cleanup: 'expire_after_duration',
      publicZones: ['attack_area'],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: e1Id,
        controllerId: p2Id,
        definition: { id: 'test-win-r3', rule: 'battle.totalPower', operation: 'add', value: 20, scope: { subject: 'explicit_ids', playerIds: [p2Id] } },
      }],
    });
    session.state.round = { roundNumber: 3, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    finishCombatToNextRound(session, 4);
    expect(session.state.round.roundNumber).toBe(4);
    const p1AfterR3 = session.getPlayerView(p1Id).players.find(pl => pl.id === p1Id)!;
    expect(p1AfterR3.tokens?.find(t => t.id === 'elizabeth_volume')?.stacks).toBe(2);
  });

  it('Elizabeth sc-elizabeth-3 discounts cost by 2 with lower-VP opponent and Iron Maiden penalizes lowest losers + awards +2 VP if global last place', () => {
    const session = createLancerBatch1Session(505);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.elizabeth')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const p3Id = session.state.players.find(p => p.servantCardId === 'servant.drake')!.id;

    for (const pl of session.state.players) {
      pl.locationId = 'magic_workshop';
      pl.vp = 5;
    }
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p3Id).locationId = 'miyama_town';
    playerOf(session, p1Id).vp = 6;
    playerOf(session, p2Id).vp = 6;
    playerOf(session, p3Id).vp = 6;

    const e3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.elizabeth.skill.sc-elizabeth-3')!.instanceId;
    // No lower-VP opponent at battlefield -> cost stays 4
    expect(cardManaCost(session.state, e3Id)).toBe(4);

    // Drop p3 VP to 3 (and global lowest!) -> cost becomes 2
    playerOf(session, p2Id).vp = 5;
    playerOf(session, p3Id).vp = 3;
    expect(cardManaCost(session.state, e3Id)).toBe(2);

    playerOf(session, p1Id).mana = 10;
    setActionTurn(session, p1Id, 1);
    stageAndConfirmSkill(session, p1Id, e3Id);
    expect(playerOf(session, p1Id).mana).toBe(8); // paid discounted cost 2

    // Combat: declare Iron Maiden, p1 wins with power 7 vs 0/0
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    const im = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: e3Id,
      abilityId: 'sc-elizabeth-3.iron-maiden',
    });
    expect(im.ok, JSON.stringify(im.rejection)).toBe(true);

    const p1VpBefore = playerOf(session, p1Id).vp;
    const p2VpBefore = playerOf(session, p2Id).vp;
    const p3VpBefore = playerOf(session, p3Id).vp;

    finishCombatToNextRound(session, 2);

    // p3 (lowest loser at VP 3, also global last place) loses 2 VP (3 -> 1)
    expect(playerOf(session, p3Id).vp).toBe(p3VpBefore - 2);
    // p2 (higher VP loser at 5) does NOT lose VP from Iron Maiden
    expect(playerOf(session, p2Id).vp).toBe(p2VpBefore);
    // p1 gained battle reward + 2 bonus VP from Iron Maiden (at least p1VpBefore + 2 + 2 contest)
    expect(playerOf(session, p1Id).vp).toBeGreaterThanOrEqual(p1VpBefore + 4);

    // Cross-card interop: lowest loser protected by opponent_ability_effects ignore does NOT lose VP from Iron Maiden
    const protSession = createLancerBatch1Session(607);
    const pp1 = protSession.state.players.find(p => p.servantCardId === 'servant.elizabeth')!.id;
    const pp2 = protSession.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    for (const pl of protSession.state.players) pl.locationId = 'magic_workshop';
    playerOf(protSession, pp1).locationId = 'miyama_town';
    playerOf(protSession, pp2).locationId = 'miyama_town';
    playerOf(protSession, pp1).vp = 6;
    playerOf(protSession, pp2).vp = 3;
    const pe3 = protSession.state.cards.find(c => c.controllerPlayerId === pp1 && c.definitionId === 'servant.elizabeth.skill.sc-elizabeth-3')!.instanceId;
    cardOf(protSession, pe3).zone = 'attack_area';
    cardOf(protSession, pe3).visibility = { scope: 'public' };
    protSession.state.abilityRuntime!.cardState[pe3] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1 };
    protSession.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-p2-prot',
      sourceCardId: pe3,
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
        sourceCardId: pe3,
        controllerId: pp2,
        definition: { id: 'test-prot', rule: 'opponent_ability_effects', operation: 'ignore', scope: { subject: 'controller' } },
      }],
    });
    protSession.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(protSession, pp1).seat };
    expect(protSession.dispatchPlayerAction(pp1, { type: 'activate_ability', cardInstanceId: pe3, abilityId: 'sc-elizabeth-3.iron-maiden' }).ok).toBe(true);
    finishCombatToNextRound(protSession, 2);
    expect(playerOf(protSession, pp2).vp).toBe(3);
  });
});
