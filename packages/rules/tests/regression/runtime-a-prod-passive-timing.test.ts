import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

describe('A-PROD-PASSIVE-TIMING (B9-01, B9-09, PASSIVE-SOURCE-ACTIVE-01/02)', () => {
  it('B9-01 (Ibaraki sc-ibaraki-1): accepts phase_action in action phase from skill zone, only grants +6 when declared this round', () => {
    const archive = {
      schemaVersion: 'fd-card-authoring-v1',
      id: 'servant.ibaraki.b901.fixture',
      name: 'Ibaraki B9-01 Fixture',
      class: 'Berserker',
      cards: [
        {
          id: 'servant.ibaraki.skill.sc-ibaraki-1',
          name: '大江之鬼闹',
          cardType: 'servant_skill',
          owner: { type: 'servant', id: 'servant.ibaraki' },
          cardFace: { typeLabel: '被动', attributes: [], cost: 0, basePower: 0 },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'great-river-ogre-rampage',
              sourceEligibility: { kind: 'native_skill_or_active' },
              kind: 'phase_action',
              printedClause: '熯天炽地-被动/行动阶段：你的战斗中，本回合打出的激活攻击魔力消耗总和最高的玩家+6合计威力。',
              activation: { phase: 'action', opens: 'controller_action_window' },
              conditions: [{ type: 'source_owned' }],
              targets: [],
              effects: [],
              cost: [],
              creates: [],
              ruleModifiers: [
                {
                  id: 'highest-round-active-paid-cost-plus-six',
                  operation: 'add',
                  rule: 'combat_power',
                  scope: {
                    subject: 'players_at_source_battlefield',
                    where: [{ type: 'round_active_attack_paid_cost_sum_is_highest' }],
                  },
                  value: { type: 'constant', value: 6 },
                  lifecycle: { duration: 'permanent' },
                  priority: { tier: 'card_text', specificity: 'specific' },
                  conflictPolicy: 'higher_priority_wins',
                },
              ],
              lifecycle: {},
              responseWindow: {},
              limit: {},
              visibility: {},
              execution: { mode: 'automatic', allowedOperations: [] },
            },
          ],
        },
      ],
    };

    const loaded = rules.loadAuthoringJson(archive);
    expect(loaded.report.filter(r => r.status === 'unsupported')).toEqual([]);

    const session = rules.createMatchSession({ seed: 20261201, startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.ibaraki';
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.players[0]!.mana = 5;
    state.cards = [
      { instanceId: 'p1-servant.ibaraki.skill.sc-ibaraki-1', definitionId: 'servant.ibaraki.skill.sc-ibaraki-1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-atk', definitionId: 'basic.surveil', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, {
      ...basePack,
      cards: {
        ...basePack.cards,
        ...loaded.cards,
        'servant.ibaraki.skill.sc-ibaraki-1': {
          ...basePack.cards['servant.ibaraki.skill.sc-ibaraki-1'],
          ...loaded.cards['servant.ibaraki.skill.sc-ibaraki-1'],
          initialZone: 'skill' as const,
          ownerId: 'servant.ibaraki',
        },
      },
    });
    state.abilityRuntime!.cardState['p1-atk'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 2 };
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'complete' } } } };

    // Before declaring in action phase: +6 must NOT apply yet!
    const powerBefore = session.getPlayerView('p1').players.find(p => p.id === 'p1')?.totalPower;
    expect(powerBefore).toBe(3); // basic.surveil basePower=3, no +6 yet

    // Declare sc-ibaraki-1 in action phase from skill zone -> now +6 applies!
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.ibaraki.skill.sc-ibaraki-1', abilityId: 'great-river-ogre-rampage' });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const powerAfter = session.getPlayerView('p1').players.find(p => p.id === 'p1')?.totalPower;
    expect(powerAfter).toBe(9); // 3 + 6
  });

  it('B9-09 (Hokusai sc-hokusai-4): accepts forced_trigger on_card_played, grants +6 totalPower immediately on play (deduped) and returns to discard after battle', () => {
    const archive = {
      schemaVersion: 'fd-card-authoring-v1',
      id: 'servant.hokusai',
      name: 'Hokusai B9-09 Fixture',
      class: 'Foreigner',
      cards: [
        {
          id: 'servant.hokusai.skill.sc-hokusai-4',
          name: '领域外生命',
          cardType: 'servant_deck_card',
          owner: { type: 'servant', id: 'servant.hokusai' },
          cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 1, basePower: 0, semanticCategory: 'outer_god_life' },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'sc-hokusai-4.outer-god-life',
              kind: 'forced_trigger',
              printedClause: '【真名解放】你和该从者各获得+6合计威力（若你是该从者，该效果不会令你+12合计威力）。战斗阶段结束后，将此牌加入该从者的弃牌堆。',
              activation: { trigger: 'on_card_played', requiresSourceState: 'active' },
              conditions: [],
              targets: [],
              effects: [
                { type: 'adjust_round_total_power', recipients: ['controller', 'source_servant_owner'], amount: 6, dedupe: true },
                { type: 'schedule_source_card_return', recipient: 'source_servant_owner' },
              ],
              cost: [],
              creates: [],
              ruleModifiers: [],
              lifecycle: {},
              responseWindow: {},
              limit: {},
              visibility: {},
              execution: { mode: 'automatic', allowedOperations: [] },
            },
          ],
        },
      ],
    };

    const loaded = rules.loadAuthoringJson(archive);
    expect(loaded.report.filter(r => r.status === 'unsupported')).toEqual([]);
    (loaded.cards['servant.hokusai.skill.sc-hokusai-4'] as any).ownerId = 'servant.hokusai.b909.fixture';

    const session = rules.createMatchSession({ seed: 20261201, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.hokusai.b909.fixture';
    state.players[1]!.servantCardId = 'servant.artoriac';
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.players[1]!.mana = 10;
    state.cards = [
      { instanceId: 'p2-ogl', definitionId: 'servant.hokusai.skill.sc-hokusai-4', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
      { instanceId: 'p2-atk', definitionId: 'basic.strength.2', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 2, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p2: { movement: 'skipped', regularPlay: 'pending' } } } };

    // p2 plays p2-ogl + p2-atk -> triggers immediately on_card_played -> both p2 and p1 (Hokusai owner) get +6!
    expect(session.dispatchPlayerAction('p2', { type: 'stage_attack_card', cardInstanceId: 'p2-ogl' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p2', { type: 'stage_attack_card', cardInstanceId: 'p2-atk' }).ok).toBe(true);
    const confirm = session.dispatchPlayerAction('p2', { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);

    expect(rules.roundTotalPowerAdjustment(state, 'p2')).toBe(6);
    expect(rules.roundTotalPowerAdjustment(state, 'p1')).toBe(6);
    expect(state.abilityRuntime!.pendingSourceCardReturns.some(entry => entry.sourceCardId === 'p2-ogl' && entry.recipientPlayerId === 'p1')).toBe(true);
  });

  it('PASSIVE-SOURCE-ACTIVE-02 (Tesla sc-tesla-2.overload-defeat): accepts passive without requiresSourceState and triggers from skill zone', () => {
    const archive = {
      schemaVersion: 'fd-card-authoring-v1',
      id: 'servant.tesla.passive.fixture',
      name: 'Tesla Passive Fixture',
      class: 'Archer',
      cards: [
        {
          id: 'servant.tesla.skill.sc-tesla-2',
          name: '人类神话·雷电降临',
          cardType: 'servant_skill',
          owner: { type: 'servant', id: 'servant.tesla' },
          cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 0, basePower: 3 },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'sc-tesla-2.overload-defeat',
              kind: 'passive',
              printedClause: '被动：与你位于同一战场的对手超过其魔力上限时，令该对手【败北】。',
              activation: { trigger: 'after_player_mana_overflow' },
              conditions: [],
              targets: [],
              effects: [{ type: 'opponent_mana_overflow_defeat', sameBattlefield: true }],
              cost: [],
              creates: [],
              ruleModifiers: [],
              lifecycle: {},
              responseWindow: {},
              limit: {},
              visibility: {},
              execution: { mode: 'automatic', allowedOperations: [] },
            },
          ],
        },
      ],
    };

    const loaded = rules.loadAuthoringJson(archive);
    expect(loaded.report.filter(r => r.status === 'unsupported')).toEqual([]);

    const session = rules.createMatchSession({ seed: 20261201, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.tesla';
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.players[1]!.mana = 12;
    state.cards = [
      { instanceId: 'tes-s2', definitionId: 'servant.tesla.skill.sc-tesla-2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
    expect(rules.hasStorageManaOverflowReaction(state, 'p2')).toBe(true);
  });

  it('PASSIVE-SOURCE-ACTIVE-01 (Barghest sc-barghest-1.homeland-bound): forbids movement edge from skill zone when requiresSourceState is omitted', () => {
    const session = rules.createMatchSession({
      seed: 20261201,
      startingServantIds: ['servant.barghest', 'servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.tomoe', 'servant.kintoki', 'servant.euryale'],
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
    });
    const state = session.state;
    const p1 = state.players.find(p => p.servantCardId === 'servant.barghest')!;
    const barS1 = state.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.barghest.skill.sc-barghest-1')!;
    // Strip requiresSourceState from compiled pack in memory to match B-line's passive removal
    const homeland = state.abilityRuntime!.pack.cards[barS1.definitionId]!.abilities.find(a =>
      a.ruleModifiers.some(m => m.rule === 'movement.forbid_edges'))!;
    delete homeland.activation.requiresSourceState;

    p1.locationId = 'miyama_town';
    delete state.abilityRuntime!.pendingDecision;
    state.abilityRuntime!.responseWindows = [];
    state.abilityRuntime!.hostRequests = [];
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p1.seat, startingSeat: p1.seat };
    rules.advanceAbilityPhase(state, 'action', 1);
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { [p1.id]: { movement: 'pending', regularPlay: 'pending' } } } };

    // barS1 is in 'skill' zone (unplayed). Moving miyama_town -> shinto MUST be blocked!
    expect(barS1.zone).toBe('skill');
    const legalMoves = rules.getLegalActions(state, p1.id).filter(a => a.type === 'move_player');
    expect(legalMoves.some(a => a.locationId === 'shinto')).toBe(false);
    expect(session.dispatchPlayerAction(p1.id, { type: 'move_player', locationId: 'shinto' }).ok).toBe(false);
  });
});
