// One bounded, real WebSocket battle from two Chromium seats. No videos or full match.
import assert from 'node:assert/strict';
import { createMatchServer } from '../apps/server/src/match-server.ts';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const hosts=['host-board','peer-board'];
const roomId='board-reward-flight';
const runtime= createMatchServer();
const port=await runtime.listen(0);
const vite=await createServer({
  root:'apps/client',cacheDir:'../../node_modules/.cache/fd-table-board-rewards', server:{host:'127.0.0.1',port:0},
  plugins:[{name:'board-reward-test',enforce:'pre',transform(_code,path){
    if(!path.endsWith('/src/main.tsx'))return;
    return [
      "import React,{useEffect,useState} from 'react'",
      "import {createRoot} from 'react-dom/client'",
      "import {RemoteMatchRoomClient} from './state/match-room-client'",
      "import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'",
      "import './App'",
      "const client=window.client=new RemoteMatchRoomClient(window.connection)",
      "function Screen(){const [p,set]=useState(null);useEffect(()=>{const off=client.subscribe(m=>{if(m.type==='server:projection'){window.snap=m.projection;set(m.projection)}else if(m.type==='server:error'){window.testErrors.push(m.message)}});client.connect();return ()=>{off();client.close()}},[]);return p?<V3LiveRuntimeTable remoteClient={client} remoteProjection={p}/>:null}",
      "createRoot(document.getElementById('root')).render(<Screen/>)",
    ].join('\n');
  }}],
});
let browser;
try {
  runtime.hub.createRoom({
    roomId,hostClientId:hosts[0],seed:20260904,preserveRosterOrder:true,manualAiSteps:true,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  });
  const room=runtime.hub.getRoom(roomId);
  room.joinRoom({clientId:hosts[1],displayName:'Peer',role:'player'});
  room.selectSeat(hosts[0],1);
  room.selectSeat(hosts[1],2);
  room.selectEventPool(hosts[0],'event-set.midsummer');
  room.startMatch(hosts[0]);
  const session=room.session;
  for (let i=0; i<12 && session.state.round.activePhase==='round_start';i++){
    const s=session.state;
    const d=s.abilityRuntime.pendingDecision,w=s.abilityRuntime.responseWindows[0];
    const result = d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      w?session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):null;
    assert(result?.ok,JSON.stringify(result?.rejection));
  }
  const s=session.state;
  assert.notEqual(s.round.activePhase,'round_start');
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  s.modeState.closedLocations=[];
  s.round={...s.round,activePhase:'battle',startingSeat:2,prioritySeat:1};
  for (const p of s.players) {delete p.locationId;p.vp=0;}
  for(const [id,location] of [['p1','shinto'],['p2','recon'],['p3','shinto']]){
    s.players.find(p=>p.id===id).locationId=location;
    if(id==='p2')continue;
    const instanceId='board-browser-attack:'+id;
    s.cards.push({instanceId,definitionId:id==='p1'?'basic.strength.5':'basic.strength.2',
      ownerPlayerId:id,controllerPlayerId:id,zone:'attack_area',visibility:{scope:'public'}});
    s.abilityRuntime.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  }
  const beforeId=session.replay.length+1;
  session.checkpoint('board reward browser baseline');
  await vite.listen();
  browser=await chromium.launch();
  const pageErrors=[];
  const credentials=hosts.map(clientId=>({roomId,clientId,reconnectToken:room.getIssuedCredential(clientId),
    httpBaseUrl:'http://127.0.0.1:'+port,wsBaseUrl:'ws://127.0.0.1:'+port}));
  const pages=await Promise.all(credentials.map(async connection=>{
    const page=await browser.newPage({viewport:{width:1600,height:900},reducedMotion:'no-preference'});
    page.on('pageerror',e=>pageErrors.push(e.message));
    await page.addInitScript(conn=>{
      window.connection=conn;
      window.testErrors=[];
      window.flights=[];
      window.activeAwardBadges=()=>[...document.body.children].filter(el=>el.getAttribute('aria-hidden')==='true'&&/^\+\d+ (?:战果|VP)$/.test(el.textContent??'')).length;
      const native=Element.prototype.animate;
      Element.prototype.animate=function(frames,options){
        const animation=native.call(this,frames,options);
        if(this instanceof HTMLElement && this.parentElement===document.body && this.getAttribute('aria-hidden')==='true' &&
          /^\+\d+ (?:战果|VP)$/.test(this.textContent??'')){
          const from=this.getBoundingClientRect();
          const delta=new DOMMatrixReadOnly(frames.at(-1).transform);
          const close=(a,b)=>Math.abs(a-b)<1.1;
          const targets=[...document.querySelectorAll('.v3-opp-capsule[data-vfx-anchor]')];
          const sources=[...document.querySelectorAll('.v3-loc-card[data-location-id]')];
          const to=targets.find(el=>{const r=el.getBoundingClientRect();return close(r.x,from.x+delta.m41)&&close(r.y,from.y+delta.m42)});
          const at=sources.find(el=>{const r=el.getBoundingClientRect();return close(r.x,from.x)&&close(r.y,from.y)});
          window.flights.push({amount:Number(this.textContent.match(/\d+/)[0]),from:at?.dataset.locationId,
            to:to?.dataset.vfxAnchor,self:to?.classList.contains('is-self-seat')});
          // Hold the actual animation in-flight to prove that reset removes it, not just that the timer expires.
          animation.pause();
        }
        return animation;
      };
    },connection);
    await page.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.v3-table-root',{timeout:30000});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    return page;
  }));
  const [host,peer]=pages;
  const flush=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const facts=page=>page.evaluate(()=>({flights:window.flights,errors:window.testErrors,revision:window.snap.match.view.revision,
    vp:window.snap.match.view.players.slice(0,2).map(p=>p.vp),
    receipts:window.snap.match.logs.filter(e=>e.type==='battle_scored'||e.type==='recon_reward_scored')}));
  // The peer inspects a public play without losing the seat archive or its opener.
  const seat = peer.locator('.v3-opp-capsule__tarot').first();
  await seat.click({timeout:4000});
  const archive = peer.getByRole('dialog',{name:'当期公开情报档案'});
  const play = archive.locator('.table-inspect-card').first();
  for (const back of ['click','Escape']) {
    await play.click({timeout:3000});
    const button = peer.getByRole('button',{name:'返回公开情报'});
    await button.waitFor({timeout:2000});
    assert.ok(await button.evaluate(el=>el===document.activeElement));
    if (process.env.FD_INTEL_SHOTS && back==='click') await peer.screenshot({path:'artifacts/intel-detail.png'});
    if (back==='click') await button.click();
    else await peer.keyboard.press('Escape');
    await archive.waitFor({timeout:2000});
    assert.ok(await play.evaluate(el=>el===document.activeElement));
    if (process.env.FD_INTEL_SHOTS && back==='click') await peer.screenshot({path:'artifacts/intel-return.png'});
  }
  await archive.getByRole('button',{name:'关闭情报档案'}).click();
  assert.ok(await seat.evaluate(el=>el===document.activeElement));
  const initial=await Promise.all(pages.map(facts));
  for(const f of initial){assert.deepEqual(f.vp,[0,0]);assert.deepEqual(f.flights,[]);assert.deepEqual(f.receipts,[]);}
  assert.equal(await host.evaluate(()=>window.snap.match.priorityPlayerId),'p1');
  await host.evaluate(()=>window.client.send({type:'client:end_turn',expectedRevision:window.snap.match.view.revision}));
  await Promise.all(pages.map(p=>p.waitForFunction(()=>window.snap.match.logs.some(e=>e.type==='battle_scored'),null,{timeout:7000})));
  await Promise.all(pages.map(flush));
  const after=await Promise.all(pages.map(facts));
  console.log('scored scene',JSON.stringify(after));
  for (const [i,f] of after.entries()){
    assert.deepEqual(f.vp,[4,2]);
    assert.deepEqual(f.flights,[{amount:2,from:'recon',to:'player:p2',self:i===1},
      {amount:3,from:'shinto',to:'player:p1',self:i===0}]);
    assert.equal(new Set(f.receipts.map(e=>e.id)).size,f.receipts.length);
    assert.deepEqual(f.receipts,after[0].receipts);
  }
  for(const page of pages)assert.equal(await page.evaluate(()=>window.activeAwardBadges()),2);
  // A real battle and a simultaneous response prompt share the board.
  const strip = '.v3-broadcast-strip';
  for (const page of pages) {
    await page.waitForSelector(strip);
    const text = await page.locator(strip).innerText();
    assert.match(text,/战果 \+4/);
    assert.match(text,/新都战斗结算完成/);
    assert.doesNotMatch(text,/shinto|standard-end/);
    for (const width of [1280, 1920]) {
      await page.setViewportSize({width,height:width===1280?720:1080});
      await flush(page);
      const safe = await page.evaluate(selector=>{
        const beat = document.querySelector('.fd-beat:not([data-table-beat="event"],[data-table-beat="flip"],[data-table-beat="situation"])');
        if (beat) {
          const banner = beat.getBoundingClientRect();
          const tools = document.querySelector('.v3-proto-switcher').getBoundingClientRect();
          const seats = document.querySelector('.v3-opponent-strip').getBoundingClientRect();
          if (banner.right > tools.left || banner.bottom > seats.top) return false;
        }
        const chips = [...document.querySelectorAll(selector+' .v3-broadcast-pill')];
        const boxes = chips.map(chip=>chip.getBoundingClientRect());
        if (boxes.length < 2 || boxes.some(r=>r.left<0 || r.right>innerWidth || !r.width)) return false;
        return [...document.querySelectorAll('.v3-ground-row,.table-chain,.v3-f06a-decision-bar,.situation-effect-bar__list,.v3-right-log:not(.is-collapsed)')]
          .every(el=>{
            const r=el.getBoundingClientRect();
            return boxes.every(box=>box.bottom<=r.top || r.bottom<=box.top || box.right<=r.left || r.right<=box.left);
          });
      },strip);
      assert.ok(safe,'broadcast must leave controls, map and event list clear');
    }
    await page.setViewportSize({width:1600,height:900});
  }
  const board = () => host.locator('.v3-ground-row').boundingBox();
  const beforeClose = await board();
  await host.getByRole('button',{name:'关闭战果提示'}).click();
  await host.getByRole('button',{name:'关闭结算播报'}).click();
  assert.equal(await host.locator(strip).count(),0);
  assert.deepEqual(await board(),beforeClose);
  await peer.waitForSelector(strip,{state:'detached',timeout:8000});
  const expand = peer.locator('.v3-right-log__expand-btn');
  if (await expand.isVisible()) await expand.click();
  await peer.getByRole('tab',{name:/行动与被动日志/}).click({timeout:2500});
  const scope = peer.getByRole('group',{name:'按关联筛选战报'});
  const entries = peer.locator('[data-f06a-log-id]');
  const total = await entries.count();
  await scope.getByRole('button',{name:'与我有关'}).click();
  assert.ok(await entries.count() > 0 && await entries.count() < total);
  assert.equal(await peer.locator('[data-f06a-log-id]:not([data-related])').count(),0);
  if (process.env.FD_INTEL_SHOTS) await peer.screenshot({path:'artifacts/intel-log.png'});
  await scope.getByRole('button',{name:'全部'}).click();
  assert.equal(await entries.count(),total);
  const snapshot=room.serializeRoom();
  runtime.hub.restoreRoom(roomId,snapshot);
  // The pages use the actual authentication and projection path against the restored room.
  for (const page of pages){
    const gen=await page.evaluate(()=>window.client.connectionGeneration);
    await page.evaluate(()=>{window.flights=[];window.client.connect()});
    await page.waitForFunction(g=>window.client.connectionGeneration>g,gen);
    await flush(page);
    await page.waitForFunction(()=>window.activeAwardBadges()===0);
    const f=await facts(page);
    assert.deepEqual(f.flights,[]);
    assert.deepEqual(f.receipts,after[0].receipts);
  }
  await peer.reload({waitUntil:'domcontentloaded'});
  await peer.waitForSelector('.v3-table-root');
  await flush(peer);
  assert.deepEqual((await facts(peer)).receipts,after[0].receipts);
  assert.deepEqual((await facts(peer)).flights,[]);
  await host.evaluate(checkpointId=>window.client.send({type:'client:restore_replay',checkpointId}),'checkpoint:'+beforeId);
  await Promise.all(pages.map(p=>p.waitForFunction(()=>window.snap.match.logs.at(-1).type==='replay_restored',null,{timeout:7000})));
  await Promise.all(pages.map(flush));
  for(const f of await Promise.all(pages.map(facts))){
    assert.deepEqual(f.vp,[0,0]);assert.deepEqual(f.flights,[]);assert.deepEqual(f.receipts,[]);assert.deepEqual(f.errors,[]);
  }
  await Promise.all(pages.map(p=>p.reload({waitUntil:'domcontentloaded'})));
  await Promise.all(pages.map(p=>p.waitForSelector('.v3-table-root')));
  await Promise.all(pages.map(flush));
  for(const f of await Promise.all(pages.map(facts)))assert.deepEqual(f.flights,[]);
  await host.evaluate(()=>window.client.send({type:'client:end_turn',expectedRevision:window.snap.match.view.revision}));
  await Promise.all(pages.map(p=>p.waitForFunction(()=>window.flights.length>0,null,{timeout:7000})));
  await Promise.all(pages.map(flush));
  for(const f of await Promise.all(pages.map(facts))) {
    assert.deepEqual(f.flights.map(flight=>flight.amount),[2,3]);assert.deepEqual(f.errors,[]);
  }
  assert.deepEqual(pageErrors,[]);
  if (process.env.FD_BROADCAST_SHOTS === '1') {
    // Resume the award flights paused by this test before capturing the live HUD.
    for (const page of pages) await page.evaluate(()=>{
      for(const a of document.getAnimations()) if(a.playState==='paused' && a.effect?.target?.parentElement===document.body) a.play();
    });
    await host.waitForTimeout(2100);
    for (const [i,page] of pages.entries()) {
      await page.screenshot({path:'artifacts/broadcast-seat-'+(i+1)+'.png',clip:{x:0,y:0,width:1600,height:440}});
    }
  }
  console.log('PASS: two seats, anchored +2/+3 only; signed restore/reconnect cancels pending flights; initial load and checkpoint rollback never replay historical flights; fresh branch once');
} finally {
  await browser?.close();
  await vite.close();
  await runtime.close();
}
