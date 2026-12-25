
import assert from 'node:assert/strict';
import { createMatchServer } from '../apps/server/src/match-server.ts';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const fou=process.argv[2]==='fou-rescue';
const server=createMatchServer();
let vite,browser;
try {
  const port=await server.listen(0);
  const host='close-host', guest='close-guest';
  server.hub.createRoom({
    roomId:'table-public-close',hostClientId:host,seed:20260904,preserveRosterOrder:true,
    startingMasterIds:[fou?'master.fou':'master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:[fou?'servant.shakespeare':'servant.astolfo','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  });
  const room=server.hub.getRoom('table-public-close');
  room.joinRoom({clientId:guest,displayName:'Card owner',role:'player'});
  room.selectSeat(host,1);
  room.selectSeat(guest,2);
  room.startMatch(host);
  const session=room.session;
  for(let i=0;i<20&&session.state.round.activePhase==='round_start';i++){
    const actor=session.projectToClientState('p1').priorityPlayerId;
    const actions=session.getPlayerView(actor).legalActions;
    const pick=actions.find(a=>a.type==='choose_target');
    const next=pick?{type:'choose_target',decisionId:pick.decisionId,selectedIds:pick.candidates.slice(0,pick.min)}
      :actions.find(a=>a.type==='decline_this_window');
    assert(next,'opening should expose a real command');
    assert.equal(session.dispatchPlayerAction(actor,next).ok,true);
  }
  const state=session.state;

  if(fou) {
    state.players[0].mana=12;
    state.players[0].locationId='miyama_town';
    state.round.activePhase='action';state.round.prioritySeat=1;
    state.eventPlacements=[];state.currentSituationModifiers=[];
  state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[]};
    state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[],
      actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
    const bard=state.cards.find(c=>c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2'&&c.controllerPlayerId==='p1');
    assert(bard);
    const unlock=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:bard.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
    assert.equal(unlock.ok,true,JSON.stringify(unlock.rejection));
    session.state.round.roundNumber=8;session.state.round.activePhase='round_end';
    session.state.players.forEach((p,i)=>p.vp=[20,2,18,16,14,8,4][i]);
    session.finalizeStandardRoundEnd();
    assert.equal(session.getPlayerView('p1').pendingDecision?.candidates[0],'p2');
  } else {
  const source=state.cards.find(c=>c.definitionId==='servant.astolfo.skill.sc-astolfo-1' && c.controllerPlayerId==='p1');
  assert(source);
  state.round.activePhase='battle';state.round.prioritySeat=1;
  state.eventPlacements=[];state.currentSituationModifiers=[];
  state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[]};
  for(const p of state.players) p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'magic_workshop';
  source.zone='attack_area';source.visibility={scope:'public'};
  state.abilityRuntime.cardState[source.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  for(const [i,id] of ['public-close-a','public-close-b','public-close-c'].entries()){
    state.cards.push({instanceId:id,definitionId:'basic.strength.'+(i+1),ownerPlayerId:'p2',
      controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime.cardState[id]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  }
  const result=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'panic-flute-close-to-one'});
  assert.equal(result.ok,true,JSON.stringify(result.rejection));
  const pick=session.getPlayerView('p2').pendingDecision;
  assert.deepEqual(pick?.candidates,['public-close-a','public-close-b','public-close-c']);
  }
  const seq=session.projectToClientState('p1').latestVisualEventSeq??0;

  vite=await createServer({root:'apps/client',server:{host:'127.0.0.1',port:0},plugins:[{name:'close-duel',enforce:'pre',transform(_code,path){
    if(path.endsWith('/src/main.tsx')) return `
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {RemoteMatchRoomClient} from './state/match-room-client'
import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'
import './App'
const client=new RemoteMatchRoomClient(window.connection)
function Screen(){
 const [p,set]=useState(null)
 useEffect(()=>{const off=client.subscribe(m=>{if(m.type==='server:projection'){window.snap=m.projection;set(m.projection)}});client.connect();return off},[])
 return p?<V3LiveRuntimeTable remoteClient={client} remoteProjection={p}/>:null
}
createRoot(document.getElementById('root')).render(<Screen/>)
`;
  }}]});
  await vite.listen();
  browser=await chromium.launch();
  const errors=[];
  const pages=await Promise.all((fou?[host,guest]:[guest,host]).map(async clientId=>{
    const p=await browser.newPage({viewport:{width:1600,height:900}});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('websocket',ws=>ws.on('framereceived',frame=>{
      const message=JSON.parse(String(frame.payload));if(message.type==='server:error')errors.push(message.message);
    }));
    await p.addInitScript(connection=>{window.connection=connection},{
      wsBaseUrl:'ws://127.0.0.1:'+port,roomId:room.roomId,clientId,reconnectToken:room.getIssuedCredential(clientId),
    });
    await p.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
    await p.locator('.v3-table-root').waitFor({timeout:30000});
    if(fou) await p.evaluate(()=>{
      window.pulses=0;
      new MutationObserver(rows=>{for(const row of rows)for(const node of row.addedNodes)
        if(node instanceof HTMLElement&&node.dataset.vfx==='ascension')window.pulses++;
      }).observe(document.body,{childList:true,subtree:true});
    });
    return p;
  }));
  const [owner,observer]=pages;
  async function assertConfirmInDecisionRail() {
    const confirm=owner.getByRole('button',{name:'确认选择',exact:true}).first();
    const viewport=owner.viewportSize();
    for(const size of [{width:1280,height:720},{width:1440,height:760},viewport]) {
      await owner.setViewportSize(size);
      await confirm.scrollIntoViewIfNeeded();
      const layout=await confirm.evaluate(button=>{
        const rect=element=>{const r=element.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};};
        const rail=button.closest('.v3-right-log');
        const dock=document.querySelector('.v3-bottom-dock');
        const top=document.querySelector('.v3-top-bar');
        const bounds=button.getBoundingClientRect();
        const hit=document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
        return {button:rect(button),rail:rect(rail),dock:rect(dock),top:rect(top),hitClass:hit?.className,
          acceptsPointer:hit===button||button.contains(hit)};
      });
      assert(layout.rail.top>=layout.top.bottom && layout.button.bottom<=layout.dock.top &&
        layout.rail.bottom<=layout.dock.top && layout.acceptsPointer,
        `Decision confirmation must remain in the rail above the bottom dock at ${size.width}x${size.height}: ${JSON.stringify(layout)}`);
    }
  }
  await observer.waitForFunction(()=>!!window.snap?.match?.view);
  if(fou) {
    assert.equal(await observer.evaluate(()=>!!window.snap.match.view.pendingDecision),false);
    await owner.locator('.v3-ability-candidates button').first().click();
    await assertConfirmInDecisionRail();
    await owner.getByRole('button',{name:'确认选择',exact:true}).first().click();
    await owner.waitForFunction(seq=>(window.snap?.match?.recentVisualEvents??[]).filter(e=>
      e.seq>seq && e.kind==='master_ascension_used' && e.abilityId==='fou.force-of-providence').length===1,seq);
    await owner.waitForFunction(()=>window.pulses===1);
    await observer.waitForFunction(()=>window.snap?.match?.view?.players.some(p=>p.id==='p2'&&p.vp===20));
    assert.equal(await observer.evaluate(()=>window.pulses),0);
    assert.equal(await observer.evaluate(seq=>(window.snap?.match?.recentVisualEvents??[]).some(e=>
      e.seq>seq && e.kind==='master_ascension_used'),seq),false);
    assert.equal(session.state.players.find(p=>p.id==='p2').status,'active');
    assert.deepEqual(errors,[]);
    console.log('Fou via two real WebSockets: private real rescue choice and one owner-only pulse.');
  } else {
  assert.equal(await observer.evaluate(()=>!!window.snap.match.view.pendingDecision),false);
  assert.equal(await observer.locator('.chain-exact-hit').count(),0);
  await owner.locator('.v3-ability-candidates button').first().click();
  await assertConfirmInDecisionRail();
  await owner.getByRole('button',{name:'确认选择',exact:true}).first().click();
  for(const p of pages) {
    await p.waitForFunction(seq=>window.snap?.match?.recentVisualEvents?.some(event=>
      event.seq>seq && event.kind==='chain_node_updated' && event.effectOutcome==='applied' &&
      event.targetCardInstanceIds?.length===2 && event.affectedLocationIds?.includes('miyama_town')),seq);
  }
  await observer.locator('.chain-exact-hit[data-hit-kind="card"]').first().waitFor({timeout:6000});
  await observer.locator('.chain-exact-hit[data-hit-kind="location"]').first().waitFor({timeout:6000});
  assert.deepEqual(errors,[]);
  console.log('Astolfo via two real WebSockets: private choice, public close targets, card and location feedback.');
  }
} finally {
  await browser?.close();
  await vite?.close();
  await server.close();
}
