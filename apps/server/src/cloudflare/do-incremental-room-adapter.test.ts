import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { MatchSession } from '@fd/rules/match-session';
import { createAiPublicMemory, HeuristicPolicy } from '@fd/rules/ai';
import { createOpponentCloseToOnePersistenceSecret, persistOpponentCloseToOneServerAuthority, revokeOpponentCloseToOnePersistenceTrust } from '../../../../packages/rules/src/ability/opponent-close-to-one-authority';
import { DoIncrementalRoomAdapter } from './do-incremental-room-adapter';
import { compactCheckpointFrame, DoArchiveReader, expandCheckpointFrame } from './do-execution-seal';
import { AuthenticatedCodec, sha256 } from './codec';
import { DurableRoomStore } from './durable-room-store';
import { sqliteStorage } from './sqlite-test-storage';

type RoomView = ReturnType<ReturnType<typeof createMatchRoom>['getProjection']>;
type Command = Parameters<MatchSession['dispatchPlayerCommand']>[1];
function chooseFullMatchDecision(views: RoomView[]): { projection: RoomView; command?: Command } {
  const match=views[0]!.match!;
  if (match.directives.some(d=>d.status==='pending')) throw new Error('Unexpected host directive in native probe');
  const projection=views.find(p=>p.match?.view.legalActions.some(a=>['choose_target','decline_this_window','resolve_response'].includes(a.type)))
    ?? views.find(p=>p.viewer.playerId===match.priorityPlayerId)!;
  const {phase,view:{legalActions}}=projection.match!;
  const seat=Number(projection.viewer.playerId!.slice(1));
  const choice=legalActions.find(a=>a.type==='choose_target');
  if(choice) return {projection,command:{type:'choose_target',decisionId:choice.decisionId,selectedIds:choice.candidates.slice(0,choice.min)}};
  const action=legalActions.find(a=>a.type==='decline_this_window')
    ?? (phase==='advance' ? (legalActions.find(a=>a.type==='deploy_player'&&a.locationId===(seat<=2?'magic_workshop':seat%2?'miyama_town':'shinto'))??legalActions.find(a=>a.type==='deploy_player'))
      : phase==='action' ? (legalActions.find(a=>a.type==='normal_move'&&a.locationId==='recon')??legalActions.find(a=>a.type==='skip_normal_move')??
        legalActions.find(a=>a.type==='confirm_staged_attack')??legalActions.find(a=>a.type==='complete_empty_regular_play')??
        legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown)??legalActions.find(a=>a.type==='stage_attack_card'))
        : undefined);
  return {projection,...(action?{command:action as Command}:{})};
}
const dbs: DatabaseSync[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const db of dbs.splice(0)) db.close();
});

function loadRoom(seed = 20260907,randomizeInitialSeats = false,completeOpeningAtGenesis = false) {
  const host = 'only-human', generation = 'generation-one', roomId = 'native-do-probe';
  const persistenceSecret = createOpponentCloseToOnePersistenceSecret();
  const config = {
    roomId, hostClientId: host, seed, manualAiSteps: true, emptySeats: true, ...(randomizeInitialSeats ? {randomizeInitialSeats:true} : {}),
    autoSkipAiHostDirectives: true, soloDefaultAiConfig: { difficulty: 'standard' as const }, persistenceSecret,
    // Isolated later-phase probes must open without an outstanding mandatory Kiritsugu choice.
    startingMasterIds: ['master.kayneth','master.waver','master.irisviel',completeOpeningAtGenesis?'master.sieg':'master.kiritsugu','master.olga-marie','master.maiya','master.gatou'],
    startingServantIds: ['servant.artoriac','servant.drake','servant.artoria-alt','servant.achilles','servant.tomoe','servant.kintoki','servant.ereshkigal'],
  };
  const room = createMatchRoom(config);
  room.manageBotSeat(host,'fill_all');
  const watcher = room.joinRoom({ clientId: 'observer', displayName: 'Observer', role: 'spectator' });
  room.startMatch(host);
  const db = new DatabaseSync(':memory:'); dbs.push(db);
  const storage = sqliteStorage(db), key = new Uint8Array(32).fill(17);
  const store = new DurableRoomStore(storage, key, roomId);
  return { room, host, config, generation, watcher, db, store, key, storage };
}

describe('private local incremental runtime adapter', () => {
  it('retains randomized game seats and lobby credentials through a native durable cold open', () => {
    const {room,host,config,generation,watcher,store,key,storage}=loadRoom(4,true);
    const expected=Object.fromEntries(room.session!.state.players.map(p=>[p.id,p.seat]));
    expect(expected.p1).toBe(6);
    const adapter=DoIncrementalRoomAdapter.initialize(room,store,generation);
    const token=room.getIssuedCredential(host);
    const before=adapter.project(generation,host,token);
    const cold=createMatchRoom({...config,randomizeInitialSeats:false});
    const reopened=DoIncrementalRoomAdapter.open(cold,store,generation,new DoArchiveReader(storage,key,config.roomId));
    const after=reopened.project(generation,host,token);
    expect(after.viewer.playerId).toBe('p1');
    expect(Object.fromEntries(after.seats.map(s=>[s.playerId,s.seat]))).toEqual(expected);
    expect(Object.fromEntries(after.match!.view.players.map(p=>[p.id,p.seat]))).toEqual(expected);
    expect(after).toEqual(before);
    const observer=reopened.project(generation,watcher.id,watcher.reconnectToken);
    expect(observer.viewer.playerId).toBeUndefined();
    expect(Object.fromEntries(observer.seats.map(s=>[s.playerId,s.seat]))).toEqual(expected);
  });

  it('compacts exact checkpoint bytes and rejects false length or digest before restore', () => {
    const frame = { checkpoint: { id: 'checkpoint:8', label: '回合结算' }, state: { cards: Array.from({ length: 150 }, (_,i) => ({ id: i, marks: ['paid','public'] })) } };
    const encoded = compactCheckpointFrame(frame);
    expect(encoded.data.length).toBeLessThan(encoded.expandedBytes);
    expect(JSON.stringify(expandCheckpointFrame(encoded))).toBe(JSON.stringify(frame));
    expect(() => expandCheckpointFrame({ ...encoded, expandedBytes: encoded.expandedBytes - 1 })).toThrow();
    expect(() => expandCheckpointFrame({ ...encoded, digest: '0'.repeat(64) })).toThrow(/checkpoint bytes/);
  });
  it('executes native AI and human steps, preserves rollback/retries and current viewer after reopen', () => {
    const build = vi.spyOn(MatchSession.prototype as unknown as { buildInitialState: () => unknown }, 'buildInitialState');
    const { room, host, config, generation, watcher, db, store, key, storage } = loadRoom();
    const forbidLegacy = vi.spyOn(MatchSession.prototype, 'serializeSession').mockImplementation(() => {
      throw new Error('DO must not serialize legacy Session');
    });
    const adapter = DoIncrementalRoomAdapter.initialize(room, store, generation);
    const initial = store.load()!;
    const before = room.session!;
    const auth = { clientId: host, reconnectToken: room.getIssuedCredential(host) };
    const actorId = room.getProjection(host).viewer.playerId!;
    const originalView = room.getProjection(host);
    const revision = () => room.session!.state.abilityRuntime!.revision;
    expect(() => adapter.submit({ ...auth, generation: 'stale', expectedRevision: revision(), requestId: 'old-g', action: { kind: 'end_turn' } })).toThrow(/generation/);
    expect(() => adapter.submit({ ...auth, reconnectToken: watcher.reconnectToken, generation, expectedRevision: revision(), requestId: 'wrong-token', action: { kind: 'end_turn' } })).toThrow(/token/);
    expect(() => adapter.submit({ ...auth, generation, expectedRevision: revision() - 1, requestId: 'old-r', action: { kind: 'end_turn' } })).toThrow(/revision/);

    const policy = new HeuristicPolicy();
    let ai = 0, human = 0, failedCommit = false, largeTransition = false;
    for (let i = 0; i < 130 && room.session!.state.round.roundNumber < 2; i++) {
      const outcome = adapter.stepAi({ generation, expectedRevision: revision(), requestId: 'ai-' + i });
      if (outcome) { ai++; if (outcome.result.logicalRecords > 32) largeTransition = true; continue; }
      const m = adapter.project(generation, host, auth.reconnectToken).match!;
      const move = policy.decide({ playerId: actorId, seat: 1, seed: config.seed, config: { difficulty: 'standard' },
        matchView: m, view: m.view, memory: createAiPublicMemory(m) }).command;
      const request = { ...auth, generation, expectedRevision: revision(), requestId: 'human-' + i,
        action: move.type === 'pass_turn' ? { kind: 'end_turn' as const } : { kind: 'command' as const, command: move } };
      if (!failedCommit) {
        const durable = store.load()!;
        const live = room.session!;
        const view = room.getProjection(host);
        db.exec("CREATE TRIGGER reject_hot BEFORE UPDATE OF data ON fd_room_rows WHEN NEW.id = 'hot' BEGIN SELECT RAISE(ABORT,'test rollback'); END");
        expect(() => adapter.submit(request)).toThrow(/test rollback/);
        expect(store.load()).toEqual(durable);
        expect(room.session).toBe(live);
        expect(room.getProjection(host)).toEqual(view);
        db.exec('DROP TRIGGER reject_hot');
        failedCommit = true;
      }
      const committed = adapter.submit(request);
      expect(committed.result.historyRows).toBeLessThanOrEqual(32);
      expect(adapter.submit(request)).toEqual({ ...committed, duplicate: true });
      human++;
    }
    expect(ai).toBeGreaterThan(35);
    expect(human).toBeGreaterThan(4);
    expect(failedCommit).toBe(true);
    expect(room.session).not.toBe(before);
    expect(store.head()!.sequence).toBeGreaterThan(initial.head.sequence);
    expect(originalView.match?.round).toBe(1);
    expect(Object.isFrozen(room.session!.logs[0])).toBe(true);
    expect(Object.isFrozen(room.session!.logs[0]!.payload)).toBe(true);
    // R1-to-R2 phase path was reached. Logical records can outnumber physical rows.
    expect(room.session!.state.round.roundNumber).toBe(2);
    console.info(JSON.stringify({ kind:'do-phase-probe', ai, human, largeTransition, archiveLogs:room.session!.logs.length, runtimeEvents:room.session!.state.abilityRuntime!.events.length, hotBytes:store.metrics().hotBytes }));
    const viewerBefore = room.getProjection(watcher.id);
    const hostBefore = room.getProjection(host);
    const restoredRoom = createMatchRoom(config);
    const reopened = DoIncrementalRoomAdapter.open(restoredRoom, new DurableRoomStore(storage, key, config.roomId), generation, new DoArchiveReader(storage, key, config.roomId));
    expect(reopened.project(generation, watcher.id, watcher.reconnectToken)).toEqual(viewerBefore);
    expect(reopened.project(generation, host, auth.reconnectToken)).toEqual(hostBefore);
    expect(restoredRoom.session!.state.abilityRuntime!.events).toEqual(room.session!.state.abilityRuntime!.events);
    expect(restoredRoom.session!.state.abilityRuntime!.processedEvents).toEqual(room.session!.state.abilityRuntime!.processedEvents);
    expect(restoredRoom.session!.state.log).toEqual(room.session!.state.log);
    expect(forbidLegacy).not.toHaveBeenCalled();
    expect(build).toHaveBeenCalledTimes(1);
    const expectedOptional = new Map<string, number>();
    for (const line of room.session!.logs) {
      if (line.type !== 'ai_decision' || line.payload?.optional !== true || typeof line.payload.playerId !== 'string') continue;
      const key = JSON.stringify([line.round, line.phase, line.payload.playerId]);
      expectedOptional.set(key, (expectedOptional.get(key) ?? 0) + 1);
    }
    expect(expectedOptional.size).toBeGreaterThan(0);
    const optionalIndex = (live: MatchSession) => (live as unknown as { doOptionalAi: Map<string,number> }).doOptionalAi;
    expect(optionalIndex(room.session!)).toEqual(expectedOptional);
    expect(optionalIndex(restoredRoom.session!)).toEqual(expectedOptional);
  }, 45_000);

  it('quarantines a post-transaction head mismatch without publishing or acknowledging', () => {
    const { room, host, config, generation, watcher, store, key, storage } = loadRoom(20260907, false, true);
    expect(room.session!.state.abilityRuntime!.openingDeckMembership?.status).toBe('finalized');
    const rt = room.session!.state.abilityRuntime!;
    const state = room.session!.state;
    state.round.activePhase = 'action'; state.round.prioritySeat = 1;
    rt.hostRequests = []; rt.responseWindows = [];
    delete rt.pendingDecision;
    state.eventPlacements = []; state.currentSituationModifiers = [];
    for (const player of state.players) { player.locationId = 'miyama_town'; player.mana = 12; }
    const adapter = DoIncrementalRoomAdapter.initialize(room, store, generation);
    const prior = room.session!;
    const head = store.head()!;
    const rawHead = store.head.bind(store);
    const override = vi.spyOn(store, 'head').mockImplementation(() => {
      const current = rawHead();
      return current && current.sequence > head.sequence ? { ...current, tip: 'd'.repeat(64) } : current;
    });
    const legal = room.session!.getPlayerView('p1').legalActions.find(a => a.type === 'skip_normal_move')!;
    expect(legal).toBeDefined();
    const request = { generation, clientId: host, reconnectToken: room.getIssuedCredential(host),
      requestId: 'recover-after-commit', expectedRevision: rt.revision, action: { kind: 'command' as const, command: legal } };
    expect(() => adapter.submit(request)).toThrow(/disagrees with authenticated/);
    override.mockRestore();
    expect(room.session).toBe(prior);
    expect(store.head()!.sequence).toBeGreaterThan(head.sequence);
    expect(() => adapter.project(generation, watcher.id, watcher.reconnectToken)).toThrow(/authenticated cold recovery/);
    expect(() => adapter.submit(request)).toThrow(/authenticated cold recovery/);
    const fresh = createMatchRoom(config);
    const recovered = DoIncrementalRoomAdapter.open(fresh, store, generation, new DoArchiveReader(storage, key, config.roomId));
    expect(recovered.submit(request).duplicate).toBe(true);
  });

  it('keeps every native record of a seven-seat phase settlement in one durable transaction', () => {
    const { config, store, generation } = loadRoom();
    const ids = Array.from({length:7},(_,i) => 'seat-' + (i + 1));
    const room = createMatchRoom({ ...config, hostClientId: ids[0]! });
    for (const [i,id] of ids.entries()) {
      if (i) room.joinRoom({ clientId:id, displayName:id, role:'player' });
      room.selectSeat(id, i + 1);
    }
    room.startMatch(ids[0]!);
    const service=DoIncrementalRoomAdapter.initialize(room,store,generation);
    let witnessed=0;
    for (let i=0;i<150 && !witnessed;i++) {
      const version=room.session!.state.abilityRuntime!.revision;
      const initialSequence=store.head()!.sequence;
      const initial={ logs:room.session!.logs.length, replay:room.session!.replay.length,
        events:room.session!.state.abilityRuntime!.events.length, battles:room.session!.battleHistory.length };
      let applied=service.stepAi({generation,requestId:'scheduler-'+i,expectedRevision:version});
      if(!applied) {
        const {projection,command}=chooseFullMatchDecision(ids.map(id=>room.getProjection(id)));
        const id=projection.viewer.clientId;
        applied=service.submit({generation,clientId:id,reconnectToken:room.getIssuedCredential(id),
          requestId:'seat-'+i,expectedRevision:version,action:command?{kind:'command',command}:{kind:'end_turn'}});
      }
      if(applied.result.logicalRecords<=32)continue;
      witnessed=applied.result.logicalRecords;
      expect(applied.sequence-initialSequence).toBe(applied.result.historyRows);
      expect(applied.result.historyRows).toBeLessThanOrEqual(32);
      const committed=store.page<{kind:string;append?:{logs:unknown[];replay:unknown[];runtimeEvents:unknown[];battles:unknown[]}}>(
        initialSequence+1,applied.result.historyRows);
      const deltas=committed.entries.flatMap(row=>row.payload.append?[row.payload.append]:[]);
      expect(deltas.flatMap(row=>row.logs)).toEqual(room.session!.logs.slice(initial.logs));
      expect(deltas.flatMap(row=>row.replay)).toEqual(room.session!.replay.slice(initial.replay));
      expect(deltas.flatMap(row=>row.battles)).toEqual(room.session!.battleHistory.slice(initial.battles));
      expect(deltas.flatMap(row=>row.runtimeEvents)).toEqual(room.session!.state.abilityRuntime!.events.slice(initial.events));
      console.info(JSON.stringify({kind:'do-native-overflow-probe',logical:witnessed,physical:applied.result.historyRows,sequence:applied.sequence}));
    }
    expect(witnessed).toBeGreaterThan(32);
  }, 35_000);

  it('uses one native move without cloning or serializing its growing committed event ledgers', () => {
    for (const padding of [64, 3072]) {
      const {room,host,store,generation}=loadRoom();
      const session=room.session!, state=session.state, rt=state.abilityRuntime!;
      state.round.activePhase='action'; state.round.prioritySeat=1;
      rt.hostRequests=[]; rt.responseWindows=[];
      delete rt.pendingDecision;
      state.eventPlacements=[]; state.currentSituationModifiers=[];
      for(const player of state.players) { player.locationId='miyama_town'; player.mana=12; }
      for(let i=0;i<padding;i++){
        rt.events.push({type:'fd_do_probe_padding',delta:i});
        rt.processedEvents.push('fd-do-probe-' + i);
      }
      const owner=room.getProjection(host).viewer.playerId!;
      const adapter=DoIncrementalRoomAdapter.initialize(room,store,generation);
      const rule=room.session!.state.abilityRuntime!;
      const prefixCount=rule.events.length, marker=rule.events[prefixCount-1], beforeHot=store.metrics().hotBytes;
      const legal=room.session!.getPlayerView(owner).legalActions.find(a=>a.type==='skip_normal_move');
      expect(legal).toBeDefined();
      const clone=globalThis.structuredClone, stringify=JSON.stringify;
      const touchesLedger=(value:unknown) => {
        if (!value || typeof value !== 'object') return false;
        const runtime=(value as {abilityRuntime?:{events?:unknown[];processedEvents?:unknown[]}}).abilityRuntime;
        return (runtime?.events?.length??0)>=padding || (runtime?.processedEvents?.length??0)>=padding ||
          (Array.isArray(value) && value.length>=padding &&
            (value[padding-1]?.type==='fd_do_probe_padding' || value[padding-1]==='fd-do-probe-'+(padding-1)));
      };
      const cloneProbe=vi.spyOn(globalThis,'structuredClone').mockImplementation((value,opts) => {
        if(touchesLedger(value)) throw new Error('DO cloned lifetime event evidence');
        return clone(value,opts);
      });
      const jsonProbe=vi.spyOn(JSON,'stringify').mockImplementation((value,...rest) => {
        if(touchesLedger(value)) throw new Error('DO encoded lifetime event evidence');
        return (stringify as (...args:unknown[])=>string)(value,...rest);
      });
      try {
        const applied=adapter.submit({generation,clientId:host,reconnectToken:room.getIssuedCredential(host),
          requestId:'one-native-move',expectedRevision:rule.revision,action:{kind:'command',command:legal!}});
        expect(applied.result.historyRows).toBeLessThanOrEqual(32);
      } finally { cloneProbe.mockRestore(); jsonProbe.mockRestore(); }
      const after=room.session!.state.abilityRuntime!;
      expect(after.events[prefixCount-1]).toBe(marker);
      expect(after.processedEvents).toContain('fd-do-probe-'+(padding-1));
      const packed=store.load<{ value: { hot: { session: { state: { abilityRuntime: { events: unknown[]; processedEvents: unknown[] } } } } } }>()!;
      expect(packed.hot.value.hot.session.state.abilityRuntime.events).toHaveLength(0);
      expect(packed.hot.value.hot.session.state.abilityRuntime.processedEvents).toHaveLength(0);
      console.info(JSON.stringify({kind:'do-ledger-guard',padding,beforeHot,afterHot:store.metrics().hotBytes,addedEvents:after.events.length-prefixCount}));
    }
  });

  function exerciseNativePending(hotProbeOnly: boolean) {
    const { host, config, generation, watcher, db, store, key, storage } = loadRoom(20260907, false, true);
    // Replace the roster only in this fixture, before creating a production Session.
    const real = createMatchRoom({ ...config, preserveRosterOrder: true, startingServantIds: ['servant.astolfo', ...config.startingServantIds.slice(1)] });
    real.manageBotSeat(host, 'fill_all');
    const reader = real.joinRoom({ clientId: watcher.id, displayName: 'Observer', role: 'spectator' });
    real.startMatch(host);
    expect(real.session!.state.abilityRuntime!.openingDeckMembership?.status).toBe('finalized');
    const s = real.session!;
    // Use the genuine Astolfo action while keeping the initial history bounded.
    // It only exercises Phase 1 authority/sealing, not all combat setup UX.
    const state = s.state, playerId = real.getProjection(host).viewer.playerId!;
    const source = state.cards.find(card => card.definitionId === 'servant.astolfo.skill.sc-astolfo-1')!;
    expect(source).toBeDefined();
    expect(source.ownerPlayerId).toBe(playerId);
    const target = state.players.find(player => player.id !== playerId)!;
    state.round.activePhase = 'battle';
    state.round.prioritySeat = state.players.find(player => player.id === playerId)!.seat;
    state.abilityRuntime!.hostRequests = []; state.abilityRuntime!.responseWindows = [];
    delete state.abilityRuntime!.pendingDecision;
    state.eventPlacements = []; state.currentSituationModifiers = [];
    for (const p of state.players) { p.mana = 12; p.locationId = [playerId,target.id].includes(p.id) ? 'miyama_town' : 'magic_workshop'; }
    for (const card of [source, ...state.cards.filter(c => c.ownerPlayerId === target.id && c.zone === 'deck').slice(0, 2)]) {
      card.zone='attack_area'; card.visibility={scope:'public'};
      state.abilityRuntime!.cardState[card.instanceId]={active:true,faceDown:false,playedRound:1};
    }
    const adapter = DoIncrementalRoomAdapter.initialize(real, store, generation);
    const request = { generation, clientId: host, reconnectToken: real.getIssuedCredential(host),
      requestId: 'native-astolfo', expectedRevision: state.abilityRuntime!.revision,
      action: { kind:'command' as const, command: { type:'activate_ability' as const, cardInstanceId:source.instanceId, abilityId:'panic-flute-close-to-one' } },
    };
    const liveBefore = real.session!;
    const storedBefore = store.load();
    db.exec("CREATE TRIGGER reject_pending BEFORE UPDATE OF data ON fd_room_rows WHEN NEW.id = 'hot' BEGIN SELECT RAISE(ABORT,'pending rollback'); END");
    expect(() => adapter.submit(request)).toThrow(/pending rollback/);
    db.exec('DROP TRIGGER reject_pending');
    expect(real.session).toBe(liveBefore);
    expect(real.session!.getPlayerView(target.id).pendingDecision).toBeUndefined();
    expect(store.load()).toEqual(storedBefore);
    const stringify = JSON.stringify;
    const sensitiveEncodes: { bytes: number; ms: number; events: number; processed: number }[] = [];
    const spy = vi.spyOn(JSON,'stringify').mockImplementation((value,...rest) => {
      const start = performance.now();
      const text = (stringify as (...args: unknown[]) => string)(value,...rest);
      const r = (value as { abilityRuntime?: { pack?: unknown; events: unknown[]; processedEvents: unknown[] } } | null)?.abilityRuntime;
      if (r?.pack) sensitiveEncodes.push({bytes:Buffer.byteLength(text),ms:performance.now()-start,
        events:r.events.length,processed:r.processedEvents.length});
      return text;
    });
    let receipt: ReturnType<DoIncrementalRoomAdapter['submit']>;
    try {
      receipt = adapter.submit(request);
      if (!hotProbeOnly) {
        // Baseline control: the unchanged native signing implementation still
        // signs full state with an actual pending transaction. This is outside
        // DO execution; the separate DO regression forbids the same encoding.
        sensitiveEncodes.length = 0;
        const current = store.load<{ value: { hot: { session: { scope: string } } } }>()!;
        const legacy = persistOpponentCloseToOneServerAuthority(real.session!.state,
          config.persistenceSecret, current.hot.value.hot.session.scope, 'checkpoint:control');
        expect(legacy).toBeDefined();
      }
    } finally { spy.mockRestore(); }
    console.info(JSON.stringify({kind:'do-native-sensitive-state-signing',hotProbeOnly,sensitiveEncodes,
      maxAdvanceMs:store.metrics().maxAdvanceMs,historyRows:receipt.result.historyRows}));
    if (hotProbeOnly) {
      expect(sensitiveEncodes).toHaveLength(0);
      return;
    }
    expect(sensitiveEncodes).not.toHaveLength(0);
    expect(receipt.result.revision).toBeGreaterThan(state.abilityRuntime!.revision);
    const pending = real.session!.getPlayerView(target.id).pendingDecision;
    expect(pending).toBeDefined();
    expect(adapter.project(generation, reader.id, reader.reconnectToken).match?.view.pendingDecision).toBeUndefined();
    const before = store.load<{ value: { hot: { session: { scope: string; closeFacts?: unknown } } } }>()!;
    const storedSession = before.hot.value.hot.session;
    expect(storedSession.closeFacts).toBeDefined();
    revokeOpponentCloseToOnePersistenceTrust(storedSession.scope);
    const fresh = createMatchRoom(config);
    const reopened = DoIncrementalRoomAdapter.open(fresh, new DurableRoomStore(storage, key, config.roomId), generation, new DoArchiveReader(storage, key, config.roomId));
    expect(fresh.session!.getPlayerView(target.id).pendingDecision).toEqual(pending);
    expect(reopened.project(generation, reader.id, reader.reconnectToken).match?.view.pendingDecision).toBeUndefined();
    // A valid ciphertext/header digest does not substitute for the DO authority MAC.
    const codec = new AuthenticatedCodec(key, config.roomId);
    const altered = structuredClone(before.hot);
    delete altered.value.hot.session.closeFacts;
    db.prepare("UPDATE fd_room_rows SET data = ? WHERE id = 'hot'").run(codec.seal('hot', altered));
    db.prepare("UPDATE fd_room_rows SET data = ? WHERE id = 'head'").run(codec.seal('head', {
      ...before.head, hotDigest: sha256(JSON.stringify(altered)),
    }));
    const rejected = createMatchRoom(config);
    expect(() => DoIncrementalRoomAdapter.open(rejected, store, generation, new DoArchiveReader(storage, key, config.roomId))).toThrow(/execution seal/);
    expect(rejected.session).toBeUndefined();
  }

  it('rehydrates a real native FB2-49 pending choice without relying on the prior process trust map', () => exerciseNativePending(false), 25_000);
  it('does not sign or serialize the native full GameState on the FB2-49 DO hot path', () => exerciseNativePending(true), 25_000);
});

  it('consumes a version-bound pending host directive exactly once and rejects shifted slots, viewers and failed commits', () => {
    const {room,host,generation,watcher,config,key,store,storage,db}=loadRoom();
    const rt=room.session!.state.abilityRuntime!;
    rt.hostRequests=[
      {controllerId:'p1',sourceCardId:'s1',abilityId:'a',allowedOperations:[]},
      {controllerId:'p1',sourceCardId:'s2',abilityId:'b',allowedOperations:[]},
    ];
    const adapter=DoIncrementalRoomAdapter.initialize(room,store,generation);
    const inspect=()=>room.getProjection(host).match!.directives.filter(d=>d.status==='pending');
    const before=inspect();
    expect(before.map(d=>d.id)).toEqual(['host:1','host:2']);
    const first={generation,clientId:host,reconnectToken:room.getIssuedCredential(host),expectedRevision:rt.revision,requestId:'consume-a',
      action:{kind:'consume_directive' as const,directiveId:'host:1',expectedSequence:store.head()!.sequence}};
    expect(()=>adapter.submit({...first,clientId:watcher.id,reconnectToken:watcher.reconnectToken})).toThrow(/host permission/i);
    expect(()=>adapter.submit({...first,requestId:'bad-id',action:{...first.action,directiveId:'host:99'}})).toThrow(/pending/i);
    const previous=room.session, head=store.head();
    db.exec("CREATE TRIGGER reject_directive BEFORE UPDATE OF data ON fd_room_rows WHEN NEW.id = 'hot' BEGIN SELECT RAISE(ABORT,'directive write rejected'); END");
    expect(()=>adapter.submit(first)).toThrow(/directive write rejected/);
    expect(room.session).toBe(previous); expect(store.head()).toEqual(head); expect(inspect()).toEqual(before);
    db.exec('DROP TRIGGER reject_directive');
    const done=adapter.submit(first);
    expect(inspect().map(d=>[d.id,d.label])).toEqual([['host:1',before[1]!.label]]);
    expect(adapter.submit(first)).toEqual({...done,duplicate:true});
    expect(()=>adapter.submit({...first,requestId:'different-stale-click'})).toThrow(/sequence|stale/i);
    const cold=createMatchRoom(config);
    const reopened=DoIncrementalRoomAdapter.open(cold,new DurableRoomStore(storage,key,config.roomId),generation,new DoArchiveReader(storage,key,config.roomId));
    expect(reopened.submit(first).duplicate).toBe(true);
    expect(cold.session!.state.abilityRuntime!.hostRequests.map(d=>d.sourceCardId)).toEqual(['s2']);
    const second={...first,requestId:'consume-b',expectedRevision:cold.session!.state.abilityRuntime!.revision,
      action:{...first.action,expectedSequence:store.head()!.sequence}};
    expect(reopened.submit(second).duplicate).toBe(false);
    expect(cold.session!.state.abilityRuntime!.hostRequests).toEqual([]);
    expect(cold.session!.logs.filter(l=>l.type==='directive_consumed')).toHaveLength(2);
  });

describe('native Baghdad Battery cancellation at the cold DO boundary', () => {
  it('reopens the signed pending choice, cancels privately, and settles a reactivated choice exactly once', () => {
    const roomId = 'baghdad-native-cold-probe', host = 'only-human', other = 'other';
    const generation = 'baghdad-generation-one';
    const config = {
      roomId, hostClientId: host, seed: 73, preserveRosterOrder: true, manualAiSteps: true, emptySeats: true,
      autoSkipAiHostDirectives: true, soloDefaultAiConfig: { difficulty: 'standard' as const },
      persistenceSecret: createOpponentCloseToOnePersistenceSecret(),
      startingMasterIds: ['master.caules-yggdmillennia','master.kayneth','master.waver','master.irisviel','master.kiritsugu','master.olga-marie','master.maiya'],
      startingServantIds: ['servant.artoriac','servant.drake','servant.artoria-alt','servant.achilles','servant.tomoe','servant.kintoki','servant.ereshkigal'],
    };
    const room = createMatchRoom(config);
    room.selectSeat(host, 1);
    const opponent = room.joinRoom({ clientId: other, displayName: 'Other', role: 'player' });
    room.selectSeat(other, 2);
    room.manageBotSeat(host, 'fill_all');
    const watcher = room.joinRoom({ clientId: 'observer', displayName: 'Watcher', role: 'spectator' });
    room.startMatch(host);
    const db = new DatabaseSync(':memory:'); dbs.push(db);
    const storage = sqliteStorage(db), key = new Uint8Array(32).fill(17);
    const store = new DurableRoomStore(storage, key, roomId);
    const adapter = DoIncrementalRoomAdapter.initialize(room, store, generation);
    const actor = room.getProjection(host).viewer.playerId!;
    expect(room.session!.state.players.find(p => p.id === actor)!.masterCardId).toBe('master.caules-yggdmillennia');
    const request = (live: typeof room, action: Parameters<DoIncrementalRoomAdapter['submit']>[0]['action'],
      requestId: string, who = host) => ({
      generation, clientId: who, reconnectToken: live.getIssuedCredential(who), requestId,
      expectedRevision: live.session!.state.abilityRuntime!.revision, action,
    });
    const batteryResponse = (live: typeof room) => live.session!.getPlayerView(actor).legalActions.find(
      a => a.type === 'resolve_response' && a.abilityId === 'caules-yggdmillennia.s2.battery');
    const canCancel = (view: RoomView) => view.match!.view.legalActions.some(
      a => a.type === 'undo_last_action' && a.mode === 'cancel_decision');
    const wire = (view: RoomView) => JSON.parse(JSON.stringify(view));

    // Reach the actual first deployment through native commands and AI scheduling.
    // No hand, phase, response window, source flag or archive mutations.
    for (let i = 0; i < 45 && !batteryResponse(room); i++) {
      if (adapter.stepAi({ generation, expectedRevision: room.session!.state.abilityRuntime!.revision, requestId: 'ai-' + i })) continue;
      const match = room.getProjection(host).match!;
      const who = [host, other].find(id => room.getProjection(id).match!.view.legalActions.some(
        a => ['choose_target', 'decline_this_window', 'deploy_player'].includes(a.type))) ??
        (match.priorityPlayerId === actor ? host : other);
      const acts = room.getProjection(who).match!.view.legalActions;
      const pick = acts.find(a => a.type === 'choose_target');
      const command = pick ? { type: 'choose_target' as const, decisionId: pick.decisionId, selectedIds: pick.candidates.slice(0, pick.min) } :
        acts.find(a => a.type === 'decline_this_window') ??
        acts.find(a => a.type === 'deploy_player' && a.locationId === 'magic_workshop') ??
        acts.find(a => a.type === 'deploy_player');
      adapter.submit(request(room, command ? { kind: 'command', command: command as Command } : { kind: 'end_turn' }, 'human-' + i, who));
    }
    const resolve = batteryResponse(room);
    expect(resolve).toBeDefined();
    const state = room.session!.state;
    const battery = state.cards.find(c => c.ownerPlayerId === actor && c.definitionId === 'master.caules-yggdmillennia.skill.s2')!;
    expect(battery.visibility.scope).toBe('public');
    expect(state.abilityRuntime!.cardState[battery.instanceId]?.revealedByFaceUpPlay).not.toBe(true);
    const mana = state.players.find(p => p.id === actor)!.mana;
    const events = state.abilityRuntime!.events.length;
    const priorLogIds = new Set(room.session!.logs.map(l => l.id));
    adapter.submit(request(room, { kind: 'command', command: resolve! as Command }, 'battery-activation'));
    const cancelledIds = room.session!.logs.filter(l => !priorLogIds.has(l.id)).map(l => l.id);
    expect(cancelledIds.length).toBeGreaterThan(0);
    expect(room.session!.state.abilityRuntime!.events).toHaveLength(events);
    expect(room.session!.state.abilityRuntime!.pendingDecision?.candidates).toEqual(['gain_mana','ignore_defeat']);

    const viewers = [host, other, watcher.id];
    const before = viewers.map(id => wire(room.getProjection(id)));
    expect(canCancel(room.getProjection(host))).toBe(true);
    expect(room.getProjection(host).match!.view.pendingDecision?.candidates).toEqual(['gain_mana','ignore_defeat']);
    for (const id of [other, watcher.id]) {
      const view = room.getProjection(id);
      expect(canCancel(view)).toBe(false);
      expect(view.match!.interactionWindows).toEqual([]);
      expect(view.match!.view.pendingDecision).toBeUndefined();
    }

    // New room/service, authenticated archive walk and MatchSession.openDoBoundary.
    // Compare public transport JSON, not transient own-properties with value undefined.
    const cold = createMatchRoom(config);
    const reopened = DoIncrementalRoomAdapter.open(cold, new DurableRoomStore(storage, key, roomId),
      generation, new DoArchiveReader(storage, key, roomId));
    const tokens = [room.getIssuedCredential(host), opponent.reconnectToken, watcher.reconnectToken];
    expect(viewers.map((id, i) => wire(reopened.project(generation, id, tokens[i]!)))).toEqual(before);
    expect(canCancel(cold.getProjection(host))).toBe(true);
    expect(cold.session!.state.abilityRuntime!.pendingDecision?.candidates).toEqual(['gain_mana','ignore_defeat']);
    const priorHead = store.head();
    expect(() => reopened.submit(request(cold, { kind: 'command', command: { type: 'undo_last_action' } }, 'wrong-player', other))).toThrow();
    expect(() => reopened.submit(request(cold, { kind: 'command', command: { type: 'undo_last_action' } }, 'wrong-viewer', watcher.id))).toThrow();
    expect(store.head()).toEqual(priorHead);
    const undo = request(cold, { kind: 'command', command: { type: 'undo_last_action' } }, 'battery-undo');
    const undone = reopened.submit(undo);
    expect(reopened.submit(undo)).toEqual({ ...undone, duplicate: true });
    expect(cold.session!.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(cold.session!.state.players.find(p => p.id === actor)!.mana).toBe(mana);
    expect(cold.session!.state.abilityRuntime!.events).toHaveLength(events);
    for (const id of viewers) {
      expect(cold.getProjection(id).match!.logs.some(l => cancelledIds.includes(l.id))).toBe(false);
    }

    const restoredResolve = batteryResponse(cold);
    expect(restoredResolve).toBeDefined();
    reopened.submit(request(cold, { kind: 'command', command: restoredResolve! as Command }, 'battery-reactivate'));
    const decision = cold.session!.state.abilityRuntime!.pendingDecision!;
    const gain = request(cold, { kind: 'command', command: { type: 'choose_target', decisionId: decision.id, selectedIds: ['gain_mana'] } }, 'battery-gain');
    const gained = reopened.submit(gain);
    expect(reopened.submit(gain)).toEqual({ ...gained, duplicate: true });
    expect(cold.session!.state.players.find(p => p.id === actor)!.mana).toBe(mana + 1);
    expect(cold.session!.state.abilityRuntime!.pendingDecision).toBeUndefined();

    const coldAgain = createMatchRoom(config);
    const reopenedAgain = DoIncrementalRoomAdapter.open(coldAgain, new DurableRoomStore(storage, key, roomId),
      generation, new DoArchiveReader(storage, key, roomId));
    expect(reopenedAgain.submit(gain)).toEqual({ ...gained, duplicate: true });
    expect(coldAgain.session!.state.players.find(p => p.id === actor)!.mana).toBe(mana + 1);
    expect(coldAgain.session!.state.abilityRuntime!.pendingDecision).toBeUndefined();
    for (const id of viewers) expect(coldAgain.getProjection(id).match!.logs.some(l => cancelledIds.includes(l.id))).toBe(false);
  }, 30_000);
});

describe('private opening deck membership at native SQLite DO cold boundaries',()=>{
  it('persists a real pending opening and freezes the selected physical roster once after cold recovery',()=>{
    const roomId='opening-membership-native-cold-probe', host='membership-host', other='membership-other';
    const generation='membership-generation-one';
    const config={
      roomId,hostClientId:host,seed:73,preserveRosterOrder:true,manualAiSteps:true,emptySeats:true,
      autoSkipAiHostDirectives:true,soloDefaultAiConfig:{difficulty:'standard' as const},
      persistenceSecret:createOpponentCloseToOnePersistenceSecret(),
      startingMasterIds:['master.kiritsugu','master.kuzuki','master.waver','master.irisviel','master.olga-marie','master.maiya','master.gatou'],
      startingServantIds:['servant.artoriac','servant.drake','servant.artoria-alt','servant.achilles','servant.tomoe','servant.kintoki','servant.ereshkigal'],
    };
    const room=createMatchRoom({ ...config, startingMasterIds: config.startingMasterIds, startingServantIds: config.startingServantIds });
    room.selectSeat(host,1);
    const opponent=room.joinRoom({clientId:other,displayName:'Other',role:'player'});
    room.selectSeat(other,2);
    room.manageBotSeat(host,'fill_all');
    const watcher=room.joinRoom({clientId:'membership-watcher',displayName:'Watcher',role:'spectator'});
    room.startMatch(host);
    const db=new DatabaseSync(':memory:');dbs.push(db);
    const storage=sqliteStorage(db),key=new Uint8Array(32).fill(17);
    const store=new DurableRoomStore(storage,key,roomId);
    DoIncrementalRoomAdapter.initialize(room,store,generation);
    const viewers=[host,other,watcher.id] as const;
    const tokens=[room.getIssuedCredential(host),opponent.reconnectToken,watcher.reconnectToken];
    const wire=(view:RoomView)=>JSON.parse(JSON.stringify(view));
    const before= viewers.map(id=>wire(room.getProjection(id)));
    expect(room.session!.state.abilityRuntime!.openingDeckMembership).toMatchObject({status:'pending'});
    expect(room.session!.state.abilityRuntime!.pendingDecision?.context.abilityId).toBe('magus-killer.setup');
    for(const view of before) expect(JSON.stringify(view)).not.toContain('openingDeckMembership');

    // Independent room/service instance with the same authenticated SQLite archive.
    const cold=createMatchRoom({ ...config, startingMasterIds: config.startingMasterIds, startingServantIds: config.startingServantIds });
    const reopened=DoIncrementalRoomAdapter.open(cold,new DurableRoomStore(storage,key,roomId),generation,
      new DoArchiveReader(storage,key,roomId));
    expect(cold.session!.state.abilityRuntime!.openingDeckMembership).toEqual({status:'pending',version:1});
    expect(viewers.map((id,i)=>wire(reopened.project(generation,id,tokens[i]!)))).toEqual(before);
    const offer=cold.getProjection(host).match!.view.legalActions.find(a=>a.type==='choose_target');
    expect(offer?.type).toBe('choose_target');
    if(offer?.type!=='choose_target') throw Error('expected real opening choice');
    const chosen=offer.candidates[0]!;
    const request={generation,clientId:host,reconnectToken:tokens[0]!,requestId:'membership-real-opening',
      expectedRevision:cold.session!.state.abilityRuntime!.revision,
      action:{kind:'command' as const,command:{type:'choose_target' as const,decisionId:offer.decisionId,selectedIds:[chosen]}}};
    const completed=reopened.submit(request);
    const frozen=cold.session!.state.abilityRuntime!.openingDeckMembership;
    expect(frozen?.status).toBe('finalized');
    if(frozen?.status!=='finalized')throw Error('membership not frozen before real opening draw');
    expect(frozen.membersByPlayer.p1).toContain(chosen);
    expect(frozen.membersByPlayer.p2).toHaveLength(14);
    expect(frozen.membersByPlayer.p2).toEqual(expect.arrayContaining(cold.session!.state.cards
      .filter(c=>c.ownerPlayerId==='p2'&&c.definitionId==='master.kuzuki.deck.snake').map(c=>c.instanceId)));
    const after=viewers.map(id=>wire(cold.getProjection(id)));
    for(const view of after) {
      const serialized=JSON.stringify(view);
      expect(serialized).not.toContain('openingDeckMembership');
      expect(serialized).not.toContain('membersByPlayer');
      expect(serialized).not.toContain(frozen.witness.digest);
    }

    const coldAgain=createMatchRoom({ ...config, startingMasterIds: config.startingMasterIds, startingServantIds: config.startingServantIds });
    const final=DoIncrementalRoomAdapter.open(coldAgain,new DurableRoomStore(storage,key,roomId),generation,
      new DoArchiveReader(storage,key,roomId));
    expect(coldAgain.session!.state.abilityRuntime!.openingDeckMembership).toEqual(frozen);
    expect(viewers.map((id,i)=>wire(final.project(generation,id,tokens[i]!)))).toEqual(after);
    expect(final.submit(request)).toEqual({...completed,duplicate:true});
    expect(coldAgain.session!.state.abilityRuntime!.openingDeckMembership).toEqual(frozen);
  },30_000);
});
