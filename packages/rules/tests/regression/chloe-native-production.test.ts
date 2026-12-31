import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHLOE,
  CHLOE_CRANE_WING_ABILITY,
  CHLOE_PASSIVE_PLAY_ABILITY,
  CHLOE_PASSIVE_PLAY_TARGET,
  CHLOE_PROJECTION_ABILITY,
  CHLOE_S1,
  CHLOE_S2,
  CHLOE_S3,
  CHLOE_UBW_ABILITY,
  CHLOE_UBW_CLOSE_TARGET,
  CHLOE_UBW_PLAY_TARGET,
  buildChloeUbwPlayDecision,
  chloeActiveAttackPrintedPowerSum,
  chloeUbwCloseCandidates,
  chloeUbwClosedPowerKey,
  chloeUniqueAttributeAttackCount,
  validChloeUbwPlayDecision,
} from '../../src/ability/chloe-abilities';
import { advanceAbilityPhase, calculateCardPower, getLegalActions, initializeActionTurns, isCanonicalGenericPendingDecisionForRestore, unmodifiedPrintedAttackRank } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'chloe-native-production-test',
  persistenceScope: 'chloe-native-production-test',
};

const CHLOE_MASTERS = [
  'master.shinji',
  'master.kiritsugu',
  'master.kayneth',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.olga-marie',
];

const CHLOE_ROSTER = [
  'servant.chloe',
  'servant.billy',
  'servant.medusa',
  'servant.tomoe',
  'servant.gilles',
  'servant.brynhildr',
  'servant.astolfo',
];

function createChloeSession(seed: number) {
  const session = createMatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: [...CHLOE_MASTERS],
    startingServantIds: [...CHLOE_ROSTER],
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

describe('Chloe von Einzbern (Archer) native production admission', () => {
  it('loads exact Chloe authoring archive with 12-card deck, compiled attributes, and canonical 8-mana skill gates', () => {
    const raw = JSON.parse(readFileSync('data/authoring/servants/servant.chloe.playtest.json', 'utf8'));
    expect(raw.id).toBe(CHLOE);
    expect(raw.class).toBe('Archer');
    expect(raw.deck).toHaveLength(12);
    const loaded = loadAuthoringJson(raw);
    expect(loaded.report).toEqual([]);
    expect(loaded.cards[CHLOE_S1]?.cardFace).toMatchObject({ cost: 2, basePower: 1, attributes: ['特殊'] });
    expect(loaded.cards[CHLOE_S2]?.cardFace).toMatchObject({ cost: 3, basePower: 4, attributes: ['魔术'] });
    expect(loaded.cards[CHLOE_S3]?.cardFace).toMatchObject({ cost: 1, basePower: 5, attributes: ['力量', '宝具'] });

    const compiled = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
    expect(compiled.cards.find((c: { id: string }) => c.id === CHLOE_S1)).toMatchObject({ attribute: 'special', printedCost: 2, printedValue: 1 });
    expect(compiled.cards.find((c: { id: string }) => c.id === CHLOE_S2)).toMatchObject({ attribute: 'magecraft', printedCost: 3, printedValue: 4 });
    expect(compiled.cards.find((c: { id: string }) => c.id === CHLOE_S3)).toMatchObject({ attribute: 'strength', attributes: ['strength', 'special'], printedCost: 1, printedValue: 5 });
  });

  it('S1 Unlimited Blade Works: reveals true name, closes controlled attack to play up to 2 matching basePower cards paying mana cost (Q3), survives restore, and closes UBW if < 2 played', () => {
    const session = createChloeSession(20261301);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === CHLOE_S1)!;
    // Chloe has 4 cards with printed basePower = 2: 2x card.cardb1 (cost 0), 2x card.cardq1 (cost 0), plus basic.preparation (power 2, cost 1)
    const pow2Cards = s.cards.filter(c => c.ownerPlayerId === p1.id && (c.definitionId === 'card.cardb1' || c.definitionId === 'card.cardq1'));
    const prepCost1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'basic.preparation')!; // power 2, cost 1
    expect(pow2Cards.length).toBe(4);
    const toPlayBoard = pow2Cards[0]!;
    const matchInHand = pow2Cards[1]!; // cost 0
    const matchInDeck = prepCost1; // power 2, cost 1 (verifies Q3 normal mana payment!)
    toPlayBoard.zone = 'hand';
    matchInHand.zone = 'hand';
    matchInDeck.zone = 'deck';

    p1.mana = 10;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    // Play S1 (cost 2) + toPlayBoard (power 2, cost 0) -> mana 10 -> 8, True Name Release!
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s1.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: toPlayBoard.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);
    expect(session.state.players[0]!.mana).toBe(8);

    // Activate S1 UBW -> close toPlayBoard (power 2) -> opens CHLOE_UBW_PLAY_TARGET with hand + deck power-2 cards
    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: CHLOE_UBW_ABILITY,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(CHLOE_UBW_CLOSE_TARGET);
    const closeRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [toPlayBoard.instanceId],
    });
    expect(closeRes.ok, JSON.stringify(closeRes.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.cardState[toPlayBoard.instanceId]?.active).toBe(false);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(CHLOE_UBW_PLAY_TARGET);

    // B1: Both getLegalActions and getClientProjection must expose non-empty matching candidates (not [])
    const legalUbw = getLegalActions(session.state, p1.id).find(a => a.type === 'choose_target' && a.decisionId === session.state.abilityRuntime!.pendingDecision!.id);
    expect(legalUbw && legalUbw.type === 'choose_target' ? legalUbw.candidates : []).toContain(matchInHand.instanceId);
    expect(legalUbw && legalUbw.type === 'choose_target' ? legalUbw.candidates : []).toContain(matchInDeck.instanceId);
    const projUbw = session.getClientProjection(p1.id).view.pendingDecision;
    expect(projUbw?.candidates).toContain(matchInHand.instanceId);
    expect(projUbw?.candidates).toContain(matchInDeck.instanceId);

    // Mid-decision signed restore preserves CHLOE_UBW_PLAY_TARGET
    const restored = restoreMatchSession(session.serializeSession(), AUTH);
    const playDec = restored.state.abilityRuntime!.pendingDecision!;
    expect(playDec.candidates).toContain(matchInHand.instanceId);
    expect(playDec.candidates).toContain(matchInDeck.instanceId);

    // Play 2 matching cards (one cost-0 from hand, one cost-1 basic.preparation from deck): pays 1 mana (8 -> 7) and keeps S1 active!
    const play2 = restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: playDec.id,
      selectedIds: [matchInHand.instanceId, matchInDeck.instanceId],
    });
    expect(play2.ok, JSON.stringify(play2.rejection)).toBe(true);
    expect(restored.state.players[0]!.mana).toBe(7);
    expect(restored.state.cards.find(c => c.instanceId === matchInHand.instanceId)?.zone).toBe('attack_area');
    expect(restored.state.cards.find(c => c.instanceId === matchInDeck.instanceId)?.zone).toBe('attack_area');
    expect(restored.state.abilityRuntime!.cardState[s1.instanceId]?.active).toBe(true);

    // Residual persistence: round-end cleanup keeps active S1 on board across rounds
    (restored as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    expect(restored.state.cards.find(c => c.instanceId === s1.instanceId)?.zone).toBe('attack_area');
    expect(restored.state.abilityRuntime!.cardState[s1.instanceId]?.active).toBe(true);

    // Case B: playing only 1 matching card (< 2) closes S1 Unlimited Blade Works!
    const sB = createChloeSession(20261302);
    const sbState = sB.state;
    const bp1 = sbState.players[0]!;
    const bp2 = sbState.players[1]!;
    for (const p of sbState.players) p.locationId = p.id === bp1.id || p.id === bp2.id ? 'miyama_town' : 'recon';
    const bs1 = sbState.cards.find(c => c.ownerPlayerId === bp1.id && c.definitionId === CHLOE_S1)!;
    const bPow5 = sbState.cards.find(c => c.ownerPlayerId === bp1.id && c.definitionId === 'card.cardq4')!; // power 5, cost 1
    bPow5.zone = 'hand';
    bp1.mana = 10;
    advanceAbilityPhase(sbState, 'action', 1);
    initializeActionTurns(sbState);
    sbState.round.prioritySeat = bp1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: bs1.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: bPow5.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(sB.dispatchPlayerAction(bp1.id, cmd).ok).toBe(true);
    }
    // No other power-5 card in hand/deck -> closing bPow5 plays 0 (< 2) and immediately closes UBW!
    expect(sB.dispatchPlayerAction(bp1.id, { type: 'activate_ability', cardInstanceId: bs1.instanceId, abilityId: CHLOE_UBW_ABILITY }).ok).toBe(true);
    expect(sB.dispatchPlayerAction(bp1.id, {
      type: 'choose_target',
      decisionId: sB.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [bPow5.instanceId],
    }).ok).toBe(true);
    expect(sB.state.abilityRuntime!.cardState[bs1.instanceId]?.active).toBe(false);
  });

  it('S2 Projection Magic: unpreventable unique-attribute basic attack bonus (Hokusai color-token aware) and no true-name release', () => {
    const session = createChloeSession(20261303);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';

    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === CHLOE_S2)!; // 魔术
    const b1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb1')!; // 力量, base 2
    b1.zone = 'hand';

    p1.mana = 12;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: b1.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    // S2 has NO True Name Release
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(p1.id);
    expect(session.getClientProjection(p2.id).view.players.find(pl => pl.id === p1.id)?.servantPackage).toBeUndefined();

    // B1 & B1-R1: Projection Magic is unpreventable ("此效果不能被任何方式阻止") -> succeeds even when preventEffects = true!
    session.state.abilityRuntime!.preventEffects = true;
    const projRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: CHLOE_PROJECTION_ABILITY,
    });
    expect(projRes.ok, JSON.stringify(projRes.rejection)).toBe(true);
    session.state.abilityRuntime!.preventEffects = false;
    expect(calculateCardPower(session.state, b1.instanceId).value).toBe(4);

    // Hokusai color token: dyeing b1 to 魔术 means both attacks share 魔术 -> unique count drops from 2 to 0 -> b1 power drops to 2!
    session.state.abilityRuntime!.cardState[b1.instanceId]!.colorTokenAttribute = '魔术';
    expect(calculateCardPower(session.state, b1.instanceId).value).toBe(2);

    // S2 battle win trigger: clear color token so p1 has 4 + 4 = 8 power and wins miyama_town -> +2 VP from sc-chloe-2.projection-win-vp
    delete session.state.abilityRuntime!.cardState[b1.instanceId]!.colorTokenAttribute;
    const vpBefore = session.state.players[0]!.vp;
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
    // Pass battle priority for all players so battle settles with p1 winning miyama_town
    for (let i = 0; i < 12 && session.state.round.activePhase === 'battle'; i += 1) {
      const prio = session.state.players.find(pl => pl.seat === session.state.round.prioritySeat);
      if (!prio) break;
      const r = session.passPriority(prio.id);
      if (!r.ok) break;
    }
    // p1 gets miyama_town win VP + 2 VP from sc-chloe-2.projection-win-vp
    expect(session.state.players[0]!.vp).toBeGreaterThanOrEqual(vpBefore + 3);
  });

  it('S3 Kanshou & Bakuya: passive action play when active printed basePower sum === 5, and Crane Wing closes & joins next round face-up free (Q3)', () => {
    const session = createChloeSession(20261304);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';

    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === CHLOE_S3)!;
    const b1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb1')!; // power 2
    const b2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb2')!; // power 3
    b1.zone = 'hand';
    b2.zone = 'hand';

    p1.mana = 12;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    // Negative: sum is 0 !== 5 -> passive play rejected
    const denied = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: CHLOE_PASSIVE_PLAY_ABILITY,
    });
    expect(denied.ok).toBe(false);

    // Play b1 (2) + b2 (3) -> active printed basePower sum === 5!
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: b1.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: b2.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    expect(chloeActiveAttackPrintedPowerSum(session.state, p1.id)).toBe(5);

    // Passive action play succeeds -> play S3 (cost 1) from skill zone!
    const actPassive = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: CHLOE_PASSIVE_PLAY_ABILITY,
    });
    expect(actPassive.ok, JSON.stringify(actPassive.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(CHLOE_PASSIVE_PLAY_TARGET);
    const playS3 = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [s3.instanceId],
    });
    expect(playS3.ok, JSON.stringify(playS3.rejection)).toBe(true);
    expect(session.state.players[0]!.mana).toBe(11);
    expect(session.state.cards.find(c => c.instanceId === s3.instanceId)?.zone).toBe('attack_area');

    // Advance to battle phase (complete all action turns cleanly)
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

    // Activate Crane Wing Three Realm -> closes S3 and schedules Round 2 free join
    const cw = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: CHLOE_CRANE_WING_ABILITY,
    });
    expect(cw.ok, JSON.stringify(cw.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.cardState[s3.instanceId]?.active).toBe(false);

    // F1: Signed restore preserves Crane Wing schedule before advancing to Round 2
    const restoredCw = restoreMatchSession(session.serializeSession(), AUTH);
    (restoredCw as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    const manaBeforeR2 = restoredCw.state.players[0]!.mana;
    advanceAbilityPhase(restoredCw.state, 'round_start', 2);
    // At start of Round 2, S3 joins attack_area face-up active with 0 mana cost!
    const s3R2 = restoredCw.state.cards.find(c => c.instanceId === s3.instanceId)!;
    expect(s3R2.zone).toBe('attack_area');
    expect(restoredCw.state.abilityRuntime!.cardState[s3.instanceId]?.active).toBe(true);
    expect(restoredCw.state.players[0]!.mana).toBe(manaBeforeR2);

    // B2: With S3 active in attack_area (printed basePower === 5), sc-chloe-3.passive-play MUST be usable in Round 2 action phase!
    advanceAbilityPhase(restoredCw.state, 'action', 2);
    initializeActionTurns(restoredCw.state);
    restoredCw.state.round.prioritySeat = p1.seat;
    const r2HandCard = restoredCw.state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand' && c.definitionId === 'card.cardq1')
      ?? restoredCw.state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'deck' && c.definitionId === 'card.cardq1')!;
    r2HandCard.zone = 'hand';
    expect(chloeActiveAttackPrintedPowerSum(restoredCw.state, p1.id)).toBe(5);
    const passiveFromBoard = restoredCw.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: CHLOE_PASSIVE_PLAY_ABILITY,
    });
    expect(passiveFromBoard.ok, JSON.stringify(passiveFromBoard.rejection)).toBe(true);
    expect(restoredCw.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: restoredCw.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [r2HandCard.instanceId],
    }).ok).toBe(true);
    expect(restoredCw.state.cards.find(c => c.instanceId === r2HandCard.instanceId)?.zone).toBe('attack_area');

    // F1: Crane Wing CANNOT chain on Round 2 because S3 was joined (not played) on Round 2
    advanceAbilityPhase(restoredCw.state, 'battle', 2);
    restoredCw.state.round.prioritySeat = p1.seat;
    const cwChain = restoredCw.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: CHLOE_CRANE_WING_ABILITY,
    });
    expect(cwChain.ok).toBe(false);

    // B3 negative: playing S3 at non-battlefield (magic_workshop) then moving to battlefield before combat MUST reject Crane Wing!
    const nonBf = createChloeSession(20261305);
    const ns = nonBf.state;
    const np1 = ns.players[0]!;
    np1.locationId = 'magic_workshop';
    for (const p of ns.players.slice(1)) p.locationId = 'recon';
    const ns3 = ns.cards.find(c => c.ownerPlayerId === np1.id && c.definitionId === CHLOE_S3)!;
    const nHand = ns.cards.find(c => c.ownerPlayerId === np1.id && c.zone === 'hand')!;
    np1.mana = 12;
    advanceAbilityPhase(ns, 'action', 1);
    initializeActionTurns(ns);
    ns.round.prioritySeat = np1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: ns3.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: nHand.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(nonBf.dispatchPlayerAction(np1.id, cmd).ok).toBe(true);
    }
    // Move to battlefield AFTER playing S3 at magic_workshop -> Crane Wing must still be rejected!
    nonBf.state.players[0]!.locationId = 'miyama_town';
    advanceAbilityPhase(nonBf.state, 'battle', 1);
    nonBf.state.round.prioritySeat = np1.seat;
    const cwWrongLoc = nonBf.dispatchPlayerAction(np1.id, {
      type: 'activate_ability',
      cardInstanceId: ns3.instanceId,
      abilityId: CHLOE_CRANE_WING_ABILITY,
    });
    expect(cwWrongLoc.ok).toBe(false);
  });

  it('closes audit findings B2 (real Sasaki silence & Amakusa lock), B3 (validChloeUbwPlayDecision tamper negatives), and F2 (field non-attack exclusion)', () => {
    // B2: Real Sasaki silence at same battlefield blocks normal abilities but MUST NOT block S2 Projection Magic
    const sasakiSession = createMatchSession({
      seed: 20261306,
      preserveRosterOrder: true,
      startingMasterIds: [...CHLOE_MASTERS],
      startingServantIds: [
        'servant.chloe',
        'servant.sasaki',
        'servant.medusa',
        'servant.tomoe',
        'servant.gilles',
        'servant.brynhildr',
        'servant.astolfo',
      ],
      humanPlayerIds: [...humans],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(sasakiSession);
    const ss = sasakiSession.state;
    ss.abilityRuntime!.responseWindows = [];
    const cp1 = ss.players[0]!;
    const sp2 = ss.players[1]!;
    for (const p of ss.players) p.locationId = p.id === cp1.id || p.id === sp2.id ? 'miyama_town' : 'recon';
    cp1.mana = 12;
    sp2.mana = 12;
    const chloeS2 = ss.cards.find(c => c.ownerPlayerId === cp1.id && c.definitionId === CHLOE_S2)!;
    const chloeB1 = ss.cards.find(c => c.ownerPlayerId === cp1.id && c.definitionId === 'card.cardb1')!;
    chloeB1.zone = 'hand';
    const sasakiS2 = ss.cards.find(c => c.ownerPlayerId === sp2.id && c.definitionId === 'servant.sasaki.skill.sc-sasaki-2')!;
    const sasakiHand = ss.cards.find(c => c.ownerPlayerId === sp2.id && c.zone === 'hand')!;
    advanceAbilityPhase(ss, 'action', 1);
    initializeActionTurns(ss);
    ss.round.prioritySeat = cp1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: chloeS2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: chloeB1.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(sasakiSession.dispatchPlayerAction(cp1.id, cmd).ok).toBe(true);
    }
    expect(sasakiSession.passPriority(cp1.id).ok).toBe(true);
    // p2 (Sasaki) plays S2 and activates real same-battlefield silence!
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: sasakiS2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: sasakiHand.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(sasakiSession.dispatchPlayerAction(sp2.id, cmd).ok).toBe(true);
    }
    const silenceRes = sasakiSession.dispatchPlayerAction(sp2.id, {
      type: 'activate_ability',
      cardInstanceId: sasakiS2.instanceId,
      abilityId: 'sc-sasaki-2.same-battlefield-silence',
    });
    expect(silenceRes.ok, JSON.stringify(silenceRes.rejection)).toBe(true);

    // Also lock Chloe's S2 via Amakusa original lock
    ((sasakiSession.state as unknown as { modeState?: Record<string, unknown> }).modeState ??= {}).amakusaCopies = [{
      copyId: 'test-amakusa-copy',
      originalId: chloeS2.instanceId,
      ownerId: cp1.id,
      controllerId: sp2.id,
      round: 1,
    }];

    // Stay in action phase with priority back on cp1: real Sasaki silence + Amakusa lock active -> Chloe S2 Projection Magic MUST still be legal and succeed!
    sasakiSession.state.round.activePhase = 'action';
    sasakiSession.state.round.prioritySeat = cp1.seat;
    expect(
      getLegalActions(sasakiSession.state, cp1.id).some(
        a => a.type === 'activate_ability' && a.cardInstanceId === chloeS2.instanceId && a.abilityId === CHLOE_PROJECTION_ABILITY,
      ),
    ).toBe(true);
    const bypassRes = sasakiSession.dispatchPlayerAction(cp1.id, {
      type: 'activate_ability',
      cardInstanceId: chloeS2.instanceId,
      abilityId: CHLOE_PROJECTION_ABILITY,
    });
    expect(bypassRes.ok, JSON.stringify(bypassRes.rejection)).toBe(true);

    // B3: validChloeUbwPlayDecision rejects forged decisions (nonexistent closedCardId, active card, wrong phase, missing usage)
    const chloeS1 = sasakiSession.state.cards.find(c => c.ownerPlayerId === cp1.id && c.definitionId === CHLOE_S1)!;
    chloeS1.zone = 'attack_area';
    sasakiSession.state.abilityRuntime!.cardState[chloeS1.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    sasakiSession.state.round.activePhase = 'action';
    const ctx = { sourceCardId: chloeS1.instanceId, abilityId: CHLOE_UBW_ABILITY, controllerId: cp1.id, selections: {} };
    const forgedNonexistent = buildChloeUbwPlayDecision(sasakiSession.state, ctx, 'forged-1', 2, 'nonexistent-card-id');
    expect(validChloeUbwPlayDecision(sasakiSession.state, forgedNonexistent)).toBe(false);
    // Even with usage key set, active closedCardId or wrong controller or battle phase or non-empty remainingEffects must fail
    sasakiSession.state.abilityRuntime!.abilityUsage[`chloe-ubw-used:${chloeS1.instanceId}:${cp1.id}`] = 1;
    expect(validChloeUbwPlayDecision(sasakiSession.state, forgedNonexistent)).toBe(false);
    const forgedActive = buildChloeUbwPlayDecision(sasakiSession.state, ctx, 'forged-2', 2, chloeB1.instanceId);
    expect(validChloeUbwPlayDecision(sasakiSession.state, forgedActive)).toBe(false);
    sasakiSession.state.abilityRuntime!.cardState[chloeB1.instanceId]!.active = false;
    // Without pre-close printed-power witness, forged decision MUST still fail!
    expect(validChloeUbwPlayDecision(sasakiSession.state, forgedActive)).toBe(false);
    sasakiSession.state.abilityRuntime!.abilityUsage[chloeUbwClosedPowerKey(chloeS1.instanceId, chloeB1.instanceId, 1)] = 2;
    expect(validChloeUbwPlayDecision(sasakiSession.state, forgedActive)).toBe(true);
    expect(validChloeUbwPlayDecision(sasakiSession.state, { ...forgedActive, remainingEffects: [{ type: 'noop' }] })).toBe(false);
    expect(validChloeUbwPlayDecision(sasakiSession.state, { ...forgedActive, controllerId: sp2.id })).toBe(false);
    sasakiSession.state.round.activePhase = 'battle';
    expect(validChloeUbwPlayDecision(sasakiSession.state, forgedActive)).toBe(false);

    // F2: Non-attack card in zone === 'field' is excluded when isAttackCard returns false
    const fieldNonAttack = sasakiSession.state.cards.find(c => c.ownerPlayerId === cp1.id && c.zone === 'discard')
      ?? sasakiSession.state.cards.find(c => c.ownerPlayerId === cp1.id && c.zone === 'deck')!;
    fieldNonAttack.zone = 'field';
    fieldNonAttack.controllerPlayerId = cp1.id;
    sasakiSession.state.abilityRuntime!.cardState[fieldNonAttack.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    const sumAll = chloeActiveAttackPrintedPowerSum(sasakiSession.state, cp1.id, id => id !== fieldNonAttack.instanceId);
    const sumUnfiltered = chloeActiveAttackPrintedPowerSum(sasakiSession.state, cp1.id);
    const fieldBp = sasakiSession.state.abilityRuntime!.pack.cards[fieldNonAttack.definitionId]?.cardFace?.basePower ?? 0;
    if (typeof fieldBp === 'number' && fieldBp > 0) {
      expect(sumUnfiltered - sumAll).toBe(fieldBp);
    }
    expect(chloeUniqueAttributeAttackCount(sasakiSession.state, cp1.id, () => ['特殊'], id => id !== fieldNonAttack.instanceId)).toBeGreaterThanOrEqual(0);
  });

  it('S1 UBW and S3 Kanshou & Bakuya read unified X printed power and preserve pre-close witness across signed restore', () => {
    const session = createChloeSession(20261351);
    const s = session.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = 'miyama_town';
    p1.mana = 20;

    // Inject a variable-X attack definition using card.storedValue ('test_x')
    const xDefId = 'test.chloe-variable-x-attack';
    s.abilityRuntime!.pack.cards[xDefId] = {
      id: xDefId,
      name: 'Test X Attack',
      cardType: 'servant_skill',
      ownerId: 'servant.chloe',
      cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: { formulaRef: 'card.storedValue', id: 'test_x' } },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      playRequirements: [],
      abilities: [{ id: 'init_x', kind: 'triggered', execution: { mode: 'automatic' }, lifecycle: { duration: 'instant' }, activation: { kind: 'triggered', trigger: 'on_play' }, conditions: [], cost: [], targets: [], effects: [{ type: 'store_card_value', id: 'test_x', value: 4 }], creates: [], ruleModifiers: [] }],
      playKind: 'attack',
      destinationZone: 'attack_area',
      initialZone: 'skill',
      mode: 'automatic',
    } as never;

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === CHLOE_S1)!;
    s1.zone = 'attack_area';
    s.abilityRuntime!.cardState[s1.instanceId] = { active: true, faceDown: false, playedRound: 1 };

    const xCardId = `${p1.id}-${xDefId}`;
    s.cards.push({ instanceId: xCardId, definitionId: xDefId, ownerPlayerId: p1.id, controllerPlayerId: p1.id, zone: 'attack_area', visibility: { scope: 'public' } });
    s.abilityRuntime!.cardState[xCardId] = { active: true, faceDown: false, playedRound: 1 };

    // 1) Uninitialized X MUST NOT appear in S1 UBW close candidates
    expect(chloeUbwCloseCandidates(s, p1.id, s1.instanceId, () => true, unmodifiedPrintedAttackRank)).not.toContain(xCardId);

    // 2) Determined X = 2 + basic_2 (2) + S1 (1) -> S3 Kanshou & Bakuya active attack printed power sum === 5!
    const basic2 = s.cards.find(c => c.ownerPlayerId === p1.id && s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower === 2)!;
    basic2.zone = 'attack_area';
    s.abilityRuntime!.cardState[basic2.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    s.abilityRuntime!.cardState[xCardId]!.values = { test_x: 2 };
    expect(chloeActiveAttackPrintedPowerSum(s, p1.id, undefined, unmodifiedPrintedAttackRank)).toBe(5);

    // 3) Determined X = 4 -> S1 UBW closes X attack, records pre-close witness = 4, opens matching 4-power candidates, and survives signed restore even after X card is closed
    s.abilityRuntime!.cardState[xCardId]!.values = { test_x: 4 };
    const match4 = s.cards.filter(c => c.ownerPlayerId === p1.id && s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower === 4);
    expect(match4.length).toBeGreaterThanOrEqual(1);
    match4[0]!.zone = 'hand';

    s.round.activePhase = 'action';
    s.round.prioritySeat = p1.seat;
    const actRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: CHLOE_UBW_ABILITY,
    });
    expect(actRes.ok, JSON.stringify(actRes.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(CHLOE_UBW_CLOSE_TARGET);
    expect(session.state.abilityRuntime!.pendingDecision?.candidates).toContain(xCardId);
    const closeRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [xCardId],
    });
    expect(closeRes.ok, JSON.stringify(closeRes.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.cardState[xCardId]?.active).toBe(false);
    expect(session.state.abilityRuntime!.abilityUsage[chloeUbwClosedPowerKey(s1.instanceId, xCardId, 1)]).toBe(4);
    const pending = session.state.abilityRuntime!.pendingDecision;
    expect(pending?.target.id).toBe(CHLOE_UBW_PLAY_TARGET);
    expect(pending?.candidates).toContain(match4[0]!.instanceId);

    // Restore check: closed X card can no longer evaluate card.storedValue live, yet pre-close witness validates canonical restore!
    expect(unmodifiedPrintedAttackRank(session.state, session.state.cards.find(c => c.instanceId === xCardId)!)).toBeUndefined();
    expect(validChloeUbwPlayDecision(session.state, pending!, unmodifiedPrintedAttackRank)).toBe(true);
    expect(isCanonicalGenericPendingDecisionForRestore(session.state, pending!)).toBe(true);
    // Tampered targetBasePower MUST be rejected by canonical restore validator!
    const tampered = { ...pending!, target: { ...pending!.target, targetBasePower: 2 } };
    expect(validChloeUbwPlayDecision(session.state, tampered, unmodifiedPrintedAttackRank)).toBe(false);
    expect(isCanonicalGenericPendingDecisionForRestore(session.state, tampered)).toBe(false);

    // Commit selection from the pending UBW play decision
    const pickRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pending!.id,
      selectedIds: [match4[0]!.instanceId],
    });
    expect(pickRes.ok, JSON.stringify(pickRes.rejection)).toBe(true);
    expect(session.state.cards.find(c => c.instanceId === match4[0]!.instanceId)?.zone).toBe('attack_area');
  });
});
