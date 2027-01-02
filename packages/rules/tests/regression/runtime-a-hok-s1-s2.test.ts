import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const hokS1Id = 'servant.hokusai.skill.sc-hokusai-1';
const hokS2Id = 'servant.hokusai.skill.sc-hokusai-2';
const foreignerId = 'card.x-foreigner';

function makeHokusaiArchive() {
  const common = {
    cost: [],
    creates: [],
    lifecycle: {},
    responseWindow: {},
    limit: {},
    visibility: {},
    execution: { mode: 'automatic' },
  };
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'servant.hokusai.s1-s2.fixture',
    name: 'Hokusai S1/S2 Fixture',
    class: 'Foreigner',
    cards: [
      {
        id: hokS1Id,
        name: '色彩的彼界',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hokusai' },
        printedText: '被动：激活的【领域外生命】拥有所有属性。被动/行动阶段：支付一张激活的非<每局游戏限一次>的攻击的魔力消耗，将其移除游戏直至本回合结束，并将你手牌中的一张【领域外生命】放置入场（如果你无法放置，便不能使用这项能力）。',
        cardFace: { typeLabel: '被动', attributes: ['特殊'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${hokS1Id}.foreigner-all-attributes`,
            kind: 'passive',
            printedClause: '被动：激活的【领域外生命】拥有所有属性。',
            activation: { trigger: 'while_active' },
            lifecycle: { duration: 'while_active', starts: 'immediate', cleanup: 'remain_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                id: 'foreigner-all-attributes',
                operation: 'add',
                rule: 'card.attributes',
                scope: { subject: 'controller', definitionIds: [foreignerId] },
                attributes: ['力量', '迅捷', '魔术', '特殊', '宝具'],
              },
            ],
          },
          {
            ...common,
            id: `${hokS1Id}.swap-in-foreigner`,
            sourceEligibility: { kind: 'native_skill_or_active' },
            kind: 'phase_action',
            printedClause: '被动/行动阶段：支付一张激活的非<每局游戏限一次>的攻击的魔力消耗，将其移除游戏直至本回合结束，并将你手牌中的一张【领域外生命】放置入场。',
            activation: { phase: 'action', opens: 'controller_action_window' },
            conditions: [],
            targets: [
              {
                id: 'removable_attack',
                type: 'card_instance',
                scope: { zone: 'attack_area', owner: 'any', controller: 'any' },
                constraints: [{ type: 'card_active' }],
                count: { min: 1, max: 1 },
              },
              {
                id: 'hand_foreigner',
                type: 'card_instance',
                scope: { zone: 'hand', owner: 'controller', controller: 'self' },
                constraints: [{ type: 'has_card_id', cardId: foreignerId }],
                count: { min: 1, max: 1 },
              },
            ],
            effects: [
              {
                type: 'temporarily_remove_attack_and_place_hand_card',
                removeTarget: 'removable_attack',
                placeTarget: 'hand_foreigner',
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: hokS2Id,
        name: '森罗万象',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hokusai' },
        printedText: '行动阶段：将至多3枚【颜色】标记放置于不同的，明置的牌上直至回合结束，每种【颜色】标记有且仅有一个（力量，迅捷，魔术，特殊和宝具）。被放置【颜色】标记的牌上印刷的所有属性均更改为标记的属性。',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 3, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${hokS2Id}.color-tokens`,
            kind: 'phase_action',
            printedClause: '行动阶段：将至多3枚【颜色】标记放置于不同的，明置的牌上直至回合结束。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'faceup_cards',
                type: 'card_instance',
                scope: { zone: 'attack_area', owner: 'any', controller: 'any' },
                constraints: [{ type: 'card_active' }],
                count: { min: 0, max: 3 },
              },
            ],
            effects: [
              {
                type: 'override_card_attributes_until_round_end',
                target: 'faceup_cards',
                attributes: ['力量', '迅捷', '魔术', '特殊', '宝具'],
                maxAssignments: 3,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: foreignerId,
        name: '领域外生命',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.skill.cost2',
        name: '对手2费技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 2, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.pergame.cost3',
        name: '对手每局限一次宝具',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '宝具', attributes: ['力量', '宝具'], cost: 3, basePower: 8 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: 'fixture.opp.pergame.limit',
            kind: 'declaration_reveal',
            printedClause: '<每局游戏限一次>',
            activation: { trigger: 'on_use_declared', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [],
            limit: { type: 'per_game', uses: 1, scope: 'this_card' },
          },
        ],
      },
      {
        id: 'fixture.opp.basic.qck',
        name: '对手迅捷基础',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup(p1Mana = 5, withHandForeigner = true) {
  const session = rules.createMatchSession({
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261127, preserveRosterOrder:true, randomizeInitialSeats:false,
    startingMasterIds:['master.roche','master.caules-yggdmillennia','master.fujino','master.zouken','master.amakusa','master.caules','master.kiritsugu'],
    startingServantIds:['servant.shakespeare','servant.kotarou','servant.nero','servant.billy','servant.lionking','servant.lishuwen','servant.izou'],
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeHokusaiArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach((p, idx) => {
    p.locationId = idx < 2 ? 'miyama_town' : 'shinto';
    p.mana = p1Mana;
  });

  state.cards = [
    { instanceId: 'p1-servant.hokusai.skill.sc-hokusai-1', definitionId: hokS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'c-hok-s2', definitionId: hokS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ...(withHandForeigner ? [{ instanceId: 'c-for-hand', definitionId: foreignerId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand' as const, visibility: { scope: 'owner_only' as const, ownerPlayerId: 'p1' } }] : []),
    { instanceId: 'c-opp-skill', definitionId: 'fixture.opp.skill.cost2', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-opp-pergame', definitionId: 'fixture.opp.pergame.cost3', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-opp-qck', definitionId: 'fixture.opp.basic.qck', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
  ];

  state.players[0]!.servantCardId = 'servant.hokusai';
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, {
    ...basePack,
    cards: {
      ...basePack.cards,
      ...loaded.cards,
      [hokS1Id]: {
        ...basePack.cards[hokS1Id],
        ...loaded.cards[hokS1Id],
        initialZone: 'skill' as const,
        ownerId: 'servant.hokusai',
      },
    },
  });
  state.abilityRuntime!.cardState['p1-servant.hokusai.skill.sc-hokusai-1'] = { active: false, faceDown: false, playedRound: 0 };
  state.abilityRuntime!.cardState['c-hok-s2'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 3, revealedByFaceUpPlay: true };
  state.abilityRuntime!.cardState['c-opp-skill'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 2, revealedByFaceUpPlay: true };
  state.abilityRuntime!.cardState['c-opp-pergame'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 3, revealedByFaceUpPlay: true };
  state.abilityRuntime!.cardState['c-opp-qck'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 0, revealedByFaceUpPlay: true };
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'moved', regularPlay: 'complete' } } } };
  return { session, state };
}

describe('A-HOK-S1-S2: Hokusai S1 all-attributes Foreigner + temp remove/place & S2 color tokens attribute override', () => {
  it('S1: pays removed attack mana cost (excluding per_game attacks), temporarily removes it until round end, places Foreigner active with all 5 attributes, survives restore, and restores removed card at round end', () => {
    const { session, state } = setup(5, true);

    // While in hand (inactive), Foreigner only has printed ['特殊']
    expect(rules.getEffectiveCardAttributes(state, 'c-for-hand')).toEqual(['特殊']);

    // Activate S1 swap-in-foreigner
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.hokusai.skill.sc-hokusai-1', abilityId: `${hokS1Id}.swap-in-foreigner` });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // Step 1: choose removable_attack — c-opp-pergame must NOT be a legal candidate (both state and projection, F3)!
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1.candidates).toContain('c-opp-skill');
    expect(d1.candidates).not.toContain('c-opp-pergame');
    const projectedPending = rules.projectAbilityState(state, 'p1').pendingDecision!;
    expect(projectedPending.candidates).toContain('c-opp-skill');
    expect(projectedPending.candidates).not.toContain('c-opp-pergame');

    const pick1 = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['c-opp-skill'] });
    expect(pick1.ok, JSON.stringify(pick1.rejection)).toBe(true);

    // Step 2: choose hand_foreigner
    const d2 = state.abilityRuntime!.pendingDecision!;
    expect(d2.candidates).toEqual(['c-for-hand']);
    const pick2 = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2.id, selectedIds: ['c-for-hand'] });
    expect(pick2.ok, JSON.stringify(pick2.rejection)).toBe(true);

    // Paid 2 mana (5 -> 3), c-opp-skill moved to removed_from_game with round-end return tag
    expect(state.players[0]!.mana).toBe(3);
    expect(state.cards.find(c => c.instanceId === 'c-opp-skill')!.zone).toBe('removed_from_game');
    expect(state.abilityRuntime!.cardState['c-opp-skill']?.temporaryRemovedUntilRoundEnd).toEqual({ round: 1, returnZone: 'skill' });

    // c-for-hand placed into the removed attack's controller (p2) attack_area, while keeping ownerPlayerId = p1
    const placedForeigner = state.cards.find(c => c.instanceId === 'c-for-hand')!;
    expect(placedForeigner.zone).toBe('attack_area');
    expect(placedForeigner.ownerPlayerId).toBe('p1');
    expect(placedForeigner.controllerPlayerId).toBe('p2');
    expect(state.abilityRuntime!.cardState['c-for-hand']?.active).toBe(true);
    expect(rules.projectAbilityState(state, 'p2').cards.find(c => c.instanceId === 'c-for-hand')?.controllerPlayerId).toBe('p2');

    // Restore roundtrip preserves temporaryRemovedUntilRoundEnd and opponent attack placement
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    const restoredForeigner = restored.state.cards.find(c => c.instanceId === 'c-for-hand')!;
    expect(restoredForeigner.controllerPlayerId).toBe('p2');
    expect(restoredForeigner.ownerPlayerId).toBe('p1');

    // Round-end cleanup restores c-opp-skill back to p2's skill zone and returns c-for-hand back to p1
    (restored as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    expect(restored.state.cards.find(c => c.instanceId === 'c-opp-skill')!.zone).toBe('skill');
    expect(restored.state.abilityRuntime!.cardState['c-opp-skill']?.temporaryRemovedUntilRoundEnd).toBeUndefined();
    expect(restoredForeigner.zone).toBe('discard');
    expect(restoredForeigner.controllerPlayerId).toBe('p1');
    expect(restoredForeigner.ownerPlayerId).toBe('p1');
  });

  it('S1: when replacing own attack, Foreigner enters own attack_area and gains all 5 attributes via S1 passive', () => {
    const { session, state } = setup(5, true);

    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.hokusai.skill.sc-hokusai-1', abilityId: `${hokS1Id}.swap-in-foreigner` });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['c-hok-s2'] }).ok).toBe(true);
    const d2 = state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2.id, selectedIds: ['c-for-hand'] }).ok).toBe(true);

    const placedForeigner = state.cards.find(c => c.instanceId === 'c-for-hand')!;
    expect(placedForeigner.zone).toBe('attack_area');
    expect(placedForeigner.ownerPlayerId).toBe('p1');
    expect(placedForeigner.controllerPlayerId).toBe('p1');
    expect(rules.getEffectiveCardAttributes(state, 'c-for-hand').sort()).toEqual(['力量', '宝具', '特殊', '迅捷', '魔术'].sort());
    const projectedForeigner = rules.projectAbilityState(state, 'p1').cards.find(c => c.instanceId === 'c-for-hand');
    expect(projectedForeigner?.attributeOverrides?.slice().sort()).toEqual(['力量', '宝具', '特殊', '迅捷', '魔术'].sort());
  });

  it('S1: blocks activation when no Foreigner is in hand', () => {
    const { session } = setup(5, false);
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.hokusai.skill.sc-hokusai-1', abilityId: `${hokS1Id}.swap-in-foreigner` });
    expect(act.ok).toBe(false);
  });

  it('S2: assigns distinct color tokens to different face-up cards via color_token_choice_v1, overrides attributes, survives mid-queue restore, allows early done, and expires at round end', () => {
    const { session, state } = setup(5, true);

    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-hok-s2', abilityId: `${hokS2Id}.color-tokens` });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // Token 1: pick card c-opp-skill, assign '魔术'
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1.interaction?.kind).toBe('color_token_choice_v1');
    expect(d1.candidates).toContain('c-opp-skill');
    expect(d1.candidates).toContain('done');
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['c-opp-skill'] }).ok).toBe(true);

    const d2 = state.abilityRuntime!.pendingDecision!;
    expect(d2.candidates).toEqual(['力量', '迅捷', '魔术', '特殊', '宝具']);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2.id, selectedIds: ['魔术'] }).ok).toBe(true);
    expect(rules.getEffectiveCardAttributes(state, 'c-opp-skill')).toEqual(['魔术']);

    // Mid-queue restore roundtrip!
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    const rState = restored.state;

    // Token 2: c-opp-skill is already assigned (excluded!), pick c-opp-qck, '魔术' is already used (excluded!), assign '宝具'
    const d3 = rState.abilityRuntime!.pendingDecision!;
    expect(d3.candidates).not.toContain('c-opp-skill');
    expect(d3.candidates).toContain('c-opp-qck');
    expect(restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d3.id, selectedIds: ['c-opp-qck'] }).ok).toBe(true);

    const d4 = rState.abilityRuntime!.pendingDecision!;
    expect(d4.candidates).not.toContain('魔术');
    expect(restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d4.id, selectedIds: ['宝具'] }).ok).toBe(true);
    expect(rules.getEffectiveCardAttributes(rState, 'c-opp-qck')).toEqual(['宝具']);

    // Token 3: choose 'done' early to finish with 2 tokens placed
    const d5 = rState.abilityRuntime!.pendingDecision!;
    expect(restored.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d5.id, selectedIds: ['done'] }).ok).toBe(true);
    expect(rState.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(rState.abilityRuntime!.pendingColorTokenAssignments).toBeUndefined();

    // Round-end cleanup expires color token overrides (including on residual cards, F1)
    rState.abilityRuntime!.cardState['c-opp-skill']!.attributeOverrides = ['魔术'];
    rState.abilityRuntime!.cardState['c-opp-skill']!.attributeOverrideExpiresAtRound = 1;
    rules.advanceAbilityPhase(rState, 'round_start', 2);
    expect(rules.getEffectiveCardAttributes(rState, 'c-opp-skill')).toEqual(['力量']);
    expect(rules.getEffectiveCardAttributes(rState, 'c-opp-qck')).toEqual(['迅捷']);
  });

  it('rejects malformed Hokusai effects in loader', () => {
    const bad = makeHokusaiArchive();
    (bad.cards[1]!.abilities[0]!.effects[0] as Record<string, unknown>).attributes = [];
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);
  });
});
