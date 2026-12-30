import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EMIYA,
  EMIYA_CALADBOLG,
  EMIYA_CALADBOLG_TERRAIN_ABILITY,
  EMIYA_RHO_AIAS,
  EMIYA_RHO_AIAS_ABILITY,
  EMIYA_UBW,
  EMIYA_UBW_BUILD_ABILITY,
  EMIYA_UBW_BUILD_EFFECT,
  EMIYA_UBW_HAND_TARGET,
  hasActiveEmiyaUbw,
  isExactEmiyaRhoAiasRoute,
  isNativeEmiyaUbwSource,
} from '../../src/ability/emiya-ubw';
import {
  advanceAbilityPhase,
  calculateCardPower,
  initializeActionTurns,
  isDeferredAbilityRuntimeProvenanceValidForRestore,
  processAbilityEvent,
} from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'emiya-native-production-test',
  persistenceScope: 'emiya-native-production-test',
};

const EMIYA_ROSTER = [
  'servant.emiya',
  'servant.billy',
  'servant.medusa',
  'servant.tomoe',
  'servant.gilles',
  'servant.brynhildr',
  'servant.astolfo',
];

function createEmiyaSession(seed: number) {
  const session = createMatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: [...referenceSevenMasters],
    startingServantIds: [...EMIYA_ROSTER],
    humanPlayerIds: [...humans],
    persistenceSecret: AUTH.persistenceSecret,
    persistenceScope: AUTH.persistenceScope,
  });
  finishOpening(session);
  const s = session.state;
  const r = s.abilityRuntime!;
  r.responseWindows = [];
  r.hostRequests = [];
  delete r.pendingDecision;
  delete r.pendingBattleStart;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  delete s.currentSituationCardId;
  const mode = (s as unknown as { modeState?: Record<string, unknown> }).modeState;
  if (mode) {
    delete mode.roundOpening;
    delete mode.matchReveal;
    delete mode.preparationUpkeepRound;
    delete mode.actionTurns;
    mode.cardPlayForbids = [];
    mode.closedLocations = [];
  }
  return session;
}

function drainWindows(session: ReturnType<typeof createEmiyaSession>, stopAtTargetId?: string) {
  for (let i = 0; i < 20; i++) {
    const rt = session.state.abilityRuntime!;
    if (stopAtTargetId && rt.pendingDecision?.target.id === stopAtTargetId) return;
    if (!rt.pendingDecision && rt.responseWindows.length === 0) return;
    const res = rt.pendingDecision
      ? session.dispatchPlayerAction(rt.pendingDecision.controllerId, {
          type: 'choose_target',
          decisionId: rt.pendingDecision.id,
          selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
        })
      : session.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
          type: 'decline_this_window',
          windowId: rt.responseWindows[0]!.id,
        });
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  }
}

describe('Emiya (Archer) native production admission', () => {
  it('loads exact Emiya authoring archive with 12-card deck and canonical 8-mana skill gates', () => {
    const raw = JSON.parse(readFileSync('data/authoring/servants/servant.emiya.playtest.json', 'utf8'));
    expect(raw.id).toBe(EMIYA);
    expect(raw.class).toBe('Archer');
    expect(raw.deck).toHaveLength(12);
    const loaded = loadAuthoringJson(raw);
    expect(loaded.report).toEqual([]);
    expect(loaded.cards[EMIYA_UBW]?.cardFace).toMatchObject({ cost: 8, basePower: 0, attributes: ['特殊'] });
    expect(loaded.cards[EMIYA_CALADBOLG]?.cardFace).toMatchObject({ cost: 2, basePower: 4, attributes: ['迅捷', '宝具'] });
    expect(loaded.cards[EMIYA_RHO_AIAS]?.cardFace).toMatchObject({ cost: 2, basePower: 4, attributes: ['特殊'] });
    expect(loaded.cards[EMIYA_UBW]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    expect(loaded.cards[EMIYA_CALADBOLG]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    expect(loaded.cards[EMIYA_RHO_AIAS]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    expect(isExactEmiyaRhoAiasRoute(EMIYA_RHO_AIAS, EMIYA_RHO_AIAS_ABILITY)).toBe(true);
    expect(isExactEmiyaRhoAiasRoute('servant.billy.skill.sc-billy-1', EMIYA_RHO_AIAS_ABILITY)).toBe(false);
  });

  it('S1 UBW: builds up to 12-card hand from basics across zones, preserves unselected board basics, enables 0-4 play & blocks draw, and auto-closes at 0 hand', () => {
    const session = createEmiyaSession(20261271);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) {
      p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    }
    p1.mana = 12;

    const ubw = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === EMIYA_UBW)!;
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === EMIYA_CALADBOLG)!;
    const handCards = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand');
    const deckCards = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'deck');
    expect(handCards.length).toBeGreaterThanOrEqual(2);
    expect(deckCards.length).toBeGreaterThanOrEqual(4);

    // Put 1 basic in discard so discard is also represented in the pool
    const discardBasic = deckCards[0]!;
    discardBasic.zone = 'discard';
    discardBasic.visibility = { scope: 'public' };
    const partnerHand = handCards[0]!;

    // Play UBW + 1 dark hand basic in regular action turn
    advanceAbilityPhase(s, 'action', s.round.roundNumber);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: ubw.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: partnerHand.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }

    drainWindows(session, EMIYA_UBW_HAND_TARGET);
    const pending = session.state.abilityRuntime!.pendingDecision!;
    expect(pending).toBeDefined();
    expect(pending.context.abilityId).toBe(EMIYA_UBW_BUILD_ABILITY);
    expect(pending.target.id).toBe(EMIYA_UBW_HAND_TARGET);
    expect(pending.min).toBe(0);
    expect(pending.max).toBe(12);
    // Pool includes partnerHand (in attack_area), discardBasic (in discard), deck & hand basics; excludes UBW & S2
    expect(pending.candidates).toContain(partnerHand.instanceId);
    expect(pending.candidates).toContain(discardBasic.instanceId);
    expect(pending.candidates).not.toContain(ubw.instanceId);
    expect(pending.candidates).not.toContain(s2.instanceId);

    // True Name Release happened across all 3 views
    for (const viewer of [p1.id, p2.id, 'spectator:emiya']) {
      expect(session.getClientProjection(viewer).view.players.find(pl => pl.id === p1.id)?.servantPackage?.id).toBe(EMIYA);
    }

    // Mid-decision signed serialize/restore preserves pending UBW hand build
    const restored = restoreMatchSession(session.serializeSession(), AUTH);
    const restoredPending = restored.state.abilityRuntime!.pendingDecision!;
    expect(restoredPending.target.id).toBe(EMIYA_UBW_HAND_TARGET);

    // Pick 4 basics (including discardBasic, excluding partnerHand so partnerHand remains in attack_area)
    const pickIds = [
      discardBasic.instanceId,
      ...restoredPending.candidates.filter(id => id !== partnerHand.instanceId && id !== discardBasic.instanceId).slice(0, 3),
    ];
    const pickRes = restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: restoredPending.id,
      selectedIds: pickIds,
    });
    expect(pickRes.ok, JSON.stringify(pickRes.rejection)).toBe(true);
    expect(hasActiveEmiyaUbw(restored.state, p1.id)).toBe(true);
    // Bind the actual completed construction to its physical formal play.
    const sourceSequence=restored.state.abilityRuntime!.cardState[ubw.instanceId]!.playedAtSequence!;
    const marker=`emiya-ubw-built:${ubw.instanceId}:${sourceSequence}`;
    expect(restored.state.abilityRuntime!.abilityUsage[marker]).toBe(1);
    const built=restoreMatchSession(restored.serializeSession(),AUTH);
    expect(hasActiveEmiyaUbw(built.state,p1.id)).toBe(true);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(built.state)).toBe(true);
    const missingMarker=structuredClone(built.state);
    delete missingMarker.abilityRuntime!.abilityUsage[marker];
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(missingMarker)).toBe(false);
    const missingReceipt=structuredClone(built.state);
    missingReceipt.abilityRuntime!.events=missingReceipt.abilityRuntime!.events.filter(e=>e.type!=='emiya_ubw_hand_built');
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(missingReceipt)).toBe(false);
    const wrongMarker=structuredClone(built.state);
    wrongMarker.abilityRuntime!.abilityUsage[`emiya-ubw-built:${ubw.instanceId}:${sourceSequence+1000}`]=1;
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(wrongMarker)).toBe(false);
    const bothMissing=structuredClone(missingReceipt);
    delete bothMissing.abilityRuntime!.abilityUsage[marker];
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(bothMissing)).toBe(false);
    const wrongReceipt=structuredClone(built.state);
    wrongReceipt.abilityRuntime!.events.find(e=>e.type==='emiya_ubw_hand_built')!.details!.playSequence=String(sourceSequence+1);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(wrongReceipt)).toBe(false);
    const wrongResolution=structuredClone(built.state);
    const effect=wrongResolution.abilityRuntime!.events.find(e=>e.type==='effect_resolved'&&e.abilityId===EMIYA_UBW_BUILD_ABILITY)!;
    effect.roundNumber=effect.roundNumber!+1;
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(wrongResolution)).toBe(false);
    (built as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
    advanceAbilityPhase(built.state,'action',built.state.round.roundNumber+1);
    const nextRound=restoreMatchSession(built.serializeSession(),AUTH);
    expect(hasActiveEmiyaUbw(nextRound.state,p1.id)).toBe(true);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(nextRound.state)).toBe(true);
    for (const id of pickIds) {
      expect(restored.state.cards.find(c => c.instanceId === id)!.zone).toBe('hand');
    }
    // Unselected attack_area card stays in attack_area until round-end cleanup
    expect(restored.state.cards.find(c => c.instanceId === partnerHand.instanceId)!.zone).toBe('attack_area');

    // Residual: cannot draw cards (both preparation refill AND effect draw_cards blocked)
    const handCountBeforeDraw = restored.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length;
    (restored as unknown as { drawToHandLimit(st: typeof restored.state, id: string, limit: number): boolean })
      .drawToHandLimit(restored.state, p1.id, 10);
    expect(restored.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(handCountBeforeDraw);
    // Effect draw_cards (drawCardsWithAutomaticRecycle) is also blocked while UBW is active
    const p1Skill = restored.state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'skill')!;
    const p1SkillDef = restored.state.abilityRuntime!.pack.cards[p1Skill.definitionId]!;
    p1SkillDef.abilities.push({
      id: 'test.emiya.effect-draw',
      kind: 'phase_action',
      printedClause: 'test effect draw',
      execution: { mode: 'automatic', allowedOperations: [] },
      activation: { phase: 'action', opens: 'controller_action_window' },
      cost: [],
      targets: [],
      conditions: [],
      effects: [{ type: 'draw_cards', count: 2 }],
      ruleModifiers: [],
      creates: [],
      lifecycle: {},
      responseWindow: {},
      limit: {},
      visibility: {},
    } as never);
    restored.state.round.activePhase = 'action';
    restored.state.round.prioritySeat = p1.seat;
    const effectDrawRes = restored.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1Skill.instanceId,
      abilityId: 'test.emiya.effect-draw',
    });
    expect(effectDrawRes.ok, JSON.stringify(effectDrawRes.rejection)).toBe(true);
    expect(restored.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(handCountBeforeDraw);

    // Real round-end cleanup: UBW stays active in attack_area; unselected partnerHand returns to discard!
    (restored as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    expect(restored.state.cards.find(c => c.instanceId === ubw.instanceId)!.zone).toBe('attack_area');
    expect(hasActiveEmiyaUbw(restored.state, p1.id)).toBe(true);
    expect(restored.state.cards.find(c => c.instanceId === partnerHand.instanceId)!.zone).toBe('discard');

    // Round 2: 0-card regular play (complete_empty_regular_play) is legal!
    restored.state.round.roundNumber = 2;
    advanceAbilityPhase(restored.state, 'action', 2);
    initializeActionTurns(restored.state);
    restored.state.round.prioritySeat = p1.seat;
    expect(restored.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const legalAfterMove = restored.getPlayerView(p1.id).legalActions;
    expect(legalAfterMove.some(a => a.type === 'complete_empty_regular_play')).toBe(true);
    expect(restored.dispatchPlayerAction(p1.id, { type: 'complete_empty_regular_play' }).ok).toBe(true);
    expect(hasActiveEmiyaUbw(restored.state, p1.id)).toBe(true);

    // Round 3: 1-card regular play is legal under UBW (normally 2 required)
    restored.state.players[0]!.mana = 12;
    restored.state.round.roundNumber = 3;
    advanceAbilityPhase(restored.state, 'action', 3);
    initializeActionTurns(restored.state);
    restored.state.round.prioritySeat = p1.seat;
    expect(restored.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const oneCard = restored.state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    expect(restored.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: oneCard.instanceId, faceDown: false }).ok).toBe(true);
    expect(restored.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(hasActiveEmiyaUbw(restored.state, p1.id)).toBe(true);
    (restored as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();

    // Round 4: staging & confirming 4 cards in a single regular play is legal, and emptying hand immediately closes UBW!
    // Put exactly 4 basic cards in p1's hand so playing all 4 empties hand to 0
    for (const c of restored.state.cards) {
      if (c.ownerPlayerId === p1.id && c.zone === 'hand') c.zone = 'discard';
    }
    const fourBasics = restored.state.cards
      .filter(c => c.ownerPlayerId === p1.id && restored.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')
      .slice(0, 4);
    for (const c of fourBasics) c.zone = 'hand';
    restored.state.players[0]!.mana = 12;
    restored.state.round.roundNumber = 4;
    advanceAbilityPhase(restored.state, 'action', 4);
    initializeActionTurns(restored.state);
    restored.state.round.prioritySeat = p1.seat;
    expect(restored.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    for (let i = 0; i < fourBasics.length; i++) {
      const stRes = restored.dispatchPlayerAction(p1.id, {
        type: 'stage_attack_card',
        cardInstanceId: fourBasics[i]!.instanceId,
        faceDown: i > 0,
      });
      expect(stRes.ok, JSON.stringify(stRes.rejection)).toBe(true);
    }
    const confirmFour = restored.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' });
    expect(confirmFour.ok, JSON.stringify(confirmFour.rejection)).toBe(true);
    // Hand count is now 0 -> UBW immediately closed back to skill zone!
    expect(restored.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(0);
    expect(hasActiveEmiyaUbw(restored.state, p1.id)).toBe(false);
    expect(restored.state.cards.find(c => c.instanceId === ubw.instanceId)!.zone).toBe('skill');
  });

  it('S1 UBW edge cases: choosing 0 cards on empty hand closes immediately, and opponent random discard emptying hand closes UBW (B2)', () => {
    // Case A: Choosing 0 cards when hand is empty immediately closes UBW
    const sZero = createEmiyaSession(20261275);
    const sz = sZero.state;
    const zp1 = sz.players[0]!;
    zp1.locationId = 'miyama_town';
    zp1.mana = 12;
    const zUbw = sz.cards.find(c => c.ownerPlayerId === zp1.id && c.definitionId === EMIYA_UBW)!;
    // Leave exactly 1 hand card so playing UBW + that hand card empties hand before ubw_hand_cards choice
    const zHand = sz.cards.filter(c => c.ownerPlayerId === zp1.id && c.zone === 'hand');
    for (const extra of zHand.slice(1)) extra.zone = 'discard';
    const lastHand = zHand[0]!;
    advanceAbilityPhase(sz, 'action', 1);
    initializeActionTurns(sz);
    sz.round.prioritySeat = zp1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: zUbw.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: lastHand.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(sZero.dispatchPlayerAction(zp1.id, cmd).ok).toBe(true);
    }
    drainWindows(sZero, EMIYA_UBW_HAND_TARGET);
    const zPending = sZero.state.abilityRuntime!.pendingDecision!;
    expect(zPending.target.id).toBe(EMIYA_UBW_HAND_TARGET);
    // UBW stays open while ubw_hand_cards is pending even though hand is currently 0
    expect(hasActiveEmiyaUbw(sZero.state, zp1.id)).toBe(true);
    // Choosing 0 cards leaves hand at 0 -> immediately closes UBW
    const chooseZero = sZero.dispatchPlayerAction(zp1.id, {
      type: 'choose_target',
      decisionId: zPending.id,
      selectedIds: [],
    });
    expect(chooseZero.ok, JSON.stringify(chooseZero.rejection)).toBe(true);
    expect(hasActiveEmiyaUbw(sZero.state, zp1.id)).toBe(false);
    expect(sZero.state.cards.find(c => c.instanceId === zUbw.instanceId)!.zone).toBe('skill');

    // Case B (B2): Opponent opponents_random_discard emptying Emiya's last hand card closes UBW immediately
    const sDisc = createEmiyaSession(20261276);
    const sd = sDisc.state;
    const dp1 = sd.players[0]!;
    const dp2 = sd.players[1]!;
    for (const p of sd.players) {
      p.locationId = p.id === dp1.id || p.id === dp2.id ? 'miyama_town' : 'recon';
    }
    dp1.mana = 12;
    const dUbw = sd.cards.find(c => c.ownerPlayerId === dp1.id && c.definitionId === EMIYA_UBW)!;
    const dHand = sd.cards.filter(c => c.ownerPlayerId === dp1.id && c.zone === 'hand');
    for (const extra of dHand.slice(1)) extra.zone = 'discard';
    advanceAbilityPhase(sd, 'action', 1);
    initializeActionTurns(sd);
    sd.round.prioritySeat = dp1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: dUbw.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: dHand[0]!.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(sDisc.dispatchPlayerAction(dp1.id, cmd).ok).toBe(true);
    }
    drainWindows(sDisc, EMIYA_UBW_HAND_TARGET);
    const dPending = sDisc.state.abilityRuntime!.pendingDecision!;
    // Pick exactly 1 card into hand
    expect(sDisc.dispatchPlayerAction(dp1.id, {
      type: 'choose_target',
      decisionId: dPending.id,
      selectedIds: [dPending.candidates[0]!],
    }).ok).toBe(true);
    expect(hasActiveEmiyaUbw(sDisc.state, dp1.id)).toBe(true);
    expect(sDisc.state.cards.filter(c => c.ownerPlayerId === dp1.id && c.zone === 'hand')).toHaveLength(1);

    // Opponent executes an opponents_random_discard ability -> bypasses moveCard but still closes UBW!
    const oppSkill = sDisc.state.cards.find(c => c.ownerPlayerId === dp2.id && c.zone === 'skill')!;
    const oppDef = sDisc.state.abilityRuntime!.pack.cards[oppSkill.definitionId]!;
    oppDef.abilities.push({
      id: 'test.opp.random-discard',
      kind: 'phase_action',
      printedClause: 'test random discard',
      execution: { mode: 'automatic', allowedOperations: [] },
      activation: { phase: 'action', opens: 'controller_action_window' },
      cost: [],
      targets: [],
      conditions: [],
      effects: [{ type: 'opponents_random_discard', count: 1 }],
      ruleModifiers: [],
      creates: [],
      lifecycle: {},
      responseWindow: {},
      limit: {},
      visibility: {},
    } as never);
    sDisc.state.round.activePhase = 'action';
    sDisc.state.round.prioritySeat = dp2.seat;
    const discRes = sDisc.dispatchPlayerAction(dp2.id, {
      type: 'activate_ability',
      cardInstanceId: oppSkill.instanceId,
      abilityId: 'test.opp.random-discard',
    });
    expect(discRes.ok, JSON.stringify(discRes.rejection)).toBe(true);
    expect(sDisc.state.cards.filter(c => c.ownerPlayerId === dp1.id && c.zone === 'hand')).toHaveLength(0);
    expect(hasActiveEmiyaUbw(sDisc.state, dp1.id)).toBe(false);
    expect(sDisc.state.cards.find(c => c.instanceId === dUbw.instanceId)!.zone).toBe('skill');
  });

  it('S2 Caladbolg II: reveals true name, triples terrain in action phase, awards +4 VP on win, and enforces once-per-game play limit', () => {
    const session = createEmiyaSession(20261272);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) {
      p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    }
    p1.mana = 10;
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === EMIYA_CALADBOLG)!;
    const handCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;

    advanceAbilityPhase(s, 'action', s.round.roundNumber);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCard.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    drainWindows(session);
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);
    // B1: Playing once-per-game S2 arms removeAtRoundEnd (Rule 11.6)
    expect(session.state.abilityRuntime!.cardState[s2.instanceId]?.removeAtRoundEnd).toBe(true);

    // Action phase: 3x terrain multiplier
    session.state.round.prioritySeat = p1.seat;
    const terrainRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: EMIYA_CALADBOLG_TERRAIN_ABILITY,
    });
    expect(terrainRes.ok, JSON.stringify(terrainRes.rejection)).toBe(true);
    const multipliers = ((session.state as unknown as { modeState?: { terrainMultipliers?: Array<{ playerId?: string; multiplier?: number }> } }).modeState?.terrainMultipliers ?? []);
    expect(multipliers.some(m => m.playerId === p1.id && m.multiplier === 3)).toBe(true);

    // Battle phase: MUST declare sc-emiya-2.caladbolg-win-vp in combat phase, then p1 wins (4 vs 0) -> +4 Caladbolg VP (+ battle VP)
    const vpBefore = session.state.players[0]!.vp;
    advanceAbilityPhase(session.state, 'battle', session.state.round.roundNumber);
    session.state.round.prioritySeat = p1.seat;
    const declareRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: 'sc-emiya-2.caladbolg-win-vp',
    });
    expect(declareRes.ok, JSON.stringify(declareRes.rejection)).toBe(true);
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    drainWindows(session);
    expect(session.state.players[0]!.vp).toBeGreaterThanOrEqual(vpBefore + 4);
    expect(session.state.abilityRuntime!.events.some(
      e => e.sourceCardId === s2.instanceId && e.abilityId === 'sc-emiya-2.caladbolg-win-vp.settle',
    )).toBe(true);

    // B1: Real round-end cleanup moves once-per-game S2 to removed_from_game (Rule 11.6)
    if (session.state.cards.find(c => c.instanceId === s2.instanceId)!.zone !== 'removed_from_game') {
      (session as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    }
    expect(session.state.cards.find(c => c.instanceId === s2.instanceId)!.zone).toBe('removed_from_game');

    // Once-per-game play limit: S2 cannot be staged again in a subsequent round
    session.state.round.roundNumber = 2;
    session.state.players[0]!.mana = 10;
    advanceAbilityPhase(session.state, 'action', 2);
    initializeActionTurns(session.state);
    session.state.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const replayS2 = session.dispatchPlayerAction(p1.id, {
      type: 'stage_attack_card',
      cardInstanceId: s2.instanceId,
      faceDown: false,
    });
    expect(replayS2.ok).toBe(false);
    expect(replayS2.rejection?.code).toBe('illegal_action');
  });

  it('S3 Rho Aias: does NOT reveal true name, zeros same-battlefield opponent Agility attacks (including color-token dyed), and leaves non-Agility attacks intact', () => {
    const session = createEmiyaSession(20261273);
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) {
      p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    }

    // Play S3 via real stage_attack_card + confirm_staged_attack (verifies S3 play does NOT reveal true name)
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === EMIYA_RHO_AIAS)!;
    const p1Hand = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    p1.mana = 10;
    advanceAbilityPhase(s, 'action', s.round.roundNumber);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s3.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p1Hand.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    drainWindows(session);

    // Opponent plays 1 Agility attack and 1 Strength attack
    const curState = session.state;
    const curRt = curState.abilityRuntime!;
    const oppAgility = curState.cards.find(c =>
      c.ownerPlayerId === p2.id &&
      (curRt.pack.cards[c.definitionId]?.cardFace.attributes ?? []).some(a => a === '迅捷' || a === '敏捷'),
    )!;
    const oppStrength = curState.cards.find(c =>
      c.ownerPlayerId === p2.id &&
      (curRt.pack.cards[c.definitionId]?.cardFace.attributes ?? []).includes('力量'),
    )!;
    expect(oppAgility).toBeDefined();
    expect(oppStrength).toBeDefined();
    for (const c of [oppAgility, oppStrength]) {
      c.zone = 'attack_area';
      c.visibility = { scope: 'public' };
      curRt.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: curState.round.roundNumber };
    }

    const strengthBefore = calculateCardPower(curState, oppStrength.instanceId).value;
    expect(strengthBefore).toBeGreaterThan(0);

    advanceAbilityPhase(curState, 'battle', curState.round.roundNumber);
    curState.round.prioritySeat = p1.seat;
    const rhoRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: EMIYA_RHO_AIAS_ABILITY,
    });
    expect(rhoRes.ok, JSON.stringify(rhoRes.rejection)).toBe(true);

    // 3-view redaction: S3 has NO True Name Release
    for (const viewer of [p2.id, 'spectator:emiya']) {
      expect(session.getClientProjection(viewer).view.players.find(pl => pl.id === p1.id)?.servantPackage).toBeUndefined();
    }

    // Agility attack is zeroed; Strength attack is untouched
    expect(calculateCardPower(session.state, oppAgility.instanceId).value).toBe(0);
    expect(calculateCardPower(session.state, oppStrength.instanceId).value).toBe(strengthBefore);

    // Hokusai color token: dyeing oppStrength to 迅捷 causes Rho Aias to zero it too!
    session.state.abilityRuntime!.cardState[oppStrength.instanceId]!.colorTokenAttribute = '迅捷';
    session.state.abilityRuntime!.cardState[oppStrength.instanceId]!.colorTokenExpiresAtRound = session.state.round.roundNumber;
    expect(calculateCardPower(session.state, oppStrength.instanceId).value).toBe(0);
  });

  it('S1 UBW native source gate rejects non-native card injection with invalid_source', () => {
    const session = createEmiyaSession(20261274);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    const ubw = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === EMIYA_UBW)!;
    const foreignSkill = s.cards.find(c => c.ownerPlayerId === p2.id && c.zone === 'skill')!;

    expect(isNativeEmiyaUbwSource(s, ubw.instanceId, p1.id, EMIYA_UBW_BUILD_ABILITY)).toBe(false); // still in skill zone
    expect(isNativeEmiyaUbwSource(s, foreignSkill.instanceId, p2.id, EMIYA_UBW_BUILD_ABILITY)).toBe(false);

    // Inject EMIYA_UBW_BUILD_EFFECT as a phase_action onto a non-Emiya card -> rejected with invalid_source
    const foreignDef = s.abilityRuntime!.pack.cards[foreignSkill.definitionId]!;
    const ubwTemplate = structuredClone(
      s.abilityRuntime!.pack.cards[EMIYA_UBW]!.abilities.find(ab => ab.id === EMIYA_UBW_BUILD_ABILITY)!,
    );
    expect(ubwTemplate.effects.some(e => e.type === EMIYA_UBW_BUILD_EFFECT)).toBe(true);
    foreignDef.abilities.push({
      ...ubwTemplate,
      id: 'forged.emiya.ubw',
      kind: 'phase_action',
      activation: { phase: 'action', opens: 'controller_action_window' },
    });
    advanceAbilityPhase(s, 'action', s.round.roundNumber);
    s.round.prioritySeat = p2.seat;
    const forgedRes = session.dispatchPlayerAction(p2.id, {
      type: 'activate_ability',
      cardInstanceId: foreignSkill.instanceId,
      abilityId: 'forged.emiya.ubw',
    });
    expect(forgedRes.ok).toBe(false);
    expect(forgedRes.rejection?.code).toBe('invalid_source');

    // Suppress unused import lint if processAbilityEvent is reserved
    expect(typeof processAbilityEvent).toBe('function');
  });

  it('S1 UBW multi-source copies and extra generated basic cards: enforces 12-card cap, preserves unselected copies, and auto-closes at 0 hand', () => {
    const session = createEmiyaSession(20261275);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    const ubw = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === EMIYA_UBW)!;

    // Add 3 extra generated basic_attack copies across deck, discard, and attack_area (> 12 total eligible basics)
    const genDeck = `${p1.id}-gen-copy-deck`;
    const genDiscard = `${p1.id}-gen-copy-discard`;
    const genBoard = `${p1.id}-gen-copy-board`;
    s.cards.push(
      { instanceId: genDeck, definitionId: 'card.cardb1', ownerPlayerId: p1.id, controllerPlayerId: p1.id, zone: 'deck', visibility: { scope: 'owner_only', playerIds: [p1.id] }, generatedBy: 'test_multi_source_copy' },
      { instanceId: genDiscard, definitionId: 'card.cardq1', ownerPlayerId: p1.id, controllerPlayerId: p1.id, zone: 'discard', visibility: { scope: 'public' }, generatedBy: 'test_multi_source_copy' },
      { instanceId: genBoard, definitionId: 'card.carda1', ownerPlayerId: p1.id, controllerPlayerId: p1.id, zone: 'attack_area', visibility: { scope: 'public' }, generatedBy: 'test_multi_source_copy' },
    );
    s.abilityRuntime!.cardState[genBoard] = { active: true, faceDown: false };

    p1.mana = 12;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    const darkCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: ubw.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: darkCard.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }

    const dec = session.state.abilityRuntime!.pendingDecision!;
    expect(dec.max).toBe(12);
    expect(dec.candidates.length).toBeGreaterThanOrEqual(14);
    expect(dec.candidates).toContain(genDeck);
    expect(dec.candidates).toContain(genDiscard);
    expect(dec.candidates).toContain(genBoard);

    // Negative: selecting 13 cards (> 12 cap) must be rejected
    const overCap = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec.id,
      selectedIds: dec.candidates.slice(0, 13),
    });
    expect(overCap.ok).toBe(false);

    // Negative (Role R B1): selecting 12 non-hand cards while >= 1 card remains unselected in hand would yield > 12 hand -> rejected mutation-free!
    const currentHandIds = new Set(session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').map(c => c.instanceId));
    expect(currentHandIds.size).toBeGreaterThanOrEqual(1);
    const nonHandCandidates = dec.candidates.filter(id => !currentHandIds.has(id));
    expect(nonHandCandidates.length).toBeGreaterThanOrEqual(12);
    const resultingHandOverflow = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec.id,
      selectedIds: nonHandCandidates.slice(0, 12),
    });
    expect(resultingHandOverflow.ok).toBe(false);
    expect(session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(currentHandIds.size);

    // Select 12 cards including all currently-in-hand cards + genDeck + genDiscard (resulting hand === 12, leaving genBoard unselected)
    const inHandList = [...currentHandIds];
    const extraNeeded = 12 - inHandList.length - 2;
    const fillerNonHand = nonHandCandidates.filter(id => id !== genDeck && id !== genDiscard && id !== genBoard).slice(0, extraNeeded);
    const chosen12 = [...inHandList, genDeck, genDiscard, ...fillerNonHand];
    expect(chosen12).toHaveLength(12);
    const buildRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec.id,
      selectedIds: chosen12,
    });
    expect(buildRes.ok, JSON.stringify(buildRes.rejection)).toBe(true);
    expect(session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(12);
    // Unselected generated board copy stays in attack_area
    expect(session.state.cards.find(c => c.instanceId === genBoard)?.zone).toBe('attack_area');
    expect(hasActiveEmiyaUbw(session.state, p1.id)).toBe(true);

    // Empty 11 of the 12 hand cards (still active), then play the last card in Round 2 -> auto-closes UBW!
    const handCards = session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand');
    for (const c of handCards.slice(0, 11)) c.zone = 'discard';
    expect(hasActiveEmiyaUbw(session.state, p1.id)).toBe(true);
    const lastCard = handCards[11]!;
    session.state.round.roundNumber = 2;
    session.state.players[0]!.mana = 10;
    advanceAbilityPhase(session.state, 'action', 2);
    initializeActionTurns(session.state);
    session.state.round.prioritySeat = p1.seat;
    expect(hasActiveEmiyaUbw(session.state, p1.id)).toBe(true);
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: lastCard.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(0);
    expect(hasActiveEmiyaUbw(session.state, p1.id)).toBe(false);
  });

  it('UBW respects preventEffects, card text suppression, dataflow discard auto-close, and excludes temporaryAttack candidates (B1/B2/F1)', () => {
    const session = createEmiyaSession(20261280);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) {
      p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    }
    p1.mana = 12;
    const ubw = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === EMIYA_UBW)!;
    const handCards = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand');
    // Put a temporaryAttack basic card in attack_area to verify F1 exclusion
    const tempCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'deck' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    tempCard.zone = 'attack_area';
    tempCard.controllerPlayerId = p1.id;
    s.abilityRuntime!.cardState[tempCard.instanceId] = {
      faceDown: false,
      temporaryAttack: { attributes: ['力量'], basePower: 2, basic: true, sourceCardId: ubw.instanceId, abilityId: 'test.temp' } as never,
    };

    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: ubw.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCards[0]!.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    drainWindows(session, EMIYA_UBW_HAND_TARGET);
    const dec = session.state.abilityRuntime!.pendingDecision!;
    // F1: temporaryAttack in attack_area must NOT appear in UBW build candidates
    expect(dec.candidates).not.toContain(tempCard.instanceId);

    // Pick exactly 1 card into hand
    const oneHandId = handCards[1]!.instanceId;
    for (const extra of session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand' && c.instanceId !== oneHandId)) {
      extra.zone = 'discard';
    }
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec.id,
      selectedIds: [oneHandId],
    }).ok).toBe(true);
    expect(hasActiveEmiyaUbw(session.state, p1.id)).toBe(true);

    // B1: preventEffects === true disables UBW residual (allows draw, disables active source)
    session.state.abilityRuntime!.preventEffects = true;
    expect(hasActiveEmiyaUbw(session.state, p1.id)).toBe(false);
    // B1: card text suppression predicate disables UBW residual
    session.state.abilityRuntime!.preventEffects = false;
    expect(hasActiveEmiyaUbw(session.state, p1.id, (_st, id) => id === ubw.instanceId)).toBe(false);
    expect(hasActiveEmiyaUbw(session.state, p1.id)).toBe(true);

    // B2: Dataflow move_cards emptying Emiya's last hand card via executeResolutionEffects auto-closes UBW
    const dataflowSkill = session.state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'skill')!;
    const dataflowDef = session.state.abilityRuntime!.pack.cards[dataflowSkill.definitionId]!;
    dataflowDef.abilities.push({
      id: 'test.emiya.dataflow-discard',
      kind: 'phase_action',
      printedClause: 'test dataflow discard',
      execution: { mode: 'automatic', allowedOperations: [] },
      activation: { phase: 'action', opens: 'controller_action_window' },
      cost: [],
      targets: [{
        id: 'discard_last',
        type: 'card_instance',
        scope: { zone: 'hand', owner: 'controller', controller: 'self' },
        count: { min: 1, max: 1 },
        constraints: [],
      }],
      conditions: [],
      effects: [{ type: 'move_card', target: 'discard_last', to: { zone: 'discard' } }],
      ruleModifiers: [],
      creates: [],
      lifecycle: {},
      responseWindow: {},
      limit: {},
      visibility: {},
    } as never);
    session.state.round.activePhase = 'action';
    session.state.round.prioritySeat = p1.seat;
    const actRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: dataflowSkill.instanceId,
      abilityId: 'test.emiya.dataflow-discard',
    });
    expect(actRes.ok, JSON.stringify(actRes.rejection)).toBe(true);
    const pickDec = session.state.abilityRuntime!.pendingDecision;
    if (pickDec) {
      const chooseRes = session.dispatchPlayerAction(p1.id, {
        type: 'choose_target',
        decisionId: pickDec.id,
        selectedIds: [oneHandId],
      });
      expect(chooseRes.ok, JSON.stringify(chooseRes.rejection)).toBe(true);
    }
    expect(session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(0);
    expect(hasActiveEmiyaUbw(session.state, p1.id)).toBe(false);
    expect(session.state.cards.find(c => c.instanceId === ubw.instanceId)!.zone).toBe('skill');
  });

  it('S2 Caladbolg II requires explicit combat-phase declaration and a live active source at battle settlement (d2971158b gate)', () => {
    // Case A: Winning battle WITHOUT declaring sc-emiya-2.caladbolg-win-vp awards NO +4 Caladbolg VP
    const sessionA = createEmiyaSession(20261276);
    const sA = sessionA.state;
    const p1A = sA.players[0]!;
    const p2A = sA.players[1]!;
    for (const p of sA.players) p.locationId = p.id === p1A.id || p.id === p2A.id ? 'miyama_town' : 'recon';
    p1A.mana = 10;
    const s2A = sA.cards.find(c => c.ownerPlayerId === p1A.id && c.definitionId === EMIYA_CALADBOLG)!;
    const handA = sA.cards.find(c => c.ownerPlayerId === p1A.id && c.zone === 'hand')!;
    advanceAbilityPhase(sA, 'action', sA.round.roundNumber);
    initializeActionTurns(sA);
    sA.round.prioritySeat = p1A.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2A.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handA.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(sessionA.dispatchPlayerAction(p1A.id, cmd).ok).toBe(true);
    }
    advanceAbilityPhase(sessionA.state, 'battle', sessionA.state.round.roundNumber);
    (sessionA as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    drainWindows(sessionA);
    expect(sessionA.state.abilityRuntime!.usedAbilities[`${s2A.instanceId}:sc-emiya-2.caladbolg-win-vp.settle`]).toBeUndefined();

    // Case B: Declaring in combat phase, then closing S2 before battle settlement awards NO +4 Caladbolg VP
    const sessionB = createEmiyaSession(20261277);
    const sB = sessionB.state;
    const p1B = sB.players[0]!;
    const p2B = sB.players[1]!;
    for (const p of sB.players) p.locationId = p.id === p1B.id || p.id === p2B.id ? 'miyama_town' : 'recon';
    p1B.mana = 10;
    const s2B = sB.cards.find(c => c.ownerPlayerId === p1B.id && c.definitionId === EMIYA_CALADBOLG)!;
    const handB = sB.cards.find(c => c.ownerPlayerId === p1B.id && c.zone === 'hand')!;
    advanceAbilityPhase(sB, 'action', sB.round.roundNumber);
    initializeActionTurns(sB);
    sB.round.prioritySeat = p1B.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2B.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handB.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(sessionB.dispatchPlayerAction(p1B.id, cmd).ok).toBe(true);
    }
    advanceAbilityPhase(sessionB.state, 'battle', sessionB.state.round.roundNumber);
    sessionB.state.round.prioritySeat = p1B.seat;
    expect(sessionB.dispatchPlayerAction(p1B.id, {
      type: 'activate_ability',
      cardInstanceId: s2B.instanceId,
      abilityId: 'sc-emiya-2.caladbolg-win-vp',
    }).ok).toBe(true);
    // Close S2 before battle resolves (e.g. opponent closes it during combat phase)
    sessionB.state.abilityRuntime!.cardState[s2B.instanceId]!.active = false;
    s2B.zone = 'skill';
    (sessionB as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    drainWindows(sessionB);
    expect(sessionB.state.abilityRuntime!.usedAbilities[`${s2B.instanceId}:sc-emiya-2.caladbolg-win-vp.settle`]).toBeUndefined();
  });
});
