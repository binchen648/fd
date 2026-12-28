import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { SUPERIOR_FIREPOWER, superiorFirepowerTargetIds } from '../../src/ability/superior-firepower';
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
  it('Brynhildr Ruling B: brynMultiplier transforms 迅捷->力量 when undyed, and Hokusai colorTokenAttribute wins last when dyed to 迅捷', () => {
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
    const round = s.round.roundNumber;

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

    // Close remaining Hokusai token prompts cleanly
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
  });

  it('Gilles de Rais Ruling B: dyeing GILLES_WATER_PLAY card to 宝具 rewrites target filter and collapses 力量/迅捷 options to 宝具', () => {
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
    });
    finishOpening(session);
    clearToPhase(session, 'action');
    const s = session.state;
    const gilles = s.players.find(p => p.servantCardId === 'servant.gilles')!;
    const round = s.round.roundNumber;

    for (const p of s.players) {
      p.locationId = 'miyama_town';
      p.mana = 24;
    }
    initializeActionTurns(s);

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
    const st1 = session.dispatchPlayerAction(gilles.id, { type: 'stage_attack_card', cardInstanceId: waterCard.instanceId, faceDown: false });
    expect(st1.ok, JSON.stringify(st1.rejection)).toBe(true);
    expect(session.dispatchPlayerAction(gilles.id, { type: 'stage_attack_card', cardInstanceId: gillesDark.instanceId, faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction(gilles.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    s.abilityRuntime!.cardState[waterCard.instanceId] = {
      ...s.abilityRuntime!.cardState[waterCard.instanceId]!,
      colorTokenAttribute: '宝具',
      colorTokenExpiresAtRound: round,
    };

    // Put one 宝具 hand card and one 魔术 hand card in Gilles's hand
    const npHand = s.cards.find(c =>
      c.ownerPlayerId === gilles.id &&
      c.instanceId !== waterCard.instanceId &&
      (s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes as string[] | undefined)?.includes('宝具'),
    )!;
    const mageHand = pickBasic(session, gilles.id, '魔术');
    npHand.zone = 'hand';
    npHand.visibility = { scope: 'owner_only', ownerPlayerId: gilles.id };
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
    expect(dTargets.candidates).toContain(npHand.instanceId);
    expect(dTargets.candidates).not.toContain(mageHand.instanceId);

    expect(session.dispatchPlayerAction(gilles.id, {
      type: 'choose_target',
      decisionId: dTargets.id,
      selectedIds: [npHand.instanceId],
    }).ok).toBe(true);

    const dColor = s.abilityRuntime!.pendingDecision!;
    expect(dColor.candidates).toEqual(['宝具']);
    expect(session.dispatchPlayerAction(gilles.id, {
      type: 'choose_target',
      decisionId: dColor.id,
      selectedIds: ['宝具'],
    }).ok).toBe(true);

    expect(s.cards.find(c => c.instanceId === npHand.instanceId)?.zone).toBe('attack_area');
    expect(getEffectiveCardAttributes(s, npHand.instanceId)).toEqual(['力量', '宝具']);
  });

  it('superior-firepower reads dyed event placement attribute (力量) and ignores undyed 特殊 when dyed', () => {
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
    });
    finishOpening(session);
    clearToPhase(session, 'action');
    const s = session.state;
    const p1 = s.players[0]!;
    const round = s.round.roundNumber;
    p1.locationId = 'miyama_town';
    p1.mana = 24;
    initializeActionTurns(s);

    const strCard = pickBasic(session, p1.id, '力量');
    const specCard = pickBasic(session, p1.id, '特殊', strCard.instanceId);
    strCard.zone = 'attack_area';
    strCard.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[strCard.instanceId] = { active: true, faceDown: false, playedRound: round };
    specCard.zone = 'attack_area';
    specCard.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[specCard.instanceId] = { active: true, faceDown: false, playedRound: round };

    const ruleId = 'superior-firepower-rule-d';
    s.eventPlacements = [
      {
        eventCardId: SUPERIOR_FIREPOWER,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: ruleId,
        ruleControllerPlayerId: p1.id,
        colorTokenAttribute: '力量',
      },
    ];

    const targets = superiorFirepowerTargetIds(
      s,
      p1.id,
      ruleId,
      id => s.abilityRuntime!.pack.cards[s.cards.find(c => c.instanceId === id)!.definitionId]?.cardType === 'basic_attack',
      id => getEffectiveCardAttributes(s, id),
    );
    expect(targets).toContain(strCard.instanceId);
    expect(targets).not.toContain(specCard.instanceId);
  });
});
