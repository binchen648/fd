import assert from 'node:assert/strict';
import {createMatchServer} from '../apps/server/src/match-server.ts';
import {processAbilityEvent,advanceAbilityPhase} from '../packages/rules/src/ability/interpreter.ts';
import {referenceOpeningMasterIds} from '../apps/client/src/test/reference-opening-masters.ts';
import {afterRoomKiritsuguSetup} from '../packages/rules/src/__tests__/kiritsugu-fixture-opening.ts';
import {createServer} from 'vite';
import {chromium} from 'playwright';
const server=createMatchServer(),port=await server.listen(0);
const label='特里斯墨吉斯忒斯之殇';
let browser,vite;
try {
 vite = await createServer({root:'apps/client', server:{host:'127.0.0.1',port:0},
  plugins:[{name:'olga-grief-audit',enforce:'pre',transform(_src,path){
    if(path.endsWith('/src/main.tsx')) return `
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {RemoteMatchRoomClient} from './state/match-room-client'
import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'
import './App'
const client = new RemoteMatchRoomClient(window.connection);
window.auditTransport=client;
client.subscribe(m=>{if(m.type==='server:error')window.auditError=m;});
function Screen(){
  const [p,set]=useState(null);
  useEffect(()=>{const off=client.subscribe(m=>{if(m.type==='server:projection'){window.snap=m.projection;set(m.projection);}});client.connect();return off;},[]);
  return p?<V3LiveRuntimeTable remoteClient={client} remoteProjection={p}/>:null;
}
createRoot(document.getElementById('root')).render(<Screen/>);
`;
  }}]});

 await vite.listen();browser=await chromium.launch();

for(const stage of ['opening','active','removed']){
 const rid='olga-source-'+stage;
 server.hub.createRoom({roomId:rid,hostClientId:'seat-1',seed:20260907,startingMasterIds:referenceOpeningMasterIds});
 const room=server.hub.getRoom(rid);
 for(let i=1;i<=7;i++){const c='seat-'+i;if(i>1)room.joinRoom({clientId:c,displayName:c});room.selectSeat(c,i);}
 room.joinRoom({clientId:'watcher',displayName:'watcher',role:'spectator'});room.startMatch('seat-1');afterRoomKiritsuguSetup(room);
 const s=room.session, p=s.state.players.find(p=>p.masterCardId==='master.olga-marie'), other=s.state.players.find(q=>q.id!==p.id);
 for(let i=0;i<32;i++){
   const rt=s.state.abilityRuntime, d=rt.pendingDecision,w=rt.responseWindows[0];
   if(!d && !w)break;
   const result=d ? s.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)})
     : s.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});
   if(!result.ok)throw Error('Opening response failed: '+JSON.stringify(result.rejection));
 }
 // Isolate the formal card chain from unrelated room events.
 s.state.eventPlacements=[];s.state.currentSituationModifiers=[];
 const round=s.state.round.roundNumber;
 if(stage!=='opening'){
   processAbilityEvent(s.state,{id:'first-loss:olga',type:'after_controller_first_loses_battle',playerId:p.id,battlefieldId:'miyama_town',lossOrdinal:1});
   advanceAbilityPhase(s.state,'round_end',round);processAbilityEvent(s.state,{id:'live:olga',type:'while_active'});
 }
 if(stage==='removed'){
   for(const q of s.state.players)q.locationId=[p.id,other.id].includes(q.id)?'miyama_town':'magic_workshop';
   processAbilityEvent(s.state,{id:'loss:olga',type:'after_controller_loses_battle',playerId:p.id,battlePhaseResolutionId:'battle-phase:'+round,battleId:'battle:'+round+':miyama_town',resultId:'battle-result:'+round+':miyama_town',battlefieldId:'miyama_town',battleParticipantIds:[p.id,other.id],battleResult:{winners:[other.id],loserIds:[p.id]}});
   s.state.round.prioritySeat=p.seat;s.state.round.startingSeat=p.seat;advanceAbilityPhase(s.state,'battle',round+1);
 }
 for(const clientId of ['seat-'+p.seat,'seat-'+other.seat,'watcher']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  await page.addInitScript(c=>window.connection=c,{wsBaseUrl:'ws://127.0.0.1:'+port,roomId:rid,clientId,reconnectToken:room.getIssuedCredential(clientId)});
  await page.goto(vite.resolvedUrls.local[0]);await page.waitForSelector('.v3-table-root');
  if(clientId==='seat-'+p.seat){
    const tab=page.getByRole('tab',{name:/御主/}).first(); await tab.click();
    if(stage!=='removed'){assert(await page.getByText(label,{exact:true}).count()>0); await page.getByText(label,{exact:true}).first().click(); await page.getByRole('dialog',{name:'检视卡牌：'+label}).waitFor({timeout:3500}); }
    else assert.equal(await page.getByText(label,{exact:true}).count(),0);
  }else{
    await page.getByRole('button',{name:/查看 奥尔加玛丽.*的情报档案/}).first().click();
    const intel=page.getByRole('dialog',{name:'当期公开情报档案'});const source=intel.getByText(label,{exact:true});
    if(stage==='removed'){assert.equal(await source.count(),0);}
    else {await source.first().click(); await page.getByRole('dialog',{name:'检视卡牌：'+label}).waitFor({timeout:3500});}
  }
  if(stage!=='removed'){
    const inspection=page.getByRole('dialog',{name:'检视卡牌：'+label});
    assert((await inspection.innerText()).includes(stage==='opening'?'未激活':'已激活'));
    assert((await inspection.innerText()).includes('归寂'));
  }
  console.log(stage,clientId,'OK');await page.close();
 }
}
} finally {await browser?.close();await vite?.close();await server.close();}
