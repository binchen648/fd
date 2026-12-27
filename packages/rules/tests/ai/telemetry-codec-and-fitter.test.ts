import { describe, expect, it } from 'vitest';
import type { AbilityPlayerView, LegalAction } from '../../src/ability/types';
import type { MatchClientState } from '../../src/match-session';
import type { BattleResultState } from '../../src/schema/game';
import {
  HEURISTIC_VERSION,
  MAX_HABIT_CARD_BIASES,
  RULES_ENGINE_VERSION,
  TELEMETRY_SCHEMA_VERSION,
  canonicalizeCommand,
  canonicalizeLegalAction,
  deriveRecentOwnActionKeys,
  extractCompactStateFeatures,
  extractPowerBreakdown,
  extractVpSourcesFromBattles,
  fitPlayerHabitProfile,
  sampleLegalCandidates,
  stripOptionalDetailsForRetry,
  truncateTraceFromRound,
  validatePairingPlaybook,
  validatePlayerHabitProfile,
  validatePlayerMatchTrace,
  type PlayerMatchTraceV1,
} from '../../src/ai';

function makeBaseView(): AbilityPlayerView {
  return {
    revision: 12,
    phase: 'action',
    round: 3,
    legalActions: [
      { type: 'play_card', cardInstanceId: 'inst-self-atk-1', faceDown: false },
      { type: 'play_card', cardInstanceId: 'inst-self-atk-1', faceDown: true },
      { type: 'stage_attack_card', cardInstanceId: 'inst-self-atk-1', faceDown: false },
      { type: 'cancel_staged_attack' },
      { type: 'confirm_staged_attack' },
      { type: 'activate_ability', cardInstanceId: 'inst-self-skill-1', abilityId: 'waver.s1' },
      { type: 'deploy_player', locationId: 'miyama_town', entryManaCost: 1, maxTerrainBid: 3 },
      { type: 'choose_target', decisionId: 'dec-uuid-999', candidates: ['p2', 'p3'], min: 1, max: 1 },
    ],
    actionTurn: { movement: 'moved', regularPlay: 'pending', canEndTurn: false },
    players: [
      {
        id: 'p1',
        seat: 0,
        mana: 5,
        manaCap: 6,
        vp: 8,
        commandSpells: 3,
        locationId: 'miyama_town',
        totalPower: 6,
        masterCardId: 'master.waver',
        handCount: 4,
        deckCount: 10,
      },
      {
        id: 'p2',
        seat: 1,
        mana: 4,
        manaCap: 6,
        vp: 12,
        commandSpells: 2,
        locationId: 'shinto',
        totalPower: 9,
        masterCardId: 'master.rin',
        handCount: 5,
        deckCount: 9,
        servantPackage: { id: 'servant.secret_a', name: 'Secret A', class: 'Saber' } as never,
      },
      {
        id: 'p3',
        seat: 2,
        mana: 3,
        manaCap: 6,
        vp: 6,
        commandSpells: 3,
        locationId: 'miyama_town',
        totalPower: 4,
        masterCardId: 'master.shirou',
        handCount: 3,
        deckCount: 11,
      },
    ],
    cards: [
      {
        instanceId: 'inst-self-atk-1',
        definitionId: 'basic.preparation',
        ownerPlayerId: 'p1',
        zone: 'hand',
        currentManaCost: 1,
        currentPower: 2,
      },
      {
        instanceId: 'inst-self-skill-1',
        definitionId: 'master.waver.s1',
        ownerPlayerId: 'p1',
        zone: 'skill',
      },
      {
        instanceId: 'inst-opp-hidden-hand',
        definitionId: 'secret.np.alpha',
        ownerPlayerId: 'p2',
        zone: 'hand',
        publiclyVisible: false,
        faceDown: true,
        currentPower: 99,
      },
      {
        instanceId: 'inst-opp-facedown-atk',
        definitionId: 'secret.attack.beta',
        ownerPlayerId: 'p3',
        zone: 'attack_area',
        publiclyVisible: false,
        faceDown: true,
        currentPower: 42,
      },
      {
        instanceId: 'inst-opp-public-atk',
        definitionId: 'basic.luck',
        ownerPlayerId: 'p3',
        zone: 'attack_area',
        publiclyVisible: true,
        faceDown: false,
        currentPower: 3,
      },
    ],
    pendingDecision: {
      id: 'dec-uuid-999',
      candidates: ['p2', 'p3'],
      min: 1,
      max: 1,
      targetPurpose: 'generic' as never,
    },
  };
}

function makeMatchView(): Pick<MatchClientState, 'round' | 'phase' | 'priorityPlayerId' | 'publicRouteFacts' | 'recentVisualEvents'> {
  return {
    round: 3,
    phase: 'action',
    priorityPlayerId: 'p1',
    recentVisualEvents: [
      {
        eventId: 'ev-1',
        seq: 1,
        kind: 'ability_activated',
        actorPlayerId: 'p1',
        abilityId: 'waver.s1',
        visibility: 'public',
      } as never,
      {
        eventId: 'ev-2',
        seq: 2,
        kind: 'card_played',
        actorPlayerId: 'p2',
        definitionId: 'basic.luck',
        visibility: 'public',
      } as never,
      {
        eventId: 'ev-3',
        seq: 3,
        kind: 'card_played',
        actorPlayerId: 'p1',
        definitionId: 'basic.preparation',
        visibility: 'public',
      } as never,
    ],
  };
}

describe('M1a telemetry codec, conservation, privacy, and habit fitter', () => {
  it('privacy invariance: mutating opponent hidden/face-down cards and unrevealed servant does not change extracted output', () => {
    const viewA = makeBaseView();
    const viewB = structuredClone(viewA);
    // Mutate opponent hidden cards and unrevealed servantPackage
    viewB.players[1]!.servantPackage = { id: 'servant.secret_z', name: 'Mutated Z', class: 'Archer' } as never;
    const hiddenHand = viewB.cards.find((c) => c.instanceId === 'inst-opp-hidden-hand')!;
    hiddenHand.definitionId = 'secret.np.omega';
    hiddenHand.currentPower = 1;
    const faceDownAtk = viewB.cards.find((c) => c.instanceId === 'inst-opp-facedown-atk')!;
    faceDownAtk.definitionId = 'secret.attack.gamma';
    faceDownAtk.currentPower = 0;

    const mv = makeMatchView();
    expect(extractCompactStateFeatures(viewA, mv, 'p1')).toEqual(
      extractCompactStateFeatures(viewB, mv, 'p1'),
    );
    expect(
      sampleLegalCandidates(viewA.legalActions, viewA, 'p1', 'play_card:basic.preparation:fd=0'),
    ).toEqual(
      sampleLegalCandidates(viewB.legalActions, viewB, 'p1', 'play_card:basic.preparation:fd=0'),
    );
  });

  it('template isomorphism and draft filtering: chosen templateKey matches legalCandidates without runtime UUIDs', () => {
    const view = makeBaseView();

    const targetCmd = canonicalizeCommand(
      { type: 'choose_target', decisionId: 'dec-uuid-999', selectedIds: ['p2'] },
      view,
      'p1',
    );
    expect(targetCmd.action.templateKey).not.toContain('dec-uuid-999');
    expect(targetCmd.paramSummary).toEqual({ selectedCount: 1, primaryTarget: 'leader' });

    const deployCmd = canonicalizeCommand(
      { type: 'deploy_player', locationId: 'miyama_town', terrainBid: 2 },
      view,
      'p1',
    );
    expect(deployCmd.action.templateKey).toBe('deploy_player:miyama_town');
    expect(deployCmd.paramSummary).toEqual({ terrainBid: 2 });

    const abilityCmd = canonicalizeCommand(
      {
        type: 'activate_ability',
        cardInstanceId: 'inst-self-skill-1',
        abilityId: 'waver.s1',
        variables: { x: 2 },
      },
      view,
      'p1',
    );
    expect(abilityCmd.action.templateKey).toBe('activate_ability:waver.s1');
    expect(abilityCmd.paramSummary).toEqual({ variableTotal: 2 });

    const sampled = sampleLegalCandidates(
      view.legalActions,
      view,
      'p1',
      targetCmd.action.templateKey,
      { heuristicTopKey: deployCmd.action.templateKey, includePassTurn: true, maxCandidates: 3 },
    );
    // Draft actions (stage_attack_card, cancel_staged_attack) must be excluded
    expect(sampled.opportunitiesOffered['stage_attack_card:basic.preparation:fd=0']).toBeUndefined();
    expect(sampled.opportunitiesOffered['cancel_staged_attack']).toBeUndefined();
    // Pre-truncation count includes all non-draft distinct legal actions + pass_turn (6 + 1 = 7)
    expect(sampled.totalLegalCount).toBe(7);
    expect(sampled.candidates.length).toBe(3);
    const keys = sampled.candidates.map((c) => c.templateKey);
    expect(keys).toContain(targetCmd.action.templateKey);
    expect(keys).toContain(deployCmd.action.templateKey);
  });

  it('power breakdown and VP ledger conservation hold even with multiplicative doubling', () => {
    const battle: BattleResultState = {
      battlefieldId: 'miyama_town',
      winnerPlayerIds: ['p1'],
      tied: false,
      winnerPlayerId: 'p1',
      margin: 5,
      vpReward: 4,
      vpAdjustments: [
        { playerId: 'p1', delta: 3, source: 'battle_vp', label: 'miyama_town.win' },
        { playerId: 'p1', delta: 1, source: 'location_vp', label: 'miyama_town.location' },
        { playerId: 'p2', delta: 2, source: 'competition_vp', label: 'miyama_town.competition' },
      ],
      participantBreakdowns: [
        {
          playerId: 'p1',
          basePower: 4,
          totalModifier: 3,
          effectivePower: 14, // Doubled! multiplierDelta = 14 - (4 + 3) = 7
          modifiers: [
            { source: 'location', label: 'terrain.slot0', value: 2, payload: { kind: 'modifier', sourceType: 'location' } as never },
            { source: 'skill', label: 'waver.s1', value: 1, payload: { kind: 'modifier', sourceType: 'skill' } as never },
          ],
        },
      ],
    };

    const pb = extractPowerBreakdown(battle, 'p1', 3, 0)!;
    expect(pb.basePower + pb.totalModifier + pb.multiplierDelta).toBe(pb.effectivePower);
    expect(pb.multiplierDelta).toBe(7);
    expect(pb.bySource).toEqual({ situation: 0, event: 0, location: 2, skill: 1 });
    expect(pb.won).toBe(true);

    // Total round VP delta is 6 (4 from battle + 2 from unattributed skill)
    const vpSources = extractVpSourcesFromBattles([battle], 'p1', 6);
    const vpSum = Object.values(vpSources).reduce((acc, v) => acc + (v ?? 0), 0);
    expect(vpSum).toBe(6);
    expect(vpSources).toEqual({ battle_vp: 3, location_vp: 1, other: 2 });
  });

  it('stateless deriveRecentOwnActionKeys reads only the deciding player events', () => {
    const view = makeBaseView();
    const mv = makeMatchView();
    expect(deriveRecentOwnActionKeys(view, mv, 'p1')).toEqual([
      'activate_ability:waver.s1',
      'play_card:basic.preparation:fd=0',
    ]);
  });

  it('habit fitter ranks rare high-selectivity cards above common low-selectivity cards and validates cleanly', () => {
    const trace: PlayerMatchTraceV1 = {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      traceId: 'trace-001',
      rulesVersion: RULES_ENGINE_VERSION,
      catalogHash: 'hash-abc',
      heuristicVersion: HEURISTIC_VERSION,
      playerStyleId: 'style-uuid-1',
      mode: 'offline_ai',
      masterId: 'master.waver',
      servantId: 'servant.artoria',
      opponentSummary: { totalSeats: 7, aiCount: 6, opponents: [] },
      matchOutcome: {
        finished: true,
        finalRank: 2,
        finalVp: 18,
        vpGapToLeader: -2,
        totalRounds: 11,
        totalBattles: 5,
        totalBattlesWon: 3,
        peakPower: 14,
        multiDayHighPowerRounds: 2,
      },
      rounds: [
        {
          round: 1,
          vpStart: 0,
          vpEnd: 4,
          vpDelta: 4,
          manaStart: 4,
          manaEnd: 1,
          survived: true,
          rankAfterRound: 2,
          vpSources: { battle_vp: 4 },
          battlesCount: 1,
          battlesWon: 1,
          battleTriggers: [],
          powerBreakdowns: [],
          actionSequence: [
            { seq: 1, phase: 'action', templateKey: 'activate_ability:waver.s1', actionType: 'activate_ability', abilityId: 'waver.s1', manaSpent: 1 },
            { seq: 2, phase: 'action', templateKey: 'play_card:artoria.excalibur:fd=0', actionType: 'play_card', defId: 'artoria.excalibur', manaSpent: 2 },
            { seq: 3, phase: 'action', templateKey: 'activate_ability:waver.s1', actionType: 'activate_ability', abilityId: 'waver.s1', manaSpent: 1 },
            { seq: 4, phase: 'action', templateKey: 'play_card:artoria.excalibur:fd=0', actionType: 'play_card', defId: 'artoria.excalibur', manaSpent: 2 },
          ],
          strategicDecisions: [],
          opportunities: {
            offered: {
              'play_card:basic.preparation:fd=0': 20, // Common card offered often
              'play_card:artoria.excalibur:fd=0': 6,  // Rare signature card
              'deploy_player:miyama_town': 8,
              'deploy_player:shinto': 8,
            },
            chosen: {
              'play_card:basic.preparation:fd=0': 4,  // 20% pick rate
              'play_card:artoria.excalibur:fd=0': 6,  // 100% pick rate
              'deploy_player:miyama_town': 6,
              'deploy_player:shinto': 1,
            },
          },
        },
      ],
      createdAt: '2026-12-25T12:00:00.000Z',
    };

    expect(validatePlayerMatchTrace(trace).ok).toBe(true);

    const profile = fitPlayerHabitProfile([trace], undefined, { nowIso: '2026-12-25T12:05:00.000Z' });
    expect(validatePlayerHabitProfile(profile).ok).toBe(true);
    expect(profile.cardPlayBias['play_card:artoria.excalibur:fd=0']!).toBeGreaterThan(
      profile.cardPlayBias['play_card:basic.preparation:fd=0'] ?? -99,
    );
    expect(profile.locationPreference['miyama_town']!).toBeGreaterThan(
      profile.locationPreference['shinto'] ?? 0,
    );
    expect(profile.comboHabits[0]?.steps).toEqual([
      'activate_ability:waver.s1',
      'play_card:artoria.excalibur:fd=0',
    ]);

    // Reject oversized cardPlayBias or NaN styleWeights
    const oversizedBias: Record<string, number> = {};
    for (let i = 0; i < MAX_HABIT_CARD_BIASES + 1; i++) oversizedBias[`play_card:c${i}:fd=0`] = 0.5;
    expect(validatePlayerHabitProfile({ ...profile, cardPlayBias: oversizedBias }).ok).toBe(false);
    expect(
      validatePlayerHabitProfile({ ...profile, styleWeights: { aggression: Number.NaN } }).ok,
    ).toBe(false);

    // Playbook validation sanity check
    expect(
      validatePairingPlaybook({
        playbookId: 'waver__artoria__v1',
        rulesVersion: RULES_ENGINE_VERSION,
        masterId: 'master.waver',
        servantId: 'servant.artoria',
        enabled: true,
        pickWeight: 3,
        sourceStats: { sampleMatches: 10, validationMatches: 50, avgVp: 24, avgBattlesPerMatch: 6, winRate: 0.35, vpGainVsBaseline: 4.2 },
        coreThesis: 'Hold Excalibur for R4+ burst',
        phasePlan: [{ rounds: [1, 3], intent: 'setup_and_mana', manaReserveFloor: 3 }],
        comboSequences: [{ id: 'c1', steps: ['activate_ability:waver.s1', 'play_card:artoria.excalibur:fd=0'], maxGapSteps: 1, scoreBonus: 1.5 }],
        cardSynergyWeights: { 'artoria.excalibur': 1.2 },
      }).ok,
    ).toBe(true);
  });

  it('canonicalizeLegalAction never emits instanceId UUIDs', () => {
    const view = makeBaseView();
    const offer: LegalAction = { type: 'play_card', cardInstanceId: 'inst-self-atk-1', faceDown: false };
    const canon = canonicalizeLegalAction(offer, view, 'p1');
    expect(canon.templateKey).toBe('play_card:basic.preparation:fd=0');
    expect(JSON.stringify(canon)).not.toContain('inst-self-atk-1');
  });

  it('truncateTraceFromRound immutably truncates rounds >= resumeRound and sets resumedFromSave', () => {
    const baseRound = (round: number) => ({
      round,
      vpStart: (round - 1) * 2,
      vpEnd: round * 2,
      vpDelta: 2,
      manaStart: 4,
      manaEnd: 2,
      survived: true,
      rankAfterRound: 2,
      vpSources: { battle_vp: 2 },
      battlesCount: 1,
      battlesWon: 1,
      battleTriggers: [],
      powerBreakdowns: [
        {
          battleIndex: 0,
          round,
          battlefieldId: 'miyama_town',
          basePower: 5,
          totalModifier: 6,
          multiplierDelta: 0,
          effectivePower: 11,
          won: true,
          bySource: { situation: 0, event: 0, location: 2, skill: 4 },
          contributors: ['waver.s1'],
        },
      ],
      actionSequence: [
        { seq: round * 2, phase: 'action', templateKey: 'play_card:basic.luck:fd=0', actionType: 'play_card', manaSpent: 1 },
      ],
      strategicDecisions: [
        {
          seq: round * 2,
          round,
          phase: 'action',
          windowKind: 'main' as const,
          stateFeatures: { round },
          legalCandidates: [{ templateKey: 'play_card:basic.luck:fd=0', actionType: 'play_card' }],
          totalLegalCount: 2,
          chosenKey: 'play_card:basic.luck:fd=0',
        },
      ],
      opportunities: { offered: { 'play_card:basic.luck:fd=0': 1 }, chosen: { 'play_card:basic.luck:fd=0': 1 } },
    });

    const original: PlayerMatchTraceV1 = {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      traceId: 'trace-trunc-1',
      rulesVersion: RULES_ENGINE_VERSION,
      catalogHash: 'hash-1',
      heuristicVersion: HEURISTIC_VERSION,
      playerStyleId: 'style-1',
      mode: 'offline_ai',
      masterId: 'master.waver',
      servantId: 'servant.artoria',
      opponentSummary: { totalSeats: 7, aiCount: 6, opponents: [] },
      matchOutcome: {
        finished: true,
        finalRank: 1,
        finalVp: 6,
        vpGapToLeader: 0,
        totalRounds: 3,
        totalBattles: 3,
        totalBattlesWon: 3,
        peakPower: 11,
        multiDayHighPowerRounds: 3,
      },
      rounds: [baseRound(1), baseRound(2), baseRound(3)],
      createdAt: '2026-12-25T15:00:00.000Z',
    };
    const snapshotBefore = JSON.stringify(original);

    const truncated = truncateTraceFromRound(original, 2);
    expect(JSON.stringify(original)).toBe(snapshotBefore);
    expect(truncated.resumedFromSave).toBe(true);
    expect(truncated.rounds.map((r) => r.round)).toEqual([1]);
    expect(truncated.matchOutcome.finished).toBe(false);
    expect(truncated.matchOutcome.totalRounds).toBe(1);
    expect(truncated.matchOutcome.totalBattles).toBe(1);
    expect(truncated.matchOutcome.finalVp).toBe(2);
    expect(validatePlayerMatchTrace(truncated).ok).toBe(true);

    const stripped = stripOptionalDetailsForRetry(original);
    expect(original.rounds[0]!.strategicDecisions).toHaveLength(1);
    expect(stripped.rounds.every((r) => r.strategicDecisions.length === 0)).toBe(true);
    expect(stripped.rounds[0]!.actionSequence).toHaveLength(1);
    expect(validatePlayerMatchTrace(stripped).ok).toBe(true);
  });
});
