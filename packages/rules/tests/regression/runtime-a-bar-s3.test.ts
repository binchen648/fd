import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const barS3Id = 'servant.barghest.skill.sc-barghest-3';
const drawPoolAbilityId = `${barS3Id}.action-turn-start-draw`;
const swapAbilityId = `${barS3Id}.discard-non-special-play-skill`;

function makeBarghestS3Archive() {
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
    id: 'servant.barghest.s3.fixture',
    name: 'Barghest S3 Fixture',
    class: 'Saber',
    cards: [
      {
        id: barS3Id,
        name: '吞天食日',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.barghest' },
        printedText: '残留：当你进入魔术工房时，关闭此牌。你的行动阶段开始时抽2张牌，你本回合仅可打出这2张牌但你可以弃置以此效果抽取的✖特殊牌来打出一张你的技能牌（每弃置一张便可打出一张），以此法打出的技能魔力消耗-2。',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 3, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: drawPoolAbilityId,
            kind: 'forced_trigger',
            printedClause: '你的行动阶段开始时抽2张牌，你本回合仅可打出这2张牌。',
            activation: { trigger: 'on_controller_action_turn_start', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'draw_restricted_play_pool', count: 2 }],
            ruleModifiers: [],
          },
          {
            ...common,
            id: swapAbilityId,
            kind: 'phase_action',
            printedClause: '你可以弃置以此效果抽取的✖特殊牌来打出一张你的技能牌，以此法打出的技能魔力消耗-2。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'drawn_non_special',
                type: 'card_instance',
                scope: { zone: 'hand', owner: 'controller', controller: 'self' },
                count: { min: 1, max: 1 },
                constraints: [
                  { type: 'in_restricted_drawn_pool' },
                  { type: 'not', condition: { type: 'has_attribute', attribute: '特殊' } },
                ],
              },
              {
                id: 'skill_to_play',
                type: 'card_instance',
                scope: { zone: 'skill', owner: 'controller', controller: 'self' },
                count: { min: 1, max: 1 },
                constraints: [],
              },
            ],
            effects: [
              {
                type: 'discard_restricted_draw_to_play_skill',
                discardTarget: 'drawn_non_special',
                skillTarget: 'skill_to_play',
                manaDiscount: 2,
              },
            ],
            limit: { type: 'per_round', uses: 2, scope: 'this_card' },
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.basic.str',
        name: '力量基础攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.basic.special',
        name: '特殊基础攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.bar.skill.cost3',
        name: '3费技能牌',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 3, basePower: 6 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.bar.skill.cost1',
        name: '1费技能牌',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 1, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup(p1Mana = 5) {
  const session = rules.createMatchSession({
    // Preserve the actual successful historical roster for this synthetic trusted fixture.
    startingMasterIds: ['master.ciel','master.rin','master.waver','master.ryuunosuke','master.sieg','master.alice','master.gatou'],
    startingServantIds: ['servant.barghest','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    preserveRosterOrder: true,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeBarghestS3Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach(p => { p.locationId = 'miyama_town'; p.mana = 10; });
  state.players[0]!.mana = p1Mana;

  state.cards = [
    { instanceId: 'bar-s3', definitionId: barS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'old-hand-1', definitionId: 'fixture.basic.str', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'old-hand-2', definitionId: 'fixture.basic.str', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'deck-str', definitionId: 'fixture.basic.str', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'deck-spec', definitionId: 'fixture.basic.special', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'skill-c3', definitionId: 'fixture.bar.skill.cost3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'skill-c1', definitionId: 'fixture.bar.skill.cost1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  ];

  delete state.abilityRuntime;
  // Preserve the historical reverse target, but use the full canonical production
  // source contract and Barghest's real roster identity. Other fixture cards retain costs.
  const historical=structuredClone(basePack.cards[barS3Id]!);
  historical.abilities.find(a=>a.id===swapAbilityId)!.targets[0]!.constraints=[
    {type:'in_restricted_drawn_pool'},{type:'not',condition:{type:'has_attribute',attribute:'特殊'}}
  ];
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards, [barS3Id]:historical } });
  state.abilityRuntime!.cardState['bar-s3'] = { active: true, faceDown: false, playedRound: 1 };
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
  return { session, state };
}

describe('A-BAR-S3-01: Barghest S3 action-turn-start restricted draw-2 and discard-special-to-play-skill (-2 mana)', () => {
  it('draws 2 on controller action turn start, restricts regular play to those 2 cards, and survives restore', () => {
    const { session, state } = setup(5);
    rules.processAbilityEvent(state, { id: 'action-turn-start:1:p1', type: 'on_controller_action_turn_start', playerId: 'p1' });

    expect(state.cards.find(c => c.instanceId === 'deck-str')?.zone).toBe('hand');
    expect(state.cards.find(c => c.instanceId === 'deck-spec')?.zone).toBe('hand');
    expect(state.abilityRuntime!.restrictedActionTurnPlayByPlayer?.p1?.allowedCardIds).toEqual(['deck-str', 'deck-spec']);

    // Old hand cards and skill cards are NOT playable via normal play_card / stage_attack_card
    const legal = rules.getLegalActions(state, 'p1');
    expect(legal.some(a => (a.type === 'play_card' || a.type === 'stage_attack_card') && a.cardInstanceId === 'old-hand-1')).toBe(false);
    expect(legal.some(a => (a.type === 'play_card' || a.type === 'stage_attack_card') && a.cardInstanceId === 'skill-c3')).toBe(false);
    // The 2 drawn cards ARE stageable
    expect(legal.some(a => a.type === 'stage_attack_card' && a.cardInstanceId === 'deck-str')).toBe(true);
    expect(legal.some(a => a.type === 'stage_attack_card' && a.cardInstanceId === 'deck-spec')).toBe(true);

    // Restore roundtrip preserves restriction
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restored.state.abilityRuntime!.restrictedActionTurnPlayByPlayer?.p1?.allowedCardIds).toEqual(['deck-str', 'deck-spec']);
    expect(rules.getLegalActions(restored.state, 'p1').some(a => a.type === 'stage_attack_card' && a.cardInstanceId === 'old-hand-1')).toBe(false);
  });

  it('discards a 特殊 drawn card to play a skill at -2 mana (floor 0), rejecting non-特殊 and old-hand cards', () => {
    const { session, state } = setup(5);
    rules.processAbilityEvent(state, { id: 'action-turn-start:1:p1', type: 'on_controller_action_turn_start', playerId: 'p1' });

    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bar-s3', abilityId: swapAbilityId });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const discardDecision = state.abilityRuntime!.pendingDecision!;
    // ONLY deck-spec is eligible (deck-str has non-特殊; old-hand-1 was not drawn by this effect)
    expect(discardDecision.candidates).toEqual(['deck-spec']);

    // Submitting deck-str is rejected without state mutation
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: discardDecision.id, selectedIds: ['deck-str'] }).ok).toBe(false);
    expect(state.cards.find(c => c.instanceId === 'deck-str')?.zone).toBe('hand');

    // Select deck-spec, then select skill-c3 (cost 3 - 2 = 1 mana)
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: discardDecision.id, selectedIds: ['deck-spec'] }).ok).toBe(true);
    const skillDecision = state.abilityRuntime!.pendingDecision!;
    expect(skillDecision.candidates).toContain('skill-c3');
    expect(skillDecision.candidates).toContain('skill-c1');

    const playSkill = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: skillDecision.id, selectedIds: ['skill-c3'] });
    expect(playSkill.ok, JSON.stringify(playSkill.rejection)).toBe(true);
    expect(state.cards.find(c => c.instanceId === 'deck-spec')?.zone).toBe('discard');
    expect(state.cards.find(c => c.instanceId === 'skill-c3')?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['skill-c3']?.active).toBe(true);
    expect(state.abilityRuntime!.cardState['skill-c3']?.paidManaOnPlay).toBe(1);
    expect(state.players[0]!.mana).toBe(4); // 5 - (3 - 2) = 4
  });

  it('hides unaffordable discounted skills when mana is 0, allows 0-cost floor (1 - 2 = 0), and clears restriction on round 2 advance + restore', () => {
    const { session, state } = setup(0);
    rules.processAbilityEvent(state, { id: 'action-turn-start:1:p1', type: 'on_controller_action_turn_start', playerId: 'p1' });

    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bar-s3', abilityId: swapAbilityId }).ok).toBe(true);
    const d1 = state.abilityRuntime!.pendingDecision!.id;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1, selectedIds: ['deck-spec'] }).ok).toBe(true);
    const skillDecision = state.abilityRuntime!.pendingDecision!;
    // skill-c3 needs 1 mana (3-2) so hidden at mana=0; skill-c1 needs 0 mana (max(0, 1-2)) so allowed
    expect(skillDecision.candidates).toEqual(['skill-c1']);

    // Direct submission of unaffordable skill-c3 rolls back atomically (deck-spec stays in hand, mana stays 0)
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: skillDecision.id, selectedIds: ['skill-c3'] }).ok).toBe(false);
    expect(state.cards.find(c => c.instanceId === 'deck-spec')?.zone).toBe('hand');
    expect(state.players[0]!.mana).toBe(0);

    // Playing skill-c1 costs 0 mana with paidManaOnPlay === 0
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: skillDecision.id, selectedIds: ['skill-c1'] }).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(0);
    expect(state.cards.find(c => c.instanceId === 'skill-c1')?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['skill-c1']?.paidManaOnPlay).toBe(0);

    // Advancing to round 2 via advanceAbilityPhase clears restrictedActionTurnPlayByPlayer so restoreMatchSession succeeds
    rules.advanceAbilityPhase(state, 'round_start', 2);
    expect(state.abilityRuntime!.restrictedActionTurnPlayByPlayer).toBeUndefined();
    const r2Session = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    r2Session.state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
    r2Session.state.modeState = { actionTurns: { version: 1, round: 2, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    expect(rules.getLegalActions(r2Session.state, 'p1').some(a => a.type === 'stage_attack_card' && a.cardInstanceId === 'old-hand-1')).toBe(true);
  });

  it('allows activating discard_restricted_draw_to_play_skill twice when both drawn cards are 特殊, and records post-recycle draws', () => {
    const { session, state } = setup(5);
    // Replace deck-str with a second 特殊 card in discard (only 1 card in deck -> triggers automatic recycle)
    state.cards = [
      ...state.cards.filter(c => c.instanceId !== 'deck-str'),
      { instanceId: 'discard-spec-2', definitionId: 'fixture.basic.special', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'discard', visibility: { scope: 'public' } },
    ];
    rules.processAbilityEvent(state, { id: 'action-turn-start:1:p1', type: 'on_controller_action_turn_start', playerId: 'p1' });
    // Both pre-recycle (deck-spec) and post-recycle (discard-spec-2) draws are tracked
    expect(state.abilityRuntime!.restrictedActionTurnPlayByPlayer?.p1?.allowedCardIds).toEqual(['deck-spec', 'discard-spec-2']);

    // Use 1: discard deck-spec -> play skill-c3 (cost 3 - 2 = 1)
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bar-s3', abilityId: swapAbilityId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['deck-spec'] }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['skill-c3'] }).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(4);

    // Use 2 (same round, uses: 2): discard discard-spec-2 -> play skill-c1 (cost max(0, 1 - 2) = 0)
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bar-s3', abilityId: swapAbilityId }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['discard-spec-2'] }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['skill-c1'] }).ok).toBe(true);
    expect(state.cards.find(c => c.instanceId === 'skill-c1')?.zone).toBe('attack_area');
    expect(state.players[0]!.mana).toBe(4);
  });

  it('automatically emits on_controller_action_turn_start on entering action phase and on advancing to seat 2', () => {
    const { session, state } = setup(5);
    // Give p2 its own active Barghest S3 + 2 deck cards
    state.cards.push(
      { instanceId: 'p2-bar-s3', definitionId: barS3Id, ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'p2-deck-1', definitionId: 'fixture.basic.str', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
      { instanceId: 'p2-deck-2', definitionId: 'fixture.basic.special', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
    );
    state.abilityRuntime!.cardState['p2-bar-s3'] = { active: true, faceDown: false, playedRound: 1 };

    const lastPlayer = state.players.at(-1)!;
    state.round = { roundNumber: 1, activePhase: 'advance', prioritySeat: lastPlayer.seat };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: {} } };
    // Last active seat passes advance priority -> session transitions to action phase for seat 1 (p1)
    const pass = session.passPriority(lastPlayer.id);
    expect(pass.ok, JSON.stringify(pass.rejection)).toBe(true);
    expect(state.round.activePhase).toBe('action');
    expect(state.abilityRuntime!.restrictedActionTurnPlayByPlayer?.p1?.allowedCardIds).toEqual(['deck-str', 'deck-spec']);
    expect(state.abilityRuntime!.restrictedActionTurnPlayByPlayer?.p2).toBeUndefined();

    // Seat 1 (p1) completes movement/regular-play and passes action turn -> advances to seat 2 (p2), emitting on_controller_action_turn_start for p2
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'complete' } } } };
    const passP1 = session.passPriority('p1');
    expect(passP1.ok, JSON.stringify(passP1.rejection)).toBe(true);
    expect(state.round.prioritySeat).toBe(2);
    expect(state.abilityRuntime!.restrictedActionTurnPlayByPlayer?.p2?.allowedCardIds).toEqual(['p2-deck-1', 'p2-deck-2']);
  });
});

it('carries the old authored target id and opposite condition through signed restore while using the current ruling',()=>{
 const {session,state}=setup(5);
 rules.processAbilityEvent(state,{id:'action-turn-start:1:p1',type:'on_controller_action_turn_start',playerId:'p1'});
 const originalAbility=state.abilityRuntime!.pack.cards[barS3Id]!.abilities.find(a=>a.id===swapAbilityId)!;
 expect(originalAbility.targets[0]!.constraints).toContainEqual({type:'not',condition:{type:'has_attribute',attribute:'特殊'}});
 const command={type:'activate_ability' as const,cardInstanceId:'bar-s3',abilityId:swapAbilityId};
 expect(session.dispatchPlayerAction('p1',command).ok).toBe(true);
 let restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
 const first=restored.state.abilityRuntime!.pendingDecision!;
 expect(first.target.id).toBe('drawn_non_special');expect(first.candidates).toEqual(['deck-spec']);
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:first.id,selectedIds:['deck-spec']}).ok).toBe(true);
 restored=rules.restoreMatchSession(restored.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
 const second=restored.state.abilityRuntime!.pendingDecision!;
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:second.id,selectedIds:['skill-c3']}).ok).toBe(true);
 expect(restored.state.cards.find(c=>c.instanceId==='deck-spec')?.zone).toBe('discard');
 expect(restored.state.players[0]!.mana).toBe(4);
 expect(restored.state.abilityRuntime!.pack.cards[barS3Id]!.abilities.find(a=>a.id===swapAbilityId)).toEqual(originalAbility);
});
