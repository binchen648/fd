import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  initializeAbilityRuntime,
  loadAuthoringJson,
  restoreMatchSession,
} from '../../src/index';

const billyS1Id = 'servant.billy.skill.sc-billy-1';
const billyS2Id = 'servant.billy.skill.sc-billy-2';
const billyS3Id = 'servant.billy.skill.sc-billy-3';
const abilityId = 'servant.billy.skill.sc-billy-1.close-skills-and-activate-hidden-agility';

const hiddenAgilityConstraints = [
  { type: 'card_face_down' },
  { type: 'not', condition: { type: 'card_active' } },
  { type: 'not', condition: { type: 'not_card_type', cardType: 'basic_attack' } },
  { type: 'has_attribute', attribute: '迅捷' },
];

function makeBillyS1Archive() {
  return {
    schemaVersion: 'fd-card-authoring-v1',
    archiveType: 'servant_skill_card_archive',
    id: 'servant.billy.s1.fixture',
    name: 'Billy S1 Fixture',
    class: 'Archer',
    cards: [
      {
        id: billyS1Id,
        name: '坏音霹雳',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.billy' },
        printedText: '【真名解放】\n被动/战斗阶段：关闭比利小子的技能牌，激活你控制的至多2张暗置的迅捷基础攻击。你可以花费3点魔力改为激活你所有暗置的迅捷基础攻击。',
        cardFace: { typeLabel: '被动', attributes: [], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: `${billyS1Id}.release`,
            kind: 'declaration_reveal',
            printedClause: '【真名解放】',
            activation: { trigger: 'on_use_declared' },
            effects: [{ type: 'reveal_information', subject: 'controller.servant', scope: 'servant_package' }],
            execution: { mode: 'automatic' },
          },
          {
            id: abilityId,
            kind: 'phase_action',
            printedClause: '被动/战斗阶段：关闭比利小子的技能牌，激活你控制的至多2张暗置的迅捷基础攻击。你可以花费3点魔力改为激活你所有暗置的迅捷基础攻击。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'mode',
                type: 'choice',
                count: { min: 1, max: 1 },
                options: [
                  { id: 'up_to_2_free', label: '0费激活至多2张暗置迅捷基础攻击' },
                  {
                    id: 'pay_3_all',
                    label: '花费3点魔力激活全部暗置迅捷基础攻击',
                    conditions: [{ type: 'controller_mana_at_least', value: 3 }],
                  },
                ],
              },
              {
                id: 'hidden_agility_up_to_2',
                type: 'card_instance',
                scope: { zone: 'attack_area', owner: 'any', controller: 'self' },
                count: { min: 0, max: 2 },
                constraints: hiddenAgilityConstraints,
              },
              {
                id: 'hidden_agility_all',
                type: 'card_instance',
                selection: 'all',
                scope: { zone: 'attack_area', owner: 'any', controller: 'self' },
                count: { min: 0, max: 20 },
                constraints: hiddenAgilityConstraints,
              },
            ],
            effects: [
              {
                type: 'close_cards',
                cardIds: [billyS1Id, billyS2Id, billyS3Id],
                selection: 'all',
              },
              {
                type: 'branch',
                branches: [
                  {
                    if: { type: 'choice_is', choiceId: 'mode', value: 'pay_3_all' },
                    then: [
                      { type: 'pay_mana', amount: 3 },
                      {
                        type: 'move_card',
                        target: 'hidden_agility_all',
                        to: { zone: 'attack_area', owner: 'controller' },
                        activate: true,
                      },
                    ],
                  },
                  {
                    if: { type: 'choice_is', choiceId: 'mode', value: 'up_to_2_free' },
                    then: [
                      {
                        type: 'move_card',
                        target: 'hidden_agility_up_to_2',
                        to: { zone: 'attack_area', owner: 'controller' },
                        activate: true,
                      },
                    ],
                  },
                ],
              },
            ],
            cost: [],
            creates: [],
            ruleModifiers: [],
            lifecycle: {},
            responseWindow: {},
            limit: { type: 'per_round', uses: 1, scope: 'this_card' },
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
      {
        id: billyS2Id,
        name: '坏音霹雳',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.billy' },
        printedText: '测试用比利技能2。',
        cardFace: { typeLabel: '迅捷/宝具', attributes: ['迅捷', '宝具'], cost: 0, basePower: 8 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'basic.agility.cost1',
        name: '迅捷基础攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 1, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [],
      },
      {
        id: 'basic.strength.cost1',
        name: '力量基础攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 1, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [],
      },
      {
        id: 'servant.other.skill.agility',
        name: '非基础迅捷技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 0, basePower: 5 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [],
      },
    ],
  };
}

function setup(p1Mana = 5, hiddenAgilityCount = 3) {
  const session = createMatchSession({ restorePackKind: 'trusted_authoring_fixture', seed: 20261125, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], preserveRosterOrder: true, startingMasterIds: ['master.shirou-meal','master.tokiomi','master.ryuunosuke','master.sion','master.roche','master.fujino','master.caules-yggdmillennia'], startingServantIds: ['servant.billy','servant.hassanhf','servant.benkei','servant.euryale','servant.nero','servant.enkidu','servant.vlad'] });
  const state = session.state;
  const loaded = loadAuthoringJson(makeBillyS1Archive());
  expect(loaded.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  state.players[0]!.mana = p1Mana;
  state.players[0]!.locationId = 'miyama_town';
  state.players[1]!.mana = 10;
  state.players[1]!.locationId = 'miyama_town';
  state.cards = [
    { instanceId: 'bil-s1', definitionId: billyS1Id, zone: 'field', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'public' } },
    { instanceId: 'bil-s2', definitionId: billyS2Id, zone: 'attack_area', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'public' } },
    { instanceId: 'other-skill', definitionId: 'servant.other.skill.agility', zone: 'attack_area', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'public' } },
  ];
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
  state.abilityRuntime!.cardState['bil-s1'] = { active: true, faceDown: false, playedRound: 1 };
  state.abilityRuntime!.cardState['bil-s2'] = { active: true, faceDown: false, playedRound: 1 };
  state.abilityRuntime!.cardState['other-skill'] = { active: true, faceDown: false, playedRound: 1 };
  state.modeState = {};

  // Seed face-down attack_area cards: N eligible Agility basics + ineligible distractors
  for (let i = 1; i <= hiddenAgilityCount; i++) {
    const id = `hidden-agi-${i}`;
    state.cards.push({ instanceId: id, definitionId: 'basic.agility.cost1', zone: 'attack_area', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } });
    state.abilityRuntime!.cardState[id] = { active: false, faceDown: true, playedRound: 1 };
  }
  // Ineligible: face-up active Agility basic, face-down Strength basic, face-down non-basic Agility skill, opponent's face-down Agility basic
  state.cards.push(
    { instanceId: 'faceup-agi', definitionId: 'basic.agility.cost1', zone: 'attack_area', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'public' } },
    { instanceId: 'hidden-str', definitionId: 'basic.strength.cost1', zone: 'attack_area', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'hidden-nonbasic-agi', definitionId: 'servant.other.skill.agility', zone: 'attack_area', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'p2-hidden-agi', definitionId: 'basic.agility.cost1', zone: 'attack_area', ownerPlayerId: 'p2', controllerPlayerId: 'p2', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
  );
  state.abilityRuntime!.cardState['faceup-agi'] = { active: true, faceDown: false, playedRound: 1 };
  state.abilityRuntime!.cardState['hidden-str'] = { active: false, faceDown: true, playedRound: 1 };
  state.abilityRuntime!.cardState['hidden-nonbasic-agi'] = { active: false, faceDown: true, playedRound: 1 };
  state.abilityRuntime!.cardState['p2-hidden-agi'] = { active: false, faceDown: true, playedRound: 1 };

  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('A-BIL-S1-01: close Billy skills + activate up to 2 (0 mana) or all (3 mana) face-down Agility basics in-place', () => {
  it('closes all active Billy skills (leaving non-Billy active), continues after source closes, restores pending choice cleanly, and activates up to 2 chosen hidden Agility basics for 0 mana', () => {
    const { session, state } = setup(5, 3);
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bil-s1', abilityId });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const modeDecision = state.abilityRuntime!.pendingDecision!;
    expect(modeDecision.candidates).toEqual(['up_to_2_free', 'pay_3_all']);

    const chooseMode = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: modeDecision.id,
      selectedIds: ['up_to_2_free'],
    });
    expect(chooseMode.ok, JSON.stringify(chooseMode.rejection)).toBe(true);

    // Both Billy skills closed; non-Billy skill remains active
    expect(state.cards.find(c => c.instanceId === 'bil-s1')?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState['bil-s1']?.active).toBe(false);
    expect(state.cards.find(c => c.instanceId === 'bil-s2')?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState['bil-s2']?.active).toBe(false);
    expect(state.abilityRuntime!.cardState['other-skill']?.active).toBe(true);

    // Pending target selection contains ONLY the 3 eligible controlled face-down Agility basics
    const targetDecision = state.abilityRuntime!.pendingDecision!;
    expect(targetDecision.candidates).toEqual(['hidden-agi-1', 'hidden-agi-2', 'hidden-agi-3']);

    // Save & restore while pending AFTER source skill closed
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    const badPick = restored.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: targetDecision.id,
      selectedIds: ['hidden-str'],
    });
    expect(badPick.ok).toBe(false);

    const pick2 = restored.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: targetDecision.id,
      selectedIds: ['hidden-agi-1', 'hidden-agi-3'],
    });
    expect(pick2.ok, JSON.stringify(pick2.rejection)).toBe(true);
    expect(restored.state.players[0]!.mana).toBe(5); // 0 mana spent, no replay cost
    expect(restored.state.abilityRuntime!.cardState['hidden-agi-1']).toMatchObject({ active: true, faceDown: false });
    expect(restored.state.cards.find(c => c.instanceId === 'hidden-agi-1')?.visibility).toEqual({ scope: 'public' });
    expect(restored.state.abilityRuntime!.cardState['hidden-agi-3']).toMatchObject({ active: true, faceDown: false });
    expect(restored.state.abilityRuntime!.cardState['hidden-agi-2']).toMatchObject({ active: false, faceDown: true });
    expect(restored.state.abilityRuntime!.cardState['hidden-str']).toMatchObject({ active: false, faceDown: true });
  });

  it('pays 3 mana and automatically activates ALL 3 eligible face-down Agility basics without allowing partial subset selection', () => {
    const { session, state } = setup(5, 3);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bil-s1', abilityId }).ok).toBe(true);
    const modeId = state.abilityRuntime!.pendingDecision!.id;
    const chooseAll = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: modeId,
      selectedIds: ['pay_3_all'],
    });
    expect(chooseAll.ok, JSON.stringify(chooseAll.rejection)).toBe(true);
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(state.players[0]!.mana).toBe(2); // 5 - 3
    expect(state.abilityRuntime!.cardState['bil-s1']?.active).toBe(false);
    expect(state.abilityRuntime!.cardState['bil-s2']?.active).toBe(false);
    for (const id of ['hidden-agi-1', 'hidden-agi-2', 'hidden-agi-3']) {
      expect(state.abilityRuntime!.cardState[id]).toMatchObject({ active: true, faceDown: false });
      expect(state.cards.find(c => c.instanceId === id)?.visibility).toEqual({ scope: 'public' });
    }
    // Distractors untouched
    expect(state.abilityRuntime!.cardState['hidden-str']).toMatchObject({ active: false, faceDown: true });
    expect(state.abilityRuntime!.cardState['hidden-nonbasic-agi']).toMatchObject({ active: false, faceDown: true });
    expect(state.abilityRuntime!.cardState['p2-hidden-agi']).toMatchObject({ active: false, faceDown: true });
  });

  it('hides pay_3_all when mana is 2 and atomically rejects direct pay_3_all submission without closing skills or spending mana', () => {
    const { session, state } = setup(2, 3);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bil-s1', abilityId }).ok).toBe(true);
    const modeDecision = state.abilityRuntime!.pendingDecision!;
    expect(modeDecision.candidates).toEqual(['up_to_2_free']);

    const bad = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: modeDecision.id,
      selectedIds: ['pay_3_all'],
    });
    expect(bad.ok).toBe(false);
    expect(state.players[0]!.mana).toBe(2);
    expect(state.abilityRuntime!.cardState['bil-s1']?.active).toBe(true);
    expect(state.abilityRuntime!.cardState['bil-s2']?.active).toBe(true);
  });

  it('handles 0 eligible hidden Agility basics cleanly under up_to_2_free (closes Billy skills, activates 0)', () => {
    const { session, state } = setup(2, 0);
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bil-s1', abilityId }).ok).toBe(true);
    const modeId = state.abilityRuntime!.pendingDecision!.id;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: modeId, selectedIds: ['up_to_2_free'] }).ok).toBe(true);
    const targetId = state.abilityRuntime!.pendingDecision!.id;
    const pickZero = session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: targetId, selectedIds: [] });
    expect(pickZero.ok, JSON.stringify(pickZero.rejection)).toBe(true);
    expect(state.abilityRuntime!.cardState['bil-s1']?.active).toBe(false);
    expect(state.abilityRuntime!.cardState['bil-s2']?.active).toBe(false);
  });

  it('rejects duplicate target selection under up_to_2_free and respects card_close forbid protection', () => {
    const { session, state } = setup(5, 2);
    state.abilityRuntime!.ongoingEffects.push({
      id: 'forbid-close-bil-s2',
      sourceCardId: 'other-skill',
      abilityId: 'op:test.forbid_close',
      controllerId: 'p1',
      duration: 'this_round',
      startRound: 1,
      expiresAtRound: 2,
      publicZones: [],
      powerModifiers: [],
      ruleModifiers: [
        {
          id: 'forbid-close-bil-s2-mod',
          definition: {
            id: 'forbid-close-bil-s2-mod',
            operation: 'forbid',
            rule: 'card_close',
            scope: { controller: 'self', constraints: [{ type: 'has_card_id', cardId: billyS2Id }] },
            lifecycle: { duration: 'this_round' },
          },
        },
      ],
    });
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'bil-s1', abilityId }).ok).toBe(true);
    const modeId = state.abilityRuntime!.pendingDecision!.id;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: modeId, selectedIds: ['up_to_2_free'] }).ok).toBe(true);

    // bil-s1 closed, bil-s2 protected by forbid_action(card_close)
    expect(state.abilityRuntime!.cardState['bil-s1']?.active).toBe(false);
    expect(state.abilityRuntime!.cardState['bil-s2']?.active).toBe(true);

    const targetId = state.abilityRuntime!.pendingDecision!.id;
    const dup = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: targetId,
      selectedIds: ['hidden-agi-1', 'hidden-agi-1'],
    });
    expect(dup.ok).toBe(false);
  });

  it('rejects a stale paid mode when every Billy skill has left play before payment', () => {
    const {session,state}=setup(5,3);
    expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'bil-s1',abilityId}).ok).toBe(true);
    const decisionId=state.abilityRuntime!.pendingDecision!.id;
    for (const id of ['bil-s1','bil-s2']) {
      state.cards.find(c=>c.instanceId===id)!.zone='skill';
      state.abilityRuntime!.cardState[id]!.active=false;
    }
    const result=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId,selectedIds:['pay_3_all']});
    expect(result.ok).toBe(false);
    expect(state.players[0]!.mana).toBe(5);
    expect(state.abilityRuntime!.cardState['hidden-agi-1']).toMatchObject({active:false,faceDown:true});
  });
});
