import { describe, expect, it, vi } from 'vitest';
import {
  fitPlayerHabitProfile,
  HEURISTIC_VERSION,
  RULES_ENGINE_VERSION,
  TELEMETRY_SCHEMA_VERSION,
  validatePlayerMatchTrace,
  type PlayerHabitProfileV1,
  type PlayerMatchTraceV1,
} from '@fd/rules/ai';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import { LocalRoomRuntime } from './local-room-runtime';
import { LocalTraceRecorder } from './local-trace-recorder';
import { IndexedDbOutboxSink, LocalExportSink } from './telemetry-sink';
import { flushTelemetryOutbox } from './telemetry-uploader';
import {
  DRAFT_TTL_MS,
  LocalTelemetryStorage,
  MAX_OUTBOX_TRACES,
  createMemoryTelemetryBackend,
  type TelemetryStorageBackend,
} from './telemetry-storage';

function makeValidTrace(traceId: string, roundCount = 2): PlayerMatchTraceV1 {
  const rounds = Array.from({ length: roundCount }, (_, idx) => {
    const round = idx + 1;
    return {
      round,
      vpStart: idx * 2,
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
      powerBreakdowns: [],
      actionSequence: [
        {
          seq: round * 2 - 1,
          phase: 'action',
          templateKey: 'play_card:basic.luck:fd=0',
          actionType: 'play_card',
          defId: 'basic.luck',
          manaSpent: 1,
          isFaceDown: false,
        },
      ],
      strategicDecisions: [
        {
          seq: round * 2 - 1,
          round,
          phase: 'action',
          windowKind: 'main' as const,
          stateFeatures: { round, selfMana: 4 },
          legalCandidates: [
            { templateKey: 'play_card:basic.luck:fd=0', actionType: 'play_card' },
            { templateKey: 'play_card:basic.preparation:fd=0', actionType: 'play_card' },
          ],
          totalLegalCount: 2,
          chosenKey: 'play_card:basic.luck:fd=0',
          thinkTimeMs: 1200,
        },
      ],
      opportunities: {
        offered: {
          'play_card:basic.luck:fd=0': 2,
          'play_card:basic.preparation:fd=0': 2,
        },
        chosen: {
          'play_card:basic.luck:fd=0': 2,
        },
      },
    };
  });

  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    traceId,
    rulesVersion: RULES_ENGINE_VERSION,
    catalogHash: 'catalog-hash-v1',
    heuristicVersion: HEURISTIC_VERSION,
    playerStyleId: 'style-test-1',
    mode: 'offline_ai',
    masterId: 'master.waver',
    servantId: 'servant.artoria',
    opponentSummary: { totalSeats: 7, aiCount: 6, opponents: [] },
    matchOutcome: {
      finished: true,
      finalRank: 2,
      finalVp: roundCount * 2,
      vpGapToLeader: -1,
      totalRounds: roundCount,
      totalBattles: roundCount,
      totalBattlesWon: roundCount,
      peakPower: 8,
      multiDayHighPowerRounds: 0,
    },
    rounds,
    createdAt: '2026-12-25T16:00:00.000Z',
  };
}

function makeMockProjection(overrides?: {
  roomId?: string;
  round?: number;
  phase?: 'action' | 'advance';
  mana?: number;
  vp?: number;
  legalActions?: NonNullable<MatchRoomProjection['match']>['view']['legalActions'];
  outcome?: NonNullable<MatchRoomProjection['match']>['outcome'];
}): MatchRoomProjection {
  const round = overrides?.round ?? 1;
  const phase = overrides?.phase ?? 'action';
  const mana = overrides?.mana ?? 5;
  const vp = overrides?.vp ?? 2;
  const legalActions = overrides?.legalActions ?? [
    { type: 'play_card', cardInstanceId: 'card-luck', faceDown: false },
    { type: 'play_card', cardInstanceId: 'card-prep', faceDown: false },
    { type: 'stage_attack_card', cardInstanceId: 'card-luck', faceDown: false },
    { type: 'cancel_staged_attack' },
  ];

  return {
    roomId: overrides?.roomId ?? 'FD-LOCAL-0001',
    roomName: 'Test Local',
    status: overrides?.outcome ? 'completed' : 'running',
    hostClientId: 'local-host',
    clients: [{ id: 'local-host', displayName: 'Host', connected: true }],
    seats: [
      { seat: 0, playerId: 'p1', controller: 'human', clientId: 'local-host', ready: true },
      { seat: 1, playerId: 'p2', controller: 'ai', ready: true, aiConfig: { difficulty: 'standard' } },
    ],
    match: {
      matchId: 'm1',
      contentPack: { id: 'fd-playtest-v1', version: 1, definitionHash: 'def-hash-999' },
      humanPlayerId: 'p1',
      round,
      phase,
      priorityPlayerId: 'p1',
      view: {
        revision: 3,
        phase,
        round,
        legalActions,
        actionTurn: { movement: 'moved', regularPlay: 'pending' } as never,
        players: [
          {
            id: 'p1',
            seat: 0,
            mana,
            manaCap: 6,
            vp,
            commandSpells: 3,
            locationId: 'miyama_town',
            totalPower: 3,
            masterCardId: 'master.waver',
            handCount: 2,
            deckCount: 10,
            servantPackage: { id: 'servant.artoria', name: 'Artoria', class: 'Saber' } as never,
          },
          {
            id: 'p2',
            seat: 1,
            mana: 4,
            manaCap: 6,
            vp: 4,
            commandSpells: 3,
            locationId: 'shinto',
            totalPower: 2,
            masterCardId: 'master.rin',
            handCount: 3,
            deckCount: 10,
          },
        ],
        cards: [
          {
            instanceId: 'card-luck',
            definitionId: 'basic.luck',
            ownerPlayerId: 'p1',
            zone: 'hand',
            currentManaCost: 1,
            currentPower: 3,
          },
          {
            instanceId: 'card-prep',
            definitionId: 'basic.preparation',
            ownerPlayerId: 'p1',
            zone: 'hand',
            currentManaCost: 1,
            currentPower: 2,
          },
        ],
      },
      interactionWindows: [],
      directives: [],
      zones: [],
      replay: [],
      battleBreakdowns: [],
      finalRanking: overrides?.outcome ? [{ playerId: 'p1', seat: 0, vp, rank: 2 }] : [],
      ...(overrides?.outcome ? { outcome: overrides.outcome } : {}),
    },
  } as unknown as MatchRoomProjection;
}

describe('M2a local telemetry storage, sink, recorder, and runtime sidecar', () => {
  it('handles QuotaExceededError and IDB init failure with zero unhandled exceptions', async () => {
    const quotaError = Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
    const failingBackend: TelemetryStorageBackend = {
      get: vi.fn().mockRejectedValue(quotaError),
      getAll: vi.fn().mockRejectedValue(quotaError),
      put: vi.fn().mockRejectedValue(quotaError),
      delete: vi.fn().mockRejectedValue(quotaError),
      count: vi.fn().mockRejectedValue(quotaError),
    };

    const storage = new LocalTelemetryStorage(failingBackend);
    const settings = await storage.loadSettings();
    expect(settings.localRecordEnabled).toBe(true);
    expect(settings.remoteUploadEnabled).toBe(false);

    const saved = await storage.putOutboxTrace(makeValidTrace('trace-quota-1'));
    expect(saved).toBe(true); // Gracefully degraded to in-memory fallback
    expect(await storage.countOutbox()).toBe(1);
  });

  it('enforces outbox FIFO 50-trace limit, traceId idempotency, and PR 4 batch helpers', async () => {
    const storage = new LocalTelemetryStorage(createMemoryTelemetryBackend());

    for (let i = 1; i <= MAX_OUTBOX_TRACES + 5; i++) {
      const ok = await storage.putOutboxTrace(makeValidTrace(`trace-${String(i).padStart(3, '0')}`), 1000 + i);
      expect(ok).toBe(true);
    }
    expect(await storage.countOutbox()).toBe(MAX_OUTBOX_TRACES);

    // Duplicate traceId is idempotent and does not evict anything
    await storage.putOutboxTrace(makeValidTrace('trace-055'), 9999);
    expect(await storage.countOutbox()).toBe(MAX_OUTBOX_TRACES);

    // Oldest 5 traces (001..005) evicted; oldest remaining is trace-006
    const batch = await storage.listOutboxBatch(3);
    expect(batch.map((r) => r.traceId)).toEqual(['trace-006', 'trace-007', 'trace-008']);

    // updateOutboxRecord & removeOutboxByIds
    const updated = await storage.updateOutboxRecord({
      ...batch[0]!,
      savedAt: 5000,
    });
    expect(updated).toBe(true);
    await storage.removeOutboxByIds(['trace-006', 'trace-007']);
    expect(await storage.countOutbox()).toBe(MAX_OUTBOX_TRACES - 2);
  });

  it('pre-command capture filters draft actions and forced single-option decisions, and ignores rejected commands', () => {
    const recorder = new LocalTraceRecorder(
      { enabled: true, roomId: 'FD-LOCAL-0001', playerStyleId: 'style-a', mode: 'internal_test' },
      1000,
    );

    const beforeMulti = makeMockProjection({ round: 1, mana: 5 });
    const afterMulti = makeMockProjection({ round: 1, mana: 4 });

    // Draft-only action (stage_attack_card) is ignored
    const draftCap = recorder.captureBeforeCommand(
      beforeMulti,
      { type: 'stage_attack_card', cardInstanceId: 'card-luck', faceDown: false },
      1200,
    );
    recorder.commitAfterCommand(draftCap, beforeMulti, 1250);

    // Genuine multi-option play_card is recorded with pre-truncation opportunities
    const playCap = recorder.captureBeforeCommand(
      beforeMulti,
      { type: 'play_card', cardInstanceId: 'card-luck', faceDown: false },
      2000,
    );
    recorder.commitAfterCommand(playCap, afterMulti, 2500);

    // Forced single-option decision (totalLegalCount === 1) is NOT stored in strategicDecisions
    const forcedBefore = makeMockProjection({
      round: 1,
      mana: 4,
      legalActions: [{ type: 'confirm_staged_attack' }],
    });
    const forcedCap = recorder.captureBeforeCommand(forcedBefore, { type: 'confirm_staged_attack' }, 3000);
    recorder.commitAfterCommand(forcedCap, afterMulti, 3100);

    // Finalize match
    const ended = makeMockProjection({
      round: 1,
      mana: 4,
      vp: 6,
      outcome: { kind: 'winner', round: 11, winnerPlayerId: 'p2', tiedTopPlayerIds: ['p2'], reason: 'vp' } as never,
    });
    recorder.observeProjection(ended, 4000, 1);

    const events = recorder.drainEvents();
    const completed = events.find((e) => e.kind === 'completed');
    expect(completed).toBeDefined();
    if (completed?.kind === 'completed') {
      expect(completed.trace.catalogHash).toBe('def-hash-999');
      expect(completed.trace.mode).toBe('internal_test');
      expect(completed.trace.rounds[0]!.strategicDecisions).toHaveLength(1);
      expect(completed.trace.rounds[0]!.strategicDecisions[0]!.chosenKey).toBe('play_card:basic.luck:fd=0');
      expect(completed.trace.rounds[0]!.actionSequence).toHaveLength(2);
      expect(validatePlayerMatchTrace(completed.trace).ok).toBe(true);
    }

    // Verify rejected command in LocalRoomRuntime never records a sample
    const runtime = LocalRoomRuntime.create({
      roomId: 'FD-LOCAL-REJ',
      roomName: 'Rej',
      seed: 11,
      hostClientId: 'host',
      hostName: 'Host',
      telemetry: { enabled: true, playerStyleId: 'style-rej', mode: 'internal_test' },
    });
    const badRes = runtime.dispatch({
      type: 'client:dispatch_command',
      requestId: 'r1',
      expectedRevision: 9999,
      command: { type: 'confirm_staged_attack' },
    });
    expect(badRes.kind).toBe('error');
    expect(runtime.drainTelemetryEvents()).toEqual([]);
  });

  it('supports cross-save draft resume, SL rollback truncation, TTL cleanup, and fresh traceId on new room', async () => {
    const storage = new LocalTelemetryStorage(createMemoryTelemetryBackend());

    const traceR3 = makeValidTrace('trace-draft-orig', 3);
    traceR3.matchOutcome.finished = false;
    await storage.saveDraft(
      {
        draftKey: 'FD-LOCAL-SLOT1',
        traceId: 'trace-draft-orig',
        lastRound: 3,
        lastSeq: 6,
        resumedFromSave: false,
        updatedAt: 1000,
        trace: traceR3,
      },
      1000,
    );

    // Reloading at round 2 (SL rollback from round 3) truncates rounds >= 2 and marks resumedFromSave
    const loadedDraft = await storage.loadDraft('FD-LOCAL-SLOT1', 2000);
    expect(loadedDraft).not.toBeNull();
    const resumedRecorder = new LocalTraceRecorder({
      enabled: true,
      roomId: 'FD-LOCAL-SLOT1',
      playerStyleId: 'style-test-1',
    });
    resumedRecorder.restoreFromDraft(loadedDraft, makeMockProjection({ roomId: 'FD-LOCAL-SLOT1', round: 2 }));
    expect(resumedRecorder.currentTraceId).toBe('trace-draft-orig');
    expect(resumedRecorder.isResumedFromSave).toBe(true);
    const snap = resumedRecorder.emitDraftSnapshot(3000)!;
    expect(snap.trace.rounds.map((r) => r.round)).toEqual([1]);
    expect(snap.trace.resumedFromSave).toBe(true);

    // Starting a brand-new room on the same roomId creates a fresh traceId (no cross-match pollution)
    const freshRecorder = new LocalTraceRecorder({
      enabled: true,
      roomId: 'FD-LOCAL-SLOT1',
      playerStyleId: 'style-test-1',
    });
    expect(freshRecorder.currentTraceId).not.toBe('trace-draft-orig');
    const changed = new LocalTraceRecorder({enabled:true,roomId:'FD-LOCAL-SLOT1',playerStyleId:'style-other'});
    changed.restoreFromDraft(loadedDraft, makeMockProjection({roomId:'FD-LOCAL-SLOT1', round:2}));
    expect(changed.currentTraceId).not.toBe('trace-draft-orig');

    // TTL expiration cleans stale drafts
    expect(await storage.loadDraft('FD-LOCAL-SLOT1', 1000 + DRAFT_TTL_MS + 1)).toBeNull();
  });

  it('incrementally updates local habit profile via OutboxSink, exports valid .fdtrace.json, and safely falls back on corrupted profile', async () => {
    const backend = createMemoryTelemetryBackend();
    const storage = new LocalTelemetryStorage(backend);
    const outboxSink = new IndexedDbOutboxSink(storage);
    const exportSink = new LocalExportSink(storage);

    const trace = makeValidTrace('trace-habit-1', 2);
    const ok = await outboxSink.writeCompletedTrace(trace, 'FD-LOCAL-0001');
    expect(ok).toBe(true);

    // Allow fire-and-forget habit profile update microtask to flush
    await new Promise((r) => setTimeout(r, 10));
    const profile = await storage.loadHabitProfile();
    expect(profile).not.toBeNull();
    expect(profile!.sampleMatches).toBe(1);

    // Exported bundle contains valid PlayerMatchTraceV1 entries
    const bundle = await exportSink.buildExportBundle('2026-12-25T16:10:00.000Z');
    expect(bundle.count).toBe(1);
    expect(validatePlayerMatchTrace(bundle.traces[0]).ok).toBe(true);

    // Corrupted habit profile in storage safely degrades to null
    await backend.put('profile', {
      key: 'habit_profile',
      profile: { schemaVersion: 1, profileId: 'bad', styleWeights: { aggression: Number.NaN } },
    });
    expect(await storage.loadHabitProfile()).toBeNull();

    // Corrupted habit profile passed to LocalRoomRuntime.create safely falls back to default AI without throwing
    const runtime = LocalRoomRuntime.create({
      roomId: 'FD-LOCAL-CORRUPT',
      roomName: 'Fallback',
      seed: 7,
      hostClientId: 'host',
      hostName: 'Host',
      soloAiDifficulty: 'standard',
      soloAiHabitProfile: { schemaVersion: 999 } as unknown as PlayerHabitProfileV1,
    });
    expect(runtime.roomId).toBe('FD-LOCAL-CORRUPT');

    // Reset identity & profile generates new styleId and clears profile
    const beforeSettings = await storage.loadSettings();
    const afterReset = await storage.resetIdentityAndProfile();
    expect(afterReset.playerStyleId).not.toBe(beforeSettings.playerStyleId);
    expect(await storage.loadHabitProfile()).toBeNull();
  });

  it('flushTelemetryOutbox respects consent, byte-budgets batches, handles 200 partial receipts, 410, 413 retry, and 500 retention', async () => {
    const storage = new LocalTelemetryStorage(createMemoryTelemetryBackend());
    await storage.putOutboxTrace(makeValidTrace('t-1', 1), 100);
    await storage.putOutboxTrace(makeValidTrace('t-2', 1), 200);
    await storage.putOutboxTrace(makeValidTrace('t-3', 1), 300);

    // 1. Default remoteUploadEnabled=false sends zero requests
    const fetchSpy = vi.fn();
    const resDisabled = await flushTelemetryOutbox({ storage, fetchImpl: fetchSpy, isOnline: () => true });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(resDisabled.attempted).toBe(0);

    // Enable remote upload
    await storage.saveSettings({ remoteUploadEnabled: true, playerStyleId:'style-test-1' });

    // 2. 200 mixed receipt: t-1 accepted, t-2 obsolete, t-3 rejected (retained)
    const mockFetch200 = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ acceptedIds: ['t-1'], obsoleteIds: ['t-2'], rejectedIds: ['t-3'] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const r200 = await flushTelemetryOutbox({ storage, fetchImpl: mockFetch200, isOnline: () => true });
    expect(r200).toMatchObject({ attempted: 3, accepted: 1, obsolete: 1, retained: 1 });
    expect((await storage.listOutboxBatch(10)).map((r) => r.traceId)).toEqual(['t-3']);

    // 3. 500 keeps t-3 safely retained
    const mockFetch500 = vi.fn().mockResolvedValueOnce(new Response('err', { status: 500 }));
    await flushTelemetryOutbox({ storage, fetchImpl: mockFetch500, isOnline: () => true });
    expect(await storage.countOutbox()).toBe(1);

    // 4. 413 triggers stripOptionalDetailsForRetry and retries single record
    const mockFetch413 = vi
      .fn()
      .mockResolvedValueOnce(new Response('too large', { status: 413 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ acceptedIds: ['t-3'], obsoleteIds: [], rejectedIds: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    const r413 = await flushTelemetryOutbox({ storage, fetchImpl: mockFetch413, isOnline: () => true });
    expect(mockFetch413).toHaveBeenCalledTimes(2);
    const secondPayload = JSON.parse(String(mockFetch413.mock.calls[1]![1]!.body)) as {
      traces: PlayerMatchTraceV1[];
    };
    expect(secondPayload.traces[0]!.rounds[0]!.strategicDecisions).toEqual([]);
    expect(r413.accepted).toBe(1);
    expect(await storage.countOutbox()).toBe(0);

    // 5. 410 obsolete clears batch
    await storage.putOutboxTrace(makeValidTrace('t-old', 1), 400);
    const mockFetch410 = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({code:'obsolete_rules_version',acceptedIds:[],obsoleteIds:['t-old'],rejectedIds:[]}), { status: 410 }));
    const r410 = await flushTelemetryOutbox({ storage, fetchImpl: mockFetch410, isOnline: () => true });
    expect(r410.obsolete).toBe(1);
    expect(await storage.countOutbox()).toBe(0);
  });
});

it('rejects extra trace keys and incomplete ledgers before fitting',()=>{
  const t=makeValidTrace('strict',1);
  for(const bad of [{...t,marker:'private'}, {...t,opponentSummary:{...t.opponentSummary,opponents:[{isAi:true,token:'x'}]}},
    {...t,rounds:[{...t.rounds[0],opportunities:undefined}]},{...t,rounds:[{...t.rounds[0],actionSequence:[{}]}]}]){
    expect(validatePlayerMatchTrace(bad).ok).toBe(false);
  }
});

it.each([false,true])('keeps unacknowledged traces, retry=%s',async retry=>{
  const storage=new LocalTelemetryStorage(createMemoryTelemetryBackend());
  await storage.saveSettings({remoteUploadEnabled:true,playerStyleId:'style-test-1'});
  await storage.putOutboxTrace(makeValidTrace('keep'));
  let first=retry;
  const result=await flushTelemetryOutbox({storage,isOnline:()=>true,fetchImpl:async()=>{
    if(first){ first=false;return new Response(null,{status:413}); }
    return new Response('<html>');
  }});
  expect(result).toMatchObject({accepted:0,retained:1});
  expect(await storage.listOutboxBatch(5)).toHaveLength(1);
});

it('learns once per trace across redelivery after upload and concurrent sinks',async()=>{
  const backend=createMemoryTelemetryBackend();
  const storage=new LocalTelemetryStorage(backend);
  const t=makeValidTrace('once');
  const write=()=>new IndexedDbOutboxSink(new LocalTelemetryStorage(backend)).writeCompletedTrace(t);
  await write();
  await vi.waitFor(async()=>expect((await storage.loadHabitProfile())?.sampleMatches).toBe(1));
  await storage.removeOutboxByIds([t.traceId]);
  await Promise.all([write(),write()]);
  await new Promise(resolve=>setTimeout(resolve,0));
  expect((await storage.loadHabitProfile())?.sampleMatches).toBe(1);
});

it('records a batch terminal projection once and binds the learned profile to next local seats and restore',async()=>{
  const options={roomId:'FD-TRACE',roomName:'Local',hostClientId:'host',hostName:'Host',seed:20260904,
    telemetry:{enabled:true,playerStyleId:'style-batch'}};
  const runtime=LocalRoomRuntime.create(options);
  runtime.dispatch({type:'client:start_draft',masterChoiceCount:3,servantChoiceCount:4,requestId:'draft'});
  const masterId=runtime.getProjection().draft!.myDraft!.masterChoices[0]!;
  runtime.dispatch({type:'client:draft_pick_master',masterId,requestId:'master'});
  const servantId=runtime.getProjection().draft!.myDraft!.servantChoices[0]!;
  runtime.dispatch({type:'client:draft_pick_servant',servantId,requestId:'servant'});
  const projected=runtime.getProjection();
  expect(projected.status).toBe('running');
  // Substitute only the final observation to avoid running an eleven-round game.
  const end={...projected,match:{...projected.match!,outcome:{kind:'winner',round:1,
    winnerPlayerId:'p2',tiedTopPlayerIds:['p2'],reason:'vp'} as never}};
  vi.spyOn(runtime,'getProjection').mockReturnValue(end);
  runtime.stepAiBatch({maxSteps:1});
  runtime.stepAiBatch({maxSteps:1});
  const results=runtime.drainTelemetryEvents().filter(e=>e.kind==='completed');
  expect(results).toHaveLength(1);
  const trace=results[0]!.trace;
  expect(trace).toMatchObject({masterId,servantId});
  const storage=new LocalTelemetryStorage(createMemoryTelemetryBackend());
  expect(await new IndexedDbOutboxSink(storage).writeCompletedTrace(trace)).toBe(true);
  const profile=(await storage.loadHabitProfile())!;
  expect(profile.sampleMatches).toBe(1);
  const next=LocalRoomRuntime.create({...options,roomId:'FD-NEXT',soloAiHabitProfile:profile});
  const restored=LocalRoomRuntime.restore(next.exportSnapshot());
  const bots=restored.exportSnapshot().seats.filter(s=>s.controller==='ai');
  expect(bots).toHaveLength(6);
  for(const bot of bots) expect(bot.aiConfig?.habitProfile).toEqual(profile);
});

it('retains guidance in the actual offline AI decision config after draft and restore',()=>{
  const runtime=LocalRoomRuntime.create({roomId:'FD-AI-GUIDANCE',roomName:'Local',hostClientId:'host',hostName:'Host',
    seed:20260904,soloAiHabitProfile:fitPlayerHabitProfile([makeValidTrace('training')])});
  runtime.dispatch({type:'client:start_draft',masterChoiceCount:3,servantChoiceCount:4,requestId:'draft'});
  const masterId=runtime.getProjection().draft!.myDraft!.masterChoices[0]!;
  runtime.dispatch({type:'client:draft_pick_master',masterId,requestId:'master'});
  const servantId=runtime.getProjection().draft!.myDraft!.servantChoices[0]!;
  runtime.dispatch({type:'client:draft_pick_servant',servantId,requestId:'servant'});
  expect(runtime.getProjection().status).toBe('running');
  for(const live of [runtime,LocalRoomRuntime.restore(runtime.exportSnapshot())]){
    const room=(live as unknown as {room:import('@fd/rules/match-room').MatchRoom}).room;
    const bot=room.seats.find(s=>s.controller==='ai')!;
    expect(room.session!.getAiSeatConfig(bot.playerId).habitProfile?.sampleMatches).toBe(1);
  }
});

it('marks an expired draft restore and never treats a missing prefix as a fresh opening',()=>{
  const recorder=new LocalTraceRecorder({enabled:true,roomId:'FD-LOCAL-0001',playerStyleId:'style-a',mode:'offline_ai'});
  recorder.restoreFromDraft(null,makeMockProjection({round:3}));
  expect(recorder.isResumedFromSave).toBe(true);
});

it('retains full records when a stripped retry is still rejected or an acknowledgement crosses batches',async()=>{
  for(const foreign of [false,true]){
    const storage=new LocalTelemetryStorage(createMemoryTelemetryBackend());
    await storage.saveSettings({remoteUploadEnabled:true,playerStyleId:'style-test-1'});
    await storage.putOutboxTrace(makeValidTrace('keep'));
    const fetchImpl=async()=>foreign?new Response(JSON.stringify({acceptedIds:['keep','unrelated']})):new Response(null,{status:413});
    const result=await flushTelemetryOutbox({storage,isOnline:()=>true,fetchImpl});
    expect(result.retained).toBe(1);
    expect((await storage.listOutboxBatch(1))[0]?.payload.rounds[0]?.strategicDecisions).toHaveLength(1);
  }
});

it('requires a matching obsolete receipt even on 410 and never sends invalid stored traces',async()=>{
  const backend=createMemoryTelemetryBackend();
  const storage=new LocalTelemetryStorage(backend);
  await storage.saveSettings({remoteUploadEnabled:true,playerStyleId:'style-test-1'});
  await storage.putOutboxTrace(makeValidTrace('kept'));
  await backend.put('outbox',{traceId:'old',savedAt:100,payload:{...makeValidTrace('old'),token:'private'}});
  const sent:string[]=[];
  for (const body of ['gone',JSON.stringify({code:'obsolete_rules_version',obsoleteIds:['foreign']})]){
    await flushTelemetryOutbox({storage,isOnline:()=>true,fetchImpl:async(_,init)=>{
      sent.push(String(init?.body));return new Response(body,{status:410});
    }});
  }
  expect.soft(sent.join('')).not.toContain('private');
  expect(await storage.countOutbox()).toBe(2);
});

it('rejects unrecognized decision parameters and feature keys',()=>{
  const t=makeValidTrace('keys');
  t.rounds[0]!.actionSequence[0]!.paramSummary={token:'private'};
  expect.soft(validatePlayerMatchTrace(t).ok).toBe(false);
  const other=makeValidTrace('features');
  other.rounds[0]!.strategicDecisions[0]!.stateFeatures.token=123;
  expect(validatePlayerMatchTrace(other).ok).toBe(false);
});

it('uses global battle indices across SL even when other seats fight first',()=>{
  const config={enabled:true,roomId:'FD-LOCAL-0001',playerStyleId:'style-a',mode:'offline_ai' as const};
  const original=new LocalTraceRecorder(config);
  const first=makeMockProjection();
  first.match!.battleBreakdowns=['p2','p1'].map(playerId=>({
    battlefieldId:'test',winnerPlayerIds:[playerId],participantBreakdowns:[
      {playerId,basePower:3,totalModifier:0,effectivePower:3,modifiers:[]}
    ]
  })) as never;
  original.observeProjection(first);
  const draft=original.emitDraftSnapshot()!;
  expect(draft.trace.matchOutcome.totalBattles).toBe(1);
  const next=makeMockProjection({round:2});
  next.match!.battleBreakdowns=first.match!.battleBreakdowns;
  const resumed=new LocalTraceRecorder(config);
  resumed.restoreFromDraft(draft,next);
  resumed.observeProjection(next);
  expect(resumed.emitDraftSnapshot()!.trace.matchOutcome.totalBattles).toBe(1);
});

it('keeps online records private under legacy offline upload consent',async()=>{
  const storage=new LocalTelemetryStorage(createMemoryTelemetryBackend());
  await storage.saveSettings({remoteUploadEnabled:true});
  const trace={...makeValidTrace('network'),playerStyleId:(await storage.loadSettings()).playerStyleId,mode:'online_pvp' as const};
  await storage.putOutboxTrace(trace);
  const send=vi.fn(async()=>Response.json({acceptedIds:['network']}));
  const flush=()=>flushTelemetryOutbox({storage,fetchImpl:send,isOnline:()=>true});
  await flush();
  expect(send).not.toHaveBeenCalled();
  await storage.saveSettings({onlineRecordEnabled:true,onlineUploadEnabled:true,remoteUploadEnabled:false});
  await flush();
  expect(send).toHaveBeenCalledOnce();
  expect(await storage.countOutbox()).toBe(0);
});

import { RemoteTelemetry } from './remote-telemetry';

function remoteView(revision:number, mode:'online_ai'|'online_pvp'|'online_mixed', end=false) {
  const v=makeMockProjection({outcome:end?{kind:'winner',winnerPlayerId:'p2'} as never:undefined});
  v.viewer={clientId:'me',role:'player',playerId:'p2',isHost:false,telemetryTraceId:'trace-12345678-1234-1234-1234-123456789012'};
  v.seats=[{seat:1,playerId:'p1',controller:mode==='online_ai'?'ai':'human',clientId:'other',displayName:'other'},
    {seat:2,playerId:'p2',controller:'human',clientId:'me',displayName:'me'}];
  if(mode==='online_mixed')v.seats.push({seat:3,playerId:'p3',controller:'ai',displayName:'bot'});
  v.match!.view.revision=revision;
  return {type:'server:projection' as const,roomId:v.roomId,version:revision,projection:v};
}

it.each(['online_ai','online_pvp','online_mixed'] as const)('records confirmed viewer actions only in %s across reconnect',async mode=>{
  const storage=new LocalTelemetryStorage(createMemoryTelemetryBackend());
  await storage.saveSettings({onlineRecordEnabled:true});
  const open=()=>new RemoteTelemetry('FD-LOCAL-0001','me',storage);
  const first=open();
  first.receive(remoteView(3,mode));
  const move={type:'client:dispatch_command' as const,expectedRevision:3,requestId:'mine',
    command:{type:'normal_move' as const,locationId:'recon',manaCost:0}};
  first.sent({...move,requestId:'rejected'});
  first.receive({type:'server:error',code:'failed',message:'failed',requestId:'rejected'});
  first.sent(move);
  first.receive({...remoteView(4,mode),requestId:'mine'});
  first.receive({...remoteView(4,mode),requestId:'mine'});
  await first.idle();
  const second=open();
  second.receive(remoteView(4,mode));
  second.receive(remoteView(5,mode,true));
  second.receive(remoteView(5,mode,true));
  await second.idle();
  const rows=await storage.listAllOutboxTraces();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({mode,masterId:'master.rin'});
  expect(rows[0]!.rounds[0]!.actionSequence.map(a=>a.actionType)).toEqual(['normal_move']);
  expect((await storage.loadHabitProfile())?.sampleMatches).toBe(1);
  expect(JSON.stringify(rows)).not.toContain('FD-LOCAL');
});

it.each(['observer','bot','disabled','wrong-viewer','revoked'])('does not learn from %s projections',async variant=>{
  const storage=new LocalTelemetryStorage(createMemoryTelemetryBackend());
  if(variant!=='disabled') await storage.saveSettings({onlineRecordEnabled:true});
  const side=new RemoteTelemetry('FD-LOCAL-0001','me',storage);
  for(const n of [3,4]){
    const message=remoteView(n,'online_mixed',n===4);
    if(variant==='observer')message.projection.viewer.role='spectator';
    if(variant==='bot')message.projection.seats[1]!.controller='ai';
    if(variant==='wrong-viewer')message.projection.viewer.clientId='unrelated';
    if(variant==='revoked'&&n===4) await storage.saveSettings({onlineRecordEnabled:false});
    side.receive(message);await side.idle();
  }
  expect(await storage.countOutbox()).toBe(0);
  expect(await storage.loadHabitProfile()).toBeNull();
});

it('restricts export by mode and blocks old offline uploads after a style reset', async () => {
  const storage = new LocalTelemetryStorage(createMemoryTelemetryBackend());
  await storage.saveSettings({ playerStyleId:'style-test-1', remoteUploadEnabled:true });
  await storage.putOutboxTrace(makeValidTrace('local'));
  await storage.putOutboxTrace({...makeValidTrace('remote'), mode:'online_pvp'});
  const sink = new LocalExportSink(storage);
  expect.soft((await sink.buildExportBundle()).traces.map(t=>t.traceId)).toEqual(['local']);
  expect.soft((await sink.buildExportBundle(undefined,'online')).traces.map(t=>t.traceId)).toEqual(['remote']);
  expect.soft((await storage.resetIdentityAndProfile()).remoteUploadEnabled).toBe(false);
  await storage.saveSettings({remoteUploadEnabled:true});
  const send=vi.fn(async()=>Response.json({acceptedIds:['local']}));
  await flushTelemetryOutbox({storage,fetchImpl:send,isOnline:()=>true});
  expect(send).not.toHaveBeenCalled();
});

it('persists the deletion credential independently of the style and uploads only a digest', async()=>{
  const backend=createMemoryTelemetryBackend();
  const storage=new LocalTelemetryStorage(backend);
  await storage.saveSettings({playerStyleId:'style-test-1',remoteUploadEnabled:true});
  await storage.putOutboxTrace(makeValidTrace('owned'));
  let digest='';
  await flushTelemetryOutbox({storage,isOnline:()=>true,fetchImpl:async(_,init)=>{
    digest=new Headers(init?.headers).get('X-FD-Deletion-Hash')??'';
    return Response.json({acceptedIds:['owned']});
  }});
  expect(digest).toMatch(/^[a-f0-9]{64}$/);
  await storage.resetIdentityAndProfile();
  const key=await new LocalTelemetryStorage(backend).deletionKey(false);
  expect(key).toMatch(/^[a-f0-9]{64}$/);
  expect(digest).not.toBe(key);
  expect(JSON.stringify(await storage.loadSettings())).not.toContain(key!);
});

it('blocks both upload modes on failed revocation even after a reload', async () => {
  const db = createMemoryTelemetryBackend();
  const storage = new LocalTelemetryStorage(db);
  const settings = await storage.saveSettings({remoteUploadEnabled:true, onlineRecordEnabled:true, onlineUploadEnabled:true});
  await storage.putOutboxTrace({...makeValidTrace('pending'),playerStyleId:settings.playerStyleId});
  const broken = vi.spyOn(db,'put').mockRejectedValue(new Error('write denied'));
  await expect.soft(storage.saveSettings({remoteUploadEnabled:false})).rejects.toThrow();
  broken.mockRestore();
  const send = vi.fn(async()=>Response.json({acceptedIds:['pending']}));
  for (const client of [storage, new LocalTelemetryStorage(db)]) {
    await flushTelemetryOutbox({storage:client,isOnline:()=>true,fetchImpl:send});
    expect.soft(await client.loadSettings()).toMatchObject({remoteUploadEnabled:false,onlineUploadEnabled:false});
  }
  expect(send).not.toHaveBeenCalled();
});
