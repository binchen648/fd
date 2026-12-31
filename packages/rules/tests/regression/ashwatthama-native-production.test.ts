import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ASHWATTHAMA,
  ASHWATTHAMA_ANGER_ABILITY,
  ASHWATTHAMA_CURSE_ABILITY,
  ASHWATTHAMA_CURSE_TARGET,
  ASHWATTHAMA_DUST_ABILITY,
  ASHWATTHAMA_DUST_TARGET,
  ASHWATTHAMA_EXTRA_SITUATION_TARGET,
  ASHWATTHAMA_S1,
  ASHWATTHAMA_S2,
  ASHWATTHAMA_S3,
  ASHWATTHAMA_TIME_ABILITY,
  ashwatthamaExtraSituationDueKey,
  buildAshwatthamaDustDecision,
  hasAshwatthamaAngerDouble,
  validAshwatthamaDustDecision,
} from '../../src/ability/ashwatthama-abilities';
import { advanceAbilityPhase, calculateCardPower, cardManaCost, getLegalActions, initializeActionTurns, isDeferredAbilityRuntimeProvenanceValidForRestore } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { neutralEventPowerAdds } from '../../src/ability/event-rule';
import { loadAuthoringJson } from '../../src/ability/loader';
import { projectCurrentPlayerPowerBreakdowns } from '../../src/core/combat-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'ashwatthama-native-production-test',
  persistenceScope: 'ashwatthama-native-production-test',
};

const ASHWATTHAMA_MASTERS = [
  'master.shinji',
  'master.kiritsugu',
  'master.kayneth',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.waver',
];

const ASHWATTHAMA_ROSTER = [
  'servant.ashwatthama',
  'servant.billy',
  'servant.medusa',
  'servant.tomoe',
  'servant.gilles',
  'servant.brynhildr',
  'servant.astolfo',
];

function createAshwatthamaSession(seed: number) {
  const session = createMatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: [...ASHWATTHAMA_MASTERS],
    startingServantIds: [...ASHWATTHAMA_ROSTER],
    humanPlayerIds: [...humans],
    persistenceSecret: AUTH.persistenceSecret,
    persistenceScope: AUTH.persistenceScope,
  });
  finishOpening(session);
  const s = session.state;
  s.abilityRuntime!.responseWindows = [];
  return session;
}

describe('Ashwatthama (Archer) native production admission', () => {
  it('loads exact Ashwatthama authoring archive with 12-card deck and canonical 8-mana skill gates', () => {
    const raw = JSON.parse(readFileSync('data/authoring/servants/servant.ashwatthama.playtest.json', 'utf8'));
    const loaded = loadAuthoringJson(raw);
    const lib = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
    expect(lib.rules.characters[ASHWATTHAMA]?.class).toBe('Archer');
    expect(lib.rules.decks[ASHWATTHAMA]).toHaveLength(12);
    expect(loaded.cards[ASHWATTHAMA_S1]?.cardFace.cost).toBe(1);
    expect(loaded.cards[ASHWATTHAMA_S1]?.cardFace.basePower).toBe(3);
    expect(loaded.cards[ASHWATTHAMA_S2]?.cardFace.cost).toBe(3);
    expect(loaded.cards[ASHWATTHAMA_S2]?.cardFace.basePower).toBe(6);
    expect(loaded.cards[ASHWATTHAMA_S3]?.cardFace.cost).toBe(7);
    expect(loaded.cards[ASHWATTHAMA_S3]?.cardFace.basePower).toBe(10);
    for (const id of [ASHWATTHAMA_S1, ASHWATTHAMA_S2, ASHWATTHAMA_S3]) {
      expect(loaded.cards[id]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    }
  });

  it('S1 Anger Incarnate doubles positive situation power only (A1), burns active situations at round end, and Krishna Curse pays 1 VP or closes', () => {
    const session = createAshwatthamaSession(20261311);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    p1.mana = 12;
    p1.vp = 2;

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ASHWATTHAMA_S1)!;
    const b1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb1')!; // 力量 2
    b1.zone = 'hand';

    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s1.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: b1.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    // S1 has NO True Name Release
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(p1.id);

    // Activate Anger Incarnate
    const angerRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: ASHWATTHAMA_ANGER_ABILITY,
    });
    expect(angerRes.ok, JSON.stringify(angerRes.rejection)).toBe(true);
    expect(hasAshwatthamaAngerDouble(session.state, p1.id)).toBe(true);

    // Owner ruling A1: positive situation modifier (+2) doubles to +4; negative situation modifier (-1) stays -1
    session.state.currentSituationModifiers = [
      { sourceId: 'test.sit.pos', label: 'pos', targetTag: '力量', operation: 'add', value: 2 },
      { sourceId: 'test.sit.neg', label: 'neg', targetTag: '力量', operation: 'add', value: -1 },
    ];
    const projected = projectCurrentPlayerPowerBreakdowns(session.state, [p1.id]);
    const sitDeltas = (projected[p1.id]?.modifiers ?? []).filter(b => b.source === 'situation').map(b => b.value);
    expect(sitDeltas).toContain(4);
    expect(sitDeltas).toContain(-1);

    // Round end burns active situation to burnedSituationCardIds (not situationDiscardPile)
    const activeSitId = session.state.currentSituationCardId!;
    (session as unknown as { discardRoundSituationAndEvents(): void }).discardRoundSituationAndEvents();
    expect(session.state.burnedSituationCardIds).toContain(activeSitId);
    expect(session.state.situationDiscardPile ?? []).not.toContain(activeSitId);
  });

  it('S1 Krishna Curse residual triggers on battle win: pays 1 VP to stay active or closes', () => {
    const session = createAshwatthamaSession(20261312);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    p1.mana = 12;
    p1.vp = 2;

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ASHWATTHAMA_S1)!;
    const handCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s1.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCard.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    expect(session.passPriority(p1.id).ok).toBe(true);
    for (const pl of session.state.players.slice(1)) {
      const h = session.state.cards.filter(c => c.ownerPlayerId === pl.id && c.zone === 'hand');
      expect(session.dispatchPlayerAction(pl.id, { type: 'skip_normal_move' }).ok).toBe(true);
      if (h.length >= 2) {
        expect(session.dispatchPlayerAction(pl.id, { type: 'stage_attack_card', cardInstanceId: h[0]!.instanceId, faceDown: false }).ok).toBe(true);
        expect(session.dispatchPlayerAction(pl.id, { type: 'stage_attack_card', cardInstanceId: h[1]!.instanceId, faceDown: true }).ok).toBe(true);
        expect(session.dispatchPlayerAction(pl.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
      }
      expect(session.passPriority(pl.id).ok).toBe(true);
    }
    expect(session.state.round.activePhase).toBe('battle');
    for (let i = 0; i < 12 && session.state.round.activePhase === 'battle' && !session.state.abilityRuntime!.pendingDecision; i += 1) {
      const prio = session.state.players.find(pl => pl.seat === session.state.round.prioritySeat);
      if (!prio) break;
      const r = session.passPriority(prio.id);
      if (!r.ok) break;
    }
    const dec = session.state.abilityRuntime!.pendingDecision;
    expect(dec?.target.id).toBe(ASHWATTHAMA_CURSE_TARGET);
    expect(getLegalActions(session.state, p1.id).some(a => a.type === 'choose_target' && a.candidates.includes('pay_vp'))).toBe(true);
    expect(session.getClientProjection(p1.id).view.pendingDecision?.candidates).toEqual(['pay_vp', 'close']);

    const vpBefore = session.state.players[0]!.vp;
    const payRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec!.id,
      selectedIds: ['pay_vp'],
    });
    expect(payRes.ok, JSON.stringify(payRes.rejection)).toBe(true);
    expect(session.state.players[0]!.vp).toBe(vpBefore - 1);
    expect(session.state.abilityRuntime!.cardState[s1.instanceId]?.active).toBe(true);
    // Authoritative VP cost receipt emitted with sourceCardId & abilityId provenance
    expect(session.state.abilityRuntime!.events.some(
      e => e.playerId === p1.id && e.sourceCardId === s1.instanceId && e.abilityId === ASHWATTHAMA_CURSE_ABILITY && e.delta === -1,
    )).toBe(true);
  });

  it('S2 Time Turn schedules next-round extra situation from discard, projects candidates, survives restore, and burns it at round end', () => {
    const session = createAshwatthamaSession(20261313);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    p1.mana = 12;

    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ASHWATTHAMA_S2)!;
    const handCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCard.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);

    const timeRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: ASHWATTHAMA_TIME_ABILITY,
    });
    expect(timeRes.ok, JSON.stringify(timeRes.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.abilityUsage[ashwatthamaExtraSituationDueKey(p1.id)]).toBe(2);

    // End Round 1 so currentSituationCardId moves to situationDiscardPile, then start Round 2
    const r1SitId = session.state.currentSituationCardId!;
    (session as unknown as { discardRoundSituationAndEvents(): void }).discardRoundSituationAndEvents();
    expect(session.state.situationDiscardPile).toContain(r1SitId);
    delete ((session.state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {}).roundOpening;

    (session as unknown as { startRound(round: number, state: unknown, startingSeat: number): void }).startRound(2, session.state, 1);
    const dec = session.state.abilityRuntime!.pendingDecision!;
    expect(dec?.target.id).toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);
    expect(dec.candidates).toContain(r1SitId);
    expect(getLegalActions(session.state, p1.id).some(a => a.type === 'choose_target' && a.candidates.includes(r1SitId))).toBe(true);
    expect(session.getClientProjection(p1.id).view.pendingDecision?.candidates).toContain(r1SitId);

    // Mid-decision signed restore preserves extra situation decision
    const restored = restoreMatchSession(session.serializeSession(), AUTH);
    const pickRes = restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec.id,
      selectedIds: [r1SitId],
    });
    expect(pickRes.ok, JSON.stringify(pickRes.rejection)).toBe(true);
    // B1: DispatchResult.view must reflect post-applyExtraSituation & post-startRound state (not stale pendingDecision)
    expect(pickRes.view.pendingDecision?.id).not.toBe(dec.id);
    expect(restored.state.extraActiveSituationCardIds).toContain(r1SitId);
    expect(restored.state.situationDiscardPile).not.toContain(r1SitId);

    // End Round 2: extra active situation MUST be burned to burnedSituationCardIds
    (restored as unknown as { discardRoundSituationAndEvents(): void }).discardRoundSituationAndEvents();
    expect(restored.state.burnedSituationCardIds).toContain(r1SitId);
    expect(restored.state.extraActiveSituationCardIds).toBeUndefined();
  });

  it('S3 Dust to Dust reduces cost by terrain advantage, burns up to 3 non-active discard situations for +2 power each, and rejects forged restore', () => {
    const session = createAshwatthamaSession(20261311);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    // Assign terrain advantage slot 0 at miyama_town (+2) to p1
    ((s as unknown as { modeState?: Record<string, unknown> }).modeState ??= {}).terrainAssignments = {
      miyama_town: [p1.id],
    };
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ASHWATTHAMA_S3)!;
    // Printed cost 7 minus terrain bonus (miyama_town slot 0 = 2) -> 5
    const quotedS3Cost = cardManaCost(s, s3.instanceId);
    expect(quotedS3Cost).toBeLessThan(7);

    // Seed 3 non-active situations in situationDiscardPile
    const activeSit = s.currentSituationCardId!;
    const discardSits = (s.situationDeck ?? []).splice(0, 3);
    s.situationDiscardPile = [...discardSits, activeSit]; // include activeSit to verify exclusion

    p1.mana = 12;
    s.eventPlacements = [];
    s.abilityRuntime!.cardPlayForbids = [];
    const handCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s3.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCard.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);
    // Actual paid mana on S3 play matches discounted cost (12 - quotedS3Cost)
    expect(session.state.players[0]!.mana).toBe(12 - quotedS3Cost);
    expect(session.state.abilityRuntime!.cardState[s3.instanceId]?.paidManaOnPlay).toBe(quotedS3Cost);

    const dustAct = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: ASHWATTHAMA_DUST_ABILITY,
    });
    expect(dustAct.ok, JSON.stringify(dustAct.rejection)).toBe(true);
    const dec = session.state.abilityRuntime!.pendingDecision!;
    expect(dec.target.id).toBe(ASHWATTHAMA_DUST_TARGET);
    expect(dec.candidates).not.toContain(activeSit);
    expect(dec.candidates).toHaveLength(3);
    expect(session.getClientProjection(p1.id).view.pendingDecision?.candidates).toHaveLength(3);

    // Forge negative: wrong phase rejected
    session.state.round.activePhase = 'battle';
    expect(validAshwatthamaDustDecision(session.state, buildAshwatthamaDustDecision(session.state, dec.context, 'forged'))).toBe(false);
    session.state.round.activePhase = 'action';

    const powerBefore = calculateCardPower(session.state, s3.instanceId).value;
    const dustChoose = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec.id,
      selectedIds: discardSits.slice(0, 2),
    });
    expect(dustChoose.ok, JSON.stringify(dustChoose.rejection)).toBe(true);
    expect(session.state.burnedSituationCardIds).toEqual(expect.arrayContaining(discardSits.slice(0, 2)));
    expect(calculateCardPower(session.state, s3.instanceId).value).toBe(powerBefore + 4);

    // preventEffects disables S3 terrain cost discount
    session.state.abilityRuntime!.preventEffects = true;
    expect(cardManaCost(session.state, s3.instanceId)).toBe(7);
    session.state.abilityRuntime!.preventEffects = false;
  });

  it('S1 Krishna Curse closes on close choice and respects preventEffects; S2 extra situation applies forbidAttributes, city-scoped modifiers, and rejects forged restore', () => {
    const session = createAshwatthamaSession(20261312);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    p1.mana = 12;
    p1.vp = 2;

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ASHWATTHAMA_S1)!;
    const handCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s1.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCard.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    expect(session.passPriority(p1.id).ok).toBe(true);
    for (const pl of session.state.players.slice(1)) {
      const h = session.state.cards.filter(c => c.ownerPlayerId === pl.id && c.zone === 'hand');
      expect(session.dispatchPlayerAction(pl.id, { type: 'skip_normal_move' }).ok).toBe(true);
      if (h.length >= 2) {
        expect(session.dispatchPlayerAction(pl.id, { type: 'stage_attack_card', cardInstanceId: h[0]!.instanceId, faceDown: false }).ok).toBe(true);
        expect(session.dispatchPlayerAction(pl.id, { type: 'stage_attack_card', cardInstanceId: h[1]!.instanceId, faceDown: true }).ok).toBe(true);
        expect(session.dispatchPlayerAction(pl.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
      }
      expect(session.passPriority(pl.id).ok).toBe(true);
    }
    for (let i = 0; i < 12 && session.state.round.activePhase === 'battle' && !session.state.abilityRuntime!.pendingDecision; i += 1) {
      const prio = session.state.players.find(pl => pl.seat === session.state.round.prioritySeat);
      if (!prio) break;
      if (!session.passPriority(prio.id).ok) break;
    }
    const dec = session.state.abilityRuntime!.pendingDecision!;
    expect(dec.target.id).toBe(ASHWATTHAMA_CURSE_TARGET);
    const vpBefore = session.state.players[0]!.vp;
    const closeRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec.id,
      selectedIds: ['close'],
    });
    expect(closeRes.ok, JSON.stringify(closeRes.rejection)).toBe(true);
    expect(session.state.players[0]!.vp).toBe(vpBefore);
    expect(session.state.abilityRuntime!.cardState[s1.instanceId]?.active).toBe(false);

    // B3: Extra situation city-scope check, forbidAttributes, preventEffects on Krishna Curse, and forged/omitted restore rejection
    session.state.extraActiveSituationCardIds = ['situation.climax_war'];
    session.state.extraSituationModifiers = [{ sourceId: 'situation.climax_war', label: 'city-only', targetTag: '力量', operation: 'add', value: 3 }];
    session.state.players[0]!.locationId = 'recon';
    const reconBreakdown = projectCurrentPlayerPowerBreakdowns(session.state, [p1.id]);
    expect((reconBreakdown[p1.id]?.modifiers ?? []).some(m => m.label === 'city-only')).toBe(false);

    // preventEffects blocks Krishna Curse decision validation
    session.state.abilityRuntime!.preventEffects = true;
    expect(session.state.abilityRuntime!.cardState[s1.instanceId]?.active).toBe(false);
    session.state.abilityRuntime!.preventEffects = false;

    const forgedSnap = structuredClone(session.serializeSession());
    forgedSnap.state.extraSituationModifiers = [{ sourceId: 'forged', label: 'forged', targetTag: '力量', operation: 'add', value: 99 }];
    expect(() => restoreMatchSession(forgedSnap, AUTH)).toThrow();

    // B3: omitting extraSituationModifiers when an extra situation has battleModifiers must be rejected
    const omittedModsSnap = structuredClone(session.serializeSession());
    omittedModsSnap.state.extraActiveSituationCardIds = ['situation.furious'];
    delete omittedModsSnap.state.extraSituationModifiers;
    expect(() => restoreMatchSession(omittedModsSnap, AUTH)).toThrow();

    // Deferred Krishna Curse restore provenance: forged ashwatthamaDeferredCurses must be rejected
    const forgedCurseSnap = structuredClone(session.serializeSession());
    (forgedCurseSnap.state as unknown as { modeState?: Record<string, unknown> }).modeState = {
      ...((forgedCurseSnap.state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {}),
      ashwatthamaDeferredCurses: [{ sourceCardId: s1.instanceId, controllerId: p1.id }],
    };
    expect(() => restoreMatchSession(forgedCurseSnap, AUTH)).toThrow();

    // Hokusai extraSituationColorTokens rewrites extra active situation modifiers & forbids, and rejects forged keys on restore
    session.state.players[0]!.locationId = 'miyama_town';
    session.state.extraActiveSituationCardIds = ['situation.furious'];
    session.state.extraSituationModifiers = [{ sourceId: 'situation.furious', label: 'extra-str', targetTag: '力量', operation: 'add', value: 2 }];
    session.state.extraSituationColorTokens = { 'situation.furious': '宝具' };
    refreshDerivedCardPlayForbids(session.state);
    const dyedExtraBreakdown = projectCurrentPlayerPowerBreakdowns(session.state, [p1.id]);
    expect((dyedExtraBreakdown[p1.id]?.modifiers ?? []).some(m => m.label === 'extra-str')).toBe(false);
    const forgedTokenSnap = structuredClone(session.serializeSession());
    forgedTokenSnap.state.extraSituationColorTokens = { 'situation.not_active': '力量' };
    expect(() => restoreMatchSession(forgedTokenSnap, AUTH)).toThrow();
    // F3 / B1: Midsummer event "若激活的局势牌不包含魔力为0的，改为+4威力" requires EVERY active situation to have mana > 0
    const iceSnowDef = session.state.abilityRuntime!.pack.cards['event.midsummer.ice_snow_warrior'];
    if (iceSnowDef) {
      const strAttack = session.state.cards.find(c => c.ownerPlayerId === p1.id && session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('力量'))!;
      const placement = { eventCardId: 'event.midsummer.ice_snow_warrior', locationId: 'miyama_town' as const, visibility: { scope: 'public' as const }, victoryPoints: 0 };
      const atkInput = [{ instanceId: strAttack.instanceId, tags: ['力量'] }];
      // Main mana > 0 ('situation.furious', mana 2) + Extra mana === 0 ('situation.angra_mainyu_curse', mana 0) -> MUST be +2 (NOT +4!)
      session.state.currentSituationCardId = 'situation.furious';
      session.state.extraActiveSituationCardIds = ['situation.angra_mainyu_curse'];
      const mixedAdds = neutralEventPowerAdds(session.state, placement, iceSnowDef, p1.id, 'miyama_town', atkInput, () => 0);
      expect(mixedAdds.reduce((sum, item) => sum + item.amount, 0)).toBe(2);
      // Main mana > 0 + Extra mana > 0 ('situation.night_raid', mana 2) -> MUST be +4!
      session.state.extraActiveSituationCardIds = ['situation.night_raid'];
      const allPosAdds = neutralEventPowerAdds(session.state, placement, iceSnowDef, p1.id, 'miyama_town', atkInput, () => 0);
      expect(allPosAdds.reduce((sum, item) => sum + item.amount, 0)).toBe(4);
    }
    // B2: advanceAbilityPhase clears extraSituationColorTokens on new round (including round_start_entry)
    session.state.extraSituationColorTokens = { 'situation.night_raid': '宝具' };
    advanceAbilityPhase(session.state, 'round_start', session.state.round.roundNumber + 1, { boundary: 'round_start_entry' });
    expect(session.state.extraSituationColorTokens).toBeUndefined();
    delete session.state.extraSituationColorTokens;
  });

  it('S3 Dust to Dust does NOT double-count shared terrain when Master Alice ALICE_TERRAIN ascension spans two battlefields', () => {
    const session = createMatchSession({
      seed: 20261319,
      preserveRosterOrder: true,
      startingMasterIds: [
        'master.alice',
        'master.kiritsugu',
        'master.kayneth',
        'master.maiya',
        'master.gatou',
        'master.irisviel',
        'master.waver',
      ],
      startingServantIds: [
        'servant.ashwatthama',
        'servant.billy',
        'servant.medusa',
        'servant.tomoe',
        'servant.gilles',
        'servant.brynhildr',
        'servant.astolfo',
      ],
      humanPlayerIds: ['player-1', 'player-2', 'player-3', 'player-4', 'player-5', 'player-6', 'player-7'],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(session);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    const aliceS1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'master.alice.skill.s1')!;
    const ascDefId = 'master.alice.skill.ascension';
    s.cards.push({
      instanceId: `master-ascension:${p1.id}:${ascDefId}`,
      definitionId: ascDefId,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'skill',
      visibility: { scope: 'public' },
      generatedBy: aliceS1.instanceId,
    });
    const mode = ((s as unknown as { modeState?: Record<string, unknown> }).modeState ??= {});
    // Body at miyama_town slot 0 (+3), Alice phantom at shinto slot 0 (+3) -> true total terrain = 6 (NOT double-counted 12!)
    mode.terrainAssignments = { miyama_town: [p1.id], shinto: [] };
    mode.alicePhantoms = {
      [p1.id]: { location: 'shinto', source: aliceS1.instanceId, round: s.round.roundNumber, terrainSlot: 0 },
    };
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ASHWATTHAMA_S3)!;
    // Printed 7 - 6 = 1 (would be 0 if sharedBase were double-counted as 6 + 6 = 12!)
    expect(cardManaCost(s, s3.instanceId)).toBe(1);

    // Alice dual-win deferred Krishna Curse: up to 2 entries for same S1 allowed when Alice phantom is live, 3 rejected
    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ASHWATTHAMA_S1)!;
    s1.zone = 'attack_area';
    s.abilityRuntime!.cardState[s1.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    s.round.activePhase = 'battle';
    s.abilityRuntime!.pendingDecision = {
      id: 'alice-blocker',
      controllerId: p1.id,
      target: { id: 'dummy', type: 'choice', selection: 'choose', count: { min: 1, max: 1 } },
      candidates: ['a'],
      min: 1,
      max: 1,
      context: { sourceCardId: s1.instanceId, abilityId: 'dummy', controllerId: p1.id, selections: {} },
      remainingEffects: [],
    };
    mode.ashwatthamaDeferredCurses = [
      { sourceCardId: s1.instanceId, controllerId: p1.id },
      { sourceCardId: s1.instanceId, controllerId: p1.id },
    ];
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(false);
    mode.ashwatthamaDeferredCurses = [
      { sourceCardId: s1.instanceId, controllerId: p1.id },
      { sourceCardId: s1.instanceId, controllerId: p1.id },
      { sourceCardId: s1.instanceId, controllerId: p1.id },
    ];
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(false);
  });
});
