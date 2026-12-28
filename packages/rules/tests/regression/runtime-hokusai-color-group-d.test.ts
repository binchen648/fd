import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { encodeColorTokenEventTarget } from '../../src/ability/color-token';
import { SUPERIOR_COPY, SUPERIOR_FIREPOWER } from '../../src/ability/superior-firepower';
import { humans, referenceSevenMasters, finishOpening } from '../acceptance/seven-roster-test-helpers';

const HOKUSAI_S2 = 'servant.hokusai.skill.sc-hokusai-2';
const HOKUSAI_S2_ABILITY = `${HOKUSAI_S2}.color-tokens`;
const GILLES_WATER_PLAY = 'sc-gilles-1.hand-magecraft-recolor';

function clearToPhase(
  session: ReturnType<typeof createMatchSession>,
  targetPhase: 'advance' | 'action' | 'battle',
) {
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
  }
  advanceAbilityPhase(s, targetPhase, s.round.roundNumber);
}

function pickBasic(
  session: ReturnType<typeof createMatchSession>,
  ownerId: string,
  attr: string,
  excludeInstanceId?: string,
) {
  const s = session.state;
  const found = s.cards.find(c => {
    if (c.ownerPlayerId !== ownerId || !['hand', 'deck'].includes(c.zone) || c.instanceId === excludeInstanceId) return false;
    const def = s.abilityRuntime!.pack.cards[c.definitionId];
    return def?.cardType === 'basic_attack' && (def.cardFace.attributes as string[]).includes(attr);
  });
  expect(found, `missing basic_attack(${attr}) for ${ownerId}`).toBeDefined();
  return found!;
}

describe('Hokusai color token Group D: Brynhildr (B), Gilles (B), and remaining alias/dynamic gates', () => {
  it('Brynhildr Ruling B: brynMultiplier transforms 迅捷->力量 when undyed, Hokusai colorTokenAttribute wins last when dyed to 迅捷, and extra-granted attributes are preserved', () => {
    const auth = {
      persistenceSecret: 'hokusai-group-d-brynhildr',
      persistenceScope: 'hokusai-group-d-brynhildr',
    };
    const session = createMatchSession({
      seed: 20261240,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.brynhildr',
        'servant.hokusai',
        'servant.diarmuid',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.suzuka',
      ],
      humanPlayerIds: [...humans],
      persistenceSecret: auth.persistenceSecret,
      persistenceScope: auth.persistenceScope,
    });
    finishOpening(session);
    clearToPhase(session, 'advance');
    const s = session.state;
    const bryn = s.players.find(p => p.servantCardId === 'servant.brynhildr')!;
    const hokusai = s.players.find(p => p.servantCardId === 'servant.hokusai')!;
    const lover = s.players.find(p => p.servantCardId === 'servant.diarmuid')!;

    for (const p of s.players) {
      p.locationId = [bryn.id, lover.id].includes(p.id) ? 'miyama_town' : 'magic_workshop';
      p.mana = 24;
    }

    // 1. Brynhildr activates sc-brynhildr-2.lover-bond targeting lover
    const brynS2 = s.cards.find(c => c.ownerPlayerId === bryn.id && c.definitionId === 'servant.brynhildr.skill.sc-brynhildr-2')!;
    s.round.prioritySeat = bryn.seat;
    expect(session.dispatchPlayerAction(bryn.id, {
      type: 'activate_ability',
      cardInstanceId: brynS2.instanceId,
      abilityId: 'sc-brynhildr-2.lover-bond',
    }).ok).toBe(true);
    const bondDecision = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(bryn.id, {
      type: 'choose_target',
      decisionId: bondDecision.id,
      selectedIds: [lover.id],
    }).ok).toBe(true);

    // 2. Action phase: Brynhildr plays sc-brynhildr-3 (printed 迅捷/宝具) face-up -> brynMultiplier=2 strips 迅捷 and adds 力量
    clearToPhase(session, 'action');
    initializeActionTurns(s);
    const brynS3 = s.cards.find(c => c.ownerPlayerId === bryn.id && c.definitionId === 'servant.brynhildr.skill.sc-brynhildr-3')!;
    const brynDark = pickBasic(session, bryn.id, '力量');
    brynS3.zone = 'hand';
    brynS3.visibility = { scope: 'owner_only', ownerPlayerId: bryn.id };
    brynDark.zone = 'hand';
    brynDark.visibility = { scope: 'owner_only', ownerPlayerId: bryn.id };

    s.round.prioritySeat = bryn.seat;
    expect(session.dispatchPlayerAction(bryn.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(bryn.id, { type: 'stage_attack_card', cardInstanceId: brynS3.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(bryn.id, { type: 'stage_attack_card', cardInstanceId: brynDark.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(bryn.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Without Hokusai dye: Brynhildr strips 迅捷 from ['迅捷', '宝具'] and adds 力量
    expect(getEffectiveCardAttributes(s, brynS3.instanceId)).toEqual(['宝具', '力量']);

    // 3. Hokusai plays HOKUSAI_S2 and dyes brynS3 to 迅捷 -> Hokusai colorTokenAttribute wins last!
    const hokusaiS2 = s.cards.find(c => c.ownerPlayerId === hokusai.id && c.definitionId === HOKUSAI_S2)!;
    const hokusaiDark = pickBasic(session, hokusai.id, '力量');
    hokusaiS2.zone = 'hand';
    hokusaiS2.visibility = { scope: 'owner_only', ownerPlayerId: hokusai.id };
    hokusaiDark.zone = 'hand';
    hokusaiDark.visibility = { scope: 'owner_only', ownerPlayerId: hokusai.id };

    s.round.prioritySeat = hokusai.seat;
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'stage_attack_card', cardInstanceId: hokusaiS2.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'stage_attack_card', cardInstanceId: hokusaiDark.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    expect(session.dispatchPlayerAction(hokusai.id, {
      type: 'activate_ability',
      cardInstanceId: hokusaiS2.instanceId,
      abilityId: HOKUSAI_S2_ABILITY,
    }).ok).toBe(true);
    const d1 = s.abilityRuntime!.pendingDecision!;
    expect(d1.candidates).toContain(brynS3.instanceId);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [brynS3.instanceId] }).ok).toBe(true);
    const d2 = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: d2.id, selectedIds: ['迅捷'] }).ok).toBe(true);

    // Close remaining Hokusai token prompts cleanly (also dye hokusaiS2 to 力量)
    for (const [tid, attr] of [[hokusaiS2.instanceId, '力量'], [brynS2.instanceId, '魔术']] as const) {
      const nt = s.abilityRuntime!.pendingDecision;
      if (!nt) break;
      expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: nt.id, selectedIds: [tid] }).ok).toBe(true);
      const na = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: na.id, selectedIds: [attr] }).ok).toBe(true);
    }

    expect(getEffectiveCardAttributes(s, brynS3.instanceId)).toEqual(['迅捷']);
    const restored = restoreMatchSession(session.serializeSession(), auth);
    expect(getEffectiveCardAttributes(restored.state, brynS3.instanceId)).toEqual(['迅捷']);

    // Negative check: extra-granted 宝具 via attributeOverrides on a printed non-宝具 card (hokusaiS2)
    // is NOT stripped when colorTokenAttribute is active alongside Brynhildr/Hokusai handling
    const hokusaiPrinted = restored.state.abilityRuntime!.pack.cards[hokusaiS2.definitionId]!.cardFace.attributes as string[];
    expect(hokusaiPrinted).not.toContain('宝具');
    restored.state.abilityRuntime!.cardState[hokusaiS2.instanceId]!.attributeOverrides = [...hokusaiPrinted, '宝具'];
    expect(getEffectiveCardAttributes(restored.state, hokusaiS2.instanceId)).toEqual(['力量', '宝具']);
  });

  it('Gilles de Rais Ruling B: real Hokusai dyes GILLES_WATER_PLAY to 特殊, native 特殊 hand card qualifies, mid-decision restores succeed, and illegal choices reject', () => {
    const auth = {
      persistenceSecret: 'hokusai-group-d-gilles',
      persistenceScope: 'hokusai-group-d-gilles',
    };
    const session = createMatchSession({
      seed: 20261241,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.gilles',
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
      ],
      humanPlayerIds: [...humans],
      persistenceSecret: auth.persistenceSecret,
      persistenceScope: auth.persistenceScope,
    });
    finishOpening(session);
    clearToPhase(session, 'action');
    const s = session.state;
    const gilles = s.players.find(p => p.servantCardId === 'servant.gilles')!;
    const hokusai = s.players.find(p => p.servantCardId === 'servant.hokusai')!;

    for (const p of s.players) {
      p.locationId = 'miyama_town';
      p.mana = 24;
    }
    initializeActionTurns(s);

    // 1. Gilles plays sc-gilles-1 face-up to attack_area via real confirm_staged_attack
    const waterCard = s.cards.find(c =>
      c.ownerPlayerId === gilles.id &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a => a.id === GILLES_WATER_PLAY),
    )!;
    expect(waterCard).toBeDefined();
    const gillesDark = pickBasic(session, gilles.id, '魔术');
    gillesDark.zone = 'hand';
    gillesDark.visibility = { scope: 'owner_only', ownerPlayerId: gilles.id };

    s.round.prioritySeat = gilles.seat;
    expect(session.dispatchPlayerAction(gilles.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(gilles.id, { type: 'stage_attack_card', cardInstanceId: waterCard.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(gilles.id, { type: 'stage_attack_card', cardInstanceId: gillesDark.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(gilles.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // 2. Hokusai plays HOKUSAI_S2 and dyes waterCard to '特殊' (no direct cardState mutation!)
    const hokusaiS2 = s.cards.find(c => c.ownerPlayerId === hokusai.id && c.definitionId === HOKUSAI_S2)!;
    const hokusaiDark = pickBasic(session, hokusai.id, '力量');
    hokusaiDark.zone = 'hand';
    hokusaiDark.visibility = { scope: 'owner_only', ownerPlayerId: hokusai.id };

    s.round.prioritySeat = hokusai.seat;
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'stage_attack_card', cardInstanceId: hokusaiS2.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'stage_attack_card', cardInstanceId: hokusaiDark.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    expect(session.dispatchPlayerAction(hokusai.id, {
      type: 'activate_ability',
      cardInstanceId: hokusaiS2.instanceId,
      abilityId: HOKUSAI_S2_ABILITY,
    }).ok).toBe(true);
    const hd1 = s.abilityRuntime!.pendingDecision!;
    expect(hd1.candidates).toContain(waterCard.instanceId);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: hd1.id, selectedIds: [waterCard.instanceId] }).ok).toBe(true);
    const hd2 = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: hd2.id, selectedIds: ['特殊'] }).ok).toBe(true);
    for (const [tid, attr] of [[hokusaiS2.instanceId, '力量'], [gilles.id === s.players[0]!.id ? hokusaiS2.instanceId : hokusaiS2.instanceId, '魔术']] as const) {
      const nt = s.abilityRuntime!.pendingDecision;
      if (!nt) break;
      const pickTarget = nt.candidates.includes(tid) ? tid : nt.candidates[0]!;
      expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: nt.id, selectedIds: [pickTarget] }).ok).toBe(true);
      const na = s.abilityRuntime!.pendingDecision!;
      const pickAttr = na.candidates.includes(attr) ? attr : na.candidates[0]!;
      expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: na.id, selectedIds: [pickAttr] }).ok).toBe(true);
    }

    // 3. Gilles has a native 特殊 basic attack and a 魔术 basic attack in hand
    const specHand = pickBasic(session, gilles.id, '特殊');
    const mageHand = pickBasic(session, gilles.id, '魔术', gillesDark.instanceId);
    specHand.zone = 'hand';
    specHand.visibility = { scope: 'owner_only', ownerPlayerId: gilles.id };
    mageHand.zone = 'hand';
    mageHand.visibility = { scope: 'owner_only', ownerPlayerId: gilles.id };

    s.round.prioritySeat = gilles.seat;
    const act = session.dispatchPlayerAction(gilles.id, {
      type: 'activate_ability',
      cardInstanceId: waterCard.instanceId,
      abilityId: GILLES_WATER_PLAY,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    const dTargets = s.abilityRuntime!.pendingDecision!;
    expect(dTargets.candidates).toContain(specHand.instanceId);
    expect(dTargets.candidates).not.toContain(mageHand.instanceId);

    // Mid-decision restore #1 (at target selection) & illegal target rejection
    const restored1 = restoreMatchSession(session.serializeSession(), auth);
    expect(restored1.dispatchPlayerAction(gilles.id, {
      type: 'choose_target',
      decisionId: dTargets.id,
      selectedIds: [mageHand.instanceId],
    }).ok).toBe(false);

    expect(restored1.dispatchPlayerAction(gilles.id, {
      type: 'choose_target',
      decisionId: dTargets.id,
      selectedIds: [specHand.instanceId],
    }).ok).toBe(true);

    // Mid-decision restore #2 (at collapsed color selection) & illegal color rejection
    const dColor = restored1.state.abilityRuntime!.pendingDecision!;
    expect(dColor.candidates).toEqual(['特殊']);
    const restored2 = restoreMatchSession(restored1.serializeSession(), auth);
    expect(restored2.dispatchPlayerAction(gilles.id, {
      type: 'choose_target',
      decisionId: dColor.id,
      selectedIds: ['力量'],
    }).ok).toBe(false);
    expect(restored2.dispatchPlayerAction(gilles.id, {
      type: 'choose_target',
      decisionId: dColor.id,
      selectedIds: ['特殊'],
    }).ok).toBe(true);

    expect(restored2.state.cards.find(c => c.instanceId === specHand.instanceId)?.zone).toBe('attack_area');
    expect(getEffectiveCardAttributes(restored2.state, specHand.instanceId)).toEqual(['特殊']);
  });

  it('superior-firepower: real Hokusai dyes event to 力量, real SUPERIOR_COPY creates temporary copy with qualification=special, restores, and clearing token does not mutate committed history', () => {
    const auth = {
      persistenceSecret: 'hokusai-group-d-superior-firepower',
      persistenceScope: 'hokusai-group-d-superior-firepower',
    };
    const session = createMatchSession({
      seed: 20261242,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
        'servant.tomoe',
      ],
      humanPlayerIds: [...humans],
      persistenceSecret: auth.persistenceSecret,
      persistenceScope: auth.persistenceScope,
    });
    finishOpening(session);
    clearToPhase(session, 'action');
    const s = session.state;
    const p1 = s.players[0]!;
    const round = s.round.roundNumber;
    for (const p of s.players) {
      p.locationId = 'miyama_town';
      p.mana = 24;
    }
    initializeActionTurns(s);

    // 1. Place public SUPERIOR_FIREPOWER event and play HOKUSAI_S2 + strCard (力量) via real confirm_staged_attack
    const ruleId = 'superior-firepower-rule-d';
    s.eventPlacements = [
      {
        eventCardId: SUPERIOR_FIREPOWER,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: ruleId,
        ruleControllerPlayerId: p1.id,
      },
    ];
    const hokusaiS2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === HOKUSAI_S2)!;
    hokusaiS2.zone = 'attack_area';
    hokusaiS2.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[hokusaiS2.instanceId] = { active: true, faceDown: false, playedRound: round };

    const strCard = pickBasic(session, p1.id, '力量');
    const p1Dark = pickBasic(session, p1.id, '迅捷', strCard.instanceId);
    const specCard = pickBasic(session, p1.id, '特殊', strCard.instanceId);
    strCard.zone = 'hand';
    strCard.visibility = { scope: 'owner_only', ownerPlayerId: p1.id };
    p1Dark.zone = 'hand';
    p1Dark.visibility = { scope: 'owner_only', ownerPlayerId: p1.id };

    // Put specCard in attack_area to verify it is NOT offered once event is dyed to 力量
    specCard.zone = 'attack_area';
    specCard.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[specCard.instanceId] = { active: true, faceDown: false, playedRound: round, playedAtSequence: 1 };

    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: strCard.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: p1Dark.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // 2. Real Hokusai dyes SUPERIOR_FIREPOWER placement to '力量'
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: hokusaiS2.instanceId,
      abilityId: HOKUSAI_S2_ABILITY,
    }).ok).toBe(true);
    const eventTarget = encodeColorTokenEventTarget(0, s.eventPlacements[0]!);
    const ed1 = s.abilityRuntime!.pendingDecision!;
    expect(ed1.candidates).toContain(eventTarget);
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: ed1.id, selectedIds: [eventTarget] }).ok).toBe(true);
    const ed2 = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: ed2.id, selectedIds: ['力量'] }).ok).toBe(true);
    for (const [tid, attr] of [[hokusaiS2.instanceId, '魔术'], [specCard.instanceId, '宝具']] as const) {
      const nt = s.abilityRuntime!.pendingDecision;
      if (!nt) break;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: nt.id, selectedIds: [tid] }).ok).toBe(true);
      const na = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: na.id, selectedIds: [attr] }).ok).toBe(true);
    }
    expect(s.eventPlacements[0]!.colorTokenAttribute).toBe('力量');

    // 3. Real SUPERIOR_COPY offers strCard (力量), excludes specCard (特殊), creates copy with qualification='special'
    const legalCopies = session.getPlayerView(p1.id).legalActions.filter(
      a => a.type === 'activate_ability' && a.abilityId === SUPERIOR_COPY,
    );
    const strOffer = legalCopies.find(a => a.eventSource?.attackInstanceId === strCard.instanceId);
    const specOffer = legalCopies.find(a => a.eventSource?.attackInstanceId === specCard.instanceId);
    expect(strOffer).toBeDefined();
    expect(specOffer).toBeUndefined();

    expect(session.dispatchPlayerAction(p1.id, strOffer!).ok).toBe(true);
    const generated = s.cards.find(c =>
      c.ownerPlayerId === p1.id && s.abilityRuntime!.cardState[c.instanceId]?.temporaryAttack?.version === 4,
    )!;
    expect(generated).toBeDefined();
    const receipt = s.abilityRuntime!.events.find(
      e => e.type === 'superior_firepower_copy_created' && e.cardInstanceId === generated.instanceId,
    );
    expect(receipt?.details?.qualification).toBe('special');

    // 4. Restore succeeds, and clearing placement colorTokenAttribute does not retroactively alter committed copy or receipt
    const restored = restoreMatchSession(session.serializeSession(), auth);
    expect(restored.state.cards.some(c => c.instanceId === generated.instanceId && c.zone === 'attack_area')).toBe(true);
    delete restored.state.eventPlacements[0]!.colorTokenAttribute;
    const restoredAfterClear = restoreMatchSession(restored.serializeSession(), auth);
    const receiptAfterClear = restoredAfterClear.state.abilityRuntime!.events.find(
      e => e.type === 'superior_firepower_copy_created' && e.cardInstanceId === generated.instanceId,
    );
    expect(receiptAfterClear?.details?.qualification).toBe('special');
  });
});
