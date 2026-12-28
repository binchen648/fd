import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import {
  advanceAbilityPhase,
  initializeActionTurns,
} from '../../src/ability/interpreter';
import {
  CREATION_DESTRUCTION,
  creationDestructionAttackBonus,
  recordCreationDestructionNobleUse,
  settleCreationDestructionActionEnd,
} from '../../src/ability/event-creation-destruction';
import {
  ETERNAL_ICE_FLAME,
  eternalIceFlameAttackBonus,
} from '../../src/ability/event-eternal-ice-flame';
import { cardBattleEnvironment } from '../../src/core/combat-resolver';
import { humans, referenceSevenMasters, finishOpening } from '../acceptance/seven-roster-test-helpers';
import { encodeColorTokenEventTarget } from '../../src/ability/color-token';

const HOKUSAI_S2 = 'servant.hokusai.skill.sc-hokusai-2';
const HOKUSAI_S2_ABILITY = `${HOKUSAI_S2}.color-tokens`;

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
  const mode = (s as unknown as { modeState?: Record<string, unknown> }).modeState;
  if (mode) {
    delete mode.roundOpening;
    delete mode.matchReveal;
    delete mode.preparationUpkeepRound;
    delete mode.actionTurns;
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

describe('Hokusai color token Group C: India Lostbelt events (6A) & Medusa / highest-NP (7A)', () => {
  it('6A creationDestructionAttackBonus & eternalIceFlameAttackBonus evaluate live dyed attributes without mutating history', () => {
    const session = createMatchSession({
      seed: 20261228,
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
    });
    finishOpening(session);
    clearToPhase(session, 'action');
    const s = session.state;
    const p1 = s.players[0]!;
    const round = s.round.roundNumber;
    p1.locationId = 'miyama_town';
    p1.mana = 24;
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    const p2 = s.players[1]!;
    p2.locationId = 'miyama_town';
    p2.mana = 24;

    const strCard = pickBasic(session, p1.id, '力量');
    const p1Dark = pickBasic(session, p1.id, '迅捷', strCard.instanceId);
    strCard.zone = 'hand';
    strCard.visibility = { scope: 'owner_only', ownerPlayerId: p1.id };
    p1Dark.zone = 'hand';
    p1Dark.visibility = { scope: 'owner_only', ownerPlayerId: p1.id };

    const p2Str = pickBasic(session, p2.id, '力量');
    const p2Dark = pickBasic(session, p2.id, '迅捷', p2Str.instanceId);
    p2Str.zone = 'hand';
    p2Str.visibility = { scope: 'owner_only', ownerPlayerId: p2.id };
    p2Dark.zone = 'hand';
    p2Dark.visibility = { scope: 'owner_only', ownerPlayerId: p2.id };

    s.eventPlacements = [
      {
        eventCardId: CREATION_DESTRUCTION.id,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'creation-destruction-rule-1',
        ruleControllerPlayerId: p1.id,
      },
    ];
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: strCard.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: p1Dark.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p2.id, { type: 'stage_attack_card', cardInstanceId: p2Str.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p2.id, { type: 'stage_attack_card', cardInstanceId: p2Dark.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p2.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Mark regularHand: true on the real attackPlayFacts entries (normally set when Peperoncino's EraCycle is active)
    for (const fact of s.abilityRuntime!.attackPlayFacts ?? []) {
      if (fact.instanceId === strCard.instanceId || fact.instanceId === p2Str.instanceId) {
        fact.regularHand = true;
      }
    }

    // Baseline (undye): 力量 gets +4 from Creation/Destruction and +2 from Eternal Ice Flame; 特殊 gets 0 from both.
    expect(creationDestructionAttackBonus(s, p1.id, strCard.instanceId, ['力量'])).toBe(4);
    expect(creationDestructionAttackBonus(s, p1.id, strCard.instanceId, ['特殊'])).toBe(0);
    expect(eternalIceFlameAttackBonus(s, p1.id, ['力量'])).toBe(2);
    expect(eternalIceFlameAttackBonus(s, p1.id, ['特殊'])).toBe(0);
    expect(eternalIceFlameAttackBonus(s, p1.id, ['敏捷'])).toBe(2);
    expect(eternalIceFlameAttackBonus(s, p1.id, ['魔法'])).toBe(2);

    // Dye strCard (力量) -> 特殊: loses both bonuses; dye p2Str (力量) -> 敏捷 (alias of 迅捷): retains both bonuses via computeCombatModifiers
    s.abilityRuntime!.cardState[strCard.instanceId]!.colorTokenAttribute = '特殊';
    s.abilityRuntime!.cardState[strCard.instanceId]!.colorTokenExpiresAtRound = round;
    s.abilityRuntime!.cardState[p2Str.instanceId]!.colorTokenAttribute = '敏捷';
    s.abilityRuntime!.cardState[p2Str.instanceId]!.colorTokenExpiresAtRound = round;

    // Only p2Str (dyed 敏捷) receives +4 from CREATION_DESTRUCTION; strCard (dyed 特殊) receives 0
    expect(cardBattleEnvironment(s, 'miyama_town', p1.id, strCard.instanceId).rows.filter(r => r.payload?.sourceId === CREATION_DESTRUCTION.id)).toEqual([]);
    expect(cardBattleEnvironment(s, 'miyama_town', p2.id, p2Str.instanceId).rows.filter(r => r.payload?.sourceId === CREATION_DESTRUCTION.id).map(r => r.value)).toEqual([4]);

    s.eventPlacements = [
      {
        eventCardId: ETERNAL_ICE_FLAME.id,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'eternal-ice-flame-rule-1',
        ruleControllerPlayerId: p1.id,
      },
    ];
    // Only p2Str (dyed 敏捷 -> 迅捷) receives +2 from ETERNAL_ICE_FLAME; strCard (dyed 特殊) receives 0
    expect(cardBattleEnvironment(s, 'miyama_town', p1.id, strCard.instanceId).rows.filter(r => r.payload?.sourceId === ETERNAL_ICE_FLAME.id)).toEqual([]);
    expect(cardBattleEnvironment(s, 'miyama_town', p2.id, p2Str.instanceId).rows.filter(r => r.payload?.sourceId === ETERNAL_ICE_FLAME.id).map(r => r.value)).toEqual([2]);

    // Real event-placement dyeing via Hokusai S2 (dyeing the event card itself, not the attack cards):
    delete s.abilityRuntime!.cardState[strCard.instanceId]!.colorTokenAttribute;
    delete s.abilityRuntime!.cardState[p2Str.instanceId]!.colorTokenAttribute;

    // 1) Dye CREATION_DESTRUCTION placement to '力量': printed exclusion '特殊' becomes '力量',
    //    so undyed 力量 (strCard) now gets 0, while a 特殊 attack gets +4!
    s.eventPlacements = [
      {
        eventCardId: CREATION_DESTRUCTION.id,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'creation-destruction-rule-1b',
        ruleControllerPlayerId: p1.id,
      },
    ];
    const hokusaiS2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === HOKUSAI_S2)!;
    hokusaiS2.zone = 'attack_area';
    hokusaiS2.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[hokusaiS2.instanceId] = { active: true, faceDown: false, playedRound: round };
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: hokusaiS2.instanceId,
      abilityId: HOKUSAI_S2_ABILITY,
    }).ok).toBe(true);
    const cdTarget = encodeColorTokenEventTarget(0, s.eventPlacements[0]!);
    const d1 = s.abilityRuntime!.pendingDecision!;
    expect(d1.candidates).toContain(cdTarget);
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [cdTarget] }).ok).toBe(true);
    const d2 = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d2.id, selectedIds: ['力量'] }).ok).toBe(true);
    expect(s.eventPlacements[0]!.colorTokenAttribute).toBe('力量');

    // Now strCard (力量) is excluded by dyed event -> 0; p2Str dyed to 特殊 is NOT excluded -> +4!
    s.abilityRuntime!.cardState[p2Str.instanceId]!.colorTokenAttribute = '特殊';
    s.abilityRuntime!.cardState[p2Str.instanceId]!.colorTokenExpiresAtRound = round;
    expect(cardBattleEnvironment(s, 'miyama_town', p1.id, strCard.instanceId).rows.filter(r => r.payload?.sourceId === CREATION_DESTRUCTION.id)).toEqual([]);
    expect(cardBattleEnvironment(s, 'miyama_town', p2.id, p2Str.instanceId).rows.filter(r => r.payload?.sourceId === CREATION_DESTRUCTION.id).map(r => r.value)).toEqual([4]);

    // 2) Dye ETERNAL_ICE_FLAME placement to '特殊': printed '力量/迅捷/魔术' all become '特殊',
    //    so undyed 力量 (strCard) now gets 0, while p2Str (dyed 特殊) gets +2!
    s.eventPlacements = [
      {
        eventCardId: ETERNAL_ICE_FLAME.id,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'eternal-ice-flame-rule-1b',
        ruleControllerPlayerId: p1.id,
        colorTokenAttribute: '特殊',
      },
    ];
    expect(cardBattleEnvironment(s, 'miyama_town', p1.id, strCard.instanceId).rows.filter(r => r.payload?.sourceId === ETERNAL_ICE_FLAME.id)).toEqual([]);
    expect(cardBattleEnvironment(s, 'miyama_town', p2.id, p2Str.instanceId).rows.filter(r => r.payload?.sourceId === ETERNAL_ICE_FLAME.id).map(r => r.value)).toEqual([2]);
  });

  it('6A recordCreationDestructionNobleUse reads dyed event placement at play time and never retroactively mutates committed history', () => {
    const session = createMatchSession({
      seed: 20261229,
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
    });
    finishOpening(session);
    clearToPhase(session, 'action');
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    const p3 = s.players[2]!;
    p1.locationId = 'miyama_town';
    p2.locationId = 'miyama_town';
    p3.locationId = 'miyama_town';
    s.eventPlacements = [
      {
        eventCardId: CREATION_DESTRUCTION.id,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'creation-destruction-rule-2',
        ruleControllerPlayerId: p1.id,
        colorTokenAttribute: '力量',
      },
    ];

    // Event placement is dyed to 力量 (so printed 宝具 -> 力量):
    // p1 used a 力量 card -> recorded in creationDestructionNobleUsers; p2 used 宝具 (not matching dyed 力量) -> NOT recorded
    recordCreationDestructionNobleUse(s, p1.id, ['力量']);
    recordCreationDestructionNobleUse(s, p2.id, ['宝具']);
    expect(s.abilityRuntime!.creationDestructionNobleUsers).toEqual([p1.id]);

    const outcome = settleCreationDestructionActionEnd(s, () => false);
    expect(outcome?.targetPlayerIds).toContain(p2.id);
    expect(outcome?.targetPlayerIds).not.toContain(p1.id);

    // Even if the event placement color token is later removed or p2 plays 力量 after settlement,
    // committed outcome & ledger remain immutable
    delete s.eventPlacements[0]!.colorTokenAttribute;
    recordCreationDestructionNobleUse(s, p2.id, ['宝具']);
    recordCreationDestructionNobleUse(s, p3.id, ['宝具']);
    expect(s.abilityRuntime!.creationDestructionNobleUsers).toEqual([p1.id]);
    expect(s.abilityRuntime!.creationDestructionOutcome?.targetPlayerIds).toContain(p2.id);
    expect(s.abilityRuntime!.creationDestructionOutcome?.targetPlayerIds).not.toContain(p1.id);
  });

  it('7A Medusa original Mystic Eyes: real Hokusai dye on face-up attack triggers real recordMedusaSpecialEntry, keeps committed history, and survives restore', () => {
    const auth = {
      persistenceSecret: 'hokusai-group-c-medusa',
      persistenceScope: 'hokusai-group-c-medusa',
    };
    const session = createMatchSession({
      seed: 20261230,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.medusa',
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
    const medusa = s.players.find(p => p.servantCardId === 'servant.medusa')!;
    const hokusai = s.players.find(p => p.servantCardId === 'servant.hokusai')!;
    const achilles = s.players.find(p => p.servantCardId === 'servant.achilles')!;
    const ibaraki = s.players.find(p => p.servantCardId === 'servant.ibaraki')!;
    const round = s.round.roundNumber;

    for (const p of s.players) {
      p.locationId = [medusa.id, achilles.id, ibaraki.id].includes(p.id) ? 'miyama_town' : 'magic_workshop';
      p.mana = 24;
    }
    initializeActionTurns(s);

    // 1. Medusa plays and arms sc-medusa-2.petrifying-mystic-eyes
    const eyesCard = s.cards.find(c => c.ownerPlayerId === medusa.id && c.definitionId === 'servant.medusa.skill.sc-medusa-2')!;
    const medusaBasic = pickBasic(session, medusa.id, '迅捷');
    eyesCard.zone = 'hand';
    eyesCard.visibility = { scope: 'owner_only', ownerPlayerId: medusa.id };
    medusaBasic.zone = 'hand';
    medusaBasic.visibility = { scope: 'owner_only', ownerPlayerId: medusa.id };

    s.round.prioritySeat = medusa.seat;
    expect(session.dispatchPlayerAction(medusa.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(medusa.id, { type: 'stage_attack_card', cardInstanceId: eyesCard.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(medusa.id, { type: 'stage_attack_card', cardInstanceId: medusaBasic.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(medusa.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(medusa.id, {
      type: 'activate_ability',
      cardInstanceId: eyesCard.instanceId,
      abilityId: 'sc-medusa-2.petrifying-mystic-eyes',
    }).ok).toBe(true);

    // 2. Achilles & Ibaraki both play non-特殊 attacks (no medusa-special-history recorded yet)
    const achBasic = pickBasic(session, achilles.id, '力量');
    const achBasic2 = pickBasic(session, achilles.id, '迅捷', achBasic.instanceId);
    achBasic.zone = 'hand';
    achBasic.visibility = { scope: 'owner_only', ownerPlayerId: achilles.id };
    achBasic2.zone = 'hand';
    achBasic2.visibility = { scope: 'owner_only', ownerPlayerId: achilles.id };

    s.round.prioritySeat = achilles.seat;
    expect(session.dispatchPlayerAction(achilles.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'stage_attack_card', cardInstanceId: achBasic.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'stage_attack_card', cardInstanceId: achBasic2.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(s.abilityRuntime!.usedAbilities[`medusa-special-history:${achilles.id}`]).toBeUndefined();

    const ibarBasic = pickBasic(session, ibaraki.id, '力量');
    const ibarBasic2 = pickBasic(session, ibaraki.id, '迅捷', ibarBasic.instanceId);
    ibarBasic.zone = 'hand';
    ibarBasic.visibility = { scope: 'owner_only', ownerPlayerId: ibaraki.id };
    ibarBasic2.zone = 'hand';
    ibarBasic2.visibility = { scope: 'owner_only', ownerPlayerId: ibaraki.id };

    s.round.prioritySeat = ibaraki.seat;
    expect(session.dispatchPlayerAction(ibaraki.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(ibaraki.id, { type: 'stage_attack_card', cardInstanceId: ibarBasic.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(ibaraki.id, { type: 'stage_attack_card', cardInstanceId: ibarBasic2.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(ibaraki.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(s.abilityRuntime!.usedAbilities[`medusa-special-history:${ibaraki.id}`]).toBeUndefined();

    // 3. Hokusai plays HOKUSAI_S2 face-up to attack_area, activates real color-tokens ability,
    //    and dyes Achilles's face-up attack to '特殊'
    //    -> engine itself calls recordMedusaSpecialEntry and writes medusa-special-history:achilles (no manual writes!)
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
    const hd1 = s.abilityRuntime!.pendingDecision!;
    expect(hd1.candidates).toContain(achBasic.instanceId);
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: hd1.id, selectedIds: [achBasic.instanceId] }).ok).toBe(true);
    const hd2 = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: hd2.id, selectedIds: ['特殊'] }).ok).toBe(true);

    expect(s.abilityRuntime!.usedAbilities[`medusa-special-history:${achilles.id}`]).toBe(round);
    expect(s.abilityRuntime!.usedAbilities[`medusa-special-history:${ibaraki.id}`]).toBeUndefined();

    // Finish Hokusai's remaining color-token decisions cleanly (without touching ibaraki) before advancing phase
    for (const [targetId, attr] of [[hokusaiS2.instanceId, '力量'], [medusaBasic.instanceId, '魔术']] as const) {
      const nextTarget = s.abilityRuntime!.pendingDecision;
      if (!nextTarget) break;
      expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: nextTarget.id, selectedIds: [targetId] }).ok).toBe(true);
      const nextAttr = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(hokusai.id, { type: 'choose_target', decisionId: nextAttr.id, selectedIds: [attr] }).ok).toBe(true);
    }

    // Even if colorTokenAttribute is cleared before battle, Achilles's committed history protects him while Ibaraki is queued for defeat
    delete s.abilityRuntime!.cardState[achBasic.instanceId]!.colorTokenAttribute;

    advanceAbilityPhase(s, 'battle', round);
    const pendingDefeats = s.abilityRuntime!.pendingPreBattleDefeats ?? [];
    expect(pendingDefeats.some(d =>
      d.controllerId === medusa.id &&
      d.targetPlayerIds.includes(ibaraki.id) &&
      !d.targetPlayerIds.includes(achilles.id),
    )).toBe(true);
    const restored = restoreMatchSession(session.serializeSession(), auth);
    expect(restored.state.abilityRuntime!.pendingPreBattleDefeats?.some(d =>
      d.controllerId === medusa.id &&
      d.targetPlayerIds.includes(ibaraki.id) &&
      !d.targetPlayerIds.includes(achilles.id),
    )).toBe(true);
  });

  it('7A highestOwnPaidNpAtBattle: dyed-宝具 basic attack qualifies as highest-cost NP in battle while printed 宝具 dyed away does not', () => {
    const session = createMatchSession({
      seed: 20261231,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.artoria-alt',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
        'servant.tomoe',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    clearToPhase(session, 'action');
    const s = session.state;
    const alt = s.players.find(p => p.servantCardId === 'servant.artoria-alt')!;
    const achilles = s.players.find(p => p.servantCardId === 'servant.achilles')!;
    const round = s.round.roundNumber;

    for (const p of s.players) {
      p.locationId = [alt.id, achilles.id].includes(p.id) ? 'miyama_town' : 'magic_workshop';
      p.mana = 24;
    }
    initializeActionTurns(s);

    const altBloomSkill = s.cards.find(c => c.ownerPlayerId === alt.id && c.definitionId === 'servant.artoria-alt.skill.sc-artoria-alt-3')!;
    altBloomSkill.zone = 'skill';
    altBloomSkill.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[altBloomSkill.instanceId] = { active: true, faceDown: false, playedRound: round };

    // Artoria Alter plays a >=1-cost non-宝具 basic attack (dyed 宝具 after play)
    const altBasic = s.cards.filter(c => {
      if (c.ownerPlayerId !== alt.id || !['hand', 'deck'].includes(c.zone)) return false;
      const def = s.abilityRuntime!.pack.cards[c.definitionId];
      return def?.cardType === 'basic_attack' && !(def.cardFace.attributes as string[]).includes('宝具') && Number(def.cardFace.cost) >= 1;
    }).sort((a, b) => Number(s.abilityRuntime!.pack.cards[b.definitionId]!.cardFace.cost) - Number(s.abilityRuntime!.pack.cards[a.definitionId]!.cardFace.cost))[0]!;
    expect(altBasic).toBeDefined();
    altBasic.zone = 'hand';
    altBasic.visibility = { scope: 'owner_only', ownerPlayerId: alt.id };
    const altBasic2 = pickBasic(session, alt.id, '迅捷', altBasic.instanceId);
    altBasic2.zone = 'hand';
    altBasic2.visibility = { scope: 'owner_only', ownerPlayerId: alt.id };

    s.round.prioritySeat = alt.seat;
    expect(session.dispatchPlayerAction(alt.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(alt.id, { type: 'stage_attack_card', cardInstanceId: altBasic.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(alt.id, { type: 'stage_attack_card', cardInstanceId: altBasic2.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(alt.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Dye altBasic (paid 3 mana) to 宝具
    s.abilityRuntime!.cardState[altBasic.instanceId]!.colorTokenAttribute = '宝具';
    s.abilityRuntime!.cardState[altBasic.instanceId]!.colorTokenExpiresAtRound = round;

    // Achilles plays 2 basic attacks (lower cost than altBasic)
    const achBasic = s.cards.filter(c => {
      if (c.ownerPlayerId !== achilles.id || !['hand', 'deck'].includes(c.zone)) return false;
      const def = s.abilityRuntime!.pack.cards[c.definitionId];
      return def?.cardType === 'basic_attack' && !(def.cardFace.attributes as string[]).includes('宝具');
    }).sort((a, b) => Number(s.abilityRuntime!.pack.cards[a.definitionId]!.cardFace.cost) - Number(s.abilityRuntime!.pack.cards[b.definitionId]!.cardFace.cost))[0]!;
    const achBasic2 = pickBasic(session, achilles.id, '迅捷', achBasic.instanceId);
    achBasic.zone = 'hand';
    achBasic.visibility = { scope: 'owner_only', ownerPlayerId: achilles.id };
    achBasic2.zone = 'hand';
    achBasic2.visibility = { scope: 'owner_only', ownerPlayerId: achilles.id };

    s.round.prioritySeat = achilles.seat;
    expect(session.dispatchPlayerAction(achilles.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'stage_attack_card', cardInstanceId: achBasic.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'stage_attack_card', cardInstanceId: achBasic2.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // In battle phase, Artoria Alter's sc-artoria-alt-3.noble-bloom is legal because her dyed-宝具 basic (cost 3) is the highest paid NP in battle
    advanceAbilityPhase(s, 'battle', round);
    s.round.prioritySeat = alt.seat;
    const bloomAction = session.getPlayerView(alt.id).legalActions.find(
      a => a.type === 'activate_ability' && a.abilityId === 'sc-artoria-alt-3.noble-bloom',
    );
    expect(bloomAction).toBeDefined();

    // If altBasic is instead dyed away from 宝具 (e.g. to 力量), sc-artoria-alt-3.noble-bloom is no longer legal
    s.abilityRuntime!.cardState[altBasic.instanceId]!.colorTokenAttribute = '力量';
    const bloomAfter = session.getPlayerView(alt.id).legalActions.find(
      a => a.type === 'activate_ability' && a.abilityId === 'sc-artoria-alt-3.noble-bloom',
    );
    expect(bloomAfter).toBeUndefined();
  });
});
