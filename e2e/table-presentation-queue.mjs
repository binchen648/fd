// Isolated, loopback-only V3 browser regression. Run: node --import tsx e2e/table-presentation-queue.mjs
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createMatchServer } from '../apps/server/src/match-server.ts';

const roomId = 'presentation-queue-proof';
const host = 'presentation-owner';
const appServer = createMatchServer();
const port = await appServer.listen(0);
let vite, browser;
try {
  const { hub } = appServer;
  hub.createRoom({ roomId, hostClientId: host, seed: 20260904 });
  const room = hub.getRoom(roomId);
  for (let seat = 1; seat <= 7; seat++) {
    const clientId = seat === 1 ? host : 'presentation-' + seat;
    if (seat !== 1) room.joinRoom({ clientId, displayName: '测试席位 ' + seat, role: 'player' });
    room.selectSeat(clientId, seat);
  }
  room.startMatch(host);
  const session = room.session;
  for (let i = 0; i < 35; i++) {
    const { state } = session;
    if (state.round.activePhase === 'action') break;
    const p = state.players.find(p => p.seat === state.round.prioritySeat);
    const decision = state.abilityRuntime.pendingDecision;
    const rw = state.abilityRuntime.responseWindows[0];
    const result = decision ? session.dispatchPlayerCommand(decision.controllerId, {
      type: 'choose_target', decisionId: decision.id, selectedIds: decision.candidates.slice(0, decision.min),
    }) : rw ? session.dispatchPlayerCommand(rw.controllerId, { type: 'decline_this_window', windowId: rw.id })
      : state.round.activePhase === 'advance'
        ? session.dispatchPlayerCommand(p.id, { type: 'deploy_player', locationId: p.seat <= 2 ? 'miyama_town' : 'shinto' })
        : session.passPriority(p.id);
    assert.equal(result.ok, true, JSON.stringify(result.rejection));
  }
  assert.equal(session.state.round.activePhase, 'action');
  assert.equal(session.state.round.prioritySeat, 1);
  const actor = session.state.players[0];
  actor.mana = Math.min(actor.mana, 6);
  const skip = session.getPlayerView('p1').legalActions.find(a => a.type === 'skip_normal_move');
  if (skip) assert.equal(session.dispatchPlayerCommand('p1', skip).ok, true);
  vite = await createServer({ root: 'apps/client', server: { host: '127.0.0.1', hmr: false, port: 32683, strictPort: true },
    plugins: [{ name: 'presentation-proof', enforce: 'pre', transform(_code, id) {
      if (!id.split('?')[0].endsWith('/src/main.tsx')) return;
      return [
        "import React,{useEffect,useState} from 'react'",
        "import {createRoot} from 'react-dom/client'",
        "import {RemoteMatchRoomClient} from './state/match-room-client'",
        "import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'",
        "import './App'",
        "const client = new RemoteMatchRoomClient(window.fixtureConnection)",
        "window.fixtureSend = message => client.send(message)",
        "function Screen(){const [p,set]=useState(null); useEffect(()=>{const off=client.subscribe(m=>{if(m.type==='server:projection'){window.fixtureProjection=m.projection;set(m.projection)}else if(m.type==='server:error'){window.fixtureErrors.push(m.code)}});client.connect();return off},[]);return p?<V3LiveRuntimeTable initialEventPoolId=\"event-set.moon_holy_grail\" remoteClient={client} remoteProjection={p}/>:null}",
        "createRoot(document.getElementById('root')).render(<Screen/>)",
      ].join('\n');
    } }],
  });
  await vite.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'no-preference' });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(data => {
    window.fixtureConnection = data;
    window.fixtureErrors = [];
  }, { wsBaseUrl: 'ws://127.0.0.1:' + port, roomId, clientId: host, reconnectToken: room.getIssuedCredential(host) });
  await page.goto(vite.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' });
  await page.locator('.v3-battlefield-stage').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => window.fixtureProjection?.match?.priorityPlayerId === 'p1');
  await page.evaluate(() => {
    const buttonText = () => document.querySelector('.v3-stage-presentation .fd-beat')?.textContent ?? '';
    const status = () => document.querySelector('[aria-label="行动与结算播报"]')?.getAttribute('title') ?? '';
    window.fixtureFrames = [];
    let last = '';
    function frame() {
      const text = buttonText();
      const vfx = [...document.querySelectorAll('[data-vfx-kind="delta_float"]')]
        .map(node => node.textContent ?? '').join(' ');
      const turn = status();
      const live = window.fixtureProjection?.match?.priorityPlayerId;
      const highlight = document.querySelector('.v3-opp-capsule.is-priority')?.getAttribute('data-vfx-anchor')?.split(':')[1];
      const meter = document.querySelector('.v3-f05d-mana-val .fd-vfx-rolling-num');
      const glyph = meter?.classList.contains('is-rolling-up') ?? false;
      const glyphValue = meter?.textContent;
      const content = document.querySelector('.v3-stage-presentation .fd-beat-content');
      const readableOpacity = content ? Number(getComputedStyle(content).opacity) : null;
      const comet = document.querySelector('[data-vfx-kind="comet"] animateMotion');
      const flightMs = comet ? parseFloat(comet.getAttribute('dur')) : null;
      const float = document.querySelector('[data-vfx-kind="delta_float"]');
      const floatMs = float ? parseFloat(getComputedStyle(float).animationDuration) * 1000 : null;
      const key = JSON.stringify([text, vfx, turn, live, highlight, glyph, glyphValue, flightMs, floatMs]);
      if (key !== last) {
        window.fixtureFrames.push({ at: Math.round(performance.now()), text, vfx, turn, live, highlight, glyph, glyphValue, readableOpacity, flightMs, floatMs });
        last = key;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  const idle = await page.locator('.v3-ground-row').boundingBox();
  await page.evaluate(async () => {
    const waitForRevision = before => new Promise((resolve, reject) => {
      let samples = 0;
      const timer = setInterval(() => {
        if (window.fixtureProjection?.match?.view.revision > before) { clearInterval(timer); resolve(); }
        if (++samples > 100 || window.fixtureErrors.length) { clearInterval(timer); reject(Error('missing command response')); }
      }, 50);
    });
    const send = async command => {
      const expectedRevision = window.fixtureProjection.match.view.revision;
      window.fixtureSend(command ? { type: 'client:dispatch_command', expectedRevision, command }
        : { type: 'client:end_turn', expectedRevision });
      await waitForRevision(expectedRevision);
    };
    for (let i = 0; i < 2; i++) {
      const { legalActions, cards } = window.fixtureProjection.match.view;
      const stage = legalActions.find(a => a.type === 'stage_attack_card' && !a.faceDown &&
        cards.some(c => c.zone === 'hand' && c.instanceId === a.cardInstanceId));
      if (!stage) throw Error('missing legal hand attack');
      await send(stage);
    }
    await send({ type: 'confirm_staged_attack' });
    const gain = window.fixtureProjection.match.view.legalActions.find(a => a.type === 'activate_ability' &&
      a.abilityId === 'command-spell.gain-mana');
    if (!gain) throw Error('missing legal mana seal');
    await send(gain);
    await send();
  });
  const out = 'artifacts/v3-presentation-queue';
  await mkdir(out, { recursive: true });
  const cue = page.locator('.v3-stage-presentation > .fd-beat');
  await cue.waitFor({ timeout: 10000 });
  const proof = await page.evaluate(() => {
    const bar = document.querySelector('.v3-stage-presentation > .fd-beat');
    const battle = document.querySelector('.v3-battlefield-stage');
    const box = bar.getBoundingClientRect(), stage = battle.getBoundingClientRect();
    const skip = bar.querySelector('button');
    const b = skip?.getBoundingClientRect();
    const hit = b && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return { height: box.height, cssFont: Number.parseFloat(getComputedStyle(bar).fontSize),
      centerError: Math.abs(box.x + box.width / 2 - stage.x - stage.width / 2),
      topDelta: box.y - stage.y, skipClickable: !!hit && (hit === skip || skip.contains(hit)) };
  });
  assert(proof.centerError <= 2 && proof.height >= 45 && proof.cssFont >= 15 && proof.topDelta >= 0);
  assert.equal(proof.skipClickable, true);
  await page.screenshot({ path: out + '/active-1920x1080.png' });
  const busy = await page.locator('.v3-ground-row').boundingBox();
  for (const field of ['x', 'y', 'width', 'height']) assert(Math.abs(idle[field] - busy[field]) <= 1, field + ' moved');
  await page.waitForFunction(() => {
    const f = window.fixtureFrames;
    return f.some(x => /打出/.test(x.text)) && f.some(x => /魔力.*[+＋]\s*4|回魔/.test(x.text) && /[+＋]\s*4/.test(x.vfx)) &&
      f.some(x => x.live === 'p2' && /P2/.test(x.turn));
  }, null, { timeout: 16000 }).catch(async error => {
    console.error(JSON.stringify(await page.evaluate(() => window.fixtureFrames)));
    throw error;
  });
  const frames = await page.evaluate(() => window.fixtureFrames);
  const play = frames.find(x => /打出/.test(x.text));
  const mana = frames.find(x => /魔力.*[+＋]\s*4|回魔/.test(x.text) && /[+＋]\s*4/.test(x.vfx));
  const next = frames.find(x => x.live === 'p2' && /P2/.test(x.turn));
  const manaGlyph = frames.find(x => x.glyph);
  assert.ok(manaGlyph, '本人魔力栏应有本拍反馈');
  console.log(JSON.stringify({glyphAt:manaGlyph.at,beatAt:mana.at,leadMs:mana.at-manaGlyph.at,firstTextOpacity:mana.readableOpacity}));
  assert.equal(mana.readableOpacity, 1, '首帧反馈可见时，对应文字不能仍透明');
  assert.equal(manaGlyph.at, mana.at, `本人魔力字形与回魔浮字/播报不在同一帧：glyph=${manaGlyph.at}, beat=${mana.at}, diff=${manaGlyph.at - mana.at}ms`);
  const flight=frames.find(x=>x.flightMs!==null);
  if(flight) assert(flight.flightMs>=435, '出牌飞行动效太短: '+flight.flightMs+'ms');
  assert(mana.floatMs>=490, '资源浮字动效太短: '+mana.floatMs+'ms');
  assert(play.at <= mana.at && mana.at <= next.at);
  assert.equal(mana.live, 'p2', 'real priority already changed; presentation must not block the game');
  assert.equal(mana.highlight, 'p1', 'hold only the visual actor during presentation');
  assert.equal(next.highlight, 'p2', 'visual actor catches up when the queue drains');
  assert.equal(pageErrors.length, 0, pageErrors.join('\n'));
  await page.screenshot({ path: out + '/final-1920x1080.png' });
  const evidence = { viewport: [1920, 1080], proof, play, mana, manaGlyph, next, pageErrors };
  await writeFile(out + '/verification.json', JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence));
} finally {
  await browser?.close();
  await vite?.close();
  await appServer.close();
}
