import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import tortureOriginal from '../fixtures/carmilla-torture-combat-source.json';

const nobuS2Id = 'servant.nobunaga.skill.sc-nobunaga-2';
const carmillaS3Id = 'servant.carmilla.skill.sc-carmilla-3';
const hassanNpId = 'servant.hassan.skill.sc-hassan-np';

function makePool40CombatArchive() {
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
    id: 'pool40.cbt.post.battle.fixture',
    name: 'POOL40 CBT-POST-BATTLE Fixture',
    class: 'Archer',
    cards: [
      {
        id: nobuS2Id,
        name: '三段击',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.nobunaga' },
        printedText: '【真名解放】三千世界-战斗阶段：与你位于同一战场的对手控制的非❄魔术攻击威力-2，战力结算时，令所有控制威力为0的非残留攻击的交战对手【败北】。',
        cardFace: { typeLabel: '迅捷/宝具', attributes: ['迅捷', '宝具'], cost: 7, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${nobuS2Id}.debuff-non-magic`,
            kind: 'phase_action',
            printedClause: '与你位于同一战场的对手控制的非魔术攻击威力-2。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                type: 'combat_power_modifier',
                operation: 'add',
                rule: 'attack.currentPower',
                scope: {
                  controller: 'engaged_opponents_same_battlefield',
                  object: 'attack_card',
                  constraints: [{ type: 'not', condition: { type: 'has_attribute', attribute: '魔术' } }],
                },
                value: -2,
                lifecycle: { duration: 'this_round' },
              },
            ],
          },
          {
            ...common,
            id: `${nobuS2Id}.defeat-zero-non-residual`,
            kind: 'forced_trigger',
            printedClause: '战力结算时，令所有控制威力为0的非残留攻击的交战对手【败北】。',
            activation: { trigger: 'after_battle_power_calculated', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'zero_targets',
                type: 'player',
                selector: 'zero_power_non_residual_battle_opponents',
                selection: 'all',
              },
            ],
            effects: [{ type: 'apply_defeat_status', targetRef: 'zero_targets' }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: carmillaS3Id,
        name: '幻想铁处女',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.carmilla' },
        printedText: '【真名解放】战斗阶段：战斗结束后，偷取一名合计威力低于你的你战斗中的败者3点战果。',
        cardFace: { typeLabel: '特殊/宝具', attributes: ['特殊', '宝具'], cost: 7, basePower: 10 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${carmillaS3Id}.steal-weaker-loser`,
            kind: 'forced_trigger',
            printedClause: '战斗结束后，偷取一名合计威力低于你的你战斗中的败者3点战果。',
            activation: { trigger: 'after_battle_ended', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'weaker_loser',
                type: 'player',
                selector: 'weaker_battle_losers',
                count: { min: 1, max: 1 },
              },
            ],
            effects: [{ type: 'steal_vp', target: 'weaker_loser', amount: 3 }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: hassanNpId,
        name: '妄想心音',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hassan' },
        printedText: '【真名解放】只有当真名隐藏时才能使用此牌。战斗阶段：如果你战胜了一名玩家，将本回合获得的战果翻倍。如果游戏除你外仅剩1名玩家，改为使其【败北】。',
        cardFace: { typeLabel: '迅捷/宝具', attributes: ['迅捷', '宝具'], cost: 7, basePower: 6 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${hassanNpId}.double-win-vp`,
            kind: 'phase_action',
            printedClause: '战斗阶段：如果你战胜了一名玩家，将本回合获得的战果翻倍。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [{ type: 'not', condition: { type: 'active_opponents_count_equals', count: 1 } }],
            targets: [],
            effects: [],
            lifecycle: { duration: 'this_round' },
            ruleModifiers: [
              {
                operation: 'set',
                rule: 'battle.win_vp_multiplier',
                scope: { subject: 'controller' },
                value: 2,
                lifecycle: { duration: 'this_round' },
              },
            ],
          },
          {
            ...common,
            id: `${hassanNpId}.endgame-defeat`,
            kind: 'phase_action',
            printedClause: '如果游戏除你外仅剩1名玩家，改为使其【败北】。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [{ type: 'active_opponents_count_equals', count: 1 }],
            targets: [
              {
                id: 'sole_opponent',
                type: 'player',
                selector: 'engaged_opponents_same_battlefield',
                selection: 'all',
              },
            ],
            effects: [{ type: 'apply_defeat_status', targetRef: 'sole_opponent' }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.nonmagic.p2',
        name: '非魔术2威攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.nonmagic.residual.p2',
        name: '非魔术2威残留攻击',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: 'fixture.nonmagic.residual.p2.res',
            kind: 'residual',
            printedClause: '残留。',
            activation: {},
            conditions: [],
            targets: [],
            effects: [],
            lifecycle: { duration: 'while_active' },
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.magic.p2',
        name: '魔术2威攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup() {
  const session = rules.createMatchSession({
    startingMasterIds: referenceSevenMasters,
    startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makePool40CombatArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach((p, idx) => {
    p.locationId = idx < 4 ? 'miyama_town' : 'magic_workshop';
    p.mana = 10;
    p.vp = 5;
  });

  state.cards = [
    { instanceId: 'nobu-s2', definitionId: nobuS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p2-nonmagic', definitionId: 'fixture.nonmagic.p2', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p3-residual', definitionId: 'fixture.nonmagic.residual.p2', ownerPlayerId: 'p3', controllerPlayerId: 'p3', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'p4-magic', definitionId: 'fixture.magic.p2', ownerPlayerId: 'p4', controllerPlayerId: 'p4', zone: 'attack_area', visibility: { scope: 'public' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  for (const c of state.cards) {
    state.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: 1 };
  }
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-CBT-POST-BATTLE: POOL40 combat settlement primitives (Nobunaga S2, Carmilla S3, Hassan NP)', () => {
  it('Nobunaga S2: debuffs engaged non-魔术 attacks by -2 and defeats only opponents controlling a 0-power non-residual attack', () => {
    const { session, state } = setup();
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'nobu-s2', abilityId: `${nobuS2Id}.debuff-non-magic` });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // p2 non-magic 2 -> 0 (non-residual); p3 non-magic residual 2 -> 0 (residual!); p4 magic stays 2
    expect(rules.calculateCardPower(state, 'p2-nonmagic').value).toBe(0);
    expect(rules.calculateCardPower(state, 'p3-residual').value).toBe(0);
    expect(rules.calculateCardPower(state, 'p4-magic').value).toBe(2);

    rules.processAbilityEvent(state, {
      id: 'power-calc:1:miyama_town',
      type: 'after_battle_power_calculated',
      battlePhaseResolutionId: 'battle-phase:1',
      battleId: 'battle:1:miyama_town',
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1', 'p2', 'p3', 'p4'],
      battleParticipantPowers: { p1: 5, p2: 0, p3: 0, p4: 2 },
    });

    // ONLY p2 is defeated (p3's 0-power attack is residual; p4's attack is 魔术 power 2)
    expect(state.abilityRuntime!.effectDefeats?.[0]?.targetPlayerIds).toEqual(['p2']);
  });

  it('Carmilla S3: steals up to 3 VP from a weaker battle loser after battle ends, excluding equal/higher-power losers and clamping to victim VP', () => {
    const { session, state } = setup();
    state.cards = [
      { instanceId: 'carm-s3', definitionId: carmillaS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState = { 'carm-s3': { active: true, faceDown: false, playedRound: 1 } };
    state.players[0]!.vp = 5;
    state.players[1]!.vp = 2; // p2 has only 2 VP -> steals 2 (floor 0)
    state.players[2]!.vp = 6; // p3 has power 12 > p1 power 10 (lost due to defeat effect) -> NOT weaker!
    state.abilityRuntime!.trustedBattleResultSnapshots = {
      'r1-miyama': {
        battlePhaseResolutionId: 'battle-phase:1',
        battleId: 'battle:1:miyama_town',
        resultId: 'r1-miyama',
        battlefieldId: 'miyama_town',
        battleParticipantIds: ['p1', 'p2', 'p3'],
        battleParticipantPowers: { p1: 10, p2: 4, p3: 12 },
        winners: ['p1'],
        loserIds: ['p2', 'p3'],
      },
    };

    rules.processAbilityEvent(state, {
      id: 'battle-ended:1:miyama_town',
      type: 'after_battle_ended',
      battlePhaseResolutionId: 'battle-phase:1',
      battleId: 'battle:1:miyama_town',
      resultId: 'r1-miyama',
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1', 'p2', 'p3'],
    });

    const d = state.abilityRuntime!.pendingDecision!;
    // Only p2 is a weaker battle loser (p3 had power 12 >= 10)
    expect(d.candidates).toEqual(['p2']);
    const pick = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d.id, selectedIds: ['p2'] });
    expect(pick.ok, JSON.stringify(pick.rejection)).toBe(true);
    expect(state.players[1]!.vp).toBe(0);
    expect(state.players[0]!.vp).toBe(7); // 5 + 2 = 7
  });

  it('Hassan NP: doubles battle win VP via battle.win_vp_multiplier when >1 active opponents remain, and switches to direct defeat when only 1 active opponent remains', () => {
    const { session, state } = setup();
    state.cards = [
      { instanceId: 'has-np', definitionId: hassanNpId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState = { 'has-np': { active: true, faceDown: false, playedRound: 1 } };

    // With 6 active opponents, double-win-vp is legal and endgame-defeat is NOT legal
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'has-np', abilityId: `${hassanNpId}.double-win-vp` });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'has-np', abilityId: `${hassanNpId}.endgame-defeat` }).ok).toBe(false);

    // Apply battle scoring: p1 wins miyama_town against p2 (normal win reward 2 VP -> doubled to 4 VP!)
    state.battleResults = [
      {
        battlefieldId: 'miyama_town',
        participantPlayerIds: ['p1', 'p2'],
        winnerPlayerIds: ['p1'],
        loserPlayerIds: ['p2'],
        vpReward: 2,
        powerByPlayer: { p1: 6, p2: 2 },
        tied: false,
      } as unknown as typeof state.battleResults[number],
    ];
    const scored = rules.applyBattleScoring(state);
    expect(scored.nextState.players[0]!.vp - state.players[0]!.vp).toBe(4);

    // Endgame (only 1 active opponent p2 remains): endgame-defeat becomes legal and defeats p2
    const end = setup();
    end.state.cards = [
      { instanceId: 'has-np', definitionId: hassanNpId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    end.state.abilityRuntime!.cardState = { 'has-np': { active: true, faceDown: false, playedRound: 1 } };
    end.state.players.forEach((p, idx) => { if (idx >= 2) p.status = 'eliminated'; });
    expect(end.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'has-np', abilityId: `${hassanNpId}.double-win-vp` }).ok).toBe(false);
    const defeat = end.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'has-np', abilityId: `${hassanNpId}.endgame-defeat` });
    expect(defeat.ok, JSON.stringify(defeat.rejection)).toBe(true);
    expect(end.state.abilityRuntime!.effectDefeats?.[0]?.targetPlayerIds).toEqual(['p2']);
  });

  it('rejects malformed steal_vp and battle.win_vp_multiplier in loader and preserves battle.win_vp_multiplier across restore', () => {
    const bad1 = makePool40CombatArchive();
    (bad1.cards[1]!.abilities[0]!.effects[0] as Record<string, unknown>).amount = 0;
    expect(rules.loadAuthoringJson(bad1).report.length).toBeGreaterThan(0);

    const bad2 = makePool40CombatArchive();
    (bad2.cards[2]!.abilities[0]!.ruleModifiers[0] as Record<string, unknown>).value = 0;
    expect(rules.loadAuthoringJson(bad2).report.length).toBeGreaterThan(0);

    const { session, state } = setup();
    state.cards = [
      { instanceId: 'has-np', definitionId: hassanNpId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState = { 'has-np': { active: true, faceDown: false, playedRound: 1 } };
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'has-np', abilityId: `${hassanNpId}.double-win-vp` }).ok).toBe(true);
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    restored.state.battleResults = [
      {
        battlefieldId: 'miyama_town',
        participantPlayerIds: ['p1', 'p2'],
        winnerPlayerIds: ['p1'],
        loserPlayerIds: ['p2'],
        vpReward: 2,
        powerByPlayer: { p1: 6, p2: 2 },
        tied: false,
      } as unknown as typeof restored.state.battleResults[number],
    ];
    const scored = rules.applyBattleScoring(restored.state);
    expect(scored.nextState.players[0]!.vp - restored.state.players[0]!.vp).toBe(4);
  });
});

it('full printed Carmilla S3 excludes the successful combat Torture target and still steals from an eligible weaker loser', () => {
  const {session,state}=setup();
  const abilityId=carmillaS3Id+'.steal-weaker-loser';
  const tortureId='servant.carmilla.skill.sc-carmilla-2';
  const tortureAbilityId=tortureId+'.activate-opponent-dark-attack';
  const exactText='战斗阶段：战斗结束后，偷取一名合计威力低于你的你战斗中的败者3点战果。你无法偷取你使用了【拷问技术】的战斗阶段能力的玩家。';
  const original=makePool40CombatArchive().cards.find(c=>c.id===carmillaS3Id)!;
  const source=rules.loadAuthoringJson({
    schemaVersion:'fd-card-authoring-v1',id:'fixture.carmilla.full-s3',name:'Full print S3 only',
    cards:[{...original,abilities:original.abilities.map(a=>({...a,kind:'optional_trigger',printedClause:exactText,
      responseWindow:{opens:'after_battle_ended',order:'turn_order',passBehavior:'decline_this_window'}}))},
      ...tortureOriginal.cards],
  });
  expect(source.report).toEqual([]);
  Object.assign(state.abilityRuntime!.pack.cards,source.cards);
  const actor='p1', excluded='p2', eligible='p3';
  state.players[0]!.servantCardId='servant.carmilla';
  for (const p of state.players) {
    p.locationId=[actor,excluded,eligible].includes(p.id)?'miyama_town':'magic_workshop';
    p.vp=5;
  }
  state.cards=([
    ['iron',carmillaS3Id,actor,'attack_area'],['torture',tortureId,actor,'attack_area'],
    ['weak-locked','fixture.nonmagic.p2',excluded,'hand'],['weak-actor-companion','fixture.nonmagic.p2',excluded,'hand'],['weak-legal','fixture.nonmagic.p2',eligible,'attack_area'],
  ] as const).map(([instanceId,definitionId,ownerPlayerId,zone])=>({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:{scope:'public'}}));
  state.abilityRuntime!.cardState=Object.fromEntries(state.cards.map(c=>[c.instanceId,{active:c.zone==='attack_area',faceDown:false,playedRound:1}]));
  state.round.activePhase='action';
  state.round.prioritySeat=2;
  rules.initializeActionTurns(state);
  expect(session.dispatchPlayerAction(excluded,{type:'skip_normal_move'}).ok).toBe(true);
  for(const cardInstanceId of ['weak-locked','weak-actor-companion']){
    expect(session.dispatchPlayerAction(excluded,{type:'stage_attack_card',cardInstanceId,faceDown:cardInstanceId==='weak-locked'}).ok).toBe(true);
  }
  expect(session.dispatchPlayerAction(excluded,{type:'confirm_staged_attack'}).ok).toBe(true);
  rules.advanceAbilityPhase(state,'battle',state.round.roundNumber);
  state.round.prioritySeat=1;
  expect(session.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'torture',abilityId:tortureAbilityId}).ok).toBe(true);
  const dark=session.getPlayerView(actor).legalActions.find(a=>a.type==='choose_target')!;
  const hiddenSlot='hidden-field-'+state.cards.findIndex(c=>c.instanceId==='weak-locked');
  expect(dark.candidates).toEqual([hiddenSlot]);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:dark.decisionId,selectedIds:[hiddenSlot]}).ok).toBe(true);
  expect(state.abilityRuntime!.events).toContainEqual(expect.objectContaining({type:'carmilla_torture_combat_resolved',cardInstanceId:'weak-locked',details:{round:String(state.round.roundNumber),affectedControllerId:excluded}}));
  state.round.prioritySeat=7;
  state.eventPlacements=[];
  state.currentSituationModifiers=[];
  const pass=session.passPriority('p7');
  expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
  const action=session.getPlayerView(actor).legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===abilityId)!;
  expect(action).toBeDefined();
  expect(session.dispatchPlayerAction(actor,action).ok).toBe(true);
  const pick=session.getPlayerView(actor).legalActions.find(a=>a.type==='choose_target')!;
  expect(pick?.candidates).toEqual([eligible]);
  const before=state.players.map(p=>p.vp);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:pick.decisionId,selectedIds:[excluded]}).ok).toBe(false);
  expect(state.players.map(p=>p.vp)).toEqual(before);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:pick.decisionId,selectedIds:[eligible]}).ok).toBe(true);
  expect(state.players.find(p=>p.id===excluded)!.vp).toBe(before[1]);
  expect(state.players.find(p=>p.id===eligible)!.vp).toBe(before[2]!-3);
});
