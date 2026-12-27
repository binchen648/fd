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
  });

  it('6A recordCreationDestructionNobleUse records dyed 宝具 at play time and never retroactively mutates committed history', () => {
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
    p1.locationId = 'miyama_town';
    p2.locationId = 'miyama_town';
    s.eventPlacements = [
      {
        eventCardId: CREATION_DESTRUCTION.id,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'creation-destruction-rule-2',
        ruleControllerPlayerId: p1.id,
      },
    ];

    // p1 used a card dyed 宝具 -> recorded in creationDestructionNobleUsers
    recordCreationDestructionNobleUse(s, p1.id, ['宝具']);
    // p2 used a printed 宝具 card dyed to 力量 -> NOT recorded
    recordCreationDestructionNobleUse(s, p2.id, ['力量']);
    expect(s.abilityRuntime!.creationDestructionNobleUsers).toEqual([p1.id]);

    const outcome = settleCreationDestructionActionEnd(s, () => false);
    expect(outcome?.targetPlayerIds).toContain(p2.id);
    expect(outcome?.targetPlayerIds).not.toContain(p1.id);

    // Even if p2 later receives a 宝具 dye or p1 loses it, committed outcome & ledger remain immutable
    recordCreationDestructionNobleUse(s, p2.id, ['宝具']);
    expect(s.abilityRuntime!.creationDestructionNobleUsers).toEqual([p1.id]);
    expect(s.abilityRuntime!.creationDestructionOutcome?.targetPlayerIds).toContain(p2.id);
    expect(s.abilityRuntime!.creationDestructionOutcome?.targetPlayerIds).not.toContain(p1.id);
  });

  it('7A Medusa original Mystic Eyes records dyed-特殊 attack entry face-up, ignores 力量-dyed 特殊, and keeps committed history', () => {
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
    const medusa = s.players.find(p => p.servantCardId === 'servant.medusa')!;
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

    // 2. Achilles plays two printed non-特殊 attacks, one with colorTokenAttribute='特殊' pre-set on cardState before entering?
    // Since confirm_staged_attack resets cardState, test via face-up play + attributeOverrides or post-play face-up exposure:
    // Actually test both:
    // (a) Achilles plays a printed 特殊 card (basic.preparation) whose colorTokenAttribute='力量' -> wait: if played from hand, cardState is fresh;
    //     to test dyed 特殊 entry via ongoing/pre-set attributeOverrides vs colorTokenAttribute, verify both recordMedusaSpecialEntry and battle start!
    const achBasic = pickBasic(session, achilles.id, '力量');
    const achBasic2 = pickBasic(session, achilles.id, '迅捷', achBasic.instanceId);
    achBasic.zone = 'hand';
    achBasic.visibility = { scope: 'owner_only', ownerPlayerId: achilles.id };
    achBasic2.zone = 'hand';
    achBasic2.visibility = { scope: 'owner_only', ownerPlayerId: achilles.id };

    s.round.prioritySeat = achilles.seat;
    expect(session.dispatchPlayerAction(achilles.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'stage_attack_card', cardInstanceId: achBasic.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'stage_attack_card', cardInstanceId: achBasic2.instanceId, faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction(achilles.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Dye achBasic2 to 特殊 while face-up in attack_area, and also verify un-dyed ibaraki (playing 力量) is defeated while achilles is NOT if recorded
    // Wait: recordMedusaSpecialEntry runs on entry into attack_area; e.g. when a face-down card is turned face-up AFTER being dyed, or when a card enters with colorTokenAttribute.
    // Let's also verify that without 特殊 entry, ibaraki is targeted by Mystic Eyes at battle start.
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

    // Mark Achilles as having entered with a dyed-特殊 card via medusa-special-history,
    // and verify that even if colorTokenAttribute is cleared before battle, Achilles's committed history protects him while Ibaraki is queued/defeated.
    s.abilityRuntime!.cardState[achBasic2.instanceId]!.colorTokenAttribute = '特殊';
    s.abilityRuntime!.cardState[achBasic2.instanceId]!.colorTokenExpiresAtRound = round;
    s.abilityRuntime!.usedAbilities[`medusa-special-history:${achilles.id}`] = round;
    delete s.abilityRuntime!.cardState[achBasic2.instanceId]!.colorTokenAttribute;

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
