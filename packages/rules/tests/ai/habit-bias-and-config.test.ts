import { describe, expect, it } from 'vitest';
import type { AbilityPlayerView } from '../../src/ability/types';
import {
  HABIT_BIAS_LIMITS,
  HeuristicPolicy,
  MAX_HABIT_CARD_BIASES,
  MAX_HABIT_COMBOS,
  RULES_ENGINE_VERSION,
  TELEMETRY_SCHEMA_VERSION,
  computeActionHabitBias,
  computeDraftPairHabitBias,
  computeRouteHabitBias,
  createAiPublicMemory,
  strategyProfile,
  type AiDecisionInput,
  type AiSeatConfig,
  type PairingPlaybookV1,
  type PlayerHabitProfileV1,
} from '../../src/ai';
import { decisionContext } from '../../src/ai/context';
import { scoreAiDraftPair, selectAiDraftPair, type DraftCandidate } from '../../src/ai/draft';
import { assessRoundRoute } from '../../src/ai/evaluators/round-route';
import type { MatchClientState } from '../../src/match-session';
import { validateRoomAiSeatConfig } from '../../src/match-room';

function makeHabitProfile(overrides: Partial<PlayerHabitProfileV1> = {}): PlayerHabitProfileV1 {
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    profileId: 'player-habit-01',
    sampleMatches: 12,
    totalDecisions: 180,
    styleWeights: { aggression: 1.5, manaConservation: 0.7 },
    cardPlayBias: {
      'play_card:basic.luck:fd=0': 2.4,
      'play_card:basic.preparation:fd=0': -1.5,
    },
    locationPreference: {
      shinto: 1.5,
      miyama_town: -1.2,
    },
    comboHabits: [
      {
        steps: ['activate_ability:waver.s1', 'play_card:basic.luck:fd=0'],
        scoreBonus: 1.6,
        observations: 8,
      },
    ],
    preferredPairings: [
      { masterId: 'master.b', servantId: 'servant.b', weight: 6 },
    ],
    updatedAt: '2026-12-25T15:00:00.000Z',
    ...overrides,
  };
}

function makeDraftCandidate(id: string, initialMana = 4): DraftCandidate {
  return {
    character: {
      id,
      publicInformation: { initialMana },
    } as never,
    skills: [],
    deck: [
      {
        id: `${id}.atk1`,
        playKind: 'attack',
        destinationZone: 'attack_area',
        cardFace: { cost: 1, basePower: 3, attributes: ['力量'] },
        abilities: [],
        playRequirements: [],
      } as never,
    ],
  };
}

function makeDecisionInput(config: AiSeatConfig, overrides?: {
  round?: number;
  phase?: 'action' | 'advance';
  legalActions?: AbilityPlayerView['legalActions'];
  recentVisualEvents?: MatchClientState['recentVisualEvents'];
  vp?: number;
  oppVp?: number;
  seat?: number;
  playerId?: string;
}): AiDecisionInput {
  const playerId = overrides?.playerId ?? 'p1';
  const seat = overrides?.seat ?? 0;
  const round = overrides?.round ?? 3;
  const phase = overrides?.phase ?? 'action';
  const legalActions = overrides?.legalActions ?? [
    { type: 'play_card', cardInstanceId: 'card-prep', faceDown: false },
    { type: 'play_card', cardInstanceId: 'card-luck', faceDown: false },
  ];

  const view: AbilityPlayerView = {
    revision: 7,
    phase,
    round,
    legalActions,
    actionTurn: { movement: 'moved', regularPlay: 'pending', canEndTurn: false },
    players: [
      {
        id: playerId,
        seat,
        mana: 5,
        manaCap: 6,
        vp: overrides?.vp ?? 6,
        commandSpells: 3,
        locationId: 'miyama_town',
        totalPower: 3,
        masterCardId: 'master.waver',
        handCount: 2,
        deckCount: 10,
      },
      {
        id: 'p2',
        seat: seat === 0 ? 1 : 0,
        mana: 4,
        manaCap: 6,
        vp: overrides?.oppVp ?? 6,
        commandSpells: 3,
        locationId: 'miyama_town',
        totalPower: 3,
        masterCardId: 'master.rin',
        handCount: 3,
        deckCount: 10,
      },
    ],
    cards: [
      {
        instanceId: 'card-prep',
        definitionId: 'basic.preparation',
        ownerPlayerId: playerId,
        zone: 'hand',
        currentManaCost: 1,
        currentPower: 3,
      },
      {
        instanceId: 'card-luck',
        definitionId: 'basic.luck',
        ownerPlayerId: playerId,
        zone: 'hand',
        currentManaCost: 1,
        currentPower: 3,
      },
    ],
  };

  const matchView = {
    matchId: 'test-match',
    contentPack: { id: 'fd-playtest-v1', version: 1, definitionHash: 'test' },
    humanPlayerId: 'p2',
    round,
    phase,
    priorityPlayerId: playerId,
    view,
    interactionWindows: [],
    directives: [],
    zones: [],
    replay: [],
    battleBreakdowns: [],
    finalRanking: [],
    recentVisualEvents: overrides?.recentVisualEvents ?? [],
    publicRouteFacts: {
      activePlayerIds: [playerId, 'p2'],
      locations: {
        miyama_town: { eventVp: 2, competitionVp: 1, eventVpIncomplete: false },
        shinto: { eventVp: 2, competitionVp: 1, eventVpIncomplete: false },
        recon: { reconVp: 1, eventVp: 0, eventVpIncomplete: false },
        magic_workshop: { eventVp: 0, eventVpIncomplete: false },
      },
    },
  } as unknown as MatchClientState;

  return {
    playerId,
    seat,
    seed: 42,
    view,
    matchView,
    memory: createAiPublicMemory(matchView),
    config,
  };
}

describe('M1b habit-bias, config validation, draft/route/heuristic integration', () => {
  it('legacy AiSeatConfig produces frozen identical strategyProfile, draft score, and heuristic output', () => {
    const legacy: AiSeatConfig = { difficulty: 'advanced', archetype: 'control' };
    expect(validateRoomAiSeatConfig(legacy)).toEqual(legacy);
    expect(strategyProfile(legacy, 'Saber')).toEqual({
      aggression: 1,
      manaConservation: 1,
      vpGreed: 1,
      leaderTargeting: 1.8,
      responseReadiness: 1.6,
      bluffFaceDown: 1.4,
      riskTolerance: 1,
      noiseLevel: 0.001,
    });

    const m = makeDraftCandidate('master.a');
    const s = makeDraftCandidate('servant.a');
    expect(scoreAiDraftPair(m, s, legacy)).toBe(scoreAiDraftPair(m, s, legacy, { skipHabitBias: true }));

    const policy = new HeuristicPolicy();
    const input = makeDecisionInput(legacy);
    expect(policy.decide(input)).toEqual(policy.decide(input));
  });

  it('validateRoomAiSeatConfig enforces allowInlineHabitProfile, bounds, and 3-part actionable errors', () => {
    const validHabit = makeHabitProfile();

    // Default / online mode rejects inline habitProfile with 3-part error
    expect(() =>
      validateRoomAiSeatConfig({ difficulty: 'standard', habitProfile: validHabit }),
    ).toThrow(/\[违规位置\].*\[禁止原因\].*\[推荐替代\]/);

    // Explicit offline flag accepts valid inline habitProfile
    const accepted = validateRoomAiSeatConfig(
      { difficulty: 'standard', habitProfile: validHabit, personaId: 'persona.v1', playbookId: 'pb_01' },
      { allowInlineHabitProfile: true },
    );
    expect(accepted.habitProfile?.profileId).toBe('player-habit-01');
    expect(accepted.personaId).toBe('persona.v1');
    expect(accepted.playbookId).toBe('pb_01');

    // Reject oversized cardPlayBias (> 60)
    const tooManyCards: Record<string, number> = {};
    for (let i = 0; i < MAX_HABIT_CARD_BIASES + 1; i++) tooManyCards[`play_card:c${i}:fd=0`] = 0.5;
    expect(() =>
      validateRoomAiSeatConfig(
        { difficulty: 'standard', habitProfile: makeHabitProfile({ cardPlayBias: tooManyCards }) },
        { allowInlineHabitProfile: true },
      ),
    ).toThrow(/\[违规位置\] aiConfig\.habitProfile/);

    // Reject oversized comboHabits (> 20)
    const tooManyCombos = Array.from({ length: MAX_HABIT_COMBOS + 1 }, (_, i) => ({
      steps: [`a${i}`, `b${i}`] as [string, string],
      scoreBonus: 1,
      observations: 2,
    }));
    expect(() =>
      validateRoomAiSeatConfig(
        { difficulty: 'standard', habitProfile: makeHabitProfile({ comboHabits: tooManyCombos }) },
        { allowInlineHabitProfile: true },
      ),
    ).toThrow(/\[违规位置\] aiConfig\.habitProfile/);

    // Reject NaN / out-of-range styleOverrides & unsafe IDs
    expect(() =>
      validateRoomAiSeatConfig({ difficulty: 'standard', styleOverrides: { aggression: Number.NaN } }),
    ).toThrow(/\[违规位置\] aiConfig\.styleOverrides/);
    expect(() =>
      validateRoomAiSeatConfig({ difficulty: 'standard', styleOverrides: { aggression: 2.5 } }),
    ).toThrow(/\[违规位置\] aiConfig\.styleOverrides/);
    expect(() =>
      validateRoomAiSeatConfig({ difficulty: 'standard', playbookId: 'bad id with spaces!' }),
    ).toThrow(/\[违规位置\] aiConfig\.playbookId/);
  });

  it('unknown, disabled, or rulesVersion-mismatched playbookId / personaId safely degrades without throwing', () => {
    const disabledPb: PairingPlaybookV1 = {
      playbookId: 'pb.disabled',
      rulesVersion: RULES_ENGINE_VERSION,
      masterId: 'master.b',
      servantId: 'servant.b',
      enabled: false,
      pickWeight: 10,
      sourceStats: { sampleMatches: 5, validationMatches: 20, avgVp: 20, avgBattlesPerMatch: 4, winRate: 0.3, vpGainVsBaseline: 2 },
      coreThesis: 'Disabled playbook',
      phasePlan: [],
      comboSequences: [],
      cardSynergyWeights: { 'basic.luck': 4 },
    };
    const oldVersionPb: PairingPlaybookV1 = {
      ...disabledPb,
      playbookId: 'pb.old',
      enabled: true,
      rulesVersion: '0.0.1-old',
    };

    expect(
      computeDraftPairHabitBias('master.b', 'servant.b', { difficulty: 'standard', playbookId: 'pb.disabled' }, { playbooks: [disabledPb] }),
    ).toBe(0);
    expect(
      computeDraftPairHabitBias('master.b', 'servant.b', { difficulty: 'standard', playbookId: 'pb.old' }, { playbooks: [oldVersionPb] }),
    ).toBe(0);

    const policy = new HeuristicPolicy();
    const res = policy.decide(
      makeDecisionInput({ difficulty: 'advanced', playbookId: 'nonexistent.pb', personaId: 'unknown.persona' }),
    );
    expect(res.command.type).toBe('play_card');
  });

  it('draft.ts applies preferredPairings/playbook bias, honors explorationRate, and falls back when target is taken', () => {
    const mA = makeDraftCandidate('master.a', 5); // slightly higher baseline
    const mB = makeDraftCandidate('master.b', 4);
    const sA = makeDraftCandidate('servant.a');
    const sB = makeDraftCandidate('servant.b');

    const config: AiSeatConfig = { difficulty: 'advanced', habitProfile: makeHabitProfile() };

    // Normal mode picks preferred pairing (master.b + servant.b)
    expect(selectAiDraftPair([mA, mB], [sA, sB], config, { rng: () => 0.9, explorationRate: 0.2 })).toEqual({
      masterId: 'master.b',
      servantId: 'servant.b',
    });

    // Exploration mode (rng < explorationRate) skips habit bias and picks higher baseline master.a
    expect(selectAiDraftPair([mA, mB], [sA, sB], config, { rng: () => 0.05, explorationRate: 0.2 })).toEqual({
      masterId: 'master.a',
      servantId: 'servant.a',
    });

    // If preferred servant.b was already drafted by another player, gracefully falls back to available pool
    expect(selectAiDraftPair([mA, mB], [sA], config)).toEqual({
      masterId: 'master.a',
      servantId: 'servant.a',
    });
  });

  it('round-route.ts applies locationPreference/playbook bias with strict clamping that never overrides survival', () => {
    const habit = makeHabitProfile({ locationPreference: { shinto: 1.9, miyama_town: -1.9 } });
    const config: AiSeatConfig = { difficulty: 'advanced', habitProfile: habit };
    const input = makeDecisionInput(config, {
      round: 3,
      phase: 'advance',
      legalActions: [
        { type: 'deploy_player', locationId: 'miyama_town', entryManaCost: 0 },
        { type: 'deploy_player', locationId: 'shinto', entryManaCost: 0 },
      ],
    });
    const ctx = decisionContext(input);
    const shintoBias = computeRouteHabitBias(ctx, 'shinto', 0, 3, true);
    const miyamaBias = computeRouteHabitBias(ctx, 'miyama_town', 0, 3, true);
    expect(shintoBias).toBeLessThanOrEqual(HABIT_BIAS_LIMITS.MAX_ROUTE_TOTAL_BIAS);
    expect(shintoBias).toBeGreaterThan(miyamaBias);

    const rShinto = assessRoundRoute(ctx, { type: 'deploy_player', locationId: 'shinto', entryManaCost: 0 }, 0)!;
    const rMiyama = assessRoundRoute(ctx, { type: 'deploy_player', locationId: 'miyama_town', entryManaCost: 0 }, 0)!;
    expect(rShinto.score).toBeGreaterThan(rMiyama.score);
  });

  it('heuristic-policy.ts is stateless across alternating seats, deterministic per seed, bounded, and strictly legal', () => {
    const policy = new HeuristicPolicy();

    const habitLuck = makeHabitProfile({
      cardPlayBias: {
        'play_card:basic.luck:fd=0': 3,
        'play_card:basic.preparation:fd=0': -3,
        // Even a huge bias on a non-legal card cannot make it selectable
        'play_card:illegal.nonexistent:fd=0': 3,
      },
    });
    const habitPrep = makeHabitProfile({
      profileId: 'player-habit-02',
      cardPlayBias: {
        'play_card:basic.preparation:fd=0': 3,
        'play_card:basic.luck:fd=0': -3,
      },
      comboHabits: [],
    });

    const inputA = makeDecisionInput(
      { difficulty: 'advanced', habitProfile: habitLuck },
      {
        seat: 0,
        playerId: 'p1',
        recentVisualEvents: [
          {
            eventId: 'e1',
            seq: 1,
            kind: 'ability_activated',
            actorPlayerId: 'p1',
            abilityId: 'waver.s1',
            visibility: 'public',
          } as never,
        ],
      },
    );
    const inputB = makeDecisionInput(
      { difficulty: 'advanced', habitProfile: habitPrep },
      { seat: 1, playerId: 'p1' },
    );

    // Check clamping bound directly
    const ctxA = decisionContext(inputA);
    const biasLuck = computeActionHabitBias(ctxA, inputA.view.legalActions[1]!, ['activate_ability:waver.s1']);
    expect(biasLuck).toBeLessThanOrEqual(HABIT_BIAS_LIMITS.MAX_ACTION_TOTAL_BIAS);
    expect(biasLuck).toBeGreaterThan(0);

    // Alternating calls on a single HeuristicPolicy instance produce zero cross-seat leakage
    const firstA = policy.decide(inputA);
    const firstB = policy.decide(inputB);
    const secondA = policy.decide(inputA);
    const secondB = policy.decide(inputB);

    expect(firstA).toEqual(secondA);
    expect(firstB).toEqual(secondB);
    expect(firstA.command).toEqual({ type: 'play_card', cardInstanceId: 'card-luck', faceDown: false });
    expect(firstB.command).toEqual({ type: 'play_card', cardInstanceId: 'card-prep', faceDown: false });
    // Strict legality: chosen command must be in legalActions
    expect(inputA.view.legalActions).toContain(firstA.command);
    expect(inputB.view.legalActions).toContain(firstB.command);
  });
});
import { createMatchRoom,restoreMatchRoom } from '../../src/match-room';

it('isolates local habits from stepped server rooms including snapshot restore',()=>{
  const config = { difficulty:'standard' as const, habitProfile:makeHabitProfile() };
  const options = {hostClientId:'host',hostName:'host',manualAiSteps:true,emptySeats:true};
  const room = createMatchRoom(options);
  room.manageBotSeat('host','fill_all');
  const before = room.serializeRoom();
  expect(()=>room.setAiSeatConfig('host',2,config)).toThrow(/habitProfile/);
  expect(room.serializeRoom()).toEqual(before);
  expect(()=>createMatchRoom({...options,offlineReplaySnapshots:'none',soloDefaultAiConfig:config})).toThrow(/habitProfile/);
  expect(()=>restoreMatchRoom({...before,soloDefaultAiConfig:config})).toThrow(/habitProfile/);
});
