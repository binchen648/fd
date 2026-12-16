// Run with node --import tsx e2e/table-p1-closeout.mjs [draft|table|all].
// Bounded real Chromium / WebSocket checks; no full game and no production state writes.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createMatchServer } from '../apps/server/src/match-server.ts';

const mount = "\nimport {useEffect,useState} from 'react';\nimport {RemoteMatchRoomClient} from './state/match-room-client';\nimport {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable';\nif (window.closeoutConnection) {\n  const client=new RemoteMatchRoomClient(window.closeoutConnection);\n  window.closeoutClient=client;\n  function ActualTable(){\n    const [projection,update]=useState(null);\n    useEffect(()=>{\n      const off=client.subscribe(message=>{\n        if(message.type==='server:projection'){window.closeoutSnap=message.projection;update(message.projection);}\n        if(message.type==='server:error')window.closeoutLastError=message;\n      });\n      client.connect();\n      return ()=>{off();client.close();};\n    },[]);\n    return projection && <V3LiveRuntimeTable remoteClient={client} remoteProjection={projection}/>;\n  }\n  ReactDOM.createRoot(document.getElementById('root')).render(<ActualTable/>);\n}\n";

const scenario = process.argv[2] ?? 'all';
assert(['draft', 'table', 'all'].includes(scenario));
const out = resolve(process.env.FD_CLOSEOUT_OUT ?? 'artifacts/table-p1-closeout');
mkdirSync(out, { recursive: true });
const server = createMatchServer();
const port = await server.listen(0);
let vite, browser;
const evidence = {};
const errors = [];
const chosenPool = 'event-set.moon_holy_grail';
try {
  vite = await createServer({
    root: 'apps/client', cacheDir: resolve(out, 'vite'), logLevel: 'error',
    server: { host: '127.0.0.1', port: Number(process.env.FD_CLOSEOUT_VITE_PORT ?? 0), strictPort: true },
    plugins: [{
      name: 'fd-closeout-real-room-mount', enforce: 'pre',
      transform(code, id) {
        if (!id.replaceAll('\\', '/').endsWith('/src/main.tsx')) return;
        const originalMount = 'ReactDOM.createRoot(';
        assert(code.includes(originalMount));
        return code.replace(originalMount, 'if (!window.closeoutConnection) ' + originalMount) + mount;
      },
    }],
  });
  await vite.listen();
  browser = await chromium.launch();
  const url = vite.resolvedUrls.local[0];

  if (scenario !== 'table') await runDraft(url);
  if (scenario !== 'draft') {
    await runTable(url, false);
    await runTable(url, true);
  }
  assert.deepEqual(errors, []);
  writeFileSync(resolve(out, 'evidence.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence));
} finally {
  await browser?.close();
  await vite?.close();
  await server.close();
}

async function newPage(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.message));
  return page;
}

function recordSocket(page) {
  const trace = { inbound: [], outbound: [] };
  page.on('websocket', ws => {
    const push = (key, frame) => {
      try { trace[key].push(JSON.parse(String(frame.payload))); } catch { /* unrelated non-JSON Vite frame */ }
    };
    ws.on('framereceived', f => push('inbound', f));
    ws.on('framesent', f => push('outbound', f));
  });
  return trace;
}

async function runDraft(url) {
  const host = await newPage({ reducedMotion: 'reduce' });
  const guest = await newPage({ reducedMotion: 'reduce' });
  try {
    const name = '倒计时验收';
    const durationMs = 15_000;
    const intercepts = [];
    await host.routeWebSocket('**/rooms/**', socket => {
      const actual = socket.connectToServer();
      socket.onMessage(raw => {
        const message = JSON.parse(String(raw));
        if (message.type === 'client:start_draft') {
          // Shorten only the test's requested allocation through the public protocol.
          intercepts.push(message.durationMs);
          actual.send(JSON.stringify({ ...message, durationMs }));
        } else actual.send(raw);
      });
    });
    const entered = page => page.getByRole('button', { name: /立即进入战局/ });
    for (const [page, nick] of [[host, '测试房主'], [guest, '测试御主']]) {
      await page.addInitScript(() => localStorage.setItem('fd.peripheral.settings.v1', JSON.stringify({ reduceMotion: true })));
      await page.goto(url + '?prototype=peripheral-ui&server=http://127.0.0.1:' + port);
      await page.getByRole('button', { name: /开始游戏/ }).click({ timeout: 45000 });
      await page.getByText('多人联机 · 已连接').waitFor();
      await page.getByLabel('玩家昵称').fill(nick);
    }
    const trace = recordSocket(guest);
    await host.getByLabel('房间名称').fill(name);
    await host.getByRole('button', { name: /创建房间/ }).click();
    await host.getByRole('button', { name: /月之圣杯/ }).click();
    await host.getByText('已选 · 月之圣杯').waitFor();
    await guest.getByRole('button', { name: /刷新房间/ }).click();
    await guest.getByRole('row', { name: new RegExp(name) }).getByRole('button', { name: '加入房间' }).click();
    await guest.getByRole('button', { name: '入座' }).first().click();
    await guest.getByRole('button', { name: /准备就绪/ }).click();
    await host.getByRole('button', { name: /一键填充 5 个 AI/ }).click();
    await host.getByRole('button', { name: /开始抽卡选人/ }).click();
    const started = Date.now();
    await guest.getByRole('radiogroup', { name: '御主候选卡' }).waitFor();
    const beforeMessage = trace.inbound.findLast(m => m.type === 'server:projection' && m.projection.status === 'draft');
    const before = beforeMessage.projection;
    assert(before.draft.myDraft.masterChoices.length > 0);
    assert(before.draft.deadlineAt - started > 12500 && before.draft.deadlineAt - started < 15500);
    const id = before.roomId;
    assert.equal(before.eventPool.selectedId, chosenPool);
    assert.equal(before.eventPool.editable, false);
    assert.deepEqual(intercepts, [90_000], 'production browser asks for original duration');
    assert(await guest.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
    const active = guest.getByRole('radio').first();
    assert.equal(await active.evaluate(el => getComputedStyle(el).animationName), 'none');
    // The guest deliberately never submits. Host locks only their master.
    await host.getByRole('button', { name: /锁定御主/ }).click();
    await host.getByRole('radiogroup', { name: '从者候选卡' }).waitFor();
    const room = server.hub.getRoom(id);
    const hostDraft = room.getProjection(room.hostClientId).draft.myDraft;
    assert.equal(room.status, 'draft');
    await entered(guest).waitFor({ timeout: 21000 });
    await entered(host).waitFor({ timeout: 6000 });
    const waitedMs = Date.now() - started;
    assert(waitedMs > 13_500 && waitedMs < 21_000, 'waited for real server-clock expiration');
    assert.equal(room.session.pairings[1].master.id, before.draft.myDraft.masterChoices[0]);
    assert.equal(room.session.pairings[1].servant.id, before.draft.myDraft.servantChoices[0]);
    assert.equal(room.session.pairings[0].master.id, hostDraft.lockedMasterId);
    assert.equal(room.session.pairings[0].servant.id, hostDraft.servantChoices[0]);
    assert.equal(trace.outbound.filter(m => /^client:draft_pick_/.test(m.type)).length, 0);
    assert.equal(await guest.getByText('未知从者', { exact: true }).count(), 6);
    await guest.screenshot({ path: resolve(out, 'draft-timeout-loading.png') });
    await entered(guest).click();
    await guest.locator('.v3-table-root').waitFor();
    evidence.draft = { requestedUiMs: intercepts[0], testNegotiatedMs: durationMs, waitedMs,
      lockedTheFirstUnchosenCandidates: true, ownLockedChoicePreserved: true,
      reducedMotionCss: true, hiddenOpponentLineup: 6, enteredTable: true };
  } finally {
    await host.close();
    await guest.close();
  }
}

async function runTable(url, privateDecision) {
  const id = privateDecision ? 'closeout-private' : 'closeout-menu', host = 'owner', peer = 'peer', observer = 'observer';
  const players = [host, peer, observer];
  const startingMasterIds = ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'];
  const startingServantIds = [privateDecision ? 'servant.drake' : 'servant.leonidas', 'servant.artoriac', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'];
  server.hub.createRoom({ roomId: id, hostClientId: host, seed: 20260914, startingMasterIds, startingServantIds });
  const room = server.hub.getRoom(id);
  room.joinRoom({ clientId: peer, displayName: '同席对手', role: 'player' });
  room.joinRoom({ clientId: observer, displayName: '观战者', role: 'spectator' });
  room.selectSeat(host, 1);
  room.selectSeat(peer, 2);
  room.selectEventPool(host, chosenPool);
  room.startMatch(host);
  const session = room.session;
  const state = session.state;
  // Scene setup only, before anyone connects. Every subsequent decision traverses real WS.
  const actor = state.players.find(p => p.servantCardId === startingServantIds[0]);
  assert(actor && actor.id === 'p1');
  state.round.activePhase = 'action';
  state.round.prioritySeat = actor.seat;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  state.abilityRuntime.hostRequests = [];
  state.abilityRuntime.responseWindows = [];
  delete state.abilityRuntime.pendingDecision;
  state.modeState = { ...state.modeState, cardPlayForbids: [], closedLocations: [],
    actionTurns: { version: 1, round: state.round.roundNumber, byPlayer: { [actor.id]: { movement: 'skipped', regularPlay: 'pending' } } } };
  actor.mana = 12;
  actor.locationId = 'miyama_town';
  state.players[1].locationId = 'miyama_town';
  for (const card of state.cards) {
    if (card.ownerPlayerId !== actor.id) continue;
    if (card.zone === 'hand') card.zone = 'deck';
  }
  const sourceDef = privateDecision ? 'servant.drake.skill.sc-drake-1' : 'servant.leonidas.skill.sc-leonidas-2';
  const source = state.cards.find(c => c.ownerPlayerId === actor.id && c.definitionId === sourceDef);
  assert(source && source.zone === 'skill');
  const candidateIds = ['closeout-private-preparation', 'closeout-private-surveil', 'closeout-private-luck'];
  for (const [i, def] of ['basic.preparation', 'basic.surveil', 'basic.luck'].entries()) {
    state.cards.push({ instanceId: candidateIds[i], definitionId: def, ownerPlayerId: actor.id,
      controllerPlayerId: actor.id, zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: actor.id } });
  }
  if (privateDecision) {
    source.zone = 'attack_area';
    source.visibility = { scope: 'public' };
    state.abilityRuntime.cardState[source.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
  }
  const rooms = [];
  try {
    const views = await Promise.all(players.map(async clientId => {
      const page = await newPage();
      rooms.push(page);
      const trace = recordSocket(page);
      await page.addInitScript(connection => { window.closeoutConnection = connection; }, {
        wsBaseUrl: 'ws://127.0.0.1:' + port, roomId: id, clientId, reconnectToken: room.getIssuedCredential(clientId),
      });
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.locator('.v3-table-root').waitFor({ timeout: 30000 });
      return { page, trace };
    }));
    const [{ page: owner, trace }, { page: other }, { page: watcher }] = views;
    const open = () => owner.locator('[data-f05d-skill-card="' + source.instanceId + '"] [data-f05d-menu-trigger]');
    const getMenu = () => owner.locator('[data-f05d-action-menu]');
    const openMenu = async () => { await open().click(); await getMenu().waitFor(); };

    const sent = () => trace.outbound.filter(m => m.type === 'client:dispatch_command');
    const revision = () => owner.evaluate(() => window.closeoutSnap.match.view.revision);
    const waitRev = async before => Promise.all(views.map(async ({ page }) =>
      page.waitForFunction(n => window.closeoutSnap.match.view.revision > n, before)));
    const setupCommand = async command => {
      const before = await revision();
      await owner.evaluate(command => window.closeoutClient.send({
        type: 'client:dispatch_command', expectedRevision: window.closeoutSnap.match.view.revision, command,
      }), command);
      try { await waitRev(before); }
      catch (error) {
        console.error('setup command failed', command, await owner.evaluate(() => ({
          error: window.closeoutLastError?.message, currentRevision: window.closeoutSnap.match.view.revision,
        })));
        throw error;
      }
    };
    if (!privateDecision) {
      const dark = () => getMenu().locator('[data-f05d-action-category=stage_face_down]');
      const bright = () => getMenu().locator('[data-f05d-action-category=stage_face_up]');
      await open().focus();
      await owner.keyboard.press('Enter');
      await getMenu().waitFor();
      await owner.waitForFunction(() => document.activeElement?.matches('[data-f05d-action-menu] [role=menuitem]'));
      const menuItems = getMenu().getByRole('menuitem');
      const isFocused = element => element.evaluate(el => el === document.activeElement);
      assert(await isFocused(menuItems.first()), 'Enter moves focus to the first option');
      await owner.keyboard.press('ArrowDown');
      assert(await isFocused(menuItems.nth(1)));
      await owner.keyboard.press('End');
      assert(await isFocused(menuItems.last()));
      await owner.keyboard.press('Home');
      assert(await isFocused(menuItems.first()));
      await owner.keyboard.press('Escape');
      await getMenu().waitFor({ state: 'detached' });
      assert(await isFocused(open()), 'Escape returns focus to this skill trigger');
      await owner.keyboard.press('Enter');
      await getMenu().waitFor();
      await owner.keyboard.press('End');
      await owner.keyboard.press('Enter');
      const inspector = owner.getByRole('dialog', { name: /检视卡牌：战士的雄叫/ });
      await inspector.waitFor();
      await owner.keyboard.press('Escape');
      await inspector.waitFor({ state: 'detached' });
      assert(await isFocused(open()), 'Closing inspection returns focus to its originating skill');
      assert.equal(sent().length, 0, 'opening or inspecting a menu should never submit');
      await openMenu();
      assert.equal(await dark().count(), 1);
      assert.equal(await bright().count(), 1);
      assert.equal(await getMenu().getByRole('menuitem', { name: /检视完整卡面/ }).count(), 1);
      const shown = await getMenu().getByRole('menuitem').allTextContents();
      await owner.screenshot({ path: resolve(out, 'skill-real-multi-action.png') });
      let before = await revision();
      await dark().click();
      await waitRev(before);
      const staged = sent();
      assert.equal(staged.length, 1);
      assert.deepEqual(staged[0].command, { type: 'stage_attack_card', cardInstanceId: source.instanceId, faceDown: true });
      await setupCommand({ type: 'cancel_staged_attack' });
      await openMenu();
      const stale = await dark().elementHandle();
      const point = await stale.boundingBox();
      // Advance the authoritative revision without closing the opened menu locally.
      await setupCommand({ type: 'stage_attack_card', cardInstanceId: source.instanceId });
      await dark().waitFor({ state: 'detached' });
      assert(!await stale.evaluate(el => el.isConnected));
      const sentBeforeProbe = sent().length;
      // Repeating the pointer at the same old location does not send the old legal option.
      await owner.mouse.click(point.x + point.width / 2, point.y + point.height / 2);
      await owner.waitForTimeout(200);
      assert.equal(sent().length, sentBeforeProbe);
      assert(!await owner.evaluate(id => window.closeoutSnap.match.view.legalActions.some(
        a => a.type === 'stage_attack_card' && a.cardInstanceId === id), source.instanceId));
      evidence.menu = { labels: shown, actualCommand: staged[0].command.type, choseDark: true,
        oneSend: true, absentAfterRevision: true, stalePointerNoSend: true, keyboardNavigationAndInspectionFocus: true };
    } else {
      const abilityId = 'sc-drake-1.mount-summon';
      const projected = await owner.evaluate(abilityId => window.closeoutSnap.match.view.legalActions.find(
        a => a.type === 'activate_ability' && a.abilityId === abilityId), abilityId);
      assert(projected);
      await setupCommand(projected);
      const mine = await owner.evaluate(() => window.closeoutSnap.match);
      const decision = mine.view.pendingDecision;
      assert(decision?.candidates.includes(candidateIds[0]) && decision.candidates.includes(candidateIds[1]));
      assert(!decision.candidates.includes(candidateIds[2]));
      assert((await owner.locator('.v3-ability-candidates button').count()) > 0);
      for (const page of [other, watcher]) {
        const view = await page.evaluate(() => window.closeoutSnap);
        assert(view.match.view.pendingDecision === undefined);
        assert(!view.match.interactionWindows.some(window => window.abilityId === abilityId));
        for (const id of candidateIds) {
          assert(!JSON.stringify(view).includes(id), 'private instance id in peer WS');
          assert(!await page.locator('body').evaluate((el, id) => el.outerHTML.includes(id), id), 'private instance id in peer DOM');
        }
        assert.equal(await page.locator('.v3-ability-candidates button').count(), 0);
        assert.equal(await page.locator('[data-f05d-action-menu]').count(), 0);
      }
      assert.equal(await watcher.getByText(/观战中/).count() > 0, true);
      const nonController = views.find(({ page }) => page === other).trace;
      const spectator = views.find(({ page }) => page === watcher).trace;
      assert(!nonController.outbound.some(m => m.type === 'client:dispatch_command'));
      assert(!spectator.outbound.some(m => m.type === 'client:dispatch_command'));
      await watcher.screenshot({ path: resolve(out, 'real-spectator-private-choice-hidden.png') });
      evidence.privacy = { boundedScene: 'private Drake mount-summon', privateCandidates: decision.candidates.length,
        controllerSawChoices: true, opponentAndSpectatorWithoutCandidateUiOrPayload: true };
    }
  } finally {
    await Promise.all(rooms.map(page => page.close()));
  }
}
