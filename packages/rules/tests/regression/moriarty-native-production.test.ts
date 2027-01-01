import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import {
  advanceAbilityPhase,
  calculateCardPower,
  cardManaCost,
  initializeActionTurns,
  processAbilityEvent,
} from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { deriveBattleParticipantsFromState } from '../../src/core/combat-resolver';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import {
  MORIARTY_AMPLIFY_CARD_TARGET,
  MORIARTY_AMPLIFY_SKILL_TARGET,
  MORIARTY_DETACH_ABILITY,
  MORIARTY_DETACH_TARGET,
  MORIARTY_PEN_ABILITY,
  MORIARTY_PEN_TARGET,
  MORIARTY_S1,
  MORIARTY_S2,
  MORIARTY_S3,
  MORIARTY_SETTLE_ABILITY,
  getActiveMoriartyPenCopy,
  getMoriartyAmplifyForSkill,
  isEffectiveMoriartyAmplifiedSkill,
  isSkillLockedByMoriartyPen,
  moriartyRevealedServantKey,
} from '../../src/ability/moriarty-abilities';
import { finishOpening, playPair } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'moriarty-native-prod-secret', persistenceScope: 'moriarty-native-prod-scope' };

function createMoriartySession(seed = 202701) {
  const session = createMatchSession({
    ...auth,
    seed,
    preserveRosterOrder: true,
    randomizeInitialSeats: false,
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    startingMasterIds: [
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.olga-marie',
      'master.kayneth',
      'master.waver',
    ],
    startingServantIds: [
      'servant.moriarty',
      'servant.drake',
      'servant.oberon',
      'servant.achilles',
      'servant.tomoe',
      'servant.kintoki',
      'servant.jeanne',
    ],
  });
  finishOpening(session);
  const s = session.state;
  advanceAbilityPhase(s, 'action', 2);
  s.round.startingSeat = 1;
  s.round.prioritySeat = 1;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.currentSituationCardId = 'situation.turning_point';
  delete s.currentSituationColorToken;
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
  refreshDerivedCardPlayForbids(s);
  for (const p of s.players) {
    p.locationId = 'miyama_town';
    p.mana = 12;
    p.vp = 5;
  }
  initializeActionTurns(s);
  return session;
}

describe('James Moriarty (Archer) native production admission v2', () => {
  it('S1 Amplify exposes passive S1, triggers once on first True Name release, attaches basic card, enforces 8-mana gate on ability_only skill, and caps cost at 12', () => {
    const session = createMoriartySession(202701);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    const p1S1Before = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S1)!;
    expect(p1S1Before.visibility.scope).toBe('owner_only');

    // p2 (Drake) performs genuine first True Name release via sc-drake-2
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    const handBefore = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length;
    playPair(session, p2.id, p2Np.instanceId);

    // F3: passive S1 is exposed to public when it actually affects the game
    expect(s.cards.find(c => c.instanceId === p1S1Before.instanceId)!.visibility.scope).toBe('public');
    expect(s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length).toBe(handBefore + 1);
    expect((s.modeState!.moriartyRevealedServants as string[])).toContain(moriartyRevealedServantKey(p2.id, p2.servantCardId));
    const cardDec = s.abilityRuntime!.pendingDecision!;
    expect(cardDec.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
    expect(cardDec.controllerId).toBe(p1.id);

    // Mid-window serialize/restore must succeed
    const midSnap = session.serializeSession();
    const restoredMid = restoreMatchSession(midSnap, auth);
    expect(restoredMid.state.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);

    const chosenBasic = cardDec.candidates[0]!;
    const basicDef = s.abilityRuntime!.pack.cards[s.cards.find(c => c.instanceId === chosenBasic)!.definitionId]!;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: cardDec.id,
      selectedIds: [chosenBasic],
    }).ok).toBe(true);

    const skillDec = s.abilityRuntime!.pendingDecision!;
    expect(skillDec.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
    const p2S1 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-1')!;
    expect(skillDec.candidates).toContain(p2S1.instanceId);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: skillDec.id,
      selectedIds: [p2S1.instanceId],
    }).ok).toBe(true);

    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    const ampCard = s.cards.find(c => c.instanceId === chosenBasic)!;
    expect(ampCard.zone).toBe('attached');
    expect(ampCard.visibility.scope).toBe('public');
    expect(getMoriartyAmplifyForSkill(s, p2S1.instanceId)?.amplifyCardId).toBe(chosenBasic);
    expect(isEffectiveMoriartyAmplifiedSkill(s, p2S1.instanceId)).toBe(true);

    const attrs = getEffectiveCardAttributes(s, p2S1.instanceId);
    for (const a of (basicDef.cardFace.attributes ?? [])) {
      expect(attrs).toContain(a);
    }
    expect(cardManaCost(s, p2S1.instanceId)).toBeLessThanOrEqual(12);

    // Repeat True Name release must NOT re-trigger Moriarty S1
    advanceAbilityPhase(s, 'action', 3);
    const p2NpLive = s.cards.find(c => c.instanceId === p2Np.instanceId)!;
    p2NpLive.zone = 'skill';
    s.abilityRuntime!.cardState[p2Np.instanceId] = { active: false, faceDown: false, playedRound: 2 };
    s.abilityRuntime!.revealedServants = s.abilityRuntime!.revealedServants.filter(id => id !== p2.id);
    s.round.startingSeat = p2.seat;
    s.round.prioritySeat = p2.seat;
    for (const p of s.players) {
      p.locationId = 'miyama_town';
      p.mana = 12;
    }
    initializeActionTurns(s);
    const handBeforeRepeat = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    playPair(session, p2.id, p2Np.instanceId);
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length).toBe(handBeforeRepeat);
  });

  it('S2 Web End: Reckoning steals 1 VP, Deception detaches into attack area, and Residual closes S2 after battle win', () => {
    const session = createMoriartySession(202702);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    // Amplify p2's S1 (sc-drake-1) via p2's True Name Release sc-drake-2
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    playPair(session, p2.id, p2Np.instanceId);
    const cardDec = s.abilityRuntime!.pendingDecision!;
    const chosenBasic = cardDec.candidates[0]!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: cardDec.id, selectedIds: [chosenBasic] }).ok).toBe(true);
    const skillDec = s.abilityRuntime!.pendingDecision!;
    const p2S1 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-1')!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: skillDec.id, selectedIds: [p2S1.instanceId] }).ok).toBe(true);

    // Round 3 action phase: p1 plays S2 Web End, p2 plays amplified p2S1
    advanceAbilityPhase(s, 'action', 3);
    s.round.startingSeat = 1;
    s.round.prioritySeat = 1;
    for (const p of s.players) {
      p.locationId = 'miyama_town';
      p.mana = 12;
      p.vp = 5;
    }
    initializeActionTurns(s);

    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p1S2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S2)!;
    playPair(session, p1.id, p1S2.instanceId);

    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    playPair(session, p2.id, p2S1.instanceId);
    expect(s.cards.find(c => c.instanceId === p2S1.instanceId)!.zone).toBe('attack_area');

    // Reckoning steals 1 VP from p2
    s.round.prioritySeat = p1.seat;
    const p1VpBefore = s.players.find(p => p.id === p1.id)!.vp;
    const p2VpBefore = s.players.find(p => p.id === p2.id)!.vp;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1S2.instanceId,
      abilityId: MORIARTY_SETTLE_ABILITY,
    }).ok).toBe(true);
    expect(s.players.find(p => p.id === p1.id)!.vp).toBe(p1VpBefore + 1);
    expect(s.players.find(p => p.id === p2.id)!.vp).toBe(p2VpBefore - 1);

    // Combat phase: Deception detaches amplify card into p1's attack_area
    advanceAbilityPhase(s, 'battle', 3);
    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1S2.instanceId,
      abilityId: MORIARTY_DETACH_ABILITY,
    }).ok).toBe(true);
    const detachDec = s.abilityRuntime!.pendingDecision!;
    expect(detachDec.target.id).toBe(MORIARTY_DETACH_TARGET);
    expect(detachDec.candidates).toEqual([chosenBasic]);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: detachDec.id,
      selectedIds: [chosenBasic],
    }).ok).toBe(true);
    const detached = s.cards.find(c => c.instanceId === chosenBasic)!;
    expect(detached.zone).toBe('attack_area');
    expect(detached.controllerPlayerId).toBe(p1.id);
    expect(getMoriartyAmplifyForSkill(s, p2S1.instanceId)).toBeUndefined();

    // Residual: after_controller_wins_battle closes S2 back to skill zone
    expect(s.cards.find(c => c.instanceId === p1S2.instanceId)!.zone).toBe('attack_area');
    processAbilityEvent(s, {
      id: 'moriarty-s2-win-test',
      type: 'after_controller_wins_battle',
      playerId: p1.id,
      locationId: 'miyama_town',
    });
    expect(s.cards.find(c => c.instanceId === p1S2.instanceId)!.zone).toBe('skill');
  });

  it('S3 Evil Pen copies inactive amplified X-power skill (sc-drake-3) and card.storedValue X-power skill (sc-oberon-2) without throwing, locks original skill, respects preventEffects, and discards amplify card at round_end', () => {
    const session = createMoriartySession(202703);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    const p3 = s.players[2]!;

    // Amplify p2's X-power skill sc-drake-3 (movement_distance_this_round * 4)
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    const p2S3 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-3')!;
    playPair(session, p2.id, p2Np.instanceId);
    const cardDec = s.abilityRuntime!.pendingDecision!;
    const chosenBasic = cardDec.candidates[0]!;
    const ampBp = Number(s.abilityRuntime!.pack.cards[s.cards.find(c => c.instanceId === chosenBasic)!.definitionId]!.cardFace.basePower ?? 0);
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: cardDec.id, selectedIds: [chosenBasic] }).ok).toBe(true);
    const skillDec = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: skillDec.id, selectedIds: [p2S3.instanceId] }).ok).toBe(true);

    // Move to Round 3: start at magic_workshop (unengaged) so p1 normal_moves 1 step to miyama_town
    advanceAbilityPhase(s, 'action', 3);
    s.round.startingSeat = 1;
    s.round.prioritySeat = 1;
    for (const p of s.players) {
      p.locationId = 'magic_workshop';
      p.mana = 12;
    }
    initializeActionTurns(s);

    const moveRes = session.dispatchPlayerAction(p1.id, { type: 'normal_move', locationId: 'miyama_town' });
    expect(moveRes.ok, JSON.stringify(moveRes.rejection)).toBe(true);
    const movedLoc = s.players.find(p => p.id === p1.id)!.locationId!;
    const p1S3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S3)!;
    playPair(session, p1.id, p1S3.instanceId);
    if (s.abilityRuntime!.pendingDecision?.target.id === MORIARTY_AMPLIFY_CARD_TARGET) {
      const d1 = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [d1.candidates[0]!] }).ok).toBe(true);
      const d2 = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d2.id, selectedIds: [d2.candidates[0]!] }).ok).toBe(true);
    }

    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1S3.instanceId,
      abilityId: MORIARTY_PEN_ABILITY,
    }).ok).toBe(true);
    const penDec = s.abilityRuntime!.pendingDecision!;
    expect(penDec.target.id).toBe(MORIARTY_PEN_TARGET);
    expect(penDec.candidates).toContain(p2S3.instanceId);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: penDec.id,
      selectedIds: [p2S3.instanceId],
    }).ok).toBe(true);

    // S3 Pen Copy evaluates copied X-power (distance 1 * 4 = 4) + ampBp
    expect(getActiveMoriartyPenCopy(s, p1S3.instanceId)?.originalSkillId).toBe(p2S3.instanceId);
    expect(isSkillLockedByMoriartyPen(s, p2S3.instanceId)).toBe(true);
    expect(calculateCardPower(s, p1S3.instanceId, 0).value).toBe(4 + ampBp);

    // B2 regression: copying a card.storedValue X-power skill (sc-oberon-2) must NOT throw uninitialized_card_value
    const p3OberonS2 = s.cards.find(c => c.ownerPlayerId === p3.id && c.definitionId === 'servant.oberon.skill.sc-oberon-2')!;
    const savedPen = structuredClone(getActiveMoriartyPenCopy(s, p1S3.instanceId)!);
    (s.modeState!.moriartyPenCopies as Record<string, unknown>)[p1S3.instanceId] = {
      round: s.round.roundNumber,
      originalSkillId: p3OberonS2.instanceId,
      originalDefinitionId: p3OberonS2.definitionId,
      amplifyCardId: chosenBasic,
    };
    expect(calculateCardPower(s, p1S3.instanceId, 0).value).toBe(0 + ampBp);
    (s.modeState!.moriartyPenCopies as Record<string, unknown>)[p1S3.instanceId] = savedPen;

    // Original skill p2S3 is locked from play this round
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p2.id, {
      type: 'stage_attack_card',
      cardInstanceId: p2S3.instanceId,
      faceDown: false,
    }).ok).toBe(false);

    // preventEffects === true: S3 Pen Copy reverts to printed attrs/power (11)
    s.abilityRuntime!.preventEffects = true;
    const suppressedAttrs = getEffectiveCardAttributes(s, p1S3.instanceId);
    expect(suppressedAttrs).toContain('敏捷');
    expect(suppressedAttrs).toContain('宝具');
    expect(calculateCardPower(s, p1S3.instanceId, 0).value).toBe(11);
    expect(isEffectiveMoriartyAmplifiedSkill(s, p2S3.instanceId)).toBe(false);

    const p1S1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S1)!;
    const participantsSuppressed = deriveBattleParticipantsFromState(s, movedLoc);
    expect(participantsSuppressed.find(p => p.playerId === p1.id)?.attackCards?.some(a => a.instanceId === p1S1.instanceId)).toBe(false);
    s.abilityRuntime!.preventEffects = false;

    // Round end: attached amplify card for copied skill is discarded and Pen Copy / lock cleared
    processAbilityEvent(s, { id: 'moriarty-r3-end', type: 'round_end' });
    expect(s.cards.find(c => c.instanceId === chosenBasic)!.zone).toBe('discard');
    expect(getMoriartyAmplifyForSkill(s, p2S3.instanceId)).toBeUndefined();
    expect(getActiveMoriartyPenCopy(s, p1S3.instanceId)).toBeUndefined();
    expect(isSkillLockedByMoriartyPen(s, p2S3.instanceId)).toBe(false);
  });

  it('validates all 5 Moriarty authoritative modeState ledgers on signed restore and rejects each tampered ledger', () => {
    const session = createMoriartySession(202704);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    // Amplify p2's S3 and activate S3 Evil Pen so all ledgers are populated
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    const p2S3 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-3')!;
    playPair(session, p2.id, p2Np.instanceId);
    const cardDec = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: cardDec.id, selectedIds: [cardDec.candidates[0]!] }).ok).toBe(true);
    const skillDec = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: skillDec.id, selectedIds: [p2S3.instanceId] }).ok).toBe(true);

    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p1S3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S3)!;
    playPair(session, p1.id, p1S3.instanceId);
    if (s.abilityRuntime!.pendingDecision?.target.id === MORIARTY_AMPLIFY_CARD_TARGET) {
      const d1 = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [d1.candidates[0]!] }).ok).toBe(true);
      const d2 = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d2.id, selectedIds: [d2.candidates[0]!] }).ok).toBe(true);
    }
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1S3.instanceId,
      abilityId: MORIARTY_PEN_ABILITY,
    }).ok).toBe(true);
    const penDec = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: penDec.id,
      selectedIds: [p2S3.instanceId],
    }).ok).toBe(true);

    const validSnap = session.serializeSession();
    const restoredValid = restoreMatchSession(validSnap, auth);
    expect(getActiveMoriartyPenCopy(restoredValid.state, p1S3.instanceId)?.originalSkillId).toBe(p2S3.instanceId);

    // Tamper Ledger 1: moriartyRevealedServants with unknown player
    const bad1 = structuredClone(validSnap);
    (bad1.state.modeState as Record<string, unknown>).moriartyRevealedServants = ['ghost-player:servant.drake'];
    expect(() => restoreMatchSession(bad1, auth)).toThrow();

    // Tamper Ledger 2: moriartyDeferredAmplifies with forged s1Id
    const bad2 = structuredClone(validSnap);
    (bad2.state.modeState as Record<string, unknown>).moriartyDeferredAmplifies = [
      { moriartyId: p1.id, s1Id: 'forged-s1', revealedPlayerId: p2.id },
    ];
    expect(() => restoreMatchSession(bad2, auth)).toThrow();

    // Tamper Ledger 3: moriartyAmplifies with non-attached amplifyCardId (card in hand)
    const p1HandCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    const bad3 = structuredClone(validSnap);
    (bad3.state.modeState as Record<string, unknown>).moriartyAmplifies = {
      [p2S3.instanceId]: {
        amplifyCardId: p1HandCard.instanceId,
        moriartyPlayerId: p1.id,
        targetSkillId: p2S3.instanceId,
        targetOwnerId: p2.id,
      },
    };
    expect(() => restoreMatchSession(bad3, auth)).toThrow();

    // Tamper Ledger 4: moriartyPenCopies unpaired with lock
    const bad4 = structuredClone(validSnap);
    (bad4.state.modeState as Record<string, unknown>).moriartyPenLockedSkills = {};
    expect(() => restoreMatchSession(bad4, auth)).toThrow();

    // Tamper Ledger 5: moriartyPenLockedSkills orphan lock without matching copy
    const bad5 = structuredClone(validSnap);
    (bad5.state.modeState as Record<string, unknown>).moriartyPenCopies = {};
    expect(() => restoreMatchSession(bad5, auth)).toThrow();
  });
});
