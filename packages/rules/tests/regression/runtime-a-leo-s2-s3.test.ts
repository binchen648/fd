import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const leoS2Id = 'servant.leonidas.skill.sc-leonidas-2';
const leoS3Id = 'servant.leonidas.skill.sc-leonidas-3';

function makeLeoArchive() {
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
    id: 'servant.leonidas.s2s3.fixture',
    name: 'Leonidas S2 Next-Round Total Power & S3 Face-Down Play Permission Fixture',
    class: 'Lancer',
    cards: [
      {
        id: leoS2Id,
        name: '战士的雄叫',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.leonidas' },
        printedText: '【真名解放】\n战斗阶段：选择一张此战斗中对手的攻击，于下回合获得该牌的攻击数值的合计威力。',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 3, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${leoS2Id}.copy-next-round-power`,
            kind: 'phase_action',
            printedClause: '战斗阶段：选择一张此战斗中对手的攻击，于下回合获得该牌的攻击数值的合计威力。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'opp_attack',
                type: 'card_instance',
                scope: { zone: 'attack_area', owner: 'any', controller: 'any' },
                constraints: [],
                count: { min: 1, max: 1 },
              },
            ],
            effects: [
              {
                type: 'gain_next_round_total_power_from_selected_attack',
                target: 'opp_attack',
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: leoS3Id,
        name: '殿军的矜持',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.leonidas' },
        printedText: '被动：你的【战士的雄叫】可以被暗置打出。',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 3, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${leoS3Id}.allow-s2-facedown`,
            kind: 'passive',
            printedClause: '被动：你的【战士的雄叫】可以被暗置打出。',
            activation: { trigger: 'while_active' },
            lifecycle: { duration: 'while_card_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                rule: 'card.allow_face_down_play',
                operation: 'add',
                value: true,
                scope: { subject: 'controller', cardId: leoS2Id },
              },
            ],
          },
        ],
      },
      {
        id: 'fixture.opp.power7',
        name: '对手7威力攻击',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 7 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup(activePhase: 'action' | 'battle' = 'battle') {
  const session = rules.createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261127,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeLeoArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;
  const prevRev = state.abilityRuntime!.revision;
  state.players.forEach((p, idx) => {
    p.locationId = idx < 2 ? 'miyama_town' : 'shinto';
    p.mana = 6;
    p.vp = 3;
  });
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.revision = prevRev;
  state.round = { roundNumber: 1, activePhase, prioritySeat: 1 };
  return { session, state };
}

describe('A-LEO-S2-S3: Leonidas S2 next-round total power from opponent attack & S3 allow face-down play of S2', () => {
  it('S2 grants next-round battle.totalPower equal to selected engaged opponent attack power (inactive in round 1, active in round 2, expired in round 3, survives restore)', () => {
    const { session, state } = setup('battle');
    state.cards = [
      { instanceId: 'c-leo-s2', definitionId: leoS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-p2-atk', definitionId: 'fixture.opp.power7', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-p3-atk', definitionId: 'fixture.opp.power7', ownerPlayerId: 'p3', controllerPlayerId: 'p3', zone: 'attack_area', visibility: { scope: 'public' } },
    ];
    state.abilityRuntime!.cardState['c-leo-s2'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-p2-atk'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-p3-atk'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-leo-s2',
      abilityId: `${leoS2Id}.copy-next-round-power`,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const d = state.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toEqual(['c-p2-atk']);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d.id, selectedIds: ['c-p2-atk'] }).ok).toBe(true);

    // Round 1: dormant (retained in ongoingEffects, not live yet)
    expect(rules.liveOngoing(state).filter(o => o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower'))).toHaveLength(0);

    // Restore roundtrip preserves dormant next-round ongoing modifier
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    // Advance to Round 2: +7 battle.totalPower live!
    rules.advanceAbilityPhase(restored.state, 'round_start', 2);
    const r2Mods = rules.liveOngoing(restored.state).filter(o => o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower' && m.definition.value === 7));
    expect(r2Mods).toHaveLength(1);

    // Advance to Round 3: expired!
    rules.advanceAbilityPhase(restored.state, 'round_start', 3);
    expect(rules.liveOngoing(restored.state).filter(o => o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower'))).toHaveLength(0);
  });

  it('S3 passive card.allow_face_down_play lets controller play S2 face-down (and rejects face-down S2 without S3)', () => {
    // Without S3: face-down play of servant_skill S2 is rejected
    const withoutS3 = setup('action');
    withoutS3.state.cards = [
      { instanceId: 'c-leo-s2', definitionId: leoS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    withoutS3.state.abilityRuntime!.cardState['c-leo-s2'] = { active: false, faceDown: false, playedRound: 0 };
    expect(withoutS3.session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
    expect(withoutS3.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-leo-s2', faceDown: true }).ok).toBe(false);

    // With S3 in skill zone: face-down staging & commit of S2 is allowed!
    const withS3 = setup('action');
    withS3.state.cards = [
      { instanceId: 'c-leo-s2', definitionId: leoS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'c-leo-s3', definitionId: leoS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    withS3.state.abilityRuntime!.cardState['c-leo-s2'] = { active: false, faceDown: false, playedRound: 0 };
    withS3.state.abilityRuntime!.cardState['c-leo-s3'] = { active: false, faceDown: false, playedRound: 0 };
    expect(withS3.session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
    // S3 itself still cannot be staged face-down
    expect(withS3.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-leo-s3', faceDown: true }).ok).toBe(false);
    // S2 CAN be staged face-down alongside S3 face-up and committed
    const stageS2 = withS3.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-leo-s2', faceDown: true });
    expect(stageS2.ok, JSON.stringify(stageS2.rejection)).toBe(true);
    expect(withS3.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-leo-s3' }).ok).toBe(true);
    const commit = withS3.session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(commit.ok, JSON.stringify(commit.rejection)).toBe(true);
    expect(withS3.state.cards.find(c => c.instanceId === 'c-leo-s2')!.zone).toBe('attack_area');
    expect(withS3.state.abilityRuntime!.cardState['c-leo-s2']!.faceDown).toBe(true);
    expect(withS3.state.abilityRuntime!.cardState['c-leo-s2']!.active).toBe(false);
  });

  it('rejects malformed gain_next_round_total_power_from_selected_attack in loader', () => {
    const bad = makeLeoArchive();
    delete (bad.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).target;
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);
  });
});
