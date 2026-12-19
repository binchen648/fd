// One prepared final battle. Both local and remote rooms still resolve the result themselves.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createMatchServer } from '../apps/server/src/match-server.ts';

const config = {
  roomId:'grail-finale', hostClientId:'host', seed:20260904, preserveRosterOrder:true,
  startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
  startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
};
function prepare(room, solo) {
  if (solo) room.manageBotSeat('host','fill_all');
  else {
    room.joinRoom({clientId:'peer',displayName:'Peer',role:'player'});
    room.joinRoom({clientId:'watch',displayName:'Watch',role:'spectator'});
    room.selectSeat('host',1);
    room.selectSeat('peer',2);
  }
  room.selectEventPool('host','event-set.midsummer');
  room.startMatch('host');
  const session=room.session;
  const s=session.state;
  for(let i=0;i<12 && s.round.activePhase==='round_start';i++){
    const d=s.abilityRuntime.pendingDecision,w=s.abilityRuntime.responseWindows[0];
    const result=d ? session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)})
      : w && session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});
    if(!result?.ok) throw Error('Unexpected opening decision');
  }
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  s.modeState.closedLocations=[];
  s.round={...s.round,roundNumber:11,activePhase:'battle',startingSeat:2,prioritySeat:1};
  for(const p of s.players){ delete p.locationId; p.vp=0; }
  for(const id of ['p1','p2','p3']){
    s.players.find(p=>p.id===id).locationId=id==='p2'?'recon':'shinto';
    if(id==='p2')continue;
    const instanceId='final-attack:'+id;
    s.cards.push({instanceId,definitionId:id==='p1'?'card.cardb4':'card.cardb1',
      ownerPlayerId:id,controllerPlayerId:id,zone:'attack_area',visibility:{scope:'public'}});
    s.abilityRuntime.cardState[instanceId]={active:true,faceDown:false,playedRound:11};
  }
  session.checkpoint('grail final battle');
}

const runtime=createMatchServer();
const vite=await createServer({
  root:'apps/client', cacheDir:'../../node_modules/.cache/fd-grail',server:{host:'127.0.0.1',port:0},
  plugins:[{name:'grail-test',enforce:'pre',transform(_,path){
    if(!path.endsWith('/src/main.tsx'))return;
    return `
      import React,{useEffect,useState} from 'react'
      import {createRoot} from 'react-dom/client'
      import {RemoteMatchRoomClient} from './state/match-room-client'
      import {createMatchRoom} from '@fd/rules/match-room'
      import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'
      import {GrailVictoryShowcase} from './prototype/v3/grail/GrailVictoryShowcase'
      import './App'
      ${prepare.toString()}
      function Remote(){
        const [p,set]=useState(null)
        useEffect(()=>{
          const client=window.client=new RemoteMatchRoomClient(window.connection)
          const off=client.subscribe(m=>{
            if(m.type==='server:projection'){window.snap=m.projection;set(m.projection)}
            if(m.type==='server:error')throw Error(m.message)
          })
          client.connect()
          return ()=>{off();client.close()}
        },[])
        return p?<V3LiveRuntimeTable remoteClient={window.client} remoteProjection={p}/>:null
      }
      const root=createRoot(document.getElementById('root'))
      if(location.search==='?preview')root.render(<GrailVictoryShowcase/>)
      else if(window.connection)root.render(<Remote/>)
      else {
        const room=window.room=createMatchRoom({... ${JSON.stringify(config)},emptySeats:true,manualAiSteps:true})
        prepare(room,true)
        root.render(<V3LiveRuntimeTable soloRoom={room}/>)
      }`;
  }}],
});
let browser;
try {
  const port=await runtime.listen(0);
  runtime.hub.createRoom(config);
  const room=runtime.hub.getRoom(config.roomId);
  prepare(room,false);
  await vite.listen();
  browser=await chromium.launch();
  const errors=[];
  async function seat(clientId){
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>{errors.push(e.message); console.error(e.message)});
    await page.addInitScript(connection=>{
      window.connection=connection;
      window.timeline=[];
      new MutationObserver(records=>{
        for(const r of records) for(const n of r.addedNodes){
          if(n.matches?.('[data-location-award]')) {
            window.timeline.push(document.querySelector('[data-grail-ceremony]')?'overlap':n.textContent);
          }
          if(n.matches?.('[data-grail-ceremony]'))window.timeline.push(document.querySelector('[data-location-award]')?'overlap':'ceremony');
        }
      }).observe(document,{childList:true,subtree:true});
    },clientId?{clientId,roomId:config.roomId,reconnectToken:room.getIssuedCredential(clientId),
      httpBaseUrl:'http://127.0.0.1:'+port,wsBaseUrl:'ws://127.0.0.1:'+port}:null);
    await page.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.v3-table-root',{timeout:30000});
    return page;
  }
  const [host,peer,watch]=await Promise.all(['host','peer','watch'].map(seat));
  async function finish(page){
    await page.locator('.v3-f05d-primary-btn.is-end').click();
    await page.waitForFunction(()=> (window.snap??window.room?.getProjection('host')).match.view.legalActions.some(a=>a.type==='decline_this_window'));
    await page.getByRole('button',{name:/放弃|不发动|不响应/}).first().click();
  }
  async function verify(page,name){
    const panel=page.locator('dialog.v3-grail[open]');
    await panel.waitFor({timeout:30000});
    assert.equal(await panel.locator('[data-winner-id="p1"]').count(),1);
    assert.equal(await panel.locator('li').count(),7);
    assert.equal(await panel.evaluate(el=>el.classList.contains('is-viewer-win')),['host','solo'].includes(name));
    const sequence=await page.evaluate(()=>window.timeline);
    console.log(name,sequence);
    assert.deepEqual(sequence,['+2 战果','+3 战果','ceremony']);
    if (process.env.FD_GRAIL_SHOTS) {
      const skip=panel.getByText('跳过动画');
      if(await skip.isVisible())await skip.click();
      await page.screenshot({path:'artifacts/grail-'+name+'.png'});
    }
    await page.keyboard.press('Escape');
    await page.locator('.v3-grail-replay').click();
    await panel.waitFor();
    await panel.getByText('查看终局牌桌').click();
  }
  await finish(host);
  await Promise.all([verify(host,'host'),verify(peer,'peer'),verify(watch,'spectator')]);
  await peer.reload({waitUntil:'domcontentloaded'});
  await peer.locator('.v3-grail-replay').waitFor();
  assert.deepEqual(await peer.evaluate(()=>window.timeline),[]);
  const solo=await seat(null);
  assert.equal(await solo.evaluate(()=>window.room.getProjection('host').seats.filter(s=>s.controller==='ai').length),6);
  await finish(solo);
  await verify(solo,'solo');
  // Layout-only variants. Never substitute these fixtures for the live battle above.
  const preview=await browser.newPage({reducedMotion:'reduce'});
  preview.on('pageerror',e=>errors.push(e.message));
  await preview.goto(vite.resolvedUrls.local[0]+'?preview');
  await preview.waitForSelector('dialog[open]');
  await preview.keyboard.press('Escape');
  for(const [width,height] of [[1280,720],[1024,768],[390,844]]){
    await preview.setViewportSize({width,height});
    for(const [label,count] of [['七人共同捧杯',7],['共同捧杯',2],['圣杯溢出',0],['他人捧杯（深山町裁定）',1]]){
      await preview.getByRole('button',{name:label,exact:true}).click();
      const dialog=preview.locator('dialog[open]');
      assert.equal(await dialog.locator('article').count(),count);
      assert.equal(await dialog.evaluate(d=>d.getAnimations({subtree:true}).length),0);
      const layout=await dialog.evaluate(d=>[d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight]);
      assert.equal(layout[0],0,label+' width '+width);
      if(width>=1024)assert.equal(layout[1],0,label+' height '+height);
      if(process.env.FD_GRAIL_SHOTS&&width===1280)await preview.screenshot({path:'artifacts/grail-'+count+'.png'});
      await preview.keyboard.press('Escape');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: final awards, winner, peer, spectator, reconnect and local 1+6');
} finally {
  await browser?.close();
  await vite.close();
  await runtime.close();
}
