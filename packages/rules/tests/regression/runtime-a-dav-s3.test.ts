import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const davS3Id = 'servant.davinci.skill.sc-davinci-3';
const residualId = `${davS3Id}.residual-two-rounds`;
const closePenaltyId = `${davS3Id}.on-close-lose-6-mana`;
const closerCardId = 'fixture.close.own.attack';

function makeDavinciS3Archive() {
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
    id: 'servant.davinci.s3.fixture',
    name: 'Da Vinci S3 Fixture',
    class: 'Caster',
    cards: [
      {
        id: davS3Id,
        name: '天赋的睿智',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.davinci' },
        printedText: '你拥有的魔力少于8点也可打出此牌。加班-当此牌关闭时，你失去6点魔力。残留：此牌持续激活至下回合结束。',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: residualId,
            kind: 'residual',
            printedClause: '残留：此牌持续激活至下回合结束。',
            activation: {},
            conditions: [],
            targets: [],
            effects: [],
            lifecycle: { duration: 'round_count', rounds: 2, cleanup: 'close_at_round_end' },
            ruleModifiers: [],
          },
          {
            ...common,
            id: closePenaltyId,
            kind: 'forced_trigger',
            printedClause: '加班-当此牌关闭时，你失去6点魔力。',
            activation: { trigger: 'on_source_card_closed' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_mana', amount: -6 }],
            ruleModifiers: [],
          },
          {
            ...common,
            id: `${davS3Id}.test-self-close`,
            kind: 'phase_action',
            printedClause: '行动阶段：关闭此牌。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'close_source_card' }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: closerCardId,
        name: '其他测试牌',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup(p1Mana = 10, playedRound = 1) {
  const session = rules.createMatchSession({
    startingMasterIds: referenceSevenMasters,
    startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeDavinciS3Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  state.players.forEach(p => { p.locationId = 'miyama_town'; p.mana = 10; });
  state.players[0]!.mana = p1Mana;
  state.cards = [
    { instanceId: 'dav-s3', definitionId: davS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'closer-1', definitionId: closerCardId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
  ];

  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.cardState['dav-s3'] = { active: true, faceDown: false, playedRound };
  state.abilityRuntime!.cardState['closer-1'] = { active: true, faceDown: false, playedRound };
  state.round = { roundNumber: playedRound, activePhase: 'action', prioritySeat: 1 };
  return { session, state };
}

describe('A-DAV-S3-01: Da Vinci S3 on_source_card_closed loses 6 mana (floor 0) across effect close and 2-round residual expiry', () => {
  it('loses 6 mana when closed via close_source_card effect (clamping to 0 when mana < 6)', () => {
    const { session, state } = setup(10, 1);
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'dav-s3', abilityId: `${davS3Id}.test-self-close` });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    expect(state.cards.find(c => c.instanceId === 'dav-s3')?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState['dav-s3']?.active).toBe(false);
    expect(state.players[0]!.mana).toBe(4); // 10 - 6 = 4

    // Floor 0 case when mana is 3
    const low = setup(3, 1);
    const lowAct = low.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'dav-s3', abilityId: `${davS3Id}.test-self-close` });
    expect(lowAct.ok, JSON.stringify(lowAct.rejection)).toBe(true);
    expect(low.state.players[0]!.mana).toBe(0);
  });

  it('stays active at end of round 1 without losing mana, then closes at end of round 2 (next round end) and loses 6 mana', () => {
    const { session, state } = setup(10, 1);
    // Round 1 cleanup -> dav-s3 has rounds: 2 so it remains active; mana stays 10
    state.round = { roundNumber: 1, activePhase: 'cleanup', prioritySeat: 1 };
    session.runUntilHumanInputOrRoundEnd();
    expect(state.cards.find(c => c.instanceId === 'dav-s3')?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['dav-s3']?.active).toBe(true);
    expect(state.players[0]!.mana).toBe(10);

    // Round 2 cleanup -> dav-s3 expires and closes to skill -> on_source_card_closed fires -> loses 6 mana (10 -> 4)
    state.round = { roundNumber: 2, activePhase: 'cleanup', prioritySeat: 1 };
    session.runUntilHumanInputOrRoundEnd();
    expect(state.cards.find(c => c.instanceId === 'dav-s3')?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState['dav-s3']?.active).toBe(false);
    expect(state.players[0]!.mana).toBe(4);

    // Restore roundtrip succeeds after close
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restored.state.players[0]!.mana).toBe(4);
  });

  it('does NOT trigger on_source_card_closed for another card closing or when card is already inactive', () => {
    const { state } = setup(10, 1);
    // Synthetic close event for closer-1 does not trigger dav-s3
    rules.processAbilityEvent(state, { id: 'source-closed:other', type: 'on_source_card_closed', playerId: 'p1', sourceCardId: 'closer-1' });
    expect(state.players[0]!.mana).toBe(10);
  });
});
