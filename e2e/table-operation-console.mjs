// Reproduce: node --import tsx e2e/table-operation-console.mjs [target|payment|variable|response|chain|layout|layout-play|all]
// The scene setup runs before mounting the production table; user-facing commands use real WebSockets.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { createMatchServer } from '../apps/server/src/match-server.ts';
import { initializeAbilityRuntime, processAbilityEvent } from '@fd/rules';
import { advanceAbilityPhase, initializeActionTurns } from '@fd/rules/ability-interpreter';

const requested = process.argv[2] ?? 'all';
const scenarios = ['target', 'payment', 'variable', 'response', 'chain'];
assert(['all', 'layout', 'layout-play', ...scenarios].includes(requested));
const out = resolve(process.env.FD_CONSOLE_EVIDENCE ?? 'artifacts/table-operation-console');
mkdirSync(out, { recursive: true });
const server = createMatchServer();
const port = await server.listen(0);
const evidence = {};
let vite, browser;

const entry = [
  "import React,{useEffect,useState} from 'react';",
  "import {createRoot} from 'react-dom/client';",
  "import {RemoteMatchRoomClient} from './state/match-room-client';",
  "import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable';",
  "import './App';",
  "function Screen(){",
  "  const [client]=useState(()=>new RemoteMatchRoomClient(window.consoleConnection));",
  "  const [room,setRoom]=useState(null);",
  "  window.consoleTransport=client;",
  "  useEffect(()=>{const off=client.subscribe(m=>{",
  "    if(m.type==='server:projection'){window.consoleProjection=m.projection;setRoom(m.projection);}",
  "    if(m.type==='server:error')window.consoleError=m;",
  "  });client.connect();return()=>{off();client.close();};},[client]);",
  "  return room?<V3LiveRuntimeTable initialEventPoolId='event-set.midsummer' remoteClient={client} remoteProjection={room}/>:null;",
  "}",
  "createRoot(document.getElementById('root')).render(<Screen/>);",
].join('\n');

try {
  vite = await createServer({
    root: 'apps/client', cacheDir: resolve(out, 'vite'), logLevel: 'error', server: { host: '127.0.0.1', port: 0 },
    plugins: [{ name: 'fd-console-real-table-entry', enforce: 'pre', transform(_code, id) {
      if (id.replaceAll('\\', '/').endsWith('/src/main.tsx')) return entry;
    } }],
  });
  await vite.listen();
  browser = await chromium.launch();
  for (const scenario of (requested === 'all' ? scenarios : [requested])) {
    const result = scenario === 'layout' ? [
      await exercise(scenario, [1280, 720]), await exercise(scenario, [1600, 900]), await exercise(scenario, [1440, 900]), await exercise(scenario, [1920, 1080]),
      await exercise('layout-play', [1280, 720]),
    ] : await exercise(scenario, scenario === 'layout-play' ? [1280, 720] : undefined);
    evidence[scenario] = result;
    writeFileSync(resolve(out, 'evidence.json'), JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify({ [scenario]: result }));
  }
} finally {
  await browser?.close();
  await vite?.close();
  await server.close();
}

function setup(scenario, size) {
  const roomId = 'console-' + scenario + (size ? '-' + size.join('x') : '');
  const host = 'demo-observer-seat', actorClient = 'demo-actor', watcher = 'demo-spectator';
  const servants = [
    scenario === 'variable' ? 'servant.drake' : 'servant.artoriac',
    scenario === 'payment' ? 'servant.morgan' : scenario === 'variable' ? 'servant.artoriac'
      : scenario === 'response' ? 'servant.artoria-alt' : 'servant.drake',
    'servant.achilles',
    scenario === 'response' ? 'servant.drake' : 'servant.artoria-alt',
    'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki',
  ];
  server.hub.createRoom({ roomId, hostClientId: host, hostName: '冬木来客', seed: 20260904,
    startingMasterIds: ['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds: servants,
  });
  const room = server.hub.getRoom(roomId);
  room.joinRoom({ clientId: actorClient, displayName: '仪式测试席', role: 'player' });
  room.joinRoom({ clientId: watcher, displayName: '观战测试席', role: 'spectator' });
  room.selectSeat(host, 1);
  room.selectSeat(actorClient, 2);
  room.selectEventPool(host, ['target', 'layout', 'layout-play'].includes(scenario) ? 'event-set.witch_on_the_holy_night' : 'event-set.midsummer');
  room.startMatch(host);
  const session = room.session;
  const state = session.state;
  const actor = state.players.find(p => p.servantCardId === servants[1]);
  assert.equal(actor.id, 'p2');
  const legal = () => session.getPlayerView(actor.id).legalActions;
  const dispatch = (a, id = actor.id) => {
    assert(a, 'scene setup requires a legal command');
    const r = session.dispatchPlayerCommand(id, a);
    assert(r.ok, JSON.stringify(r.rejection));
  };
  for (let i = 0; i < 12 && state.round.activePhase === 'round_start'; i++) {
    const playerId = session.projectToClientState('p1').priorityPlayerId;
    const actions = session.getPlayerView(playerId).legalActions;
    const target = actions.find(a => a.type === 'choose_target');
    dispatch(target ? { type: 'choose_target', decisionId: target.decisionId, selectedIds: target.candidates.slice(0, target.min) }
      : actions.find(a => a.type === 'decline_this_window'), playerId);
  }
  state.round.activePhase = 'action';
  state.round.prioritySeat = actor.seat;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  state.modeState.cardPlayForbids = [];
  state.modeState.closedLocations = [];
  actor.mana = 12;
  for (const [i, p] of state.players.entries()) p.locationId =
    ['miyama_town','miyama_town','magic_workshop','shinto','recon','magic_workshop','shinto'][i];
  const privateIds = [];
  let action;
  if (scenario === 'chain') {
    const pack = state.abilityRuntime.pack;
    actor.servantCardId = 'servant.okita-alt';
    state.cards = [
      { instanceId: 'okita-console-source', definitionId: 'servant.okita-alt.skill.sc-okita-alt-1',
        ownerPlayerId: actor.id, controllerPlayerId: actor.id, zone: 'attack_area', visibility: { scope: 'public' } },
      ...['basic.strength.3', 'basic.agility.2'].map((definitionId, i) => ({
        instanceId: 'okita-console-trigger-' + i, definitionId, ownerPlayerId: actor.id, controllerPlayerId: actor.id,
        zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: actor.id },
      })),
    ];
    delete state.abilityRuntime;
    initializeAbilityRuntime(state, pack);
    state.abilityRuntime.cardState['okita-console-source'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 2 };
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: actor.seat, startingSeat: actor.seat };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { [actor.id]: { movement: 'skipped', regularPlay: 'pending' } } } };
    for (const i of [0, 1]) dispatch({ type: 'stage_attack_card', cardInstanceId: 'okita-console-trigger-' + i });
    dispatch({ type: 'confirm_staged_attack' });
  } else if (scenario === 'response') {
    state.round.activePhase = 'battle';
    state.abilityRuntime.noblePhantasmCostsThisRound[actor.id] = [{ cardId: 'p2-servant.artoria-alt.skill.sc-artoria-alt-1', cost: 3 }];
    processAbilityEvent(state, { id: 'test-console-result', type: 'after_battle_result_determined',
      battlePhaseResolutionId: 'battle-phase:1', battleId: 'battle-phase:1:battle:miyama_town:1', resultId: 'test-console-result',
      battleParticipantIds: ['p1','p2'], battlefieldId: 'miyama_town', battleResult: { winners: [actor.id], loserIds: ['p1'] },
    });
  } else if (scenario === 'payment') {
    const round = state.round.roundNumber;
    advanceAbilityPhase(state, 'action', round);
    for (const p of state.players) p.locationId = 'magic_workshop';
    initializeActionTurns(state);
    state.round.prioritySeat = actor.seat;
    dispatch(legal().find(a => a.type === 'activate_ability' && a.abilityId === 'sc-morgan-3.ruler-binding'));
    const binding = session.getPlayerView(actor.id).pendingDecision;
    assert(binding?.candidates.length >= 2);
    dispatch({ type: 'choose_target', decisionId: binding.id, selectedIds: binding.candidates.slice(0, 2) });
    advanceAbilityPhase(state, 'advance', round + 1);
    state.round.prioritySeat = actor.seat;
    state.players.find(p => p.id === actor.id).commandSpells = 2;
    dispatch(legal().find(a => a.type === 'activate_ability' && a.abilityId.endsWith('.advance-veil')));
    assert(room.getProjection(actorClient).match.interactionWindows.some(w => w.title.includes('选择支付一枚令咒')));
  } else if (scenario === 'variable') {
    const staff = state.cards.find(c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.artoriac.skill.sc-artoriac-2');
    assert(staff && staff.zone === 'skill');
    staff.zone = 'attack_area';
    staff.visibility = { scope: 'public' };
    state.abilityRuntime.cardState[staff.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    for (const c of state.cards) {
      if (c.ownerPlayerId === actor.id && c.zone === 'deck') {
        const id = c.instanceId;
        // These ids are real private deck instances from the fixed demo roster.
        privateIds.push(id);
      }
    }
    action = legal().find(a => a.type === 'activate_ability' && a.cardInstanceId === staff.instanceId && a.variableCosts?.length);
    assert(action, 'Caster staff variable payment must be projected by the real Runtime');
  } else {
    const skip = legal().find(a => a.type === 'skip_normal_move');
    if (skip) dispatch(skip);
    if (scenario === 'layout-play') {
      const handCount = state.cards.filter(c => c.ownerPlayerId === actor.id && c.zone === 'hand').length;
      for (const card of state.cards.filter(c => c.ownerPlayerId === actor.id && c.zone === 'deck').slice(0, 12 - handCount)) card.zone = 'hand';
      return { roomId, room, clients: [actorClient, host, watcher], actor, action, privateIds };
    }
    dispatch(legal().find(a => a.type === 'stage_attack_card' && a.cardInstanceId.endsWith('sc-drake-2')));
    dispatch(legal().find(a => a.type === 'stage_attack_card' && !a.faceDown
      && state.cards.find(c => c.instanceId === a.cardInstanceId)?.zone === 'hand'));
    dispatch({ type: 'confirm_staged_attack' });
    state.players[0].locationId = 'magic_workshop';
    state.round.activePhase = 'battle';
    state.round.prioritySeat = actor.seat;
    action = legal().find(a => a.type === 'activate_ability' && a.cardInstanceId.endsWith('sc-drake-2'));
    assert(action, 'Drake movement must be legal');
  }
  return { roomId, room, clients: [actorClient, host, watcher], actor, action, privateIds };
}

async function exercise(scenario, size) {
  const { roomId, room, clients, actor, action, privateIds } = setup(scenario, size);
  const pages = [];
  const commands = [], errors = [];
  const paused = [];
  let holdTarget = scenario === 'target';
  let holdOrdinary = scenario === 'layout-play' ? 'stage_attack_card' : undefined;
  try {
    for (const [i, clientId] of clients.entries()) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: scenario === 'variable' ? 'reduce' : 'no-preference' });
      pages.push(page);
      page.setDefaultTimeout(12000);
      page.on('pageerror', error => errors.push(error.message));
      if (i === 0) {
        await page.routeWebSocket('**/rooms/**', socket => {
          const docker = socket.connectToServer();
          socket.onMessage(frame => {
            const m = JSON.parse(String(frame));
            if (m.type === 'client:dispatch_command') commands.push(m.command);
            if (holdOrdinary && m.type === 'client:dispatch_command' && m.command.type === holdOrdinary) {
              paused.push(() => docker.send(frame));
            } else if (holdTarget && m.type === 'client:dispatch_command' && m.command.type === 'choose_target') {
              paused.push((reject = false) => docker.send(reject
                ? JSON.stringify({ ...m, command: { ...m.command, selectedIds: ['not-offered-test-choice'] } })
                : frame));
            } else docker.send(frame);
          });
        });
      }
      await page.addInitScript(opts => { window.consoleConnection = opts; }, {
        roomId, clientId, reconnectToken: room.getIssuedCredential(clientId), wsBaseUrl: 'ws://127.0.0.1:' + port,
      });
      await page.goto(vite.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' });
      await page.locator('.v3-table-root').waitFor({ timeout: 40000 });
      await page.evaluate(() => {
        const root = document.querySelector('.v3-table-root');
        window.consoleStateTransitions = [];
        const capture = () => {
          const state = root.querySelector('[data-console-state]')?.getAttribute('data-console-state');
          if (state && window.consoleStateTransitions.at(-1)?.state !== state)
            window.consoleStateTransitions.push({ state, at: performance.now() });
        };
        capture();
        new MutationObserver(capture).observe(root, { subtree: true, childList: true, attributes: true,
          attributeFilter: ['data-console-state'] });
      });
    }
    const [owner, peer, spectator] = pages;
    const panel = page => page.locator('.v3-right-log');
    const inState = async (page, state) => page.locator('[data-console-state="' + state + '"]').waitFor();
    const rev = () => owner.evaluate(() => window.consoleProjection.match.view.revision);
    const waitRev = n => Promise.all(pages.map(p => p.waitForFunction(n => window.consoleProjection.match.view.revision > n, n)));
    const authority = page => page.evaluate(() => window.consoleProjection.match);
    const submitted = (type, scope = owner, cardId) =>
      scope.locator('button[data-table-submit="' + type + '"]' + (cardId ? '[data-table-submit-card="' + cardId + '"]' : ''));
    async function submit(type, cardId) {
      const button = submitted(type, owner, cardId);
      await button.waitFor();
      assert.equal(await button.count(), 1, 'single own current command: ' + type);
      const before = await rev();
      const count = commands.length;
      await button.click();
      await waitRev(before);
      assert.equal(commands.length, count + 1);
      assert.equal(commands.at(-1).type, type);
    }
    function externalCommand(action) {
      return owner.evaluate(command => window.consoleTransport.send({
        type: 'client:dispatch_command', expectedRevision: window.consoleProjection.match.view.revision, command,
      }), action);
    }
    async function noOtherCommands() {
      for (const p of [peer, spectator]) {
        await inState(p, 'S0');
        assert.equal(await submitted('choose_target', p).count(), 0);
        assert.equal(await submitted('resolve_response', p).count(), 0);
        assert.equal(await submitted('decline_this_window', p).count(), 0);
      }
    }
    const collapse = () => owner.getByRole('button', { name: '收起右侧面板' });
    const logTab = () => owner.getByRole('tab', { name: /(?:行动与被动日志|日志|战报)/ });
    if (scenario === 'layout' || scenario === 'layout-play') {
      const [width, height] = size;
      await owner.setViewportSize({ width, height });
      await owner.mouse.move(1, 1);
      await owner.evaluate(() => document.fonts.ready);
      await inState(owner, 'S0');
      await owner.evaluate(() => {
        const selectors = ['.v3-table-root', '.v3-top-bar', '.v3-ground-row', '.v3-ground-row .v3-loc-card', '.v3-bottom-dock', '.v3-f05d-hand-area'];
        const root = document.querySelector('.v3-table-root');
        const page = document.scrollingElement;
        const geometry = () => selectors.map(s => {
          const { x, y, width, height } = document.querySelector(s).getBoundingClientRect();
          return { x, y, width, height };
        });
        const baseline = geometry();
        const max = Object.fromEntries(selectors.map(s => [s, 0]));
        const states = new Set();
        const overflow = { document: 0, tableScroll: 0 };
        const sample = () => {
          states.add(root.querySelector('[data-console-state]').dataset.consoleState);
          geometry().forEach((r, i) => {
            max[selectors[i]] = Math.max(max[selectors[i]], ...Object.keys(r).map(k => Math.abs(r[k] - baseline[i][k])));
          });
          overflow.document = Math.max(overflow.document, page.scrollWidth - page.clientWidth, page.scrollHeight - page.clientHeight, Math.abs(window.scrollX), Math.abs(window.scrollY));
          overflow.tableScroll = Math.max(overflow.tableScroll, Math.abs(root.scrollLeft), Math.abs(root.scrollTop));
        };
        let request;
        const tick = () => { sample(); request = requestAnimationFrame(tick); };
        tick();
        window.finishLayoutSample = () => {
          cancelAnimationFrame(request);
          sample();
          return { max, overflow, states: [...states] };
        };
      });
      if (scenario === 'layout-play') {
        const track = owner.locator('.v3-f05d-hand-track.is-scrollable');
        assert.equal(await track.locator('button.v3-hand-card').count(), 12);
        const handMenuTrigger = track.locator('button.v3-hand-card[aria-haspopup="menu"]:not(.is-unplayable)').last();
        await handMenuTrigger.click();
        const menu = owner.getByRole('menu');
        await menu.waitFor();
        assert(await menu.evaluate(el => !el.closest('.v3-f05d-hand-track')), 'the scrollable hand must not clip its action popup');
        const option = menu.locator('[data-table-submit="stage_attack_card"]').first();
        const firstRevision = await rev();
        await option.click();

        for (let i = 0; paused.length === 0 && i < 100; i++) await owner.waitForTimeout(20);

        assert.equal(await rev(), firstRevision, 'pending command must not move cards before acknowledgment');
        assert.equal(await owner.locator('.v3-hand-card').count(), 12);
        assert.equal(paused.length, 1);
        holdOrdinary = undefined; paused.shift()();
        await waitRev(firstRevision);
        assert.equal(commands.at(-1).type, 'stage_attack_card');
        assert.equal(await owner.locator('.v3-hand-card').count(), 11);
        const match = await authority(owner);
        const next = match.view.legalActions.find(a => a.type === 'stage_attack_card' && !a.faceDown &&
          match.view.cards.some(c => c.instanceId === a.cardInstanceId && c.zone === 'hand'));
        assert(next, 'second attack must be offered by Runtime');
        const secondRevision = await rev();
        await externalCommand(next);
        await waitRev(secondRevision);
        assert((await authority(owner)).view.legalActions.some(a => a.type === 'confirm_staged_attack'));
        const committedRevision = await rev();
        holdOrdinary = 'confirm_staged_attack';
        await owner.locator('.v3-f05d-primary-btn.is-confirm').click();
        for (let i = 0; paused.length === 0 && i < 100; i++) await owner.waitForTimeout(20);
        assert.equal(await rev(), committedRevision);
        assert.equal(paused.length, 1);
        holdOrdinary = undefined; paused.shift()();
        await waitRev(committedRevision);
        const receipt = owner.locator('.v3-stage-receipts [data-table-beat]').first();
        await receipt.waitFor();
        const centered = await receipt.evaluate(el => {
          const board=el.closest('main').getBoundingClientRect(), cue=el.getBoundingClientRect();
          return Math.abs(board.x+board.width/2-cue.x-cue.width/2)<=1;
        });
        assert(centered, 'receipt anchors to battlefield center, not viewport controls');
        assert.equal(commands.at(-1).type, 'confirm_staged_attack');
        await owner.waitForTimeout(650);
        const measured = await owner.evaluate(() => window.finishLayoutSample());
        assert(Object.values(measured.max).every(delta => delta <= 1)
          && Object.values(measured.overflow).every(delta => delta <= 1),
          'hand changed table bounds: ' + JSON.stringify(measured));
        assert.deepEqual(errors, []);
        return { viewport: size, handMenu: true, commands: commands.map(command => command.type), ...measured };
      }
      const before = await rev();
      await externalCommand(action);
      await waitRev(before);
      await inState(owner, 'S2');
      assert((await authority(owner)).view.pendingDecision?.candidates.includes('shinto'));
      await owner.locator('[data-location-id="shinto"] .v3-loc-card__zh').click();
      await submit('choose_target');
      await inState(owner, 'S3');
      await inState(owner, 'S0');
      const measured = await owner.evaluate(() => window.finishLayoutSample());
      assert.deepEqual(measured.states, ['S0', 'S2', 'S3'], 'sample idle, decision, and receipt frames');
      assert(Object.values(measured.max).every(delta => delta <= 1)
        && Object.values(measured.overflow).every(delta => delta <= 1),
        width + 'x' + height + ' unexpected table movement: ' + JSON.stringify(measured));
      assert.equal((await authority(owner)).view.players.find(p => p.id === actor.id).locationId, 'shinto');
      assert.deepEqual(errors, []);
      return { viewport: size, ...measured };
    }
    if (scenario === 'target') {
      await inState(owner, 'S0');
      assert.match(await panel(owner).innerText(), /操作\s*·\s*[1-9]\d* 项可用/);
      await panel(owner).getByRole('button', { name: /操作/ }).click();
      await inState(owner, 'S1');
      const visible = panel(owner).locator('.table-tactic-link').first();
      if (await visible.count()) {
        await visible.click();
        assert.equal(commands.length, 0, 'locating a visible source is not a submission');
      }
      await owner.screenshot({ path: resolve(out, 's1-operation-options.jpg'), type: 'jpeg', quality: 81 });
      await collapse().click();
      await inState(owner, 'S0');
      await panel(owner).getByRole('button', { name: /操作/ }).click();
      await logTab().click();
      assert.equal(await logTab().getAttribute('aria-selected'), 'true');
      const before = await rev();
      // Activating via the authenticated test transport while viewing the log
      // exercises restoration of the log, not a claim of an exposed log button.
      await externalCommand(action);
      await waitRev(before);
      await inState(owner, 'S2');
      await noOtherCommands();
      assert.equal((await authority(peer)).view.pendingDecision, undefined);
      assert.equal((await authority(spectator)).view.pendingDecision, undefined);
      await peer.getByText('对手正在抉择', { exact: true }).first().waitFor();
      assert((await authority(owner)).view.pendingDecision?.candidates.includes('shinto'));
      await owner.waitForFunction(() => Boolean(document.activeElement?.closest('[data-console-state="S2"]')));
      const shinto = owner.locator('[data-location-id="shinto"] .v3-loc-card__zh');
      await shinto.click();
      assert.equal(await owner.locator('.v3-cand-chip.is-picked').count(), 1);
      assert.match(await panel(owner).locator('.v3-execution-progress').innerText(), /1/);
      const confirm = submitted('choose_target');
      assert.equal(await confirm.count(), 1);
      await owner.screenshot({ path: resolve(out, 's2-choose-destination.jpg'), type: 'jpeg', quality: 81 });
      const chosenRevision = await rev();
      await confirm.click();
      assert.equal(await owner.locator('[data-console-state="S3"]').count(), 0);
      assert.equal(await rev(), chosenRevision);
      assert.equal(commands.filter(c => c.type === 'choose_target').length, 1);
      await panel(owner).getByText(/等待确认/).first().waitFor();
      // A fast duplicate activation against the still-active control sends nothing.
      if (await confirm.count()) await confirm.evaluate(el => el.click());
      await owner.waitForTimeout(120);
      assert.equal(paused.length, 1);
      assert.equal(commands.filter(c => c.type === 'choose_target').length, 1);
      await inState(owner, 'S2');
      paused.shift()(true);
      await owner.waitForFunction(() => Boolean(window.consoleError));
      await inState(owner, 'S2');
      await owner.getByRole('alert').first().waitFor();
      assert.equal(await owner.locator('.v3-cand-chip.is-picked').count(), 1, 'same window retains the selection on rejection');
      assert.equal(await rev(), chosenRevision);
      holdTarget = false;
      await confirm.click();
      await waitRev(chosenRevision);
      await inState(owner, 'S3');
      await noOtherCommands();
      const match = await authority(owner);
      assert(match.recentVisualEvents.some(e => e.kind === 'chain_node_updated' && e.effectOutcome === 'applied'
        && e.affectedLocationIds?.includes('miyama_town') && e.affectedLocationIds?.includes('shinto')));
      await owner.locator('.chain-exact-hit[data-hit-kind="location"]').first().waitFor();
      await owner.screenshot({ path: resolve(out, 's3-location-outcome.jpg'), type: 'jpeg', quality: 81 });
      await inState(owner, 'S1');
      assert.equal(await logTab().getAttribute('aria-selected'), 'true');
      const transitions = await owner.evaluate(() => window.consoleStateTransitions);
      const s3Index = transitions.findIndex(x => x.state === 'S3');
      assert(s3Index >= 0 && transitions[s3Index + 1]?.state === 'S1');
      const feedbackMs = Math.round(transitions[s3Index + 1].at - transitions[s3Index].at);
      assert(feedbackMs >= 780 && feedbackMs <= 1300, 'ordinary feedback should last approximately one second');
      assert((await peer.evaluate(() => window.consoleStateTransitions)).every(t => t.state === 'S0'));
      assert((await spectator.evaluate(() => window.consoleStateTransitions)).every(t => t.state === 'S0'));
      assert.equal((await authority(owner)).view.players.find(p => p.id === actor.id).locationId, 'shinto');
      const generation = await owner.evaluate(() => {
        const old = window.consoleTransport.connectionGeneration;
        window.consoleTransport.connect();
        return old;
      });
      await owner.waitForFunction(old => window.consoleTransport.connectionGeneration > old, generation);
      await owner.waitForTimeout(1150);
      assert.equal((await owner.evaluate(() => window.consoleStateTransitions)).filter(t => t.state === 'S3').length, 1,
        'the fresh socket projection never replays historical settlement');
      assert.deepEqual(errors, []);
      return { transitions: ['S0','S1','S0','S1/log','S2','S2/rejected','S3','S1/log'],
        delayedByTestProxy: true, rejectionOfUnlistedChoiceByRealServer: true,
        oneSubmissionUntilReceipt: true, rejectedSelectionRetained: true, privateWindowNotProjectedToOthers: true,
        authorityAndMapHit: true, actorMovedToShinto: true, peersStayedS0: true, ordinaryFeedbackMs: feedbackMs, noResultReplayAfterReconnect: true };
    }

    if (scenario === 'variable') {
      await inState(owner, 'S0');
      await panel(owner).getByRole('button', { name: /操作/ }).click();
      await inState(owner, 'S1');
      const input = panel(owner).locator('input[type="number"]');
      await input.waitFor();
      assert.equal(await input.count(), 1);
      assert(await owner.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
      await input.fill('2');
      assert.match(await panel(owner).innerText(), /花费X点魔力/);
      await panel(owner).getByText('本次选择 2', { exact: true }).waitFor();
      await owner.screenshot({ path: resolve(out, 's1-optional-variable.jpg'), type: 'jpeg', quality: 81 });
      await submit('activate_ability', action.cardInstanceId);
      await inState(owner, 'S2');
      const d = (await authority(owner)).view.pendingDecision;
      assert.equal(d.candidates.length, 4);
      for (const page of [peer, spectator]) {
        const m = await authority(page);
        assert.equal(m.view.pendingDecision, undefined);
        const dom = await page.locator('body').evaluate(el => el.outerHTML);
        const controlSurface = await panel(page).evaluate(el => el.outerHTML);
        const privateCandidateNames = (await authority(owner)).interactionWindows.find(w => w.id === d.id)?.candidates?.map(c => c.label) ?? [];
        for (const name of privateCandidateNames) assert(!controlSurface.includes(name), 'private card name in the other viewer control surface');
        for (const id of d.candidates) {
          assert(privateIds.includes(id));
          // Verify the authorized card-face and interaction projection, plus the rendered page.
          assert(!JSON.stringify([m.view.cards, m.view.pendingDecision, m.interactionWindows]).includes(id),
            'unauthorized candidate in card face or interactive wire projection');
          assert(!dom.includes(id), 'unauthorized candidate in rendered markup');
        }
      }
      const chip = panel(owner).locator('.v3-ability-candidates button').first();
      await chip.click();
      await submit('choose_target');
      await inState(owner, 'S1');
      await noOtherCommands();
      assert.deepEqual(errors, []);
      return { transitions: ['S0','S1/optional-payment','S2/private-target','S1'],
        reducedMotion: true, privateCandidates: d.candidates.length, peerAndSpectatorNoPrivateDom: true };
    }
    await inState(owner, 'S2');
    await noOtherCommands();
    if (scenario === 'payment') {
      const before = (await authority(owner)).view.players.find(p => p.id === actor.id).commandSpells;
      assert.equal(before, 2);
      await panel(owner).getByRole('button', { name: /普通令咒 ×1/ }).click();
      await submit('choose_target');
      const after = (await authority(owner)).view.players.find(p => p.id === actor.id).commandSpells;
      assert.equal(after, 1);
      await inState(owner, 'S0');
      await noOtherCommands();
      assert.deepEqual(errors, []);
      return { transitions: ['S2/required-payment','S0'], realChosenSealsPaid: before - after };
    }
    if (scenario === 'chain') {
      const first = (await authority(owner)).view.responseWindow;
      assert(first);
      await submit('decline_this_window');
      await inState(owner, 'S2');
      const next = (await authority(owner)).view.responseWindow;
      assert(next && next.id !== first.id, 'next same-seat window replaces first');
      assert((await owner.evaluate(() => window.consoleStateTransitions)).every(t => t.state === 'S2'));
      await noOtherCommands();
      await submit('resolve_response');
      if ((await authority(owner)).view.pendingDecision) {
        await panel(owner).locator('.v3-ability-candidates button').first().click();
        await submit('choose_target');
      }
      await inState(owner, 'S0');
      assert.deepEqual(errors, []);
      return { transitions: ['S2/response','S2/next-response','S0'], chainedWithoutUserReopening: true };
    }
    const initialVp = (await authority(owner)).view.players.find(p => p.id === actor.id).vp;
    await submit('resolve_response');
    await inState(owner, 'S0');
    await noOtherCommands();
    assert.equal((await authority(owner)).view.players.find(p => p.id === actor.id).vp, initialVp + 1);
    assert.deepEqual(errors, []);
    return { initialResponse: true, acceptedGain: 1, resumedIdle: true };
  } catch (error) {
    if (pages[0]) {
      const debug = await pages[0].evaluate(() => ({
        state: document.querySelector('[data-console-state]')?.getAttribute('data-console-state'),
        panel: document.querySelector('.v3-right-log')?.innerText,
        transitions: window.consoleStateTransitions?.map(t => t.state),
        error: window.consoleError?.message,
      })).catch(() => undefined);
      console.error('operation-console failure:', scenario, debug);
      await pages[0].screenshot({ path: resolve(out, scenario + '-failure.jpg'), type: 'jpeg', quality: 75 }).catch(() => undefined);
    }
    throw error;
  } finally {
    await Promise.all(pages.map(page => page.close()));
  }
}
