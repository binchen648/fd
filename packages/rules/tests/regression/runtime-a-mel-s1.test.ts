import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const melS1Id = 'servant.melusine.skill.sc-melusine-1';
const melS2Id = 'servant.melusine.skill.sc-melusine-2';
const albS1Id = 'servant.albion.skill.sc-albion-1';
const albS2Id = 'servant.albion.skill.sc-albion-2';
const melAbilityId = `${melS1Id}.horizon-of-light`;

const albionDeckIds = [
  'fixture.alb.b4', 'fixture.alb.b4', 'fixture.alb.b4',
  'fixture.alb.q4', 'fixture.alb.q4', 'fixture.alb.q4', 'fixture.alb.q4',
  'fixture.alb.a4', 'fixture.alb.a4',
  'fixture.alb.luck',
  'fixture.alb.surveil', 'fixture.alb.surveil',
];

function makeMelusineArchive() {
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
    id: 'servant.melusine.s1.fixture',
    name: 'Melusine S1 Fixture',
    class: 'Lancer',
    cards: [
      {
        id: melS1Id,
        name: '光之地平线',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.melusine' },
        printedText: '被动：此效果无法被复制或盗用，当梅柳齐娜战败时，展示此牌。若她战败时此牌已被展示，将你的从者梅柳齐娜替换为阿尔比恩之骸并【真名解放】（阿尔比恩之骸是一名拥有不同牌库和上述技能的从者）。',
        cardFace: { typeLabel: '被动', attributes: ['特殊'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: melAbilityId,
            sourceEligibility: { kind: 'native_skill_or_active' },
            kind: 'forced_trigger',
            printedClause: '被动：此效果无法被复制或盗用，当梅柳齐娜战败时，展示此牌。若她战败时此牌已被展示，将你的从者梅柳齐娜替换为阿尔比恩之骸并【真名解放】。',
            activation: { trigger: 'after_controller_loses_battle' },
            conditions: [{ type: 'source_card_in_zone', zone: 'skill' }],
            targets: [],
            effects: [
              {
                type: 'branch',
                branches: [
                  {
                    if: { type: 'source_revealed' },
                    then: [
                      {
                        type: 'replace_controller_servant',
                        requiredServantId: 'servant.melusine',
                        servantId: 'servant.albion',
                        deckCardIds: albionDeckIds,
                        skillCardIds: [albS1Id, albS2Id],
                        revealTrueName: true,
                      },
                    ],
                  },
                  {
                    else: [
                      {
                        type: 'reveal_source_card',
                        requiredServantId: 'servant.melusine',
                      },
                    ],
                  },
                ],
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: melS2Id,
        name: '无垢湖光',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.melusine' },
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 2, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: albS1Id,
        name: '未能回归于星的龙',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.albion' },
        cardFace: { typeLabel: '被动', attributes: ['特殊'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${albS1Id}.on-enter-skill-zone`,
            kind: 'forced_trigger',
            printedClause: '进入技能区时获得1点魔力（F2 触发探针）。',
            activation: { trigger: 'on_card_enters_skill_zone' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: albS2Id,
        name: '炎之灾厄',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.albion' },
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 4, basePower: 7 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.mel.basic',
        name: '梅柳齐娜基础攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.p1.master.skill',
        name: '御主技能探针',
        cardType: 'master_skill',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 1, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.opp.strong',
        name: '对手强力攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 8 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.alb.b4',
        name: '阿尔比恩力量4',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.alb.q4',
        name: '阿尔比恩迅捷4',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '迅捷', attributes: ['迅捷'], cost: 0, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.alb.a4',
        name: '阿尔比恩魔术4',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 0, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.alb.luck',
        name: '阿尔比恩幸运',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.alb.surveil',
        name: '阿尔比恩侦察',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup(p1ServantId = 'servant.melusine', p1SkillOwnerId: 'p1' | 'p2' = 'p1') {
  const session = rules.createMatchSession({
    startingMasterIds: referenceSevenMasters,
    startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeMelusineArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach((p, idx) => {
    p.locationId = idx < 2 ? 'miyama_town' : 'shinto';
  });
  state.players[0]!.servantCardId = p1ServantId;
  state.players[1]!.servantCardId = 'servant.artoria';

  state.cards = [
    {
      instanceId: 'p1-servant.melusine.skill.sc-melusine-1',
      definitionId: melS1Id,
      ownerPlayerId: p1SkillOwnerId,
      controllerPlayerId: 'p1',
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    },
    {
      instanceId: 'c-mel-s2',
      definitionId: melS2Id,
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    },
    {
      instanceId: 'c-p1-hand-1',
      definitionId: 'fixture.mel.basic',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'hand',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    },
    {
      instanceId: 'c-p1-hand-2',
      definitionId: 'fixture.mel.basic',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'hand',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    },
    {
      instanceId: 'c-p1-hand-3',
      definitionId: 'fixture.mel.basic',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'hand',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    },
    {
      instanceId: 'c-p1-deck-1',
      definitionId: 'fixture.mel.basic',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'deck',
      visibility: { scope: 'hidden_until_trigger' },
    },
    {
      instanceId: 'c-p1-discard-1',
      definitionId: 'fixture.mel.basic',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'discard',
      visibility: { scope: 'public' },
    },
    {
      instanceId: 'c-p1-atk',
      definitionId: 'fixture.mel.basic',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    },
    {
      instanceId: 'c-p1-master-atk',
      definitionId: 'fixture.p1.master.skill',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    },
    {
      instanceId: 'c-p2-atk',
      definitionId: 'fixture.opp.strong',
      ownerPlayerId: 'p2',
      controllerPlayerId: 'p2',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    },
  ];
  const mergedPack = {
    ...basePack,
    cards: {
      ...basePack.cards,
      ...loaded.cards,
      [melS1Id]: {
        ...basePack.cards[melS1Id],
        ...loaded.cards[melS1Id],
        initialZone: 'skill' as const,
        ownerId: 'servant.melusine',
      },
    },
  };
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, mergedPack);
  state.abilityRuntime!.cardState['p1-servant.melusine.skill.sc-melusine-1'] = { active: false, faceDown: false, playedRound: 0 };
  state.abilityRuntime!.cardState['c-mel-s2'] = { active: false, faceDown: false, playedRound: 0 };
  state.abilityRuntime!.cardState['c-p1-atk'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 0, revealedByFaceUpPlay: true };
  state.abilityRuntime!.cardState['c-p1-master-atk'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 1, revealedByFaceUpPlay: true };
  state.abilityRuntime!.cardState['c-p2-atk'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 0, revealedByFaceUpPlay: true };
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state, mergedPack };
}

function triggerDefeatBattle(state: rules.GameState, roundNumber: number) {
  state.round = { roundNumber, activePhase: 'battle', prioritySeat: 1 };
  rules.processAbilityEvent(state, {
    id: `battle-result:${roundNumber}:miyama_town`,
    type: 'after_battle_result_determined',
    battlePhaseResolutionId: `battle-phase:${roundNumber}`,
    battleId: `battle:${roundNumber}:miyama_town`,
    resultId: `result:${roundNumber}:miyama_town`,
    battlefieldId: 'miyama_town',
    battleParticipantIds: ['p1', 'p2'],
    battleResult: {
      winners: ['p2'],
      winnerIds: ['p2'],
      losers: ['p1'],
      loserIds: ['p1'],
      tiedIds: [],
      outcomeKind: 'decisive',
    },
  });
}

describe('A-MEL-S1-01 Melusine S1 Horizon of Light -> Albion replacement', () => {
  it('reveals sc-melusine-1 on first defeat without replacing servant yet, then replaces with Albion and reveals true name on second defeat', () => {
    const { session, state } = setup();

    // 1st defeat: reveal sc-melusine-1, servant remains Melusine
    triggerDefeatBattle(state, 1);

    const melS1 = state.cards.find(c => c.instanceId === 'p1-servant.melusine.skill.sc-melusine-1')!;
    expect(melS1.visibility).toEqual({ scope: 'public' });
    expect(state.abilityRuntime!.cardState['p1-servant.melusine.skill.sc-melusine-1']?.revealedByFaceUpPlay).toBe(true);
    expect(state.players[0]!.servantCardId).toBe('servant.melusine');
    expect(state.abilityRuntime!.revealedServants).not.toContain('p1');
    expect(state.abilityRuntime!.events.some(e => e.type === 'source_card_revealed' && e.sourceCardId === 'p1-servant.melusine.skill.sc-melusine-1')).toBe(true);

    // Restore roundtrip after 1st defeat preserves revealed state
    const restoredAfterFirst = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    const state2 = restoredAfterFirst.state;
    expect(state2.abilityRuntime!.cardState['p1-servant.melusine.skill.sc-melusine-1']?.revealedByFaceUpPlay).toBe(true);

    // 2nd defeat while already revealed: replace Melusine with Albion & reveal true name
    const manaBeforeReplace = state2.players[0]!.mana;
    triggerDefeatBattle(state2, 2);

    expect(state2.players[0]!.servantCardId).toBe('servant.albion');
    expect(state2.abilityRuntime!.revealedServants).toContain('p1');
    // F2: newly provisioned Albion skill fires on_card_enters_skill_zone
    expect(state2.players[0]!.mana).toBe(manaBeforeReplace + 1);
    // F1: pre-replacement attack_area card stays intact mid-battle, tagged for round-end removal
    expect(state2.cards.find(c => c.instanceId === 'c-p1-atk')!.zone).toBe('attack_area');
    expect(state2.abilityRuntime!.cardState['c-p1-atk']?.removeAtRoundEnd).toBe(true);

    // Old Melusine skills removed
    expect(state2.cards.find(c => c.instanceId === 'p1-servant.melusine.skill.sc-melusine-1')!.zone).toBe('removed_from_game');
    expect(state2.cards.find(c => c.instanceId === 'c-mel-s2')!.zone).toBe('removed_from_game');

    // New Albion skills provisioned into skill zone
    const p1Skills = state2.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'skill');
    expect(p1Skills.map(c => c.definitionId).sort()).toEqual([albS1Id, albS2Id].sort());

    // Old Melusine deck/hand/discard removed; Albion 12-card deck provisioned with 3 hand cards preserved
    expect(state2.cards.find(c => c.instanceId === 'c-p1-hand-1')!.zone).toBe('removed_from_game');
    expect(state2.cards.find(c => c.instanceId === 'c-p1-deck-1')!.zone).toBe('removed_from_game');
    expect(state2.cards.find(c => c.instanceId === 'c-p1-discard-1')!.zone).toBe('removed_from_game');

    const p1Hand = state2.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'hand');
    const p1Deck = state2.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'deck');
    expect(p1Hand.length).toBe(3);
    expect(p1Deck.length).toBe(9);
    expect([...p1Hand, ...p1Deck].map(c => c.definitionId).sort()).toEqual([...albionDeckIds].sort());
    expect(state2.abilityRuntime!.events.some(e => e.type === 'servant_replaced' && e.playerId === 'p1' && e.movedCount === 3)).toBe(true);

    // Restore roundtrip after 2nd defeat preserves Albion state and F1 removeAtRoundEnd tag
    const restoredAfterSecond = rules.restoreMatchSession(JSON.parse(JSON.stringify(restoredAfterFirst.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restoredAfterSecond.state.players[0]!.servantCardId).toBe('servant.albion');
    expect(restoredAfterSecond.state.abilityRuntime!.revealedServants).toContain('p1');
    expect(restoredAfterSecond.state.abilityRuntime!.cardState['c-p1-atk']?.removeAtRoundEnd).toBe(true);

    // F1: round-end cleanup removes pre-replacement attack_area basic card instead of leaking it into Albion's discard,
    // while preserving p1's master_skill in attack_area (closes back to skill, NOT removed_from_game).
    expect(restoredAfterSecond.state.abilityRuntime!.cardState['c-p1-master-atk']?.removeAtRoundEnd).toBeUndefined();
    (restoredAfterSecond as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    expect(restoredAfterSecond.state.cards.find(c => c.instanceId === 'c-p1-atk')!.zone).toBe('removed_from_game');
    expect(restoredAfterSecond.state.abilityRuntime!.cardState['c-p1-atk']?.removeAtRoundEnd).toBeUndefined();
    expect(restoredAfterSecond.state.cards.find(c => c.instanceId === 'c-p1-master-atk')!.zone).toBe('skill');
    expect(restoredAfterSecond.state.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'discard')).toEqual([]);

    // 3rd defeat does not re-trigger removed sc-melusine-1
    const replaceEventCountBefore = state2.abilityRuntime!.events.filter(e => e.type === 'servant_replaced').length;
    triggerDefeatBattle(state2, 3);
    expect(state2.abilityRuntime!.events.filter(e => e.type === 'servant_replaced').length).toBe(replaceEventCountBefore);
  });

  it('enforces uncopyable/unstealable guard when servant is not Melusine or source is stolen', () => {
    // Copied onto another servant
    const copied = setup('servant.artoria', 'p1');
    triggerDefeatBattle(copied.state, 1);
    expect(copied.state.abilityRuntime!.cardState['p1-servant.melusine.skill.sc-melusine-1']?.revealedByFaceUpPlay).toBeUndefined();
    expect(copied.state.players[0]!.servantCardId).toBe('servant.artoria');

    // Stolen from another owner
    const stolen = setup('servant.melusine', 'p2');
    stolen.state.abilityRuntime!.cardState['p1-servant.melusine.skill.sc-melusine-1']!.revealedByFaceUpPlay = true;
    triggerDefeatBattle(stolen.state, 1);
    expect(stolen.state.players[0]!.servantCardId).toBe('servant.melusine');
  });

  it('rejects malformed replace_controller_servant shapes in loader', () => {
    const bad = makeMelusineArchive();
    const branch = (bad.cards[0]!.abilities[0]!.effects[0] as { branches: Array<{ then?: Array<Record<string, unknown>> }> }).branches[0]!;
    branch.then![0] = {
      type: 'replace_controller_servant',
      servantId: '',
      deckCardIds: [],
      skillCardIds: [],
    };
    const loaded = rules.loadAuthoringJson(bad);
    expect(loaded.report.length).toBeGreaterThan(0);
  });
});
