import { describe, expect, it } from 'vitest';
import {
  HEURISTIC_VERSION,
  RULES_ENGINE_VERSION,
  TELEMETRY_SCHEMA_VERSION,
  type PlayerMatchTraceV1,
} from '../../packages/rules/src/ai';
import { analyzePlayerTraces, parseTraceInput } from '../analyze-player-traces';
import { verifyPersonaOrPlaybook } from '../verify-ai-persona';

function makeTrace(traceId: string, overrides: Partial<PlayerMatchTraceV1> = {}): PlayerMatchTraceV1 {
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    traceId,
    rulesVersion: RULES_ENGINE_VERSION,
    catalogHash: 'cat-1',
    heuristicVersion: HEURISTIC_VERSION,
    playerStyleId: 'style-vip',
    mode: 'offline_ai',
    masterId: 'master.waver',
    servantId: 'servant.artoria',
    opponentSummary: { totalSeats: 7, aiCount: 6, opponents: [] },
    matchOutcome: {
      finished: true,
      finalRank: 1,
      finalVp: 26,
      vpGapToLeader: 3,
      totalRounds: 11,
      totalBattles: 6,
      totalBattlesWon: 4,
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
        rankAfterRound: 1,
        vpSources: { battle_vp: 4 },
        battlesCount: 1,
        battlesWon: 1,
        battleTriggers: [],
        powerBreakdowns: [],
        actionSequence: [
          { seq: 1, phase: 'action', templateKey: 'play_card:basic.luck:fd=0', actionType: 'play_card', manaSpent: 1 },
        ],
        strategicDecisions: [],
        opportunities: {
          offered: { 'play_card:basic.luck:fd=0': 4, 'deploy_player:shinto': 3 },
          chosen: { 'play_card:basic.luck:fd=0': 4, 'deploy_player:shinto': 3 },
        },
      },
    ],
    createdAt: '2026-12-25T20:00:00.000Z',
    ...overrides,
  };
}

describe('M3 trace analyzer & persona/playbook verifier', () => {
  it('parses both NDJSON and .fdtrace.json bundles, filters resumed/unfinished traces, and verifies generated candidates', () => {
    const t1 = makeTrace('a1');
    const t2 = makeTrace('a2', { resumedFromSave: true });
    const t3 = makeTrace('a3', {
      matchOutcome: { ...makeTrace('x').matchOutcome, finished: false },
    });

    const ndjson = [JSON.stringify(t1), JSON.stringify(t2), JSON.stringify(t3)].join('\n');
    const parsedNdjson = parseTraceInput(ndjson);
    expect(parsedNdjson.traces).toHaveLength(3);
    expect(parsedNdjson.skipped).toBe(0);

    const bundleJson = JSON.stringify({ schemaVersion: 1, count: 2, traces: [t1, t2] });
    expect(parseTraceInput(bundleJson).traces).toHaveLength(2);

    const report = analyzePlayerTraces(parsedNdjson.traces);
    expect(report.validCount).toBe(1);
    expect(report.skippedCount).toBe(2);
    expect(report.pairings).toHaveLength(1);
    expect(report.styles).toHaveLength(1);

    const habitRes = verifyPersonaOrPlaybook(report.styles[0]!.habitProfile);
    expect(habitRes.ok).toBe(true);
    expect(habitRes.deterministic).toBe(true);

    const playbookRes = verifyPersonaOrPlaybook(report.pairings[0]!.candidatePlaybook);
    expect(playbookRes.ok).toBe(true);
    expect(playbookRes.deterministic).toBe(true);
  });
});

it('counts a trace ID only once across export copies',()=>{
  const t=makeTrace('repeat');
  expect(analyzePlayerTraces([t,t]).validCount).toBe(1);
});

it('holds out entire later matches, excludes SL and reports missing L1 honestly', async () => {
  const { evaluateTraces } = await import('../evaluate-ai');
  const early = makeTrace('train');
  early.rounds[0]!.opportunities = {offered:{'play_card:a':10,'play_card:b':10},chosen:{'play_card:a':10}};
  const late=makeTrace('test',{createdAt:'2026-12-26T20:00:00.000Z'});
  late.rounds[0]!.strategicDecisions=[{seq:1,round:1,phase:'action',windowKind:'main',stateFeatures:{},
    legalCandidates:['b','a'].map(k=>({templateKey:'play_card:'+k,actionType:'play_card'})),
    totalLegalCount:2,chosenKey:'play_card:a'}];
  const report=evaluateTraces([late, early, early, makeTrace('sl',{resumedFromSave:true})]);
  expect(report).toMatchObject({train:1,test:1,decisions:1,top1:1,top3:1,pairwise:1,deltaTop1:null});
  late.rounds[0]!.strategicDecisions[0]!.heuristicTopKey='play_card:b';
  expect(evaluateTraces([early,late])).toMatchObject({deltaTop1:1,disagreementHit:1});
  const sample=late.rounds[0]!.strategicDecisions[0]!;
  sample.legalCandidates[1]!.abilityId='play_card:a';
  sample.legalCandidates[1]!.templateKey=sample.chosenKey='variant';
  expect(evaluateTraces([early,late])).toMatchObject({top1:1,informative:1,uniformTop1:0.5,liftOverUniform:0.5});
  late.catalogHash='different';
  expect(evaluateTraces([early,late])).toMatchObject({decisions:0,top1:null});
});
