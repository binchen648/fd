import { describe, expect, it, vi } from 'vitest';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { CHLOE_S1, CHLOE_UBW_ABILITY, CHLOE_UBW_CLOSE_TARGET, CHLOE_UBW_PLAY_TARGET } from '../../src/ability/chloe-abilities';
import { advanceAbilityPhase, dispatchAbilityCommand, getLegalActions, initializeActionTurns, isCanonicalGenericPendingDecisionForRestore } from '../../src/ability/interpreter';
import { ARJUNA_BLESSED_HERO_ABILITY, ARJUNA_BLESSED_HERO_PLAY_TARGET, ARJUNA_BLESSED_HERO_TARGET, ARJUNA_S1 } from '../../src/ability/arjuna-abilities';
import { PARVATI_PLAY, PARVATI_TRISHULA } from '../../src/ability/parvati-trishula';
import { COPY_PRINTED_PROFILE_TARGET, SKILL_COPY_CARD } from '../../src/ability/skill-copy-stance';
import { createMatchSession, restoreMatchSession, type MatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'pending-decision-projection-and-play-gate-test',
  persistenceScope: 'pending-decision-projection-and-play-gate-test',
};

function assertPendingDecisionInvariants(session: MatchSession, playerId: string) {
  const pending = session.state.abilityRuntime?.pendingDecision;
  expect(pending, 'expected pendingDecision').toBeDefined();
  const legal = getLegalActions(session.state, playerId).find(
    (a): a is Extract<ReturnType<typeof getLegalActions>[number], { type: 'choose_target' }> =>
      a.type === 'choose_target' && a.decisionId === pending!.id,
  );
  expect(legal, 'expected choose_target in legalActions').toBeDefined();
  const projected = session.projectToClientState(playerId).view.pendingDecision;
  expect(projected, 'expected pendingDecision in player projection').toBeDefined();
  expect(legal!.candidates).toEqual(pending!.candidates);
  expect(projected!.candidates).toEqual(pending!.candidates);
  if (pending!.min >= 1) {
    expect(legal!.candidates.length).toBeGreaterThanOrEqual(pending!.min);
  }
  return { pending: pending!, legal: legal!, projected: projected! };
}

describe('Unified pendingDecision projection parity, playability, and playBudget guard', () => {
  it('Benkei copied printed profile (COPY_PRINTED_PROFILE_TARGET) projects identical 3 candidates to legalActions and AI', () => {
    const session = createMatchSession({
      seed: 20261311,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.benkei','servant.scathach','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: ['p2','p3','p4','p5','p6','p7'],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(session);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    delete s.currentSituationCardId;
    p1.mana = 12;

    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.benkei.skill.sc-benkei-3')!;
    const copyId = 'skill-copy-1';
    s.cards.push({
      instanceId: copyId,
      definitionId: SKILL_COPY_CARD,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'skill',
      visibility: { scope: 'public' },
      generatedBy: s3.instanceId,
    });
    s.abilityRuntime!.events.push({
      id: 'evt-copy-1',
      type: 'copied_phase_skill_created',
      playerId: p1.id,
      sourceCardId: s3.instanceId,
      cardInstanceId: copyId,
      details: { originalDefinitionId: 'servant.scathach.skill.sc-scathach-1' },
    } as never);

    advanceAbilityPhase(s, 'action', 2);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const partner = s.cards.find(c => c.controllerPlayerId === p1.id && c.zone === 'hand')!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: copyId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: partner.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    const { pending } = assertPendingDecisionInvariants(session, p1.id);
    expect(pending.target.id).toBe(COPY_PRINTED_PROFILE_TARGET);
    expect(pending.candidates).toEqual(['combat-magic', 'action-movement', 'combat-higher-tied']);

    const warnSpy = vi.spyOn(console, 'warn');
    try {
      const step = session.stepAiOnce();
      expect(step).toMatchObject({ acted: true, playerId: p1.id, actionType: 'choose_target' });
      expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
      expect(warnSpy.mock.calls.some(args => String(args[0]).includes('[AI] using fallback'))).toBe(false);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('Chloe UBW (CHLOE_UBW_PLAY_TARGET) filters play-forbidden 0-cost basics under Kitsy Land and exposes playBudget', () => {
    const session = createMatchSession({
      seed: 20261312,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.chloe','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: [...humans],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(session);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'shinto' : 'recon';
    s.eventPlacements = [{
      id: 'kitsy-shinto',
      eventCardId: 'event.witch_on_the_holy_night.kitsy_land',
      locationId: 'shinto',
      visibility: { scope: 'public' },
      placedRound: 1,
    }];
    refreshDerivedCardPlayForbids(s);
    p1.mana = 8;

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === CHLOE_S1)!;
    s1.zone = 'attack_area';
    s1.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[s1.instanceId] = { active: true, faceDown: false, playedRound: 1 };

    // Active power-2 card to close, plus matching power-2 cost-0 basic_attack (forbidden by Kitsy) and power-2 cost-1 basic.preparation (non-basic_attack, legal).
    const closeCard = s.cards.find(c => c.ownerPlayerId === p1.id && s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower === 2)!;
    closeCard.zone = 'attack_area';
    closeCard.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[closeCard.instanceId] = { active: true, faceDown: false, playedRound: 1 };

    const forbiddenBasic = s.cards.find(c =>
      c.ownerPlayerId === p1.id && c.instanceId !== closeCard.instanceId &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower === 2 &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost === 0)!;
    forbiddenBasic.zone = 'hand';

    const legalNonBasic = s.cards.find(c =>
      c.ownerPlayerId === p1.id && c.definitionId === 'basic.preparation')!;
    legalNonBasic.zone = 'deck';

    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    expect(session.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: s1.instanceId, abilityId: CHLOE_UBW_ABILITY }).ok).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(CHLOE_UBW_CLOSE_TARGET);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [closeCard.instanceId],
    }).ok).toBe(true);

    const { pending, projected } = assertPendingDecisionInvariants(session, p1.id);
    expect(pending.target.id).toBe(CHLOE_UBW_PLAY_TARGET);
    expect(pending.candidates).not.toContain(forbiddenBasic.instanceId);
    expect(pending.candidates).toContain(legalNonBasic.instanceId);
    expect(projected.playBudget).toBeDefined();
    expect(projected.playBudget!.mana).toBe(8);
    expect(projected.playBudget!.costs[legalNonBasic.instanceId]).toBe(1);

    const pickRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pending.id,
      selectedIds: [legalNonBasic.instanceId],
    });
    expect(pickRes.ok, JSON.stringify(pickRes.rejection)).toBe(true);
  });

  it('Parvati Trishula (parvati-trishula-hand) filters unaffordable attacks at 0 mana, exposes playBudget, and guides AI within budget', () => {
    const session = createMatchSession({
      seed: 20261313,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.parvati','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: ['p2','p3','p4','p5','p6','p7'],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(session);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    delete s.currentSituationCardId;

    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === PARVATI_TRISHULA)!;
    s3.zone = 'attack_area';
    s3.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[s3.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    const pack = s.abilityRuntime!.pack.cards;

    // Move all hand cards to deck, then place exactly one cost-0 basic_attack and one cost-1 basic_attack in hand at 0 mana.
    for (const c of s.cards.filter(c => c.controllerPlayerId === p1.id && c.zone === 'hand')) c.zone = 'deck';
    const freeBasic = s.cards.find(c => c.ownerPlayerId === p1.id && pack[c.definitionId]?.cardType === 'basic_attack' && pack[c.definitionId]?.cardFace.cost === 0)!;
    const paidBasic = s.cards.find(c => c.ownerPlayerId === p1.id && pack[c.definitionId]?.cardType === 'basic_attack' && pack[c.definitionId]?.cardFace.cost === 1)!;
    freeBasic.zone = 'hand';
    paidBasic.zone = 'hand';
    p1.mana = 0;

    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    expect(session.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: s3.instanceId, abilityId: PARVATI_PLAY }).ok).toBe(true);
    const { pending, projected } = assertPendingDecisionInvariants(session, p1.id);
    expect(pending.target.id).toBe('parvati-trishula-hand');
    expect(pending.candidates).toEqual([freeBasic.instanceId]);
    expect(pending.candidates).not.toContain(paidBasic.instanceId);
    expect(projected.playBudget).toEqual({ mana: 0, costs: { [freeBasic.instanceId]: 0 } });

    const warnSpy = vi.spyOn(console, 'warn');
    try {
      const step = session.stepAiOnce();
      expect(step).toMatchObject({ acted: true, playerId: p1.id, actionType: 'choose_target' });
      expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
      expect(warnSpy.mock.calls.some(args => String(args[0]).includes('[AI] using fallback'))).toBe(false);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('Arjuna keeps "keep" legal and selectable when play:<id> becomes unplayable mid-window', () => {
    const session = createMatchSession({
      seed: 20261314,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.arjuna','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: [...humans],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(session);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    delete s.currentSituationCardId;
    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S1)!;
    const b4 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb4')!;
    b4.zone = 'deck';
    p1.mana = 6;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    expect(session.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: s1.instanceId, abilityId: ARJUNA_BLESSED_HERO_ABILITY }).ok).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(ARJUNA_BLESSED_HERO_TARGET);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [b4.instanceId],
    }).ok).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(ARJUNA_BLESSED_HERO_PLAY_TARGET);

    // Mana drops mid-window so play:<id> (2 + 1 = 3) is no longer affordable; 'keep' MUST remain legal and selectable.
    session.state.players[0]!.mana = 1;
    const pending = session.state.abilityRuntime!.pendingDecision!;
    const legal = getLegalActions(session.state, p1.id).find(a => a.type === 'choose_target' && a.decisionId === pending.id);
    const projected = session.projectToClientState(p1.id).view.pendingDecision;
    expect(legal?.type === 'choose_target' ? legal.candidates : []).toEqual(['keep']);
    expect(projected?.candidates).toEqual(['keep']);
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: pending.id, selectedIds: [`play:${b4.instanceId}`] }).ok).toBe(false);
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: pending.id, selectedIds: ['keep'] }).ok).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  });

  it('Parvati multi-card effectPlayBatchQuote rejects over-budget combos and AI respects playBudget; legacy snapshots remain restorable', () => {
    const session = createMatchSession({
      seed: 20261313,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.parvati','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: [...humans],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(session);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    delete s.currentSituationCardId;
    s.abilityRuntime!.responseWindows = [];
    delete s.abilityRuntime!.pendingDecision;

    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === PARVATI_TRISHULA)!;
    s3.zone = 'attack_area';
    s3.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[s3.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    const pack = s.abilityRuntime!.pack.cards;

    for (const c of s.cards.filter(c => c.controllerPlayerId === p1.id && c.zone === 'hand')) c.zone = 'deck';
    const paidCards = s.cards.filter(c => c.ownerPlayerId === p1.id && pack[c.definitionId]?.cardType === 'basic_attack' && pack[c.definitionId]?.cardFace.cost === 1).slice(0, 2);
    expect(paidCards).toHaveLength(2);
    for (const c of paidCards) c.zone = 'hand';
    p1.mana = 1;

    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: s3.instanceId, abilityId: PARVATI_PLAY }).ok).toBe(true);

    const { pending, legal, projected } = assertPendingDecisionInvariants(session, p1.id);
    expect(pending.candidates).toHaveLength(2);
    expect(legal.max).toBe(1);
    expect(projected.max).toBe(1);
    expect(projected.playBudget).toEqual({
      mana: 1,
      costs: { [paidCards[0]!.instanceId]: 1, [paidCards[1]!.instanceId]: 1 },
    });

    // Submitting both cost-1 cards at mana=1 is rejected by effectPlayBatchQuote without clearing pendingDecision.
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pending.id,
      selectedIds: paidCards.map(c => c.instanceId),
    }).ok).toBe(false);
    expect(session.state.abilityRuntime!.pendingDecision?.id).toBe(pending.id);

    // Legacy unfiltered snapshot compatibility: even if an old snapshot recorded an extra unaffordable card in candidates,
    // restoreMatchSession accepts it and live projection/legalActions still filter to affordable cards only.
    const freeCard = s.cards.find(c => c.ownerPlayerId === p1.id && pack[c.definitionId]?.cardType === 'basic_attack' && pack[c.definitionId]?.cardFace.cost === 0)!;
    freeCard.zone = 'hand';
    session.state.players[0]!.mana = 0;
    const legacyCandidates = session.state.cards
      .filter(c => c.controllerPlayerId === p1.id && c.zone === 'hand' && pack[c.definitionId]?.cardType === 'basic_attack')
      .map(c => c.instanceId);
    pending.candidates = legacyCandidates;
    pending.max = Math.min(3, legacyCandidates.length);
    pending.target = { ...pending.target, count: { min: 0, max: pending.max } };
    expect(isCanonicalGenericPendingDecisionForRestore(session.state, pending)).toBe(true);
    const restored = restoreMatchSession(session.serializeSession(), AUTH);
    expect(getLegalActions(restored.state, p1.id).find(a => a.type === 'choose_target')).toMatchObject({ candidates: [freeCard.instanceId] });
    expect(restored.projectToClientState(p1.id).view.pendingDecision?.candidates).toEqual([freeCard.instanceId]);
  });
  it('Arjuna selected play token supports a real Jinako conversion-only play under Kitsy Land and pays 2 plus the converted cost once', () => {
    const session = createMatchSession({
      seed: 20261314, preserveRosterOrder: true, randomizeInitialSeats: false,
      persistenceSecret: AUTH.persistenceSecret, persistenceScope: AUTH.persistenceScope,
      startingMasterIds: ['master.jinako','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.arjuna','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    const s = session.state, p1 = s.players[0]!, rt = s.abilityRuntime!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'shinto' : 'recon';
    s.eventPlacements = [{ id: 'kitsy-shinto', eventCardId: 'event.witch_on_the_holy_night.kitsy_land', locationId: 'shinto', visibility: {scope: 'public'}, placedRound: 1 }];
    s.currentSituationModifiers = []; delete s.currentSituationCardId;
    refreshDerivedCardPlayForbids(s); p1.mana = 12;
    const source = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S1)!;
    const chosen = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardq1')!;
    chosen.zone = 'deck';
    advanceAbilityPhase(s, 'action', 1); initializeActionTurns(s); s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: p1.id+'-master.jinako.skill.s2', abilityId: 'jinako.basic-conversion' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: ARJUNA_BLESSED_HERO_ABILITY }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: session.state.abilityRuntime!.pendingDecision!.id, selectedIds: [chosen.instanceId] }).ok).toBe(true);
    const followup = session.state.abilityRuntime!.pendingDecision!;
    expect(followup.target.id).toBe(ARJUNA_BLESSED_HERO_PLAY_TARGET);
    expect(getLegalActions(session.state, p1.id)).toContainEqual(expect.objectContaining({ candidates: ['play:'+chosen.instanceId, 'keep'] }));
    const before = session.state.players[0]!.mana;
    const badState=structuredClone(session.state);
    Object.assign(badState.abilityRuntime!.pendingDecision!, {target:null});
    const badBefore=structuredClone(badState);
    expect(dispatchAbilityCommand(badState,p1.id,{type:'choose_target',decisionId:followup.id,selectedIds:['play:'+chosen.instanceId]}))
      .toMatchObject({ok:false,events:[],calculations:[],rejection:{code:'resolution_failed'}});
    expect(badState).toEqual(badBefore);
    const selected = session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: followup.id, selectedIds: ['play:'+chosen.instanceId] });
    expect(selected.ok, JSON.stringify(selected.rejection)).toBe(true);
    const mode = session.state.abilityRuntime!.pendingDecision!;
    expect(mode.target.id).toBe('effect-play-basic-conversion');
    expect(mode.candidates).toContain('basic.preparation');
    expect(mode.candidates).not.toContain('original');
    expect(session.state.players[0]!.mana).toBe(before);
    const restored = restoreMatchSession(session.serializeSession(), AUTH);
    expect(restored.state.abilityRuntime!.pendingDecision?.id).toBe(mode.id);
    const played = restored.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: mode.id, selectedIds: ['basic.preparation'] });
    expect(played.ok, JSON.stringify(played.rejection)).toBe(true);
    expect(restored.state.players[0]!.mana).toBe(before-3);
    expect(restored.state.abilityRuntime!.attackPlayFacts?.filter(f => f.instanceId === chosen.instanceId)).toEqual([expect.objectContaining({effectiveDefinitionId:'basic.preparation'})]);
    expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
  });

  it.each(['servant.chloe', 'servant.parvati'])('limits %s optional effect-play window to the live Leonidas single-face-up cap', (servantId) => {
    const session = servantId === 'servant.chloe' ? createMatchSession({
      seed: 20261313, preserveRosterOrder: true, randomizeInitialSeats: false,
      persistenceSecret: AUTH.persistenceSecret, persistenceScope: AUTH.persistenceScope,
      startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.chloe','servant.leonidas','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: [...humans],
    }) : createMatchSession({
      seed: 20261313, preserveRosterOrder: true, randomizeInitialSeats: false,
      persistenceSecret: AUTH.persistenceSecret, persistenceScope: AUTH.persistenceScope,
      startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.parvati','servant.leonidas','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    const s = session.state, p1 = s.players[0]!, rt = s.abilityRuntime!;
    const chloe = servantId === 'servant.chloe';
    for (const p of s.players) p.locationId = p.id === 'p1' || p.id === 'p2' ? 'miyama_town' : 'recon';
    s.eventPlacements = []; s.currentSituationModifiers = []; delete s.currentSituationCardId;
    rt.responseWindows = []; delete rt.pendingDecision;
    const source = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === (chloe ? CHLOE_S1 : PARVATI_TRISHULA))!;
    const leo = s.cards.find(c => c.ownerPlayerId === 'p2' && c.definitionId === 'servant.leonidas.skill.sc-leonidas-1')!;
    const setActive = (c: typeof source) => { c.zone = 'attack_area'; c.visibility = {scope: 'public'}; rt.cardState[c.instanceId] = {active: true, faceDown: false, playedRound: 0}; };
    setActive(source); setActive(leo);
    for (const c of s.cards.filter(c => c.controllerPlayerId === p1.id && c.zone === 'hand')) c.zone = 'deck';
    const close = s.cards.find(c => c.ownerPlayerId === p1.id && c.instanceId !== source.instanceId && rt.pack.cards[c.definitionId]?.cardFace.basePower === 2)!;
    if (chloe) setActive(close);
    const cards = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'deck' && rt.pack.cards[c.definitionId]?.cardType === 'basic_attack' && (chloe ? rt.pack.cards[c.definitionId]?.cardFace.basePower === 2 : rt.pack.cards[c.definitionId]?.cardFace.cost === 1)).slice(0,2);
    expect(cards).toHaveLength(2); for (const c of cards) c.zone = 'hand';
    p1.mana = 8;
    advanceAbilityPhase(s, 'action', 1); initializeActionTurns(s); s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, {type:'activate_ability', cardInstanceId:source.instanceId, abilityId: chloe ? CHLOE_UBW_ABILITY : PARVATI_PLAY }).ok).toBe(true);
    if (chloe) expect(session.dispatchPlayerAction(p1.id, {type:'choose_target', decisionId:session.state.abilityRuntime!.pendingDecision!.id, selectedIds:[close.instanceId]}).ok).toBe(true);
    const { pending, legal, projected } = assertPendingDecisionInvariants(session, p1.id);
    expect(pending.target.id).toBe(chloe ? CHLOE_UBW_PLAY_TARGET : 'parvati-trishula-hand');
    expect(legal.candidates).toEqual(expect.arrayContaining(cards.map(c=>c.instanceId)));
    expect(legal.max).toBe(1); expect(projected.max).toBe(1);
    const tooMany = session.dispatchPlayerAction(p1.id, {type:'choose_target', decisionId:pending.id, selectedIds:cards.map(c=>c.instanceId)});
    expect(tooMany.ok).toBe(false); expect(session.state.abilityRuntime!.pendingDecision?.id).toBe(pending.id);
    expect(session.dispatchPlayerAction(p1.id, {type:'choose_target', decisionId:pending.id, selectedIds:[cards[0]!.instanceId]}).ok).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  });

  it('native Jinako/Parvati three-card selection quotes the cheapest faces but pays only the actual chosen modes', () => {
    const session = createMatchSession({
      ...AUTH, seed: 20, manualAiSteps: true, preserveRosterOrder: true, randomizeInitialSeats: false,
      humanPlayerIds: ['p1'],
      startingMasterIds: ['master.jinako','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
      startingServantIds: ['servant.parvati','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe'],
    });
    // Natural opening, deployment and action commands. No direct state setup or
    // synthesized payment evidence; Miyama's actual event permits conversion.
    finishOpening(session);
    const submit = (room: MatchSession, action: Parameters<MatchSession['dispatchPlayerAction']>[1]) => {
      const result = room.dispatchPlayerAction('p1', action);
      expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
    };
    for (let step = 0; step < 80; step++) {
      const round = session.state.round;
      if (round.prioritySeat === 1) {
        if (round.activePhase === 'action') break;
        if (round.activePhase === 'preparation') {
          expect(session.passPriority('p1').ok).toBe(true);
          continue;
        }
        if (round.activePhase === 'advance') {
          const deploy = session.getPlayerView('p1').legalActions.find(a =>
            a.type === 'deploy_player' && a.locationId === 'miyama_town');
          if (deploy) submit(session, { type: 'deploy_player', locationId: 'miyama_town' });
          else expect(session.passPriority('p1').ok).toBe(true);
          continue;
        }
      }
      expect(session.stepAiOnce(true).acted).toBe(true);
    }
    expect(session.state.round).toMatchObject({roundNumber:1,activePhase:'action',prioritySeat:1});
    submit(session,{type:'skip_normal_move'});
    for (let i=0; i<2; i++) submit(session,{type:'activate_ability',cardInstanceId:'p1-master.jinako.command-spell',abilityId:'command-spell.gain-mana'});
    submit(session,{type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'});
    submit(session,{type:'stage_attack_card',cardInstanceId:'p1-servant.parvati.skill.sc-parvati-3'});
    submit(session,{type:'stage_attack_card',cardInstanceId:'p1-basic.luck-1',faceDown:true});
    submit(session,{type:'confirm_staged_attack'});
    submit(session,{type:'activate_ability',cardInstanceId:'p1-servant.parvati.skill.sc-parvati-3',abilityId:PARVATI_PLAY});
    const { pending, legal, projected } = assertPendingDecisionInvariants(session, 'p1');
    expect(legal.max).toBe(3);
    expect(projected.max).toBe(3);
    const selected = ['p1-card.cardq2-1','p1-card.carda3-1','p1-card.cardq4-1'];
    expect(projected.candidates).toEqual(expect.arrayContaining(selected));
    expect(projected.playBudget).toEqual({mana:5,costs:{
      'p1-card.cardq2-1':0,'p1-card.carda3-1':0,'p1-card.cardq4-1':1,'p1-basic.luck-2':0,'p1-card.cardb2-1':0,
    }});
    for (const viewer of ['p2','spectator:audit']) expect(session.projectToClientState(viewer).view.pendingDecision).toBeUndefined();
    // The signed open selection is the authoritative intersection, never a
    // budget-authorized execution. A legal conversion can cost more than its
    // minimum quote and has to be explicitly selected.
    const room = restoreMatchSession(session.serializeSession(),AUTH);
    const choose = (ids: string[]) => submit(room,{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds:ids});
    const facts = () => room.state.abilityRuntime!.attackPlayFacts!.filter(f => selected.includes(f.instanceId));
    choose(selected);
    expect(room.getPlayerView('p1').pendingDecision!.candidates).toEqual(['original','basic.surveil','cancel-effect-play']);
    choose(['basic.surveil']);
    expect(room.getPlayerView('p1').pendingDecision!.candidates).toEqual(['original','basic.luck','cancel-effect-play']);
    choose(['cancel-effect-play']);
    expect(room.getPlayerView('p1').pendingDecision).toMatchObject({id:pending.id,candidates:projected.candidates,min:0,max:3,playBudget:projected.playBudget});
    expect(room.state.players[0]!.mana).toBe(5);
    expect(facts()).toHaveLength(0);
    choose(selected); choose(['basic.surveil']); choose(['basic.luck']);
    expect(room.state.players[0]!.mana).toBe(3); // actual 1+0+1, not the min quote 0+0+1
    expect(room.getPlayerView('p1').pendingDecision).toBeUndefined();
    expect(facts()).toEqual([
      expect.objectContaining({instanceId:selected[0],effectiveDefinitionId:'basic.surveil'}),
      expect.objectContaining({instanceId:selected[1],effectiveDefinitionId:'basic.luck'}),
      expect.objectContaining({instanceId:selected[2]}),
    ]);
  }, 30000);

});
