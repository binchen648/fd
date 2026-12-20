// Synthetic loopback-only E2E. No raw frames, credentials or snapshots are written.
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { setTimeout as wait } from 'node:timers/promises';

const [origin] = process.argv.slice(2);
assert(origin && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin), 'expected local Workerd origin');
const timing = process.argv.includes('--timing');
const idleMs = Number(process.env.FD_BROWSER_IDLE_MS ?? 15000);
const waitMs = 60000;
const roomName = 'DO smoke ' + Date.now().toString(36);
const browser = await chromium.launch();
const ownerContext = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const spectatorContext = await browser.newContext({ viewport: { width: 1600, height: 900 } });
let step = 'bootstrap';
const report = { steps: [], timing: [] };
const completed = (name, details = {}) => report.steps.push({ name, ...details });
const waitFor = async (fn, label, ms = waitMs) => {
  const deadline = performance.now() + ms;
  while (performance.now() < deadline) {
    const result = await fn();
    if (result) return result;
    await wait(80);
  }
  throw new Error(label);
};
const next = async (page, predicate) => page.evaluate(predicate);
try {
  const health = await fetch(origin + '/api/health');
  assert.equal(health.status, 200, 'expected local API /api/health');
  const owner = await ownerContext.newPage();
  const observer = await spectatorContext.newPage();
  await owner.addInitScript(() => {
    const Original = globalThis.WebSocket;
    const sockets = [];
    class Instrumented extends Original {
      constructor(...args) {
        super(...args);
        if (!new URL(this.url).pathname.startsWith('/rooms/')) return;
        const record = { ws: this, last: null, acks: new Map(), errors: [], roomClosed: false };
        sockets.push(record);
        this.addEventListener('message', ({ data }) => {
          const frame = JSON.parse(data);
          if (frame.type === 'server:projection') {
            record.last = frame;
            if (frame.requestId?.startsWith('qa-')) record.acks.set(frame.requestId, performance.now());
          }
          if (frame.type === 'server:error') record.errors.push(frame.code);
          if (frame.type === 'server:room_event' && frame.event === 'ROOM_CLOSED') record.roomClosed = true;
        });
      }
    }
    globalThis.WebSocket = Instrumented;
    globalThis.fdBrowserProof = { sockets };
  });
  step = 'same-origin lobby';
  await owner.goto(origin + '/');
  await owner.getByRole('button', { name: /开始游戏/ }).click();
  await owner.getByLabel('房间名称').fill(roomName);
  const create = owner.waitForResponse(r => r.request().method() === 'POST' && r.url() === origin + '/rooms');
  await owner.getByRole('button', { name: '+ 创建房间', exact: true }).click();
  const response = await create;
  assert.equal(response.ok(), true, 'same-origin create failed');
  const issued = await response.json();
  assert(issued.roomId && issued.clientId && issued.reconnectToken, 'invalid room issue shape');
  const { roomId } = issued;
  const prep = owner.getByLabel('房间准备界面');
  await expect(prep).toBeVisible();
  await prep.getByRole('button', { name: /一键填充/ }).click();
  await expect(prep.getByRole('list', { name: '七人房间席位' }).getByRole('listitem')).toHaveCount(7);
  completed(step);
  step = 'authorized spectator';
  const spectatorId = 'observer-' + Date.now().toString(36);
  const join = await fetch(origin + '/rooms/' + encodeURIComponent(roomId) + '/join', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ clientId: spectatorId, displayName: 'DO smoke observer', role: 'spectator' }),
  });
  assert.equal(join.ok, true, 'spectator join rejected');
  const spectator = await join.json();
  await observer.goto(origin + '/');
  await observer.evaluate(({ roomId, clientId, reconnectToken }) => {
    const url = new URL('/rooms/' + encodeURIComponent(roomId), location.origin);
    url.protocol = 'ws:';
    url.search = new URLSearchParams({ clientId, reconnectToken });
    const ws = new WebSocket(url);
    globalThis.fdSpectatorProof = { ws, frames: [], errors: [], closed: false, roomClosed: false };
    ws.addEventListener('message', ({ data }) => {
      const frame = JSON.parse(data);
      if (frame.type === 'server:projection') {
        const bucket = globalThis.fdSpectatorProof.frames;
        bucket.push(frame);
        if (bucket.length > 120) bucket.shift();
      }
      if (frame.type === 'server:error') globalThis.fdSpectatorProof.errors.push(frame);
      if (frame.type === 'server:room_event' && frame.event === 'ROOM_CLOSED') globalThis.fdSpectatorProof.roomClosed = true;
    });
    ws.addEventListener('close', () => { globalThis.fdSpectatorProof.closed = true; });
  }, spectator);
  await waitFor(() => next(observer, () => fdSpectatorProof.frames.length), 'no spectator WebSocket projection');
  completed(step);
  step = 'browser draft and table';
  await prep.getByRole('button', { name: /开始抽卡选人/ }).click();
  for (const label of ['御主候选卡', '从者候选卡']) {
    const group = owner.getByLabel(label);
    await group.getByRole('radio').first().click();
    await owner.locator('.fd-draft-actions button').click();
  }
  const enter = owner.getByRole('button', { name: /立即进入战局/ });
  const table = owner.locator('[data-prototype-version="f04-live-runtime"]');
  await Promise.any([enter.waitFor({ state: 'visible' }), table.waitFor({ state: 'visible' })]);
  if (!(await table.isVisible()) && await enter.isVisible()) {
    try { await enter.click({ timeout: 3000 }); }
    catch (error) { if (!(await table.isVisible())) throw error; }
  }
  await expect(table).toBeVisible();
  const projection = async () => next(owner, () => fdBrowserProof.sockets.at(-1)?.last?.projection);
  const running = await waitFor(async () => {
    const p = await projection();
    return p?.match && p;
  }, 'missing owner match projection');
  assert.equal(running.seats.filter(seat => seat.controller === 'ai').length, 6, 'expected six AI seats');
  const ownerId = running.viewer.playerId;
  assert(ownerId, 'missing owner player identity');
  const scope = await next(owner, () => {
    const ws = fdBrowserProof.sockets.at(-1)?.ws;
    return ws && new URL(ws.url).host === location.host;
  });
  assert.equal(scope, true, 'browser used an external WebSocket');
  await waitFor(() => next(observer, () => fdSpectatorProof.frames.at(-1)?.projection?.match), 'spectator lacks running projection');
  const secrets = running.match.view.cards.filter(card =>
    card.ownerPlayerId === ownerId && ['deck', 'hand', 'skill'].includes(card.zone) && !card.publiclyVisible &&
    card.definitionId && card.instanceId).map(card => card.instanceId);
  assert(secrets.length > 0, 'raw privacy sample contains no positive owner-only card IDs');
  const privacy = await observer.evaluate(({ ownerId, secrets }) => {
    const frames = fdSpectatorProof.frames.filter(f => f.projection.match);
    return frames.length > 0 && frames.every(({ projection }) => {
      const match = projection.match, raw = JSON.stringify(projection);
      return projection.viewer.playerId !== ownerId && match.view.legalActions.length === 0 &&
        !match.view.pendingDecision && !match.view.responseWindow &&
        !match.interactionWindows?.some(w => w.visibility === 'owner_only') &&
        secrets.every(id => !raw.includes(JSON.stringify(id)));
    });
  }, { ownerId, secrets });
  assert.equal(privacy, true, 'raw spectator payload exposed owner control or private choice');
  completed(step, { bots: 6, rawSpectatorRestricted: true, privateOwnerCardIdsChecked: secrets.length });

  const send = (message) => owner.evaluate(message => {
    const record = fdBrowserProof.sockets.at(-1);
    if (record?.ws.readyState !== WebSocket.OPEN) throw new Error('owner socket unavailable');
    const requestId = 'qa-' + crypto.randomUUID();
    const revision = record.last?.projection?.match?.view.revision;
    const since = performance.now();
    record.ws.send(JSON.stringify({ expectedRevision: revision, ...message, requestId }));
    return { requestId, since, socket: fdBrowserProof.sockets.length, revision };
  }, message);
  const ack = async (stamp) => waitFor(() => owner.evaluate(stamp => {
    const record = fdBrowserProof.sockets[stamp.socket - 1];
    const when = record?.acks.get(stamp.requestId);
    return when ? { ms: when - stamp.since } : false;
  }, stamp), 'missing correlated browser WebSocket projection');
  const advance = async () => {
    const p = await projection();
    const m = p.match, actions = m.view.legalActions;
    let action = actions.find(a => a.type === 'choose_target') ?? actions.find(a => a.type === 'decline_this_window');
    const priorities = ['deploy_player', 'skip_normal_move', 'confirm_staged_attack',
      'complete_empty_regular_play', 'stage_attack_card'];
    action ??= priorities.map(type => actions.find(a => a.type === type && !a.faceDown)).find(Boolean);
    if (action?.type === 'choose_target') {
      action = { type: action.type, decisionId: action.decisionId, selectedIds: action.candidates.slice(0, action.min) };
    }
    const stamp = await send(action ? { type: 'client:dispatch_command', command: action } : { type: 'client:end_turn' });
    const { ms } = await ack(stamp);
    if (!action && m.phase === 'battle' && [1, 5, 10].includes(m.round)) {
      report.timing.push({ round: m.round, action: 'battle:end_turn', socketToProjectionMs: ms });
    }
  };
  // First honest game action on the same browser socket after an actual idle.
  // Socket survival is not itself evidence that the platform evicted the object.
  step = 'idle socket continuity';
  const oldCount = await next(owner, () => fdBrowserProof.sockets.length);
  await wait(idleMs);
  await advance();
  assert.equal(await next(owner, () => fdBrowserProof.sockets.length), oldCount, 'socket replaced during idle');
  completed(step, { idleMs, sameWebSocket: true, hibernationProvedByThisProbe: false });
  step = 'owner reconnect';
  const last = await projection();
  const priorCount = await next(owner, () => {
    const { sockets } = fdBrowserProof;
    sockets.at(-1).ws.close(4000, 'synthetic reconnect');
    return sockets.length;
  });
  await waitFor(async () => {
    const p = await projection();
    const socketCount = await next(owner, () => fdBrowserProof.sockets.length);
    return socketCount > priorCount && p?.match?.matchId === last.match.matchId && p.viewer.clientId === issued.clientId;
  }, 'browser did not reconnect as the original owner');
  completed(step);

  if (timing) {
    step = 'round timing samples';
    for (let i = 0; i < 350; i++) {
      const turn = await waitFor(async () => {
        const m = (await projection())?.match;
        return m && (m.round > 10 || m.priorityPlayerId === ownerId || m.view.pendingDecision);
      }, 'AI did not return priority to owner', 120000);
      if (turn.round > 10) break;
      await advance();
    }
    assert.deepEqual([...new Set(report.timing.map(x => x.round))], [1, 5, 10], 'missing R1/R5/R10 comparable action');
    completed(step, { population: 'one browser latency sample per round, not P95' });
  }

  step = 'spectator cannot dissolve';
  await observer.evaluate(() => fdSpectatorProof.ws.send(JSON.stringify(
    { type: 'client:dissolve_room', requestId: 'spectator-dissolve-negative' })));
  await waitFor(() => observer.evaluate(() => fdSpectatorProof.errors.some(frame =>
    frame.requestId === 'spectator-dissolve-negative' && frame.message === 'Host permission required')),
  'spectator did not receive an authorized rejection');
  assert.equal(await observer.evaluate(() => fdSpectatorProof.ws.readyState === WebSocket.OPEN &&
    !fdSpectatorProof.roomClosed), true, 'rejected spectator command affected the room socket');
  completed(step);
  step = 'owner dissolve and invalidate';
  await owner.getByRole('button', { name: '解散房间', exact: true }).click();
  await owner.getByRole('button', { name: '确认解散', exact: true }).click();
  await expect(owner.getByText('房间已关闭，已返回大厅。', { exact: true })).toBeVisible();
  await waitFor(() => next(observer, () => fdSpectatorProof.roomClosed && fdSpectatorProof.closed), 'spectator did not receive ROOM_CLOSED and disconnect');
  await waitFor(async () => {
    const response = await fetch(origin + '/rooms');
    assert.equal(response.ok, true);
    const directory = await response.json();
    const rooms = Array.isArray(directory) ? directory : directory.rooms;
    return Array.isArray(rooms) && !rooms.some(entry => entry.roomId === roomId);
  }, 'dissolved room remained in directory');
  const refused = await observer.evaluate(async issued => {
    const url = new URL('/rooms/' + encodeURIComponent(issued.roomId), location.origin);
    url.protocol = 'ws:';
    url.search = new URLSearchParams({ clientId: issued.clientId, reconnectToken: issued.reconnectToken });
    return new Promise(resolve => {
      const socket = new WebSocket(url);
      socket.onopen = () => { socket.close(); resolve(false); };
      socket.onerror = () => resolve(true);
      setTimeout(() => { socket.close(); resolve(false); }, 5000);
    });
  }, issued);
  assert.equal(refused, true, 'old owner token opened a dissolved room');
  completed(step);
  console.log(JSON.stringify({ ok: true, ...report }));
} catch (error) {
  // Do not emit the underlying browser error with raw URL/token.
  console.error(JSON.stringify({ ok: false, step, errorClass: error.name, ...report }));
  process.exitCode = 1;
} finally {
  await browser.close();
}
