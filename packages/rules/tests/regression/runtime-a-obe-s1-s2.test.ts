import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const obeS1Id = 'servant.oberon.skill.sc-oberon-1';
const obeS2Id = 'servant.oberon.skill.sc-oberon-2';
const avengerId = 'card.x-avenger';
const rulerSealCardId = 'fixture.ruler.seal.card';
const rulerGrantId = `${rulerSealCardId}.grant`;
const rulerUseId = `${rulerSealCardId}.use`;
const revealTriggerCardId = 'fixture.oberon.reveal.skill';

function makeOberonArchive() {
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
    id: 'servant.oberon.s1s2.fixture',
    name: 'Oberon S1/S2 Fixture',
    class: 'Pretender',
    cards: [
      {
        id: obeS1Id,
        name: '与彼方同坠的梦之瞳眸',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.oberon' },
        printedText: '【真名解放】对人理-被动：你无法通过【裁决者令咒】获得战果。当你真名解放后，所有【裁决者令咒】的第一项效果更改为：“行动阶段：将一张游戏外的【复仇者】加入攻击。”',
        cardFace: { typeLabel: '被动', attributes: [], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${obeS1Id}.forbid-ruler-vp`,
            kind: 'passive',
            printedClause: '你无法通过【裁决者令咒】获得战果。',
            activation: {},
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                operation: 'forbid',
                rule: 'ruler_seal.vp_reward',
                scope: { subject: 'controller' },
              },
            ],
          },
          {
            ...common,
            id: `${obeS1Id}.override-ruler-first`,
            kind: 'passive',
            printedClause: '当你真名解放后，所有【裁决者令咒】的第一项效果更改为：“行动阶段：将一张游戏外的【复仇者】加入攻击。”',
            activation: {},
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                operation: 'set',
                rule: 'ruler_seal.first_option_add_attack_card',
                scope: { subject: 'all_players' },
                cardId: avengerId,
                conditions: [{ type: 'controller_servant_revealed' }],
              },
            ],
          },
        ],
      },
      {
        id: obeS2Id,
        name: '伪装者',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.oberon' },
        printedText: '被动：当你的从者真名公开时，将此牌加入攻击并获得X点战果。骗局-当此牌首次激活时，X将永久设置为你以伪装者作为从者时的回合数。',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${obeS2Id}.on-true-name-revealed`,
            kind: 'forced_trigger',
            printedClause: '当你的从者真名公开时，将此牌加入攻击并获得X点战果。首次激活时X永久设置为回合数。',
            activation: { trigger: 'on_true_name_revealed' },
            conditions: [],
            targets: [],
            effects: [{ type: 'activate_source_skill_and_gain_first_activation_round_vp' }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: avengerId,
        name: '复仇者',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: revealTriggerCardId,
        name: '真名解放触发牌',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.oberon' },
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${revealTriggerCardId}.reveal`,
            kind: 'phase_action',
            printedClause: '【真名解放】行动阶段：获得1点魔力。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            visibility: { revealTiming: 'on_use_declared' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_mana', amount: 1 }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: rulerSealCardId,
        name: '裁决者令咒',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            cost: [],
            creates: [],
            lifecycle: {},
            responseWindow: { order: 'turn_order', passBehavior: 'decline_this_window' },
            limit: { type: 'per_game', uses: 3, scope: 'this_card' },
            visibility: {},
            execution: { mode: 'automatic', allowedOperations: [] },
            id: rulerGrantId,
            kind: 'phase_action',
            printedClause: '授予裁决者令咒',
            activation: { phase: 'action', opens: 'controller_action_window' },
            conditions: [],
            targets: [
              {
                id: 'bound_players',
                type: 'player',
                count: { min: 2, max: 2 },
                constraints: [{ type: 'not_controller' }, { type: 'least_ruler_binding_count' }],
              },
            ],
            effects: [
              { type: 'grant_ruler_seals', target: 'bound_players' },
              { type: 'ruler_copy_steal_guard', policy: 'forbid_source_and_effects' },
            ],
            ruleModifiers: [],
          },
          {
            cost: [],
            creates: [],
            lifecycle: {},
            responseWindow: { order: 'turn_order', passBehavior: 'decline_this_window' },
            limit: {},
            visibility: {},
            execution: { mode: 'automatic', allowedOperations: [] },
            id: rulerUseId,
            kind: 'phase_action',
            printedClause: '使用裁决者令咒',
            activation: { phase: 'action', opens: 'controller_action_window' },
            conditions: [],
            targets: [
              {
                id: 'ruler_seal_option',
                type: 'choice',
                options: [{ id: 'move' }, { id: 'lock_movement' }, { id: 'free_play_reward' }],
                count: { min: 1, max: 1 },
              },
              {
                id: 'bound_player',
                type: 'player',
                count: { min: 1, max: 1 },
                constraints: [{ type: 'bound_by_controller_ruler_seal' }],
              },
            ],
            effects: [
              {
                type: 'use_ruler_seal',
                target: 'bound_player',
                option: 'ruler_seal_option',
                moveDestinations: ['miyama_town', 'shinto'],
                rewardVp: 2,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
    ],
  };
}

function setup(roundNumber = 4) {
  const session = rules.createMatchSession({
    // Preserve the actual successful historical roster for this synthetic trusted fixture.
    startingMasterIds: ['master.ciel','master.rin','master.waver','master.ryuunosuke','master.sieg','master.alice','master.gatou'],
    startingServantIds: ['servant.achilles','servant.tomoe','servant.ereshkigal','servant.drake','servant.kintoki','servant.artoriac','servant.artoria-alt'],
    preserveRosterOrder: true,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeOberonArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach(p => { p.locationId = 'miyama_town'; p.mana = 10; p.vp = 5; });
  state.cards = [
    { instanceId: 'obe-s1', definitionId: obeS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'public' } },
    { instanceId: 'obe-s2', definitionId: obeS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'public' } },
    { instanceId: 'obe-reveal', definitionId: revealTriggerCardId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p1-ruler', definitionId: rulerSealCardId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p2-ruler', definitionId: rulerSealCardId, ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.cardState['obe-reveal'] = { active: true, faceDown: false, playedRound: roundNumber };
  state.abilityRuntime!.cardState['p1-ruler'] = { active: true, faceDown: false, playedRound: roundNumber };
  state.abilityRuntime!.cardState['p2-ruler'] = { active: true, faceDown: false, playedRound: roundNumber };
  state.round = { roundNumber, activePhase: 'action', prioritySeat: 1 };
  state.modeState = { actionTurns: { version: 1, round: roundNumber, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' }, p2: { movement: 'moved', regularPlay: 'pending' } } } };
  return { session, state };
}

describe('A-OBE-S1-S2: Oberon S1 ruler-seal modifiers and S2 true-name-reveal auto-attack + permanent round X VP', () => {
  it('OBE-S1-01: forbids Oberon from gaining VP via Ruler Seal rewards while allowing other issuers', () => {
    const { state } = setup(4);
    state.abilityRuntime!.rulerSealBindings = [
      { id: 'rs-p1', issuerPlayerId: 'p1', boundPlayerId: 'p3', sourceCardId: 'p1-ruler', abilityId: rulerGrantId, grantedRound: 4, spent: true, spentRound: 4 },
      { id: 'rs-p2', issuerPlayerId: 'p2', boundPlayerId: 'p3', sourceCardId: 'p2-ruler', abilityId: rulerGrantId, grantedRound: 4, spent: true, spentRound: 4 },
    ];
    state.abilityRuntime!.pendingRulerSealRewards = [
      { sealId: 'rs-p1', issuerPlayerId: 'p1', boundPlayerId: 'p3', sourceCardId: 'p1-ruler', abilityId: rulerUseId, round: 4, rewardVp: 2 },
      { sealId: 'rs-p2', issuerPlayerId: 'p2', boundPlayerId: 'p3', sourceCardId: 'p2-ruler', abilityId: rulerUseId, round: 4, rewardVp: 2 },
    ];

    rules.processAbilityEvent(state, {
      id: 'battle-result:4:miyama_town',
      type: 'after_battle_result_determined',
      battlePhaseResolutionId: 'battle-phase:4',
      battleId: 'battle:4:miyama_town',
      resultId: 'r4-miyama',
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p3', 'p4'],
      battleResult: { winners: ['p3'], loserIds: ['p4'] },
    });

    // p1 (Oberon with obe-s1) is blocked from Ruler Seal VP; p2 gains +2 VP normally
    expect(state.players[0]!.vp).toBe(5);
    expect(state.players[1]!.vp).toBe(7);
    expect(state.abilityRuntime!.pendingRulerSealRewards).toEqual([]);
    expect(state.abilityRuntime!.events.some(e => e.type === 'ruler_seal_vp_blocked' && e.playerId === 'p1')).toBe(true);
  });

  it('OBE-S1-01: before Oberon reveals true name, Ruler Seal option 1 uses normal move; after reveal, ALL Ruler Seals option 1 add out-of-game Avenger to attack', () => {
    const { session, state } = setup(4);
    // The ordinary seal issuer must be a current Ruler, unlike Oberon's passive observer.
    state.players[1]!.servantCardId = 'servant.jeanne';
    state.abilityRuntime!.rulerSealBindings = [
      { id: 'rs-p2-1', issuerPlayerId: 'p2', boundPlayerId: 'p3', sourceCardId: 'p2-ruler', abilityId: rulerGrantId, grantedRound: 4, spent: false },
      { id: 'rs-p2-2', issuerPlayerId: 'p2', boundPlayerId: 'p4', sourceCardId: 'p2-ruler', abilityId: rulerGrantId, grantedRound: 4, spent: false },
    ];
    state.round.prioritySeat = 2;

    // Before p1 true name revealed: p2 uses Ruler Seal option 1 ('move') -> opens normal ruler_seal_move_v1 decision
    expect(session.dispatchPlayerAction('p2', { type: 'activate_ability', cardInstanceId: 'p2-ruler', abilityId: rulerUseId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['move'] }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['p3'] }).ok).toBe(true);
    expect(state.abilityRuntime!.pendingDecision?.interaction?.kind).toBe('ruler_seal_move_v1');
    // Finish move decision
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['shinto'] }).ok).toBe(true);
    expect(state.cards.some(c => c.definitionId === avengerId)).toBe(false);

    // Now reveal p1 (Oberon) -> ALL Ruler Seals option 1 become "add out-of-game Avenger to attack"
    // Even if bound player p4 is movement-locked, the overridden option 1 still succeeds (no movement occurs)
    state.abilityRuntime!.revealedServants.push('p1');
    state.abilityRuntime!.rulerSealBindings.push(
      { id: 'rs-p2-lock', issuerPlayerId: 'p2', boundPlayerId: 'p4', sourceCardId: 'p2-ruler', abilityId: rulerGrantId, grantedRound: 4, spent: false },
    );
    expect(session.dispatchPlayerAction('p2', { type: 'activate_ability', cardInstanceId: 'p2-ruler', abilityId: rulerUseId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['lock_movement'] }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['p4'] }).ok).toBe(true);

    expect(session.dispatchPlayerAction('p2', { type: 'activate_ability', cardInstanceId: 'p2-ruler', abilityId: rulerUseId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['move'] }).ok).toBe(true);
    const useAfterReveal = session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['p4'] });
    expect(useAfterReveal.ok, JSON.stringify(useAfterReveal.rejection)).toBe(true);
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
    const avenger = state.cards.find(c => c.definitionId === avengerId && c.controllerPlayerId === 'p2');
    expect(avenger?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState[avenger!.instanceId]?.active).toBe(true);

    // At round end cleanup, non-temporary out-of-game Avenger transitions cleanly from attack_area to discard (standard FD out-of-game card lifecycle)
    state.round = { roundNumber: 4, activePhase: 'cleanup', prioritySeat: 1 };
    session.runUntilHumanInputOrRoundEnd();
    expect(state.cards.find(c => c.instanceId === avenger!.instanceId)?.zone).toBe('discard');
  });

  it('OBE-S2-01: on true name reveal, adds obe-s2 to attack and gains X=round VP, permanently locking X across later re-reveals and restore', () => {
    const { session, state } = setup(4);
    expect(state.abilityRuntime!.revealedServants).not.toContain('p1');

    // p1 activates a 【真名解放】 ability in round 4 -> reveal(s, 'p1') emits on_true_name_revealed -> triggers obe-s2 automatically!
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'obe-reveal', abilityId: `${revealTriggerCardId}.reveal` });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    expect(state.abilityRuntime!.revealedServants).toContain('p1');
    expect(state.cards.find(c => c.instanceId === 'obe-s2')?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['obe-s2']?.active).toBe(true);
    expect(state.abilityRuntime!.firstActivationRoundByCard?.['obe-s2']).toBe(4);
    expect(state.players[0]!.vp).toBe(9); // 5 + 4 = 9

    // Restore roundtrip preserves firstActivationRoundByCard
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restored.state.abilityRuntime!.firstActivationRoundByCard?.['obe-s2']).toBe(4);

    // Even if obe-s2 closes, true name is hidden, and true name is revealed again in Round 7, X stays permanently locked at 4 (not 7)!
    const rs = restored.state;
    rs.cards.find(c => c.instanceId === 'obe-s2')!.zone = 'skill';
    rs.abilityRuntime!.cardState['obe-s2'] = { active: false, faceDown: false };
    rs.abilityRuntime!.revealedServants = [];
    rs.round = { roundNumber: 7, activePhase: 'action', prioritySeat: 1 };
    rules.processAbilityEvent(rs, { id: 'true-name-revealed:r7:p1', type: 'on_true_name_revealed', playerId: 'p1' });
    expect(rs.cards.find(c => c.instanceId === 'obe-s2')?.zone).toBe('attack_area');
    expect(rs.abilityRuntime!.firstActivationRoundByCard?.['obe-s2']).toBe(4);
    expect(rs.players[0]!.vp).toBe(13); // 9 + 4 = 13 (NOT 9 + 7 = 16)
  });

  it('rejects malformed ruler_seal modifiers in loader, ignores out-of-zone/other-player reveals, and rejects tampered firstActivationRoundByCard on restore', () => {
    const bad1 = makeOberonArchive();
    delete (bad1.cards[0]!.abilities[1]!.ruleModifiers[0] as Record<string, unknown>).cardId;
    expect(rules.loadAuthoringJson(bad1).report.length).toBeGreaterThan(0);

    const bad2 = makeOberonArchive();
    (bad2.cards[0]!.abilities[0]!.ruleModifiers[0] as Record<string, unknown>).operation = 'set';
    expect(rules.loadAuthoringJson(bad2).report.length).toBeGreaterThan(0);

    // Other player reveal does not trigger p1's obe-s2
    const { session, state } = setup(4);
    rules.processAbilityEvent(state, { id: 'true-name-revealed:r4:p2', type: 'on_true_name_revealed', playerId: 'p2' });
    expect(state.players[0]!.vp).toBe(5);
    expect(state.cards.find(c => c.instanceId === 'obe-s2')?.zone).toBe('skill');

    // Out-of-zone obe-s2 (removed_from_game / discard) does not trigger on p1 reveal
    state.cards.find(c => c.instanceId === 'obe-s2')!.zone = 'removed_from_game';
    rules.processAbilityEvent(state, { id: 'true-name-revealed:r4:p1:removed', type: 'on_true_name_revealed', playerId: 'p1' });
    expect(state.players[0]!.vp).toBe(5);
    expect(state.abilityRuntime!.firstActivationRoundByCard).toBeUndefined();

    // Tampered restore snapshots (future round > roundNumber or unrelated card id) are rejected
    const futureSnap = JSON.parse(JSON.stringify(session.serializeSession()));
    futureSnap.state.abilityRuntime.firstActivationRoundByCard = { 'obe-s2': 99 };
    expect(() => rules.restoreMatchSession(futureSnap, { restorePackKind: 'trusted_authoring_fixture' })).toThrow();

    const wrongCardSnap = JSON.parse(JSON.stringify(session.serializeSession()));
    wrongCardSnap.state.abilityRuntime.firstActivationRoundByCard = { 'obe-s1': 2 };
    expect(() => rules.restoreMatchSession(wrongCardSnap, { restorePackKind: 'trusted_authoring_fixture' })).toThrow();
  });

  it('OBE-S2-02: mid-match servant replacement after first activation preserves locked X across restore and stops triggers once obe-s2 leaves skill zone', () => {
    const { session, state } = setup(4);
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'obe-reveal', abilityId: `${revealTriggerCardId}.reveal` });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    expect(state.abilityRuntime!.firstActivationRoundByCard?.['obe-s2']).toBe(4);
    expect(state.players[0]!.vp).toBe(9);

    // Mid-match servant replacement: p1 switches servantCardId & servantOwnership with p2; obe-s2 is moved out (removed_from_game)
    const p1Prev = state.players[0]!.servantCardId!;
    const p2Prev = state.players[1]!.servantCardId!;
    state.players[0]!.servantCardId = p2Prev;
    state.players[1]!.servantCardId = p1Prev;
    if (state.servantOwnership) {
      state.servantOwnership[p2Prev] = 'p1';
      state.servantOwnership[p1Prev] = 'p2';
    }
    state.cards.find(c => c.instanceId === 'obe-s2')!.zone = 'removed_from_game';
    state.abilityRuntime!.cardState['obe-s2'] = { active: false, faceDown: false, playedRound: 4 };
    state.abilityRuntime!.revealedServants = [];

    // Restore roundtrip preserves locked X=4 and replaced servant state
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    const rs = restored.state;
    expect(rs.abilityRuntime!.firstActivationRoundByCard?.['obe-s2']).toBe(4);
    expect(rs.players[0]!.servantCardId).toBe(p2Prev);

    // New servant true-name reveal in Round 6 on restored session must NOT trigger removed obe-s2 or mutate locked X=4
    rs.round = { ...rs.round, roundNumber: 6, activePhase: 'action', prioritySeat: 1 };
    rules.processAbilityEvent(rs, { id: 'true-name-revealed:r6:p1-replaced', type: 'on_true_name_revealed', playerId: 'p1' });
    expect(rs.players[0]!.vp).toBe(9);
    expect(rs.cards.find(c => c.instanceId === 'obe-s2')?.zone).toBe('removed_from_game');
    expect(rs.abilityRuntime!.firstActivationRoundByCard?.['obe-s2']).toBe(4);
  });
});
