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
      'servant.medea',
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
  it('S1 Amplify triggers once on first True Name release (never re-triggers on repeat reveal), attaches basic card, and grants additive attrs/power/cost capped at 12', () => {
    const session = createMoriartySession(202701);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    // p2 (Drake) performs genuine first True Name release via sc-drake-2
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    const handBefore = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length;
    playPair(session, p2.id, p2Np.instanceId);

    // Moriarty drew 1, recorded first-release history, and opened MORIARTY_AMPLIFY_CARD_TARGET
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
    // Attach onto Drake's S1 (sc-drake-1)
    const p2S2 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-1')!;
    expect(skillDec.candidates).toContain(p2S2.instanceId);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: skillDec.id,
      selectedIds: [p2S2.instanceId],
    }).ok).toBe(true);

    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    const ampCard = s.cards.find(c => c.instanceId === chosenBasic)!;
    expect(ampCard.zone).toBe('attached');
    expect(ampCard.visibility.scope).toBe('public');
    expect(getMoriartyAmplifyForSkill(s, p2S2.instanceId)?.amplifyCardId).toBe(chosenBasic);
    expect(isEffectiveMoriartyAmplifiedSkill(s, p2S2.instanceId)).toBe(true);

    // Amplified skill gains additive attributes & additive cost (capped at 12)
    const attrs = getEffectiveCardAttributes(s, p2S2.instanceId);
    for (const a of (basicDef.cardFace.attributes ?? [])) {
      expect(attrs).toContain(a);
    }
    const cost = cardManaCost(s, p2S2.instanceId);
    expect(cost).toBeLessThanOrEqual(12);

    // Repeat True Name release (if p2 hides & re-reveals) must NOT re-trigger Moriarty S1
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

  it('S2 Web End: Reckoning steals 1 VP from same-location opponent with active amplified skill, and Deception detaches amplify card into attack area', () => {
    const session = createMoriartySession(202702);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    // Trigger S1 Amplify onto p2's S1 (sc-drake-1) via p2's True Name Release sc-drake-2
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    playPair(session, p2.id, p2Np.instanceId);
    const cardDec = s.abilityRuntime!.pendingDecision!;
    const chosenBasic = cardDec.candidates[0]!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: cardDec.id, selectedIds: [chosenBasic] }).ok).toBe(true);
    const skillDec = s.abilityRuntime!.pendingDecision!;
    const p2S2 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-1')!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: skillDec.id, selectedIds: [p2S2.instanceId] }).ok).toBe(true);

    // Round 3 action phase: p1 plays S2 Web End, p2 plays amplified p2S2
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
    playPair(session, p2.id, p2S2.instanceId);
    expect(s.cards.find(c => c.instanceId === p2S2.instanceId)!.zone).toBe('attack_area');

    // p1 activates S2 Reckoning: steals 1 VP from p2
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

    // Combat phase: p1 activates S2 Deception to detach amplify card into p1's attack_area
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
    expect(getMoriartyAmplifyForSkill(s, p2S2.instanceId)).toBeUndefined();
  });

  it('S3 Evil Pen copies inactive amplified X-power skill (sc-drake-3) + amplify power, locks original skill, respects preventEffects suppression, validates all 5 restore ledgers, and discards amplify card at round_end', () => {
    const session = createMoriartySession(202703);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    // Trigger S1 Amplify onto p2's X-power skill sc-drake-3 (movement_distance_this_round * 4)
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

    // Move to Round 3: start at magic_workshop (unengaged) so p1 can normal_move 1 step to miyama_town
    advanceAbilityPhase(s, 'action', 3);
    s.round.startingSeat = 1;
    s.round.prioritySeat = 1;
    for (const p of s.players) {
      p.locationId = 'magic_workshop';
      p.mana = 12;
    }
    initializeActionTurns(s);

    // p1 moves 1 step from magic_workshop to miyama_town so movement_distance_this_round = 1
    const moveRes = session.dispatchPlayerAction(p1.id, { type: 'normal_move', locationId: 'miyama_town' });
    expect(moveRes.ok, JSON.stringify(moveRes.rejection)).toBe(true);
    const movedLoc = s.players.find(p => p.id === p1.id)!.locationId!;
    const p1S3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S3)!;
    playPair(session, p1.id, p1S3.instanceId);
    // Playing S3 also triggered p1's own first True Name release -> resolve p1's self-amplify decision first if open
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

    // Verify S3 Pen Copy evaluates copied X-power (distance 1 * 4 = 4) + ampBp
    expect(getActiveMoriartyPenCopy(s, p1S3.instanceId)?.originalSkillId).toBe(p2S3.instanceId);
    expect(isSkillLockedByMoriartyPen(s, p2S3.instanceId)).toBe(true);
    expect(calculateCardPower(s, p1S3.instanceId, 0).value).toBe(4 + ampBp);

    // Verify original skill p2S3 is locked from play this round
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p2.id, {
      type: 'stage_attack_card',
      cardInstanceId: p2S3.instanceId,
      faceDown: false,
    }).ok).toBe(false);

    // preventEffects === true negative check:
    // S3 Pen Copy must revert to its own printed attrs (敏捷/宝具) and printed base power (11),
    // and amplified non-attack skill must NOT be treated as an attack by combat-resolver!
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

    // 5-ledger authoritative restore verification: valid snapshot restores cleanly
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

    // Round end: attached amplify card for copied skill is discarded and Pen Copy / lock cleared
    processAbilityEvent(s, { id: 'moriarty-r3-end', type: 'round_end' });
    const discardedAmp = s.cards.find(c => c.instanceId === chosenBasic)!;
    expect(discardedAmp.zone).toBe('discard');
    expect(getMoriartyAmplifyForSkill(s, p2S3.instanceId)).toBeUndefined();
    expect(getActiveMoriartyPenCopy(s, p1S3.instanceId)).toBeUndefined();
    expect(isSkillLockedByMoriartyPen(s, p2S3.instanceId)).toBe(false);
  });
});
