import { describe, expect, it } from 'vitest';
import {
  advanceAbilityPhase,
  createMatchSession,
  initializeAbilityRuntime,
  loadAuthoringJson,
  playAbilityCardBatch,
  restoreMatchSession,
} from '../../src/index';
import * as rules from '../../src/ability/interpreter';

const hokusaiS3Id = 'servant.hokusai.skill.sc-hokusai-3';
const leonidasS2Id = 'servant.leonidas.skill.sc-leonidas-2';

function makeNextRoundArchive() {
  return {
    schemaVersion: 'fd-card-authoring-v1',
    archiveType: 'servant_skill_card_archive',
    id: 'servant.life-next-round.fixture',
    name: 'Next-Round Lifecycle Fixture',
    class: 'Foreigner',
    cards: [
      {
        id: hokusaiS3Id,
        name: '富岳三十六景',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.hokusai' },
        printedText: '残留至下回合结束；下回合此牌威力-3。',
        cardFace: { typeLabel: '魔术/宝具', attributes: ['魔术', '宝具'], cost: 3, basePower: 7 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: 'sc-hokusai-3.residual-two-rounds',
            kind: 'residual',
            printedClause: '残留至下回合结束。',
            activation: { trigger: 'while_active' },
            conditions: [],
            targets: [],
            effects: [],
            cost: [],
            creates: [],
            ruleModifiers: [],
            lifecycle: { duration: 'round_count', rounds: 2, cleanup: 'close_at_round_end' },
            responseWindow: {},
            limit: {},
            visibility: {},
            execution: { mode: 'automatic' },
          },
          {
            id: 'sc-hokusai-3.next-round-debuff',
            kind: 'forced_trigger',
            printedClause: '下回合此牌威力-3。',
            activation: { trigger: 'on_card_played', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [
              {
                type: 'create_modifier',
                modifier: {
                  type: 'power_bonus',
                  operation: 'add',
                  scope: { subject: 'source_card' },
                  starts: 'next_round',
                  duration: 'next_round',
                  amount: -3,
                },
              },
            ],
            cost: [],
            creates: [],
            ruleModifiers: [],
            lifecycle: {},
            responseWindow: {},
            limit: {},
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
      {
        id: leonidasS2Id,
        name: '战士的雄叫',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.leonidas' },
        printedText: '行动阶段：下回合你获得+5合计威力。',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 2, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: 'sc-leonidas-2.next-round-total-power',
            kind: 'phase_action',
            printedClause: '行动阶段：下回合你获得+5合计威力。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [
              {
                type: 'create_modifier',
                modifier: {
                  type: 'power_bonus',
                  operation: 'add',
                  aggregate: 'total',
                  scope: { subject: 'controller' },
                  starts: 'next_round',
                  duration: 'next_round',
                  amount: 5,
                },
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
    ],
  };
}

function setup() {
  const session = createMatchSession({ restorePackKind: 'trusted_authoring_fixture', seed: 20261125, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], preserveRosterOrder: true, startingMasterIds: ['master.shirou-meal','master.tokiomi','master.ryuunosuke','master.sion','master.roche','master.fujino','master.caules-yggdmillennia'], startingServantIds: ['servant.billy','servant.hassanhf','servant.benkei','servant.euryale','servant.nero','servant.enkidu','servant.vlad'] });
  const state = session.state;
  const loaded = loadAuthoringJson(makeNextRoundArchive());
  expect(loaded.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  state.players[0]!.mana = 12;
  state.players[0]!.locationId = 'miyama_town';
  state.players[1]!.locationId = 'shinto';
  state.cards = [
    { instanceId: 'hok-s3', definitionId: hokusaiS3Id, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'leo-s2', definitionId: leonidasS2Id, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  ];
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = {};
  return { session, state };
}

describe('A-LIFE-NEXT-ROUND: cross-next-round residual and next_round modifiers', () => {
  it('retains a 2-round residual card across round 1 end, applies next_round -3 power only in round 2, and closes the card at round 2 end', () => {
    const { session, state } = setup();
    playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'hok-s3' }]);

    // Round 1: base power 7, next_round -3 debuff is dormant (retained but not live)
    expect(rules.calculateCardPower(state, 'hok-s3').value).toBe(7);
    expect(state.abilityRuntime!.ongoingEffects.some(o => o.starts === 'next_round')).toBe(true);
    expect(rules.liveOngoing(state).some(o => o.starts === 'next_round')).toBe(false);

    // End of round 1: 2-round residual stays active in attack_area into round 2
    (session as unknown as { discardRoundAttackAreaCards: () => void }).discardRoundAttackAreaCards();
    expect(state.cards.find(c => c.instanceId === 'hok-s3')?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['hok-s3']?.active).toBe(true);

    // Round 2: next_round -3 debuff is now live -> power = 7 - 3 = 4
    state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
    expect(rules.liveOngoing(state).some(o => o.starts === 'next_round')).toBe(true);
    expect(rules.calculateCardPower(state, 'hok-s3').value).toBe(4);

    // End of round 2: 2-round residual now closes back to skill
    (session as unknown as { discardRoundAttackAreaCards: () => void }).discardRoundAttackAreaCards();
    expect(state.cards.find(c => c.instanceId === 'hok-s3')?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState['hok-s3']?.active).toBe(false);

    // Round 3: next_round modifier expires
    state.round = { roundNumber: 3, activePhase: 'action', prioritySeat: 1 };
    expect(rules.liveOngoing(state).some(o => o.starts === 'next_round')).toBe(false);
  });

  it('activates a next_round battle.totalPower modifier only in round R+1 (even after source closes at end of R) and expires it in R+2', () => {
    const { session, state } = setup();
    playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'leo-s2' }]);
    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'leo-s2',
      abilityId: 'sc-leonidas-2.next-round-total-power',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // Round 1: dormant
    expect(rules.liveOngoing(state).filter(o => o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower'))).toHaveLength(0);
    // Source closes at round 1 end (non-residual)
    (session as unknown as { discardRoundAttackAreaCards: () => void }).discardRoundAttackAreaCards();
    expect(state.cards.find(c => c.instanceId === 'leo-s2')?.zone).toBe('skill');

    // Round 2: live (+5 total power)
    state.round = { roundNumber: 2, activePhase: 'battle', prioritySeat: 1 };
    const r2Mods = rules.liveOngoing(state).filter(o => o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower' && m.definition.value === 5));
    expect(r2Mods).toHaveLength(1);

    // Round 3: expired
    state.round = { roundNumber: 3, activePhase: 'action', prioritySeat: 1 };
    expect(rules.liveOngoing(state).filter(o => o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower'))).toHaveLength(0);
  });

  it('rejects unsupported lifecycle.starts values in loader', () => {
    const bad = makeNextRoundArchive();
    (bad.cards[0]!.abilities[0]!.lifecycle as Record<string, unknown>).starts = 'two_rounds_later';
    const loaded = loadAuthoringJson(bad);
    expect(loaded.report.length).toBeGreaterThan(0);
  });

  it('preserves dormant next_round ongoing across round_end cleanup, restores cleanly via restoreMatchSession, and honors starts: next_round + duration: round_count expiry math', () => {
    const archive = makeNextRoundArchive();
    // Add an ability using installOngoing with starts: next_round + duration: round_count (rounds: 2)
    archive.cards[1]!.abilities.push({
      id: 'sc-leonidas-2.next-round-two-round-aura',
      kind: 'phase_action',
      printedClause: '行动阶段：下回合起持续2回合获得+2合计威力。',
      activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
      conditions: [],
      targets: [],
      effects: [],
      cost: [],
      creates: [],
      ruleModifiers: [
        {
          id: 'next-round-2r-total',
          operation: 'add',
          rule: 'battle.totalPower',
          scope: { subject: 'controller' },
          value: 2,
        },
      ],
      lifecycle: { starts: 'next_round', duration: 'round_count', rounds: 2 },
      responseWindow: {},
      limit: { type: 'per_round', uses: 1, scope: 'this_card' },
      visibility: {},
      execution: { mode: 'automatic' },
    } as never);

    const session = createMatchSession({ restorePackKind: 'trusted_authoring_fixture', seed: 20261125, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], preserveRosterOrder: true, startingMasterIds: ['master.shirou-meal','master.tokiomi','master.ryuunosuke','master.sion','master.roche','master.fujino','master.caules-yggdmillennia'], startingServantIds: ['servant.billy','servant.hassanhf','servant.benkei','servant.euryale','servant.nero','servant.enkidu','servant.vlad'] });
    const state = session.state;
    const loaded = loadAuthoringJson(archive);
    expect(loaded.report).toEqual([]);
    const pack = state.abilityRuntime!.pack;
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'shinto';
    state.cards = [
      { instanceId: 'leo-s2', definitionId: leonidasS2Id, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
    state.modeState = {};
    playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'leo-s2' }]);

    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'leo-s2',
      abilityId: 'sc-leonidas-2.next-round-two-round-aura',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // Round 1: dormant, survives round_end cleanupOngoing, and restores cleanly
    advanceAbilityPhase(state, 'round_end', 1);
    expect(state.abilityRuntime!.ongoingEffects.some(o => o.starts === 'next_round' && o.expiresAtRound === 4)).toBe(true);
    expect(rules.liveOngoing(state).some(o => o.starts === 'next_round')).toBe(false);

    // Verify restoreMatchSession accepts dormant starts: 'next_round' ongoing effect
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.abilityRuntime!.ongoingEffects.some(o => o.starts === 'next_round' && o.expiresAtRound === 4)).toBe(true);

    // Round 2 & Round 3: live for 2 full rounds (R2, R3)
    advanceAbilityPhase(state, 'action', 2);
    expect(rules.liveOngoing(state).some(o => o.starts === 'next_round')).toBe(true);
    advanceAbilityPhase(state, 'action', 3);
    expect(rules.liveOngoing(state).some(o => o.starts === 'next_round')).toBe(true);

    // Round 4: expired and pruned by cleanupOngoing
    advanceAbilityPhase(state, 'action', 4);
    expect(state.abilityRuntime!.ongoingEffects.some(o => o.starts === 'next_round')).toBe(false);
    expect(rules.liveOngoing(state).some(o => o.starts === 'next_round')).toBe(false);
  });
});
