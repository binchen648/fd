import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import {
  LocalRoomRuntime,
  MAX_CONSECUTIVE_AI_NOOPS,
} from './local-room-runtime';
import {
  createLocalRoomSession,
  resumeLocalRoomSession,
  type LocalRoomSession,
} from './local-room-session';
import { decodeLocalRoomSnapshot } from '../state/local-room-snapshot';
import {
  LOCAL_SAVE_META_KEY,
  LOCAL_SAVE_SCHEMA_VERSION,
  LOCAL_STORAGE_PREFIX,
  LocalRoomSaveStore,
  localSnapshotKey,
} from './local-room-storage';

function createMemoryBackend() {
  const map = new Map<string, string>();
  const writeOrder: string[] = [];
  return {
    map,
    writeOrder,
    backend: {
      async get(key: string) {
        return map.get(key) ?? null;
      },
      async set(key: string, value: string) {
        writeOrder.push(key);
        map.set(key, value);
      },
      async remove(key: string) {
        map.delete(key);
      },
    },
  };
}

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 5000,
): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('Timed out waiting for local session condition');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function openingCommand(projection: MatchRoomProjection) {
  const actions = projection.match?.view.legalActions ?? [];
  const target = actions.find((action) => action.type === 'choose_target');
  return target
    ? { type: 'choose_target' as const, decisionId: target.decisionId, selectedIds: target.candidates.slice(0, target.min) }
    : actions.find((action) => action.type === 'decline_this_window');
}

// The seeded roster can change when a master is admitted. Finish genuine
// game-start choices through the same owner/AI dispatch paths as a live room.
async function finishLocalSessionOpening(session: LocalRoomSession): Promise<void> {
  for (let step = 0; step < 12; step++) {
    await waitForCondition(() => {
      const p = session.projection;
      return !!p?.match && p.match.priorityPlayerId === p.viewer.playerId &&
        (p.match.phase === 'preparation' || (p.match.phase === 'round_start' && !!openingCommand(p)));
    });
    const p = session.projection!;
    if (p.match!.phase === 'preparation') return;
    const command = openingCommand(p);
    expect(command, 'human opening must provide a legal choice or decline').toBeDefined();
    const revision = p.match!.view.revision;
    session.dispatch({ type: 'client:dispatch_command', requestId: `opening-${step}`, expectedRevision: revision, command: command! });
    await waitForCondition(() => (session.projection?.match?.view.revision ?? 0) > revision);
  }
  throw new Error('Local session did not finish its real opening choices');
}

function finishLocalRuntimeOpening(runtime: LocalRoomRuntime): void {
  for (let step = 0; runtime.getProjection().match?.phase === 'round_start' && step < 12; step++) {
    const p = runtime.getProjection();
    if (p.match!.priorityPlayerId === p.viewer.playerId) {
      const command = openingCommand(p);
      expect(command, 'human opening must provide a legal choice or decline').toBeDefined();
      expect(runtime.dispatch({ type: 'client:dispatch_command', expectedRevision: p.match!.view.revision, command: command! }).kind).toBe('projection');
    } else {
      expect(runtime.stepAi().acted, 'AI opening must make a real legal step').toBe(true);
    }
  }
  expect(runtime.getProjection().match?.phase).toBe('preparation');
}

describe('LocalRoomSession (offline 1+6 AI, privacy, save/resume, zero network)', () => {
  let activeSessions: LocalRoomSession[] = [];

  beforeEach(() => {
    activeSessions = [];
    // Hard guarantee: offline mode must never call fetch or WebSocket.
    vi.stubGlobal('fetch', () => {
      throw new Error('Forbidden network call: fetch in local offline mode');
    });
    vi.stubGlobal(
      'WebSocket',
      class ForbiddenWebSocket {
        constructor() {
          throw new Error('Forbidden network call: WebSocket in local offline mode');
        }
      },
    );
  });

  afterEach(() => {
    for (const s of activeSessions) {
      s.destroy();
    }
    activeSessions = [];
    vi.unstubAllGlobals();
  });

  it('runs 1 human + 6 AI through lobby -> draft -> live match with strict hand masking and zero network I/O', async () => {
    const { map, backend } = createMemoryBackend();
    const saveStore = new LocalRoomSaveStore(backend);

    const session = await createLocalRoomSession(
      {
        roomId: 'FD-LOCAL-TEST-01',
        roomName: '离线测试房',
        seed: 20260904,
        hostClientId: 'local-host',
        hostName: '测试御主',
        soloAiDifficulty: 'standard',
      },
      {
        saveStore,
        aiStepDelayMs: 0,
      },
    );
    activeSessions.push(session);

    expect(session.mode).toBe('local');
    expect(session.connectionState).toBe('connected');
    expect(session.projection?.status).toBe('lobby');
    expect(session.projection?.seats.filter((s) => s.controller === 'ai')).toHaveLength(6);
    expect(session.projection?.seats.filter((s) => s.controller === 'human')).toHaveLength(1);

    // 1. Start draft
    session.dispatch({
      type: 'client:start_draft',
      requestId: 'req-draft-1',
      masterChoiceCount: 3,
      servantChoiceCount: 4,
    });
    await waitForCondition(() => session.projection?.status === 'draft');

    const masterChoices = session.projection?.draft?.myDraft?.masterChoices ?? [];
    expect(masterChoices.length).toBeGreaterThan(0);

    // 2. Pick master
    session.dispatch({
      type: 'client:draft_pick_master',
      requestId: 'req-master-1',
      masterId: masterChoices[0]!,
    });
    await waitForCondition(
      () => session.projection?.draft?.myDraft?.stage === 'pick_servant',
    );

    const servantChoices = session.projection?.draft?.myDraft?.servantChoices ?? [];
    expect(servantChoices.length).toBeGreaterThan(0);

    // 3. Pick servant -> enters running match (AI seats auto-lock)
    session.dispatch({
      type: 'client:draft_pick_servant',
      requestId: 'req-servant-1',
      servantId: servantChoices[0]!,
    });
    await waitForCondition(() => session.projection?.status === 'running');

    // The host must resolve any mandatory opening before ending preparation.
    await finishLocalSessionOpening(session);

    const projection = session.projection as MatchRoomProjection;
    expect(projection.match).not.toBeNull();
    const viewerPlayerId = projection.viewer.playerId!;
    expect(viewerPlayerId).toBe('p1');

    // 4. Verify hand privacy masking: AI seats' private hand cards must never be visible
    const leakedOpponentHandCards = projection.match!.view.cards.filter(
      (card) =>
        card.zone === 'hand' &&
        card.ownerPlayerId !== viewerPlayerId &&
        card.publiclyVisible !== true,
    );
    expect(leakedOpponentHandCards).toHaveLength(0);

    // 5. Verify the default in-process transport really executes step_ai_batch
    const batchSpy = vi.spyOn(LocalRoomRuntime.prototype, 'stepAiBatch');
    try {
      const revisionBeforeAi = projection.match!.view.revision;
      const priorLogIds = new Set(projection.match!.logs.map((entry) => entry.id));
      const aiIds = projection.seats.filter((seat) => seat.controller === 'ai').map((seat) => seat.playerId);
      session.dispatch({
        type: 'client:end_turn',
        requestId: 'req-end-prep-1',
        expectedRevision: revisionBeforeAi,
      });
      await waitForCondition(() =>
        (session.projection?.match?.view.revision ?? 0) > revisionBeforeAi &&
        session.projection?.match?.logs.some((entry) =>
          entry.type === 'ai_decision' && !priorLogIds.has(entry.id) &&
          aiIds.some((id) => id !== viewerPlayerId && entry.message.startsWith(`${id}:`))) === true);
      expect(batchSpy).toHaveBeenCalled();
    } finally {
      batchSpy.mockRestore();
    }

    // 6. Verify checkpoint persistence under fd:local:* and clean resume
    await session.saveCheckpoint();
    expect(map.has(LOCAL_SAVE_META_KEY)).toBe(true);
    expect(map.has(localSnapshotKey('FD-LOCAL-TEST-01'))).toBe(true);
    for (const key of map.keys()) {
      expect(key.startsWith(LOCAL_STORAGE_PREFIX)).toBe(true);
    }
    const savedRaw = map.get(localSnapshotKey('FD-LOCAL-TEST-01'))!;
    const savedSnapshot = decodeLocalRoomSnapshot(savedRaw);
    expect(savedSnapshot.session?.offlineReplaySnapshots).toBe('none');
    expect(savedSnapshot.session?.replaySnapshots).toEqual([]);
    expect(savedSnapshot.session?.replay.length).toBeGreaterThan(0);

    const savedRevision = session.projection!.match!.view.revision;
    const savedReplayLength = savedSnapshot.session!.replay.length;
    session.destroy();

    const resumed = await resumeLocalRoomSession({
      saveStore,
      aiStepDelayMs: 0,
    });
    expect(resumed).not.toBeNull();
    activeSessions.push(resumed!);
    expect(resumed!.mode).toBe('local');
    expect(resumed!.roomId).toBe('FD-LOCAL-TEST-01');
    expect(resumed!.projection?.status).toBe('running');
    expect(resumed!.projection?.match?.view.revision).toBe(savedRevision);

    await resumed!.saveCheckpoint();
    const resumedSaved = decodeLocalRoomSnapshot(map.get(localSnapshotKey('FD-LOCAL-TEST-01'))!);
    expect(resumedSaved.session?.offlineReplaySnapshots).toBe('none');
    expect(resumedSaved.session?.replaySnapshots).toEqual([]);
    expect(resumedSaved.session?.replay.length).toBeGreaterThanOrEqual(savedReplayLength);
  });

  it('safely clears incompatible or corrupted fd:local:* saves without blocking main menu', async () => {
    const { map, backend } = createMemoryBackend();
    const saveStore = new LocalRoomSaveStore(backend);

    // Case 1: Incompatible schemaVersion in fd:local:meta
    map.set(
      LOCAL_SAVE_META_KEY,
      JSON.stringify({
        schemaVersion: LOCAL_SAVE_SCHEMA_VERSION + 99,
        roomId: 'FD-OLD-01',
        roomName: '旧版存档',
        hostClientId: 'local-host',
        hostName: '御主',
        status: 'running',
        savedAt: Date.now(),
      }),
    );
    map.set(localSnapshotKey('FD-OLD-01'), '{"corrupt":true}');

    expect(await saveStore.readMeta()).toBeNull();
    expect(map.has(LOCAL_SAVE_META_KEY)).toBe(false);

    // Case 2: Valid meta but corrupted snapshot body
    map.set(
      LOCAL_SAVE_META_KEY,
      JSON.stringify({
        schemaVersion: LOCAL_SAVE_SCHEMA_VERSION,
        roomId: 'FD-BAD-02',
        roomName: '损坏存档',
        hostClientId: 'local-host',
        hostName: '御主',
        status: 'running',
        savedAt: Date.now(),
      }),
    );
    map.set(localSnapshotKey('FD-BAD-02'), '{not-valid-json');

    const resumed = await resumeLocalRoomSession({ saveStore });
    expect(resumed).toBeNull();
    expect(map.has(LOCAL_SAVE_META_KEY)).toBe(false);
    expect(map.has(localSnapshotKey('FD-BAD-02'))).toBe(false);
  });

  it('serializes concurrent save writes so newer saves are never overwritten by older ones', async () => {
    const writtenMetas: string[] = [];
    let delayFirst = true;
    const storeMap = new Map<string, string>();
    const slowFirstBackend = {
      async get(key: string) {
        return storeMap.get(key) ?? null;
      },
      async set(key: string, value: string) {
        if (delayFirst && key.startsWith(`${LOCAL_STORAGE_PREFIX}snapshot:`)) {
          delayFirst = false;
          await new Promise((resolve) => setTimeout(resolve, 40));
        }
        storeMap.set(key, value);
        if (key === LOCAL_SAVE_META_KEY) {
          writtenMetas.push((JSON.parse(value) as { roomName: string }).roomName);
        }
      },
      async remove(key: string) {
        storeMap.delete(key);
      },
    };

    const saveStore = new LocalRoomSaveStore(slowFirstBackend);
    const runtime = LocalRoomRuntime.create({
      roomId: 'FD-LOCAL-QUEUE',
      roomName: '第一版',
      seed: 20260904,
      hostClientId: 'local-host',
      hostName: '御主',
    });
    const snap = runtime.exportSnapshot();

    const p1 = saveStore.save(snap, {
      roomId: 'FD-LOCAL-QUEUE',
      roomName: '第一版',
      hostClientId: 'local-host',
      hostName: '御主',
      status: 'lobby',
    });
    const p2 = saveStore.save(snap, {
      roomId: 'FD-LOCAL-QUEUE',
      roomName: '第二版',
      hostClientId: 'local-host',
      hostName: '御主',
      status: 'draft',
    });

    await Promise.all([p1, p2]);
    expect(writtenMetas).toEqual(['第一版', '第二版']);
    const meta = await saveStore.readMeta();
    expect(meta?.roomName).toBe('第二版');
    expect(meta?.status).toBe('draft');
  });

  it('trips the LocalRoomRuntime AI circuit breaker after consecutive duplicate/no-op steps', () => {
    const runtime = LocalRoomRuntime.create({
      roomId: 'FD-LOCAL-BREAKER',
      roomName: '熔断测试',
      seed: 20260904,
      hostClientId: 'local-host',
      hostName: '御主',
    });

    // Move room into running state
    runtime.dispatch({ type: 'client:start_draft', masterChoiceCount: 3, servantChoiceCount: 4 });
    const draft1 = runtime.getProjection().draft?.myDraft;
    runtime.dispatch({ type: 'client:draft_pick_master', masterId: draft1!.masterChoices[0]! });
    const draft2 = runtime.getProjection().draft?.myDraft;
    runtime.dispatch({ type: 'client:draft_pick_servant', servantId: draft2!.servantChoices[0]! });
    expect(runtime.getProjection().status).toBe('running');

    // Simulate a buggy AI step that reports acted=true without changing state fingerprint
    const internalRoom = (runtime as unknown as { room: { stepSoloAi: () => unknown } }).room;
    vi.spyOn(internalRoom, 'stepSoloAi').mockReturnValue({
      acted: true,
      playerId: 'p2',
      actionType: 'pass_turn',
    });

    for (let i = 1; i < MAX_CONSECUTIVE_AI_NOOPS; i++) {
      const outcome = runtime.stepAi();
      expect(outcome.circuitBroken).toBe(false);
    }

    const tripped = runtime.stepAi();
    expect(tripped.circuitBroken).toBe(true);
    expect(tripped.stopped).toBe(true);
    expect(tripped.error).toBe(true);
    expect(tripped.cue?.label).toContain('熔断');

    // Human request_projection or action resets breaker on valid mutation
    const stuckAgain = runtime.stepAi();
    expect(stuckAgain.circuitBroken).toBe(true);
  });

  it('advances past round_end (settle_round -> start_round) without tripping duplicateAct', () => {
    // Exact previously successful seat-ordered roster (base 45affaab, seed 20260904).
    // This bounded round-end unit does not exercise draft catalogue selection.
    const fixedRoom=createMatchRoom({roomId:'FD-LOCAL-ROUND-END',hostClientId:'local-host',hostName:'Local host',seed:20260904,
      emptySeats:true,manualAiSteps:true,offlineReplaySnapshots:'none',preserveRosterOrder:true,randomizeInitialSeats:false,
      startingMasterIds:['master.kiritsugu','master.waver','master.zouken','master.jinako','master.fiore','master.iliya','master.dan'],
      startingServantIds:['servant.ibaraki','servant.stheno','servant.benkei','servant.ryouma','servant.chiron','servant.amor','servant.siegfried']},'local_offline');
    fixedRoom.selectSeat('local-host',4);fixedRoom.manageBotSeat('local-host','fill_all');fixedRoom.startMatch('local-host');
    const runtime=LocalRoomRuntime.restore(fixedRoom.serializeRoom(false));
    finishLocalRuntimeOpening(runtime);
    const room = (runtime as unknown as { room: { session: { state: { round: { activePhase: string; roundNumber: number } } } } }).room;
    room.session.state.round.activePhase = 'round_end';

    const settleOutcome = runtime.stepAi();
    expect(settleOutcome.acted).toBe(true);
    expect(settleOutcome.stopped).toBe(false);
    expect(settleOutcome.error).toBe(false);
    expect(settleOutcome.actionType).toBe('settle_round');

    const startOutcome = runtime.stepAi();
    expect(startOutcome.acted).toBe(true);
    expect(startOutcome.actionType).toBe('start_round');
    expect(startOutcome.projection.match?.round).toBe(2);
  });

  it('finishes the real Roche deferred refill before crossing round end, including signed local AI recovery', () => {
    // Exact real failure roster from the admitted catalogue, frozen in actual seat order.
    const fixedRoom=createMatchRoom({roomId:'FD-LOCAL-ROCHE-ROUND-END',hostClientId:'local-host',hostName:'Local host',seed:20260904,
      emptySeats:true,manualAiSteps:true,offlineReplaySnapshots:'none',preserveRosterOrder:true,randomizeInitialSeats:false,
      startingMasterIds:['master.roche','master.sion','master.fujino','master.caules','master.chaos','master.zouken','master.amakusa'],
      startingServantIds:['servant.ibaraki','servant.stheno','servant.benkei','servant.ryouma','servant.chiron','servant.amor','servant.siegfried']},'local_offline');
    fixedRoom.selectSeat('local-host',4);fixedRoom.manageBotSeat('local-host','fill_all');fixedRoom.startMatch('local-host');
    let runtime=LocalRoomRuntime.restore(fixedRoom.serializeRoom(false));
    finishLocalRuntimeOpening(runtime);
    const state=()=>((runtime as unknown as {room:typeof fixedRoom}).room.session!.state);
    const owner=state().players.find(p=>p.masterCardId==='master.roche')!.id;
    const facts=()=>state().abilityRuntime!.events.filter(e=>e.playerId===owner&&e.type.startsWith('deferred_ordinary_refill'));
    expect(facts().map(e=>e.type)).toEqual(['deferred_ordinary_refill_skip']);
    expect(state().cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(0);
    let restored=false, steps=0;
    let p=runtime.getProjection();
    while(steps<300){
      const completed=facts().filter(e=>e.roundNumber===1&&e.type==='deferred_ordinary_refill_complete');
      if(!restored&&completed.length){
        expect(state().round.activePhase).toBe('action');
        expect(facts().filter(e=>e.roundNumber===1).map(e=>e.type)).toEqual(['deferred_ordinary_refill_skip','deferred_ordinary_refill_start','deferred_ordinary_refill_complete']);
        expect(completed).toHaveLength(1);expect(completed[0]!.details?.finalHand).toBe('3');
        const prior=structuredClone(facts());
        runtime=LocalRoomRuntime.restore(runtime.exportSnapshot());
        expect(facts()).toEqual(prior);restored=true;
        p=runtime.getProjection();
      }
      if(p.match!.round===2&&facts().some(e=>e.roundNumber===2&&e.type==='deferred_ordinary_refill_skip')){
        expect(restored).toBe(true);
        expect(facts().filter(e=>e.roundNumber===1&&e.type==='deferred_ordinary_refill_complete')).toHaveLength(1);
        expect(facts().filter(e=>e.roundNumber===2).map(e=>e.type)).toEqual(['deferred_ordinary_refill_skip']);
        return;
      }
      // The real offline runtime batch still advances each AI decision and checks
      // duplicate state/error, stopping at phase, round, and visible-play boundaries.
      const step=runtime.stepAiBatch({maxSteps:Math.min(32,300-steps),budgetMs:1000});
      expect(step.steps).toBeGreaterThan(0);
      steps+=step.steps;
      expect(step.error,`round ${p.match!.round} ${p.match!.phase}`).toBe(false);
      expect(step.circuitBroken).toBe(false);
      p=step.projection;
      if(step.acted&&!step.stopped)continue;
      expect(step.stopped).toBe(true);
      expect(step.actionType).toBeUndefined(); // only a genuine human pause, not duplicateAct
      const q=p,actions=q.match!.view.legalActions;
      const picked=actions.find(a=>a.type==='choose_target')??actions.find(a=>a.type==='decline_this_window')??actions.find(a=>a.type==='deploy_player')??actions.find(a=>a.type==='skip_normal_move')??actions.find(a=>a.type==='confirm_staged_attack')??actions.find(a=>a.type==='complete_empty_regular_play')??actions.find(a=>a.type==='stage_attack_card'&&!a.faceDown)??actions.find(a=>a.type==='stage_attack_card');
      const revision=q.match!.view.revision;
      const command=picked?.type==='choose_target'?{type:'choose_target' as const,decisionId:picked.decisionId,selectedIds:picked.candidates.slice(0,picked.min)}:picked;
      const result=command?runtime.dispatch({type:'client:dispatch_command',expectedRevision:revision,command}):
        runtime.dispatch({type:'client:end_turn',expectedRevision:revision});
      expect(result.kind).toBe('projection');
      if(result.kind!=='projection')throw new Error('Expected legal human projection');
      p=result.projection;
      expect(p.match!.view.revision).toBeGreaterThan(revision);
    }
    throw new Error('Roche legal local round did not reach round two');
  }, 10000);
  function autosaveHarness(outcomes: Array<{ phase?: string; round?: number; acted?: boolean; stopped?: boolean }>) {
    const { backend } = createMemoryBackend();
    const saveStore = new LocalRoomSaveStore(backend);
    const requests: Array<{ id: number; type: string }> = [];
    let handler: ((response: unknown) => void) | null = null;
    let cursor = 0;
    let revision = 1;
    let phase = 'action';
    let round = 1;
    const projection = () => ({
      roomId: 'FD-LOCAL-AUTOSAVE',
      roomName: '自动存档边界',
      status: 'running',
      viewer: { clientId: 'host', role: 'host', playerId: 'p1', isHost: true },
      hostClientId: 'host',
      clients: [{ id: 'host', displayName: '御主', role: 'host', connected: true }],
      seats: [{ seat: 1, playerId: 'p1', controller: 'human', clientId: 'host', displayName: '御主', ready: true }],
      match: { round, phase, priorityPlayerId: 'p1', view: { revision, phase, round, legalActions: [] } },
    });
    const transport = {
      postMessage(req: { id: number; type: string }) {
        requests.push(req);
        const respond = (response: unknown) => queueMicrotask(() => handler?.(response));
        if (req.type === 'init_create') {
          respond({ id: req.id, type: 'ready', roomId: 'FD-LOCAL-AUTOSAVE', hostClientId: 'host', version: 1, projection: projection() });
        } else if (req.type === 'step_ai') {
          const next = outcomes[cursor++] ?? { acted: false, stopped: true };
          revision += 1;
          if (next.phase) phase = next.phase;
          if (next.round) round = next.round;
          respond({
            id: req.id,
            type: 'ai_step_result',
            outcome: {
              acted: next.acted ?? !next.stopped,
              stopped: next.stopped ?? false,
              error: false,
              circuitBroken: false,
              cue: null,
              projection: projection(),
              version: revision,
            },
          });
        } else if (req.type === 'export_encoded_snapshot') {
          respond({ id: req.id, type: 'encoded_snapshot', encoded: JSON.stringify({ version: 1, roomId: 'FD-LOCAL-AUTOSAVE' }) });
        } else if (req.type === 'export_snapshot') {
          respond({ id: req.id, type: 'snapshot', snapshot: { version: 1, roomId: 'FD-LOCAL-AUTOSAVE' } });
        }
      },
      onMessage(next: (response: unknown) => void) { handler = next; },
      onError() {},
      terminate() {},
    };
    return { transport, requests, saveStore };
  }

  it('pauses autosave between consecutive AI steps and saves once when AI stops for human input', async () => {
    const { transport, requests, saveStore } = autosaveHarness([
      { acted: true, stopped: false },
      { acted: true, stopped: false },
      { acted: true, stopped: false },
      { acted: false, stopped: true },
    ]);
    const saveSpy = vi.spyOn(saveStore, 'saveEncoded');
    const session = await createLocalRoomSession(
      { roomId: 'FD-LOCAL-AUTOSAVE', roomName: '自动存档边界', seed: 20260904, hostClientId: 'host', hostName: '御主' },
      { saveStore, transport: transport as never, aiStepDelayMs: 0, autoSave: true, batchAiSteps: false },
    );
    activeSessions.push(session);
    await waitForCondition(() =>
      requests.filter((request) => request.type === 'step_ai').length === 4 && saveSpy.mock.calls.length >= 2);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(requests.filter((request) => request.type === 'step_ai')).toHaveLength(4);
    // Initial create checkpoint + one checkpoint when AI returns priority to the human.
    expect(saveSpy).toHaveBeenCalledTimes(2);
  });

  it('defers autosave across AI phase transitions until priority returns to the human', async () => {
    const { transport, requests, saveStore } = autosaveHarness([
      { acted: true, stopped: false, phase: 'action' },
      { acted: true, stopped: false, phase: 'battle' },
      { acted: false, stopped: true, phase: 'battle' },
    ]);
    const saveSpy = vi.spyOn(saveStore, 'saveEncoded');
    const session = await createLocalRoomSession(
      { roomId: 'FD-LOCAL-AUTOSAVE', roomName: '自动存档边界', seed: 20260904, hostClientId: 'host', hostName: '御主' },
      { saveStore, transport: transport as never, aiStepDelayMs: 0, autoSave: true, batchAiSteps: false },
    );
    activeSessions.push(session);
    await waitForCondition(() =>
      requests.filter((request) => request.type === 'step_ai').length === 3 && saveSpy.mock.calls.length >= 2);
    await new Promise((resolve) => setTimeout(resolve, 10));
    // Initial checkpoint + final human-input checkpoint; the battle transition does not save mid-AI.
    expect(saveSpy).toHaveBeenCalledTimes(2);
  });
});
