// Bounded V3 browser acceptance: real seven-seat formal roster and WS, arranged board/wind mark, not a naturally played full match.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {createMatchServer} from '../apps/server/src/match-server.ts';


const roomId='musashi-maiya-test', host='waver-host', opponent='target-seat', spectator='live-watcher';
const server=createMatchServer(), port=await server.listen(0);
const vite=await createServer({root:'apps/client',cacheDir:'../../node_modules/.cache/fd-fact-recovery',
  server:{host:'127.0.0.1',port:0},plugins:[{name:'recovery-entry',enforce:'pre',transform(_,path){
    if(!path.endsWith('/src/main.tsx'))return;
    return [
      "import React,{useEffect,useState} from 'react'",
      "import {createRoot} from 'react-dom/client'",
      "import {RemoteMatchRoomClient} from './state/match-room-client'",
      "import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'",
      "import './App'",
      "const c=window.client=new RemoteMatchRoomClient(window.connection)",
      "function App(){const [p,set]=useState(null);useEffect(()=>{const off=c.subscribe(m=>{if(m.type==='server:projection'){window.snap=m.projection;window.frames++;set(m.projection)}else if(m.type==='server:error'){window.errors.push(m.message)}});c.connect();return ()=>{off();c.close()}},[]);return p?<V3LiveRuntimeTable remoteClient={c} remoteProjection={p}/>:null}",
      "createRoot(document.getElementById('root')).render(<App/>)"].join('\n');
  }}]});
let browser;
try{
  server.hub.createRoom({roomId,hostClientId:host,seed:17,preserveRosterOrder:true,manualAiSteps:true,
    startingMasterIds:['master.maiya','master.shinji','master.kayneth','master.bazett','master.kiritsugu','master.waver','master.gatou'],
    startingServantIds:['servant.musashi','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  const table=()=>server.hub.getRoom(roomId), session=()=>table().session, state=()=>session().state;
  const dispatch=(id,command)=>{const result=session().dispatchPlayerAction(id,command);assert.ok(result.ok,JSON.stringify(result.rejection))};
  for(let seat=1;seat<=7;seat++){if(seat===3)continue;const id=seat===1?host:seat===2?opponent:'seat-'+seat;if(seat>1)table().joinRoom({clientId:id,displayName:id});table().selectSeat(id,seat);}
  table().joinRoom({clientId:spectator,displayName:'Watcher',role:'spectator'});
  table().selectEventPool(host,'event-set.witch_on_the_holy_night');table().startMatch(host);
  for(let n=0;n<24;n++){const {pendingDecision:d,responseWindows:[w]}=state().abilityRuntime;
    if(d)dispatch(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)dispatch(w.controllerId,{type:'decline_this_window',windowId:w.id});else break;}
  const s=state();Object.assign(s.round,{activePhase:'action',prioritySeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{shinto:['p1']}});
  Object.assign(s.players[0],{mana:25,locationId:'shinto'});s.map.locations.find(l=>l.id==='shinto').terrainBonuses=[3];
  s.abilityRuntime.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:2}};
  const own=s.cards.filter(c=>c.ownerPlayerId==='p1'),shot=own.find(c=>c.definitionId==='master.maiya.deck.support-shot'),wheel=own.find(c=>c.definitionId.endsWith('.sc-musashi-six-wheels'));
  const basics=own.filter(c=>['card.cardb1','card.cardb3'].includes(c.definitionId)).slice(0,2);for(const c of basics)c.zone='hand';
  dispatch('p1',{type:'skip_normal_move'});
  for(const c of [basics[0],shot,basics[1]])dispatch('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId});
  dispatch('p1',{type:'confirm_staged_attack'});

  await vite.listen();browser=await chromium.launch();
  const pages=await Promise.all([host,opponent,spectator].map(async clientId=>{
    const page=await browser.newPage({viewport:{width:1600,height:900}});
    await page.addInitScript(connection=>{window.connection=connection;window.frames=0;window.errors=[]},{
      roomId,clientId,reconnectToken:table().getIssuedCredential(clientId),httpBaseUrl:'http://127.0.0.1:'+port,wsBaseUrl:'ws://127.0.0.1:'+port});
    await page.goto(vite.resolvedUrls.local[0]);await page.waitForFunction(()=>window.snap?.match?.view);return page;
  }));
  const actor=pages[0];const send=async(command)=>{const old=await actor.evaluate(()=>window.snap.match.view.revision);await actor.evaluate(command=>window.client.send({type:'client:dispatch_command',expectedRevision:window.snap.match.view.revision,command}),command);await actor.waitForFunction(n=>window.snap.match.view.revision>n,old,{timeout:10000});};
  await send({type:'activate_ability',cardInstanceId:wheel.instanceId,abilityId:'sc-musashi-six-wheels.wind'});
  await actor.waitForFunction(()=>window.snap.match.view.pendingDecision); const d=await actor.evaluate(()=>window.snap.match.view.pendingDecision);assert.ok(d.candidates.includes(shot.instanceId));
  for(const page of pages.slice(1))assert.ok(!(await page.evaluate(()=>window.snap.match.view.pendingDecision)));
  const buttons=actor.getByRole('button',{name:/援护射击/});console.log('choice buttons', await buttons.allTextContents());
  const targetButton=buttons.filter({hasText:'援护射击'});assert.equal(await targetButton.count(),1);await targetButton.click();
  try{await actor.waitForFunction(()=>window.snap.match.view.cards.some(c=>c.temporaryAttack),null,{timeout:1500});}catch{if(await actor.evaluate(()=>!!window.snap.match.view.pendingDecision))await actor.getByRole('button',{name:/确认选择|提交选择/}).last().click({timeout:4500});}
  for(const page of pages)await page.waitForFunction(()=>window.snap.match.view.cards.some(c=>c.temporaryAttack),null,{timeout:10000});
  const copy=await actor.evaluate(()=>window.snap.match.view.cards.find(c=>c.temporaryAttack));assert.equal(copy.temporaryAttack.basePower,1);
  for(const page of pages){const view=await page.evaluate(()=>window.snap.match.view);assert.equal(view.cards.find(c=>c.instanceId===copy.instanceId).temporaryAttack.basePower,1);}
  await send({type:'activate_ability',abilityId:'support-shot.suppress',cardInstanceId:copy.instanceId});await actor.getByText('地利 +8',{exact:true}).first().waitFor();assert.ok((await actor.locator('body').innerText()).includes('五轮'));
  console.log('DOM', (await actor.locator('body').innerText()).split('\n').filter(t=>/五轮|援护射击|地利|压制/.test(t)).slice(0,25));console.log('PASS: 3 authenticated V3 browser WS views, real wind copy, copy stage ability.');
}finally{await browser?.close();await vite.close();await server.close();}
