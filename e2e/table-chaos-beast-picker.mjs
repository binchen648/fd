// Bounded browser regression. Arrange the advance opportunity with the production
// pack, then select, pay and deploy through the actual V3 UI and WebSocket.
// Pass `contest` to exercise the three-charge Contest Seal overlay instead.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createMatchServer } from '../apps/server/src/match-server.ts';
import { advanceAbilityPhase } from '../packages/rules/src/ability/interpreter.ts';
import { grantMana, spendMana } from '../packages/rules/src/core/rule-overrides.ts';

const roomId = 'beast-picker';
const contest = process.argv.includes('contest');
const owner = 'beast-owner', opponent = 'beast-peer', spectator = 'beast-watch';
const runtime = createMatchServer();
const port = await runtime.listen(0);
const vite = await createServer({
  root: 'apps/client', cacheDir: '../../node_modules/.cache/fd-beast-picker',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'beast-picker-entry', enforce: 'pre', transform(_, path) {
    if (!path.endsWith('/src/main.tsx')) return;
    return [
      "import React,{useEffect,useState} from 'react'",
      "import {createRoot} from 'react-dom/client'",
      "import {RemoteMatchRoomClient} from './state/match-room-client'",
      "import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'",
      "import './App'",
      "const client = new RemoteMatchRoomClient(window.connection)",
      "function App(){const [p,set]=useState(null);useEffect(()=>{const off=client.subscribe(m=>{if(m.type==='server:projection'){window.snap=m.projection;set(m.projection)}else if(m.type==='server:error'){window.errors.push(m.message)}});client.connect();return ()=>{off();client.close()}},[]);return p?<V3LiveRuntimeTable remoteClient={client} remoteProjection={p}/>:null}",
      "createRoot(document.getElementById('root')).render(<App/>)",
    ].join('\n');
  }}],
});
let browser;
try {
  const pack = JSON.parse(fs.readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
  runtime.hub.createRoom({
    roomId, hostClientId: owner, seed: 220, preserveRosterOrder: true, manualAiSteps: true,
    startingMasterIds: ['master.chaos','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds: Object.entries(pack.rules.decks).filter(([, deck]) => deck.length === 12).slice(0, 7).map(([id]) => id),
  });
  const room = runtime.hub.getRoom(roomId);
  for (let seat = 1; seat <= 7; seat++) {
    const id = seat === 1 ? owner : seat === 2 ? opponent : 'seat-' + seat;
    if (seat > 1) room.joinRoom({ clientId: id, displayName: id });
    room.selectSeat(id, seat);
  }
  room.joinRoom({ clientId: spectator, displayName: 'Watcher', role: 'spectator' });
  room.selectEventPool(owner, 'event-set.witch_on_the_holy_night');
  room.startMatch(owner);
  const session = room.session, state = session.state;
  const dispatch = (id, command) => {
    const result = session.dispatchPlayerAction(id, command);
    assert.ok(result.ok, JSON.stringify(result.rejection));
  };
  for (let n = 0; n < 30; n++) {
    const { pendingDecision: d, responseWindows: [w] } = state.abilityRuntime;
    if (d) dispatch(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
    else if (w) dispatch(w.controllerId, { type: 'decline_this_window', windowId: w.id });
    else break;
  }
  const p = state.players.find(q => q.masterCardId === 'master.chaos');
  assert.equal(p.seat, 1);
  for (let n = 0; !contest && n < 3; n++) {
    spendMana(state, p.id, p.mana);
    grantMana(state, p.id, 12, { source: 'generic' });
  }
  advanceAbilityPhase(state, contest ? 'action' : 'advance', state.round.roundNumber);
  state.round.prioritySeat = p.seat;
  const own = (n) => state.cards.find(c => c.ownerPlayerId === p.id && c.definitionId === 'master.chaos.skill.s' + n);
  const beast = own(11).instanceId; // 皇帝; requires precisely one other Beast for payment.
  const payment = own(2).instanceId; // 猎手; stays private when discarded.
  if (contest) {
    state.players.find(q => q.id === p.id).mana = 5;
    dispatch(p.id, { type: 'activate_ability', cardInstanceId: own(17).instanceId, abilityId: 'chaos.s17.scramble' });
  } else {
    dispatch(p.id, { type: 'activate_ability', cardInstanceId: own(1).instanceId, abilityId: 'chaos.s1.play-beast' });
    assert.ok(state.abilityRuntime.pendingDecision.candidates.includes(beast), 'authoritative Beast play is possible');
  }

  await vite.listen();
  browser = await chromium.launch();
  const pages = await Promise.all([owner, opponent, spectator].map(async clientId => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.addInitScript(connection => { window.connection = connection; window.errors = []; }, {
      roomId, clientId, reconnectToken: room.getIssuedCredential(clientId),
      httpBaseUrl: 'http://127.0.0.1:' + port, wsBaseUrl: 'ws://127.0.0.1:' + port,
    });
    await page.goto(vite.resolvedUrls.local[0]);
    await page.waitForFunction(() => window.snap?.match?.view);
    return page;
  }));
  const [actor, ...others] = pages;
  const assertPrivate = async (ids) => {
    for (const page of others) {
      const payload = await page.evaluate(() => ({ pending: window.snap.match.view.pendingDecision, ids: window.snap.match.view.cards.map(c => c.instanceId) }));
      assert.equal(payload.pending, undefined);
      for (const id of ids) assert.ok(!payload.ids.includes(id), 'other views do not see private Beast cards');
    }
  };
  await assertPrivate([beast, payment]);
  const choice = (name) => actor.locator('.v3-ability-candidates').getByRole('button', { name: new RegExp(name) });
  const confirm = () => actor.locator('.v3-ability-window__actions').getByRole('button', { name: '确认选择' });
  await actor.getByRole('button', { name: '查看可选项' }).click({ timeout: 5000 });
  if (contest) {
    const tray = remaining => actor.getByRole('group', { name:`争夺令咒（剩余 ${remaining}/3）` });
    await tray(3).waitFor({ timeout:5000 });
    for (const page of others) {
      assert.equal(await page.evaluate(() => window.snap.match.view.contestSeals), undefined);
    }
    const priorHand = await actor.evaluate(() => window.snap.match.view.cards.filter(c => c.zone==='definition_side_hand').length);
    await choice('获得 2 魔力，并抽 1 张兽').click({ timeout:5000 });
    await confirm().click({ timeout:5000 });
    await tray(2).waitFor({ timeout:5000 });
    await actor.waitForFunction(({ id, priorHand }) => window.snap.match.view.players.find(row => row.id===id).mana===7 &&
      window.snap.match.view.cards.filter(c => c.zone==='definition_side_hand').length===priorHand+1, { id:p.id,priorHand });
    assert.deepEqual(await actor.evaluate(() => window.errors), []);
    console.log('PASS: one Contest Seal spent in the browser; readable option gained two mana and one Beast, other viewers not given a private reserve.');
  } else {
  const labels = async () => actor.locator('.v3-ability-candidates button').allTextContents();
  const current = await actor.evaluate(() => ({
    pending: window.snap.match.view.pendingDecision?.candidates?.length,
    candidates: window.snap.match.interactionWindows.find(w => w.id === window.snap.match.view.pendingDecision?.id)?.candidates?.map(x => [x.label,x.kind]),
    panel: [...document.querySelectorAll('.v3-ability-window')].map(e => e.textContent?.slice(0, 350)),
  }));
  assert.equal(await choice('皇帝').count(), 1, JSON.stringify({labels:await labels(),current}));
  await choice('皇帝').click({ timeout: 5000 });
  await confirm().click({ timeout: 5000 });
  await choice('猎手').click({ timeout: 5000 });
  await confirm().click({ timeout: 5000 });
  await actor.waitForFunction(id => window.snap.match.view.cards.some(c => c.instanceId === id && c.zone === 'attack_area'), beast);
  await actor.waitForFunction(id => window.snap.match.view.cards.some(c => c.instanceId === id && c.zone === 'definition_side_discard'), payment);
  await assertPrivate([payment]);
  assert.deepEqual(await actor.evaluate(() => window.errors), []);
  console.log('PASS: authenticated V3 owner selected Beast and payment; attack/side discard confirmed; peer and spectator did not see private candidates.');
  }
} finally {
  await browser?.close();
  await vite.close();
  await runtime.close();
}
