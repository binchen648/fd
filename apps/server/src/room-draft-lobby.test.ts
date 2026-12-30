import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { getMasterSaintQuartz } from '@fd/rules/core/saint-quartz';
import type { RoomDirectoryHttpResponse, RoomHttpResponse, ServerRoomMessage } from '@fd/rules/match-room-protocol';
import { createMatchServer } from './match-server';

function connectSocket(url: string): Promise<{
  socket: WebSocket;
  next: (predicate: (msg: ServerRoomMessage) => boolean, timeoutMs?: number) => Promise<ServerRoomMessage>;
}> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const queue: ServerRoomMessage[] = [];
    const waiters: Array<{
      predicate: (msg: ServerRoomMessage) => boolean;
      resolve: (msg: ServerRoomMessage) => void;
    }> = [];

    socket.on('message', (raw) => {
      const msg = JSON.parse(String(raw)) as ServerRoomMessage;
      const idx = waiters.findIndex((w) => w.predicate(msg));
      if (idx >= 0) {
        const waiter = waiters.splice(idx, 1)[0]!;
        waiter.resolve(msg);
      } else {
        queue.push(msg);
      }
    });

    socket.once('open', () => {
      resolve({
        socket,
        next(predicate, timeoutMs = 5000) {
          const idx = queue.findIndex(predicate);
          if (idx >= 0) return Promise.resolve(queue.splice(idx, 1)[0]!);
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error('Timed out waiting for socket message')), timeoutMs);
            waiters.push({
              predicate,
              resolve: (m) => {
                clearTimeout(timer);
                res(m);
              },
            });
          });
        },
      });
    });

    socket.once('error', reject);
  });
}

/** Search the entire wire representation (values, nested keys, instance IDs and
 * log text), but stop at the servant package segment's identity boundary. A
 * dot opens a descendant definition; numeric hyphen suffixes denote instances.
 * Other alphanumeric/underscore/hyphen suffixes are different package IDs.
 */
function containsServantPackageIdentity(projection: unknown, packageId: string): boolean {
  const escaped = packageId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const identity = new RegExp(escaped + '(?=$|[^A-Za-z0-9_-]|-\\d+(?=$|[^A-Za-z0-9_-]))');
  return identity.test(JSON.stringify(projection));
}

describe('Real Multiplayer Lobby, Empty Seats, Disjoint Draft & Exact Roster Binding', () => {
  const closers: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (closers.length) {
      await closers.pop()!();
    }
  });

  it('distinguishes servant package prefixes without overlooking exact identities in the full wire data', () => {
    const legitimate = {
      cards: [{ definitionId: 'servant.hassanhf.skill.sc-hassanhf-1', instanceId: 'p2-servant.hassanser.skill.sc-hassanser-1' }],
      key: { 'p2-servant.hassanhf.skill.sc-hassanhf-2': 'known' },
      logs: ['owner:servant.hassanhf'],
    };
    expect(containsServantPackageIdentity(legitimate, 'servant.hassan')).toBe(false);
    expect(containsServantPackageIdentity({ own: 'servant.okita-alt.skill.sc-okita-alt-1' }, 'servant.okita')).toBe(false);
    expect(containsServantPackageIdentity({ own: 'servant.gilles.skill.sc-gilles-1' }, 'servant.gil')).toBe(false);
    for (const leaked of [
      { hidden: 'servant.hassan' },
      { nested: { definitionId: 'servant.hassan.skill.sc-hassan-1' } },
      { instanceId: 'p1-servant.hassan.skill.sc-hassan-2' },
      { instanceId: 'p1-servant.hassan-1' },
      { nested: { 'p1-servant.hassan.skill.sc-hassan-3': 'hidden' } },
      { logs: [{ message: 'revealed: servant.hassan; details omitted' }] },
    ]) {
      expect(containsServantPackageIdentity(leaked, 'servant.hassan')).toBe(true);
    }
  });

  it('runs GET /rooms, 1/7 empty seats, P2 join/seat/ready, AI bot fill, disjoint private 2-step draft, and exact seat binding', async () => {
    const srv = createMatchServer();
    const port = await srv.listen(0);
    closers.push(() => srv.close());
    const base = `http://127.0.0.1:${port}`;
    const wsBase = `ws://127.0.0.1:${port}`;

    // 1. Create real room with emptySeats: true -> 1/7 occupied (host on P1, P2..P7 empty)
    const createRes = await fetch(`${base}/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomId: 'FD-REAL-01',
        roomName: '冬木真实联机房',
        emptySeats: true,
        hostClientId: 'host-1',
        hostName: '远坂凛',
      }),
    });
    expect(createRes.status).toBe(201);
    const hostAuth = (await createRes.json()) as RoomHttpResponse;
    expect(hostAuth.projection.seats.filter((s) => s.controller === 'human')).toHaveLength(1);
    expect(hostAuth.projection.seats.filter((s) => s.controller === 'empty')).toHaveLength(6);

    // 2. GET /rooms lists the real room accurately
    const dirRes = await fetch(`${base}/rooms`);
    expect(dirRes.status).toBe(200);
    const dirBody = (await dirRes.json()) as RoomDirectoryHttpResponse;
    expect(dirBody.rooms).toHaveLength(1);
    expect(dirBody.rooms[0]).toMatchObject({
      roomId: 'FD-REAL-01',
      roomName: '冬木真实联机房',
      hostName: '远坂凛',
      status: 'lobby',
      humanCount: 1,
      occupiedCount: 1,
      maxSeats: 7,
    });

    // 3. Player 2 joins via HTTP POST /rooms/:id/join
    const joinRes = await fetch(`${base}/rooms/FD-REAL-01/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId: 'p2-client', displayName: '卫宫士郎', role: 'player' }),
    });
    expect(joinRes.status).toBe(200);
    const p2Auth = (await joinRes.json()) as RoomHttpResponse;

    const hostWs = await connectSocket(
      `${wsBase}/rooms/FD-REAL-01?clientId=${hostAuth.clientId}&reconnectToken=${hostAuth.reconnectToken}`,
    );
    const p2Ws = await connectSocket(
      `${wsBase}/rooms/FD-REAL-01?clientId=${p2Auth.clientId}&reconnectToken=${p2Auth.reconnectToken}`,
    );
    closers.push(async () => {
      hostWs.socket.close();
      p2Ws.socket.close();
    });

    await hostWs.next((m) => m.type === 'server:projection');
    await p2Ws.next((m) => m.type === 'server:projection');

    // 4. P2 claims Seat 2 and marks Ready; Host fills remaining 5 empty seats with AI bots
    p2Ws.socket.send(JSON.stringify({ type: 'client:select_seat', seat: 2 }));
    await p2Ws.next((m) => m.type === 'server:projection' && m.projection.seats[1]?.clientId === 'p2-client');

    p2Ws.socket.send(JSON.stringify({ type: 'client:set_ready', ready: true }));
    await p2Ws.next((m) => m.type === 'server:projection' && m.projection.seats[1]?.ready === true);

    hostWs.socket.send(JSON.stringify({ type: 'client:manage_bot', action: 'fill_all' }));
    const filled = await hostWs.next(
      (m) => m.type === 'server:projection' && m.projection.seats.every((s) => s.controller !== 'empty'),
    );
    expect(filled.type).toBe('server:projection');
    if (filled.type !== 'server:projection') throw new Error('Expected lobby projection');
    expect(filled.projection.seats.slice(2).map(seat => seat.aiConfig)).toEqual(
      Array.from({ length: 5 }, () => ({ difficulty: 'standard' })),
    );

    const aiConfig = { difficulty: 'advanced', archetype: 'control' };
    p2Ws.socket.send(JSON.stringify({ type: 'client:set_ai_seat_config', seat: 3, aiConfig }));
    await p2Ws.next(m => m.type === 'server:error');
    hostWs.socket.send(JSON.stringify({ type: 'client:set_ai_seat_config', seat: 3, aiConfig }));
    const edited = await p2Ws.next(m => m.type === 'server:projection' &&
      m.projection.seats[2]?.aiConfig?.difficulty === 'advanced');
    if (edited.type !== 'server:projection') throw new Error('Expected edited lobby projection');
    expect(edited.projection.seats[2]?.aiConfig).toEqual(aiConfig);
    expect(edited.projection.seats[3]?.aiConfig).toEqual({ difficulty: 'standard' });

    const bulk = JSON.stringify({type:'client:set_ai_difficulty',difficulty:'advanced'});
    p2Ws.socket.send(bulk);
    await p2Ws.next(m=>m.type==='server:error');
    hostWs.socket.send(bulk);
    // No intervening projection: a personality change must not resend stale difficulty.
    hostWs.socket.send(JSON.stringify({type:'client:set_ai_personality',seat:3,archetype:'builder'}));
    const updated=await p2Ws.next(m=>m.type==='server:projection' &&
      m.projection.seats[2]?.aiConfig?.archetype==='builder');
    if(updated.type!=='server:projection') throw new Error('Missing mode broadcast');
    expect(updated.projection.seats.filter(s=>s.controller==='ai').map(s=>s.aiConfig?.difficulty)).toEqual(Array(5).fill('advanced'));
    expect(updated.projection.seats[2]?.aiConfig).toEqual({difficulty:'advanced',archetype:'builder'});
    expect(updated.projection.seats[1]?.aiConfig).toBeUndefined();

    // 5. Host starts authoritative disjoint Draft (Master 3-choose-1, Servant 4-choose-1)
    hostWs.socket.send(JSON.stringify({ type: 'client:start_draft', masterChoiceCount: 3, servantChoiceCount: 4 }));
    const hostDraftMsg = await hostWs.next((m) => m.type === 'server:projection' && m.projection.status === 'draft');
    const p2DraftMsg = await p2Ws.next((m) => m.type === 'server:projection' && m.projection.status === 'draft');

    if (hostDraftMsg.type !== 'server:projection' || p2DraftMsg.type !== 'server:projection') {
      throw new Error('Expected draft projections');
    }

    const hostMy = hostDraftMsg.projection.draft!.myDraft!;
    const p2My = p2DraftMsg.projection.draft!.myDraft!;

    // Disjoint candidate pools & 5 AI bots already auto-locked!
    expect(hostMy.masterChoices).toHaveLength(3);
    expect(p2My.masterChoices).toHaveLength(3);
    expect(hostMy.servantChoices).toHaveLength(4);
    expect(p2My.servantChoices).toHaveLength(4);
    expect(hostMy.masterChoices.some((id) => p2My.masterChoices.includes(id))).toBe(false);
    expect(hostMy.servantChoices.some((id) => p2My.servantChoices.includes(id))).toBe(false);
    expect(hostDraftMsg.projection.draft!.lockedCount).toBe(5);

    // Privacy check: P1's serialized projection must NOT contain P2's servant choices
    for (const p2ServantId of p2My.servantChoices) {
      expect(containsServantPackageIdentity(hostDraftMsg.projection, p2ServantId)).toBe(false);
    }

    // 6. P1 locks Master & Servant -> waits in Loading Hall (lockedCount = 6)
    const chosenP1Master = hostMy.masterChoices[1]!;
    const chosenP1Servant = hostMy.servantChoices[2]!;
    hostWs.socket.send(JSON.stringify({ type: 'client:draft_pick_master', masterId: chosenP1Master }));
    await hostWs.next(
      (m) => m.type === 'server:projection' && m.projection.draft?.myDraft?.stage === 'pick_servant',
    );
    hostWs.socket.send(JSON.stringify({ type: 'client:draft_pick_servant', servantId: chosenP1Servant }));
    const p1LockedMsg = await hostWs.next(
      (m) => m.type === 'server:projection' && m.projection.draft?.myDraft?.stage === 'locked',
    );
    expect(p1LockedMsg.type === 'server:projection' && p1LockedMsg.projection.draft?.lockedCount).toBe(6);

    // P2 sees P1's public Master, but NEVER P1's Servant!
    const p2SeesP1Locked = await p2Ws.next(
      (m) => m.type === 'server:projection' && m.projection.draft?.lockedCount === 6,
    );
    expect(JSON.stringify(p2SeesP1Locked)).toContain(JSON.stringify(chosenP1Master));
    expect(containsServantPackageIdentity(p2SeesP1Locked, chosenP1Servant)).toBe(false);

    // 7. P2 locks Master & Servant -> room automatically transitions to 'running' with exact seat binding!
    const chosenP2Master = p2My.masterChoices[2]!;
    const chosenP2Servant = p2My.servantChoices[1]!;
    p2Ws.socket.send(JSON.stringify({ type: 'client:draft_pick_master', masterId: chosenP2Master }));
    await p2Ws.next(
      (m) => m.type === 'server:projection' && m.projection.draft?.myDraft?.stage === 'pick_servant',
    );
    p2Ws.socket.send(JSON.stringify({ type: 'client:draft_pick_servant', servantId: chosenP2Servant }));

    const hostRunning = await hostWs.next((m) => m.type === 'server:projection' && m.projection.status === 'running');
    const p2Running = await p2Ws.next((m) => m.type === 'server:projection' && m.projection.status === 'running');

    if (hostRunning.type !== 'server:projection' || p2Running.type !== 'server:projection') {
      throw new Error('Expected running projections');
    }

    const p1ViewP1 = hostRunning.projection.match!.view.players.find((p) => p.id === 'p1')!;
    const p2ViewP2 = p2Running.projection.match!.view.players.find((p) => p.id === 'p2')!;
    expect(p1ViewP1.masterCardId).toBe(chosenP1Master);
    expect(p2ViewP2.masterCardId).toBe(chosenP2Master);

    // Authoritative MatchSession pairings bind Seat 1 -> P1's exact draft and Seat 2 -> P2's exact draft
    const session = srv.hub.getRoom('FD-REAL-01').session!;
    const pairing1 = session.pairings.find((p) => p.playerId === 'p1')!;
    const pairing2 = session.pairings.find((p) => p.playerId === 'p2')!;
    expect(pairing1.master.id).toBe(chosenP1Master);
    expect(pairing1.servant.id).toBe(chosenP1Servant);
    expect(pairing2.master.id).toBe(chosenP2Master);
    expect(pairing2.servant.id).toBe(chosenP2Servant);

    // Privacy check in live match projection: P1 sees own servant skill cards, NEVER P2's unrevealed servant
    expect(containsServantPackageIdentity(hostRunning.projection, chosenP1Servant)).toBe(true);
    expect(containsServantPackageIdentity(p2Running.projection, chosenP2Servant)).toBe(true);
    expect(containsServantPackageIdentity(hostRunning.projection, chosenP2Servant)).toBe(false);
    expect(containsServantPackageIdentity(p2Running.projection, chosenP1Servant)).toBe(false);
  });

  it('rejects non-finite draft options, invalid bot actions, and tampered draft restore snapshots fail-closed', async () => {
    const srv = createMatchServer();
    const port = await srv.listen(0);
    closers.push(() => srv.close());
    const base = `http://127.0.0.1:${port}`;
    const wsBase = `ws://127.0.0.1:${port}`;

    const createRes = await fetch(`${base}/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roomId: 'FD-SEC-01', emptySeats: true, hostClientId: 'host-s', hostName: '审校房主' }),
    });
    const hostAuth = (await createRes.json()) as RoomHttpResponse;
    const hostWs = await connectSocket(
      `${wsBase}/rooms/FD-SEC-01?clientId=${hostAuth.clientId}&reconnectToken=${hostAuth.reconnectToken}`,
    );
    closers.push(async () => hostWs.socket.close());
    await hostWs.next((m) => m.type === 'server:projection');

    // Invalid bot action must return server:error
    hostWs.socket.send(JSON.stringify({ type: 'client:manage_bot', action: 'invalid_action', seat: 2 }));
    const botErr = await hostWs.next((m) => m.type === 'server:error');
    expect(botErr.type === 'server:error' && botErr.message).toContain('Invalid bot action');

    // Fill bots, then send non-finite masterChoiceCount -> must return server:error
    hostWs.socket.send(JSON.stringify({ type: 'client:manage_bot', action: 'fill_all' }));
    await hostWs.next((m) => m.type === 'server:projection' && m.projection.seats.every((s) => s.controller !== 'empty'));

    hostWs.socket.send(JSON.stringify({ type: 'client:start_draft', masterChoiceCount: 'bad' }));
    const draftErr = await hostWs.next((m) => m.type === 'server:error');
    expect(draftErr.type === 'server:error' && draftErr.message).toContain('Invalid draft options');

    // Tampered draft snapshot over HTTP POST /rooms/:id/restore must fail closed (400)
    const snapshot = srv.hub.getRoom('FD-SEC-01').serializeRoom();
    const tampered = { ...snapshot, status: 'draft' as const, draft: { masterChoiceCount: 3, servantChoiceCount: 3, deadlineAt: Date.now() + 60000, seats: [] } };
    const restoreRes = await fetch(`${base}/rooms/FD-SEC-01/restore`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        clientId: hostAuth.clientId,
        reconnectToken: hostAuth.reconnectToken,
        snapshot: tampered,
      }),
    });
    expect(restoreRes.status).toBe(400);
  });

  it('supports saint_quartz_3x draft mode and client:buy_saint_quartz_option over WebSocket', async () => {
    const srv = createMatchServer();
    const port = await srv.listen(0);
    closers.push(() => srv.close());
    const base = `http://127.0.0.1:${port}`;
    const wsBase = `ws://127.0.0.1:${port}`;

    const createRes = await fetch(`${base}/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roomId: 'FD-SQ-01', emptySeats: true, hostClientId: 'host-sq', hostName: '圣晶石房主' }),
    });
    const hostAuth = (await createRes.json()) as RoomHttpResponse;
    const hostWs = await connectSocket(
      `${wsBase}/rooms/FD-SQ-01?clientId=${hostAuth.clientId}&reconnectToken=${hostAuth.reconnectToken}`,
    );
    closers.push(async () => hostWs.socket.close());
    await hostWs.next((m) => m.type === 'server:projection');

    hostWs.socket.send(JSON.stringify({ type: 'client:manage_bot', action: 'fill_all' }));
    await hostWs.next((m) => m.type === 'server:projection' && m.projection.seats.every((s) => s.controller !== 'empty'));

    hostWs.socket.send(JSON.stringify({ type: 'client:start_draft', mode: 'saint_quartz_3x' }));
    const draftProj = await hostWs.next(
      (m) => m.type === 'server:projection' && m.projection.status === 'draft',
    );
    expect(draftProj.type === 'server:projection' && draftProj.projection.draft?.mode).toBe('saint_quartz_3x');
    const masterChoices = draftProj.type === 'server:projection' ? draftProj.projection.draft?.myDraft?.masterChoices ?? [] : [];
    expect(masterChoices).toHaveLength(3);

    // Pick the candidate with the highest Saint Quartz rating (guaranteed >= 2 since only Shinji is 0)
    const chosenMaster = [...masterChoices].sort((a, b) => getMasterSaintQuartz(b) - getMasterSaintQuartz(a))[0]!;
    const initialQuartz = getMasterSaintQuartz(chosenMaster);
    expect(initialQuartz).toBeGreaterThanOrEqual(2);

    hostWs.socket.send(JSON.stringify({ type: 'client:draft_pick_master', masterId: chosenMaster }));
    const afterMaster = await hostWs.next(
      (m) => m.type === 'server:projection' && m.projection.draft?.myDraft?.stage === 'pick_servant',
    );
    const myDraftAfterMaster = afterMaster.type === 'server:projection' ? afterMaster.projection.draft?.myDraft : undefined;
    expect(myDraftAfterMaster?.servantChoices).toHaveLength(1);
    expect(myDraftAfterMaster?.saintQuartz).toBe(initialQuartz);

    // Buy extra_servant (cost 1) and pseudo_vp (cost 1) over WebSocket
    hostWs.socket.send(JSON.stringify({ type: 'client:buy_saint_quartz_option', option: 'extra_servant' }));
    const afterBuyServant = await hostWs.next(
      (m) => m.type === 'server:projection' && (m.projection.draft?.myDraft?.servantChoices.length ?? 0) === 2,
    );
    expect(afterBuyServant.type === 'server:projection' && afterBuyServant.projection.draft?.myDraft?.saintQuartz).toBe(initialQuartz - 1);

    hostWs.socket.send(JSON.stringify({ type: 'client:buy_saint_quartz_option', option: 'pseudo_vp' }));
    const afterBuyPseudo = await hostWs.next(
      (m) => m.type === 'server:projection' && (m.projection.draft?.myDraft?.purchased?.pseudo_vp ?? 0) === 1,
    );
    const finalChoices = afterBuyPseudo.type === 'server:projection' ? afterBuyPseudo.projection.draft?.myDraft?.servantChoices ?? [] : [];
    expect(finalChoices).toHaveLength(2);

    hostWs.socket.send(JSON.stringify({ type: 'client:draft_pick_servant', servantId: finalChoices[0]! }));
    const runningProj = await hostWs.next(
      (m) => m.type === 'server:projection' && m.projection.status === 'running',
    );
    const selfPlayer = runningProj.type === 'server:projection'
      ? runningProj.projection.match?.view.players.find((p) => p.id === runningProj.projection.viewer.playerId)
      : undefined;
    expect(selfPlayer?.pseudoVp).toBe(1);
  });
});
