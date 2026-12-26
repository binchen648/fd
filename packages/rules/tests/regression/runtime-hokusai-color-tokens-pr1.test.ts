import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, calculateCardPower } from '../../src/ability/interpreter';
import { getEffectiveCardAttributes, clearTransientCardTransformState } from '../../src/ability/card-instance-state';
import {
  COLOR_TOKEN_SITUATION_TARGET,
  effectiveSourceAttribute,
  encodeColorTokenEventTarget,
  isColorTokenReplaceableAttribute,
  mapReplaceableAttributes,
  refreshDerivedCardPlayForbids,
} from '../../src/ability/color-token';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { finishOpening, humans, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const HOKUSAI = 'servant.hokusai';
const HOKUSAI_S2 = 'servant.hokusai.skill.sc-hokusai-2';
const HOKUSAI_S2_ABILITY = `${HOKUSAI_S2}.color-tokens`;

function createHokusaiSession() {
  const servants = [
    HOKUSAI,
    'servant.achilles',
    'servant.ibaraki',
    'servant.billy',
    'servant.ozymandias',
    'servant.suzuka',
    'servant.sasaki',
  ];
  const session = createMatchSession({
    seed: 20261225,
    preserveRosterOrder: true,
    startingMasterIds: referenceSevenMasters,
    startingServantIds: servants,
    humanPlayerIds: [...humans],
  });
  finishOpening(session);
  const state = session.state;
  const p1 = state.players[0]!;
  const p2 = state.players[1]!;
  const runtime = state.abilityRuntime!;
  state.round.activePhase = 'action';
  state.round.prioritySeat = p1.seat;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  Object.assign((state as unknown as { modeState: Record<string, unknown> }).modeState, { cardPlayForbids: [], closedLocations: [] });
  runtime.hostRequests = [];
  runtime.responseWindows = [];
  delete runtime.pendingDecision;
  for (const p of state.players) { p.mana = 12; p.locationId = 'magic_workshop'; }
  p1.locationId = 'miyama_town';
  p2.locationId = 'miyama_town';
  expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);

  const s2 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === HOKUSAI_S2)!;
  s2.zone = 'attack_area';
  s2.visibility = { scope: 'public' };
  state.abilityRuntime!.cardState[s2.instanceId] = {
    active: true,
    faceDown: false,
    playedRound: state.round.roundNumber,
  };
  return { session, state, p1, p2, s2 };
}

describe('Hokusai 森罗万象 PR 1: 4-category face-up targets, event/situation rewrites, AST & lifecycle', () => {
  it('exposes all 4 face-up target categories with Chinese labels, excludes hidden targets, and survives window + mid-round restore', () => {
    const { session, state, p1, p2, s2 } = createHokusaiSession();

    // 1. Face-up active attack_area card (p2) + face-down attack_area card (must be excluded)
    const p2Attacks = state.cards.filter(c => c.ownerPlayerId === p2.id && c.zone === 'hand').slice(0, 2);
    const faceUpAttack = p2Attacks[0]!;
    const faceDownAttack = p2Attacks[1]!;
    faceUpAttack.zone = 'attack_area';
    faceUpAttack.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[faceUpAttack.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    faceDownAttack.zone = 'attack_area';
    faceDownAttack.visibility = { scope: 'owner_only', ownerPlayerId: p2.id };
    state.abilityRuntime!.cardState[faceDownAttack.instanceId] = { active: true, faceDown: true, playedRound: state.round.roundNumber };

    // 2. Real match skill visibility (DO NOT mutate visibility.scope to 'public'):
    //    - p2 default master_skill (owner_only in state, face-up by rule) MUST be eligible
    //    - p2 unrevealed servant_skill MUST be excluded
    //    - p2 command_spell MUST be excluded
    const p2MasterSkill = state.cards.find(c =>
      c.ownerPlayerId === p2.id && c.zone === 'skill' &&
      state.abilityRuntime?.pack.cards[c.definitionId]?.cardType === 'master_skill')!;
    const p2ServantSkill = state.cards.find(c =>
      c.ownerPlayerId === p2.id && c.zone === 'skill' &&
      state.abilityRuntime?.pack.cards[c.definitionId]?.cardType === 'servant_skill')!;
    const p2CommandSpell = state.cards.find(c =>
      c.ownerPlayerId === p2.id && c.zone === 'skill' &&
      state.abilityRuntime?.pack.cards[c.definitionId]?.cardType === 'command_spell')!;
    expect(p2MasterSkill.visibility.scope).toBe('owner_only');
    const publicSkill = p2MasterSkill;
    const hiddenSkill = p2ServantSkill;

    // 3. One public event + one hidden event (must be excluded)
    state.eventPlacements = [
      {
        eventCardId: 'event.moon_holy_grail.stand_firm',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        victoryPoints: 3,
      },
      {
        eventCardId: 'event.midsummer.cruise_date',
        locationId: 'shinto',
        visibility: { scope: 'hidden_until_trigger' },
        victoryPoints: 2,
      },
    ];
    // 4. Current situation
    state.currentSituationCardId = 'situation.angra_mainyu_substance';
    state.currentSituationModifiers = [{ sourceId: 'situation.angra_mainyu_substance', targetTag: '魔术', value: 1 }];
    refreshDerivedCardPlayForbids(state);

    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: HOKUSAI_S2_ABILITY,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    const publicEventTarget = encodeColorTokenEventTarget(0, state.eventPlacements[0]!);
    const hiddenEventTarget = encodeColorTokenEventTarget(1, state.eventPlacements[1]!);

    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1.candidates).toContain(faceUpAttack.instanceId);
    expect(d1.candidates).toContain(publicSkill.instanceId);
    expect(d1.candidates).toContain(publicEventTarget);
    expect(d1.candidates).toContain(COLOR_TOKEN_SITUATION_TARGET);
    expect(d1.candidates).not.toContain(faceDownAttack.instanceId);
    expect(d1.candidates).not.toContain(hiddenSkill.instanceId);
    expect(d1.candidates).not.toContain(p2CommandSpell.instanceId);
    expect(d1.candidates).not.toContain(hiddenEventTarget);

    // Check projected Chinese labels for event & situation candidates
    const clientView = session.projectToClientState(p1.id);
    const win = clientView.interactionWindows.find(w => w.id === d1.id)!;
    expect(win.candidates?.find(c => c.id === COLOR_TOKEN_SITUATION_TARGET)?.label).toBe('当前局势：安哥拉·曼纽的实质');
    expect(win.candidates?.find(c => c.id === publicEventTarget)?.label).toBe('事件（深山町）：寸土不让');
    expect(win.candidates?.find(c => c.id === COLOR_TOKEN_SITUATION_TARGET)).toMatchObject({ groupKey: 'situation', groupLabel: '当前局势' });
    expect(win.candidates?.find(c => c.id === publicEventTarget)).toMatchObject({ groupKey: 'events', groupLabel: '公开事件' });
    expect(win.candidates?.find(c => c.id === publicSkill.instanceId)?.groupKey).toMatch(/^player:/);

    // Token 1 -> current situation = 力量
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [COLOR_TOKEN_SITUATION_TARGET] }).ok).toBe(true);
    const d2 = state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d2.id, selectedIds: ['力量'] }).ok).toBe(true);
    expect(state.currentSituationColorToken).toBe('力量');

    // Window-phase serialize/restore
    const restoredWindow = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    const rwState = restoredWindow.state;
    const d3 = rwState.abilityRuntime!.pendingDecision!;
    expect(d3.candidates).not.toContain(COLOR_TOKEN_SITUATION_TARGET);
    expect(d3.candidates).toContain(publicEventTarget);
    expect(d3.candidates).toContain(publicSkill.instanceId);

    // Token 2 -> public event = 魔术
    expect(restoredWindow.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d3.id, selectedIds: [publicEventTarget] }).ok).toBe(true);
    const d4 = rwState.abilityRuntime!.pendingDecision!;
    expect(d4.candidates).not.toContain('力量');
    expect(restoredWindow.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d4.id, selectedIds: ['魔术'] }).ok).toBe(true);
    expect(rwState.eventPlacements[0]!.colorTokenAttribute).toBe('魔术');

    // Token 3 -> public skill card = 宝具
    const d5 = rwState.abilityRuntime!.pendingDecision!;
    expect(restoredWindow.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d5.id, selectedIds: [publicSkill.instanceId] }).ok).toBe(true);
    const d6 = rwState.abilityRuntime!.pendingDecision!;
    expect(restoredWindow.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d6.id, selectedIds: ['宝具'] }).ok).toBe(true);
    expect(rwState.abilityRuntime!.cardState[publicSkill.instanceId]?.colorTokenAttribute).toBe('宝具');
    expect(rwState.abilityRuntime!.pendingDecision).toBeUndefined();

    // Mid-round serialize/restore preserves all 3 colorTokenAttribute locations and client projections
    const restoredMid = restoreMatchSession(JSON.parse(JSON.stringify(restoredWindow.serializeSession())));
    expect(restoredMid.state.currentSituationColorToken).toBe('力量');
    expect(restoredMid.state.eventPlacements[0]!.colorTokenAttribute).toBe('魔术');
    expect(restoredMid.state.abilityRuntime!.cardState[publicSkill.instanceId]?.colorTokenAttribute).toBe('宝具');
    expect(effectiveSourceAttribute(restoredMid.state, publicSkill.instanceId, '力量')).toBe('宝具');

    const midClient = restoredMid.projectToClientState(p1.id);
    const oppClient = restoredMid.projectToClientState(p2.id);
    const thirdSeatClient = restoredMid.projectToClientState(restoredMid.state.players[2]!.id);
    for (const view of [midClient, oppClient, thirdSeatClient]) {
      expect(view.currentSituation?.colorTokenAttribute).toBe('力量');
      expect(view.currentSituation?.effects.some(e => e.label.includes('力量攻击 +1'))).toBe(true);
      expect(view.currentSituation?.effects.some(e => e.label.includes('力量禁用'))).toBe(true);
      expect(view.currentEventPlacements?.find(e => e.visibility === 'public')?.colorTokenAttribute).toBe('魔术');
      expect(view.view.cards.find(c => c.instanceId === publicSkill.instanceId)?.colorTokenAttribute).toBe('宝具');
      expect(view.view.cards.find(c => c.instanceId === hiddenSkill.instanceId)?.colorTokenAttribute).toBeUndefined();
    }

    // Same-round re-activation (e.g., via copied/reset ability use) excludes already-tagged targets AND already-used color tokens (B2)
    delete restoredMid.state.abilityRuntime!.usedAbilities[`${s2.instanceId}:${HOKUSAI_S2_ABILITY}`];
    const react = restoredMid.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: HOKUSAI_S2_ABILITY,
    });
    expect(react.ok, JSON.stringify(react.rejection)).toBe(true);
    const dReCard = restoredMid.state.abilityRuntime!.pendingDecision!;
    expect(dReCard.candidates).not.toContain(COLOR_TOKEN_SITUATION_TARGET);
    expect(dReCard.candidates).not.toContain(publicEventTarget);
    expect(dReCard.candidates).not.toContain(publicSkill.instanceId);
    expect(dReCard.candidates).toContain(faceUpAttack.instanceId);
    expect(restoredMid.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: dReCard.id, selectedIds: [faceUpAttack.instanceId] }).ok).toBe(true);
    const dReAttr = restoredMid.state.abilityRuntime!.pendingDecision!;
    expect(dReAttr.candidates).not.toContain('力量');
    expect(dReAttr.candidates).not.toContain('魔术');
    expect(dReAttr.candidates).not.toContain('宝具');
    expect(dReAttr.candidates).toEqual(['迅捷', '特殊']);
    expect(restoredMid.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: dReAttr.id, selectedIds: ['迅捷'] }).ok).toBe(true);
    const dReDone = restoredMid.state.abilityRuntime!.pendingDecision!;
    expect(restoredMid.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: dReDone.id, selectedIds: ['done'] }).ok).toBe(true);

    // Flipping a tagged skill card face-down IMMEDIATELY deactivates its color token even before clearTransientCardTransformState (B1)
    restoredMid.state.abilityRuntime!.cardState[publicSkill.instanceId]!.faceDown = true;
    expect(effectiveSourceAttribute(restoredMid.state, publicSkill.instanceId, '力量')).toBe('力量');
    expect(restoredMid.projectToClientState(p2.id).view.cards.find(c => c.instanceId === publicSkill.instanceId)?.colorTokenAttribute).toBeUndefined();

    // Face-down / zone-leave cleanup removes stored fields cleanly
    clearTransientCardTransformState(restoredMid.state, publicSkill.instanceId);
    expect(restoredMid.state.abilityRuntime!.cardState[publicSkill.instanceId]?.colorTokenAttribute).toBeUndefined();

    // Round-end rollover clears situation & event color tokens and refreshes forbids
    advanceAbilityPhase(restoredMid.state, 'round_start', restoredMid.state.round.roundNumber + 1);
    expect(restoredMid.state.currentSituationColorToken).toBeUndefined();
    expect(restoredMid.state.eventPlacements[0]!.colorTokenAttribute).toBeUndefined();
  });

  it('enforces stand_firm bidirectional boundaries (1 card gives +2 not +4 and no pair bonus; 2 distinct cards trigger +4 pair bonus)', () => {
    const { state, p1, p2 } = createHokusaiSession();
    state.currentSituationCardId = 'situation.furious';
    state.currentSituationModifiers = [];
    state.eventPlacements = [
      {
        eventCardId: 'event.moon_holy_grail.stand_firm',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        victoryPoints: 3,
        colorTokenAttribute: '力量',
      },
    ];
    advanceAbilityPhase(state, 'battle', state.round.roundNumber);

    // Use real physical basic Strength attack cards from p1's deck/hand so event-rule live-card validation passes
    const strCards = state.cards.filter(c => {
      const def = state.abilityRuntime?.pack.cards[c.definitionId];
      const attrs = def?.cardFace.attributes ?? [];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && attrs.includes('力量');
    }).slice(0, 2);
    expect(strCards).toHaveLength(2);
    for (const c of strCards) {
      c.zone = 'attack_area';
      c.visibility = { scope: 'public' };
      state.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    }

    // 1 Strength attack: should get ONLY +2 (not +4 from duplicate 敏捷/魔术, and NOT +4 pair totalPower!)
    const oneAttack = resolveBattlefield(structuredClone(state), {
      battlefieldId: 'miyama_town',
      participants: [
        { playerId: p1.id, totalPower: 5, attackCards: [{ instanceId: strCards[0]!.instanceId, tags: ['力量'], power: 5 }] },
        { playerId: p2.id, totalPower: 1, attackCards: [{ instanceId: 'atk-p2', tags: ['特殊'], power: 1 }] },
      ],
    });
    const p1One = oneAttack.nextState.battleResults.at(-1)!.participantBreakdowns?.find(b => b.playerId === p1.id)!;
    expect(p1One.effectivePower).toBe(7); // 5 + 2

    // 2 distinct Strength attacks: each gets +2 (+4 card power) AND +4 pair totalPower -> 10 + 4 + 4 = 18
    const twoAttacks = resolveBattlefield(structuredClone(state), {
      battlefieldId: 'miyama_town',
      participants: [
        {
          playerId: p1.id,
          totalPower: 10,
          attackCards: [
            { instanceId: strCards[0]!.instanceId, tags: ['力量'], power: 5 },
            { instanceId: strCards[1]!.instanceId, tags: ['力量'], power: 5 },
          ],
        },
        { playerId: p2.id, totalPower: 1, attackCards: [{ instanceId: 'atk-p2', tags: ['特殊'], power: 1 }] },
      ],
    });
    const p1Two = twoAttacks.nextState.battleResults.at(-1)!.participantBreakdowns?.find(b => b.playerId === p1.id)!;
    expect(p1Two.effectivePower).toBe(18); // 10 + 2 + 2 + 4
  });

  it('deduplicates legacy placement.battleModifiers on remap and applies color tokens to Civilization Ruins & India events', () => {
    const { state, p1, p2 } = createHokusaiSession();
    state.currentSituationModifiers = [];

    // 1. Legacy placement.battleModifiers with two distinct attributes remapped to the same color token -> only +2 once
    state.eventPlacements = [
      {
        eventCardId: 'event.legacy.dual_attr',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        colorTokenAttribute: '力量',
        battleModifiers: [
          { sourceId: 'event.legacy.dual_attr', targetTag: '敏捷', value: 2, condition: 'has_attribute' },
          { sourceId: 'event.legacy.dual_attr', targetTag: '魔术', value: 2, condition: 'has_attribute' },
        ],
      },
    ];
    advanceAbilityPhase(state, 'battle', state.round.roundNumber);
    const legacyCombat = resolveBattlefield(structuredClone(state), {
      battlefieldId: 'miyama_town',
      participants: [
        { playerId: p1.id, totalPower: 5, attackCards: [{ instanceId: 'atk-str', tags: ['力量'], power: 5 }] },
        { playerId: p2.id, totalPower: 1, attackCards: [{ instanceId: 'atk-p2', tags: ['特殊'], power: 1 }] },
      ],
    });
    const p1Legacy = legacyCombat.nextState.battleResults.at(-1)!.participantBreakdowns?.find(b => b.playerId === p1.id)!;
    expect(p1Legacy.effectivePower).toBe(7); // 5 + 2 (NOT 9)

    // 2. Civilization Ruin (harbor: 力量 basePower>=5 -> +4) tagged with 魔术 -> boosts Magic basePower>=5 attack instead
    const magicHigh = state.cards.find(c => c.ownerPlayerId === p1.id && (state.abilityRuntime?.pack.cards[c.definitionId]?.cardFace.basePower ?? 0) >= 5)!;
    const ruinState = structuredClone(state);
    ruinState.eventPlacements = [
      {
        eventCardId: 'event.civilization-ruins.harbor',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        colorTokenAttribute: '魔术',
      },
    ];
    const ruinCombat = resolveBattlefield(ruinState, {
      battlefieldId: 'miyama_town',
      participants: [
        { playerId: p1.id, totalPower: 5, attackCards: [{ instanceId: magicHigh.instanceId, tags: ['魔术'], power: 5 }] },
        { playerId: p2.id, totalPower: 1, attackCards: [{ instanceId: 'atk-p2', tags: ['力量'], power: 1 }] },
      ],
    });
    const p1Ruin = ruinCombat.nextState.battleResults.at(-1)!.participantBreakdowns?.find(b => b.playerId === p1.id)!;
    expect(p1Ruin.effectivePower).toBe(9); // 5 + 4

    // 3. India event (lotus = 力量, age 2 -> X = 5 - 2 = 3) tagged with 魔术 -> boosts Magic regular hand attack instead of Strength
    const indiaState = structuredClone(state);
    (indiaState as unknown as { modeState?: Record<string, unknown> }).modeState ??= {};
    (indiaState as unknown as { modeState: Record<string, unknown> }).modeState.indiaEraCycle = {
      controllerId: p1.id,
      age: 2,
      size: 1,
      cards: [],
    };
    indiaState.abilityRuntime!.attackPlayFacts = [
      {
        instanceId: 'india-magic-atk',
        playerId: p1.id,
        round: indiaState.round.roundNumber,
        regularHand: true,
        faceDown: false,
        definitionId: 'basic.magic.3',
      },
    ];
    indiaState.eventPlacements = [
      {
        eventCardId: 'event.india.lotus.1',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        colorTokenAttribute: '魔术',
      },
    ];
    const indiaCombat = resolveBattlefield(indiaState, {
      battlefieldId: 'miyama_town',
      participants: [
        { playerId: p1.id, totalPower: 3, attackCards: [{ instanceId: 'india-magic-atk', tags: ['魔术'], power: 3 }] },
        { playerId: p2.id, totalPower: 1, attackCards: [{ instanceId: 'atk-p2', tags: ['力量'], power: 1 }] },
      ],
    });
    const p1India = indiaCombat.nextState.battleResults.at(-1)!.participantBreakdowns?.find(b => b.playerId === p1.id)!;
    expect(p1India.effectivePower).toBe(6); // 3 + 3 (from India era value 3 remapped to 魔术)
  });

  it('preserves skill-installed cardPlayForbids on refresh, and handles attributeOverrides stacking + Gilles de Rais edge case', () => {
    const { state, p1, s2 } = createHokusaiSession();

    // Skill-installed forbid must NOT be wiped by refreshDerivedCardPlayForbids
    const mode = ((state as unknown as { modeState?: { cardPlayForbids?: Array<Record<string, unknown>> } }).modeState ??= {});
    mode.cardPlayForbids = [{ sourceId: 'skill-custom', sourceType: 'skill', attribute: '特殊', rule: 'play_card_attribute' }];
    state.currentSituationCardId = 'situation.angra_mainyu_substance'; // forbids 宝具
    state.currentSituationColorToken = '力量';
    refreshDerivedCardPlayForbids(state);

    expect(mode.cardPlayForbids).toContainEqual({ sourceId: 'skill-custom', sourceType: 'skill', attribute: '特殊', rule: 'play_card_attribute' });
    expect(mode.cardPlayForbids).toContainEqual({
      sourceId: 'situation.angra_mainyu_substance',
      sourceType: 'situation',
      attribute: '力量',
      rule: 'situation_play_forbid',
    });
    expect(mode.cardPlayForbids.some(e => e.sourceType === 'situation' && e.attribute === '宝具')).toBe(false);

    // Extra granted attribute in attributeOverrides is preserved alongside colorTokenAttribute
    // s2 printed = ['魔术']
    state.abilityRuntime!.cardState[s2.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
      attributeOverrides: ['魔术', '宝具'], // extra granted 宝具
      colorTokenAttribute: '力量',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };
    expect(getEffectiveCardAttributes(state, s2.instanceId)).toEqual(['力量', '宝具']);

    // Alias difference (魔法 vs 魔术) is NOT treated as an extra granted attribute
    state.abilityRuntime!.cardState[s2.instanceId]!.attributeOverrides = ['魔法'];
    expect(getEffectiveCardAttributes(state, s2.instanceId)).toEqual(['力量']);

    // Gilles de Rais case: printed ['魔术', '宝具'] with '宝具' removed via attributeOverrides=['魔术'], then tagged with 【宝具】
    const npCard = state.cards.find(c => {
      const attrs = state.abilityRuntime?.pack.cards[c.definitionId]?.cardFace.attributes ?? [];
      return c.ownerPlayerId === p1.id && attrs.includes('宝具') && attrs.length >= 2;
    });
    if (npCard) {
      npCard.zone = 'attack_area';
      npCard.visibility = { scope: 'public' };
      const nonNp = (state.abilityRuntime!.pack.cards[npCard.definitionId]!.cardFace.attributes ?? []).filter(a => a !== '宝具');
      state.abilityRuntime!.cardState[npCard.instanceId] = {
        active: true,
        faceDown: false,
        playedRound: state.round.roundNumber,
        attributeOverrides: nonNp,
        colorTokenAttribute: '宝具',
        colorTokenExpiresAtRound: state.round.roundNumber,
      };
      expect(getEffectiveCardAttributes(state, npCard.instanceId)).toEqual(['宝具']);
    }

    // Shared predicate never touches non-attribute tags
    expect(isColorTokenReplaceableAttribute('宝具')).toBe(true);
    expect(isColorTokenReplaceableAttribute('敏捷')).toBe(true);
    expect(isColorTokenReplaceableAttribute('same_attribute')).toBe(false);
    expect(mapReplaceableAttributes(['敏捷', 'same_attribute', '魔术'], '力量')).toEqual(['力量', 'same_attribute']);

    // calculateCardPower remains safe with colorTokenAttribute
    expect(calculateCardPower(state, s2.instanceId).value).toBeGreaterThanOrEqual(0);
  });

  it('does not attach groupKey/groupLabel or leak card identity for opponent hidden hand, face-down board, or unrevealed skill cards', () => {
    const session = createMatchSession({
      seed: 20261226,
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
    const state = session.state;
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    const ownHand = state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    const oppHand = state.cards.find(c => c.ownerPlayerId === p2.id && c.zone === 'hand')!;
    const oppFaceDownBoard = state.cards.find(c => c.ownerPlayerId === p2.id && c.zone === 'deck')!;
    oppFaceDownBoard.zone = 'attack_area';
    oppFaceDownBoard.visibility = { scope: 'owner_only', ownerPlayerId: p2.id };
    state.abilityRuntime!.cardState[oppFaceDownBoard.instanceId] = { active: true, faceDown: true };

    const oppUnrevealedSkill = state.cards.find(c => c.ownerPlayerId === p2.id && c.zone === 'skill')!;
    oppUnrevealedSkill.visibility = { scope: 'owner_only', ownerPlayerId: p2.id };
    state.abilityRuntime!.cardState[oppUnrevealedSkill.instanceId] = { active: false, faceDown: true };

    const oppPublicBoard = state.cards.find(c => c.ownerPlayerId === p2.id && c.zone === 'deck' && c.instanceId !== oppFaceDownBoard.instanceId)!;
    oppPublicBoard.zone = 'attack_area';
    oppPublicBoard.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[oppPublicBoard.instanceId] = { active: true, faceDown: false };

    const candidates = [ownHand.instanceId, oppHand.instanceId, oppFaceDownBoard.instanceId, oppUnrevealedSkill.instanceId, oppPublicBoard.instanceId];
    state.abilityRuntime!.pendingDecision = {
      id: 'privacy-group-check-1',
      controllerId: p1.id,
      target: { id: 'privacy_target', type: 'card', count: 1 },
      candidates,
      min: 1,
      max: 1,
      interaction: { kind: 'card_choice' } as never,
      remainingEffects: [],
      context: { controllerId: p1.id, sourceCardId: ownHand.instanceId, abilityId: 'privacy.check', variables: {}, selections: {} },
    };

    const view = session.projectToClientState(p1.id);
    const win = view.interactionWindows.find(w => w.id === 'privacy-group-check-1')!;
    const byId = new Map((win.candidates ?? []).map(c => [c.id, c]));

    // Own hand and opponent public face-up board card get player:<id> groupKey/groupLabel
    expect(byId.get(ownHand.instanceId)?.groupKey).toBe(`player:${p1.id}`);
    expect(byId.get(ownHand.instanceId)?.groupLabel).toContain('你');
    expect(byId.get(oppPublicBoard.instanceId)?.groupKey).toBe(`player:${p2.id}`);

    // Opponent hidden hand, face-down board, and unrevealed skill MUST NOT leak groupKey/groupLabel
    for (const hiddenId of [oppHand.instanceId, oppFaceDownBoard.instanceId, oppUnrevealedSkill.instanceId]) {
      const cand = byId.get(hiddenId);
      expect(cand).toBeDefined();
      expect(cand?.groupKey).toBeUndefined();
      expect(cand?.groupLabel).toBeUndefined();
    }
  });
});
