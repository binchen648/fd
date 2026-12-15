import assert from 'node:assert/strict';
import { readFileSync,mkdirSync } from 'node:fs';
import { createMatchServer } from '../apps/server/src/match-server.ts';
import { createServer } from 'vite';
import { chromium } from 'playwright';
const {rules}=JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8'));
const roster=Object.values(rules.characters);
const master='master.gatou', servant='servant.shakespeare', cardId=master+'.skill.ascension';
const clientForSeat=seat=>seat===1?'host':'seat-'+seat;
const server=createMatchServer();
const port=await server.listen(0);
let browser,vite;
try {
 const id='p1-ascension-audit';
 const starts=roster.filter(x=>x.id!==servant&&x.kind==='servant'&&rules.decks[x.id]?.length===12).slice(0,6).map(x=>x.id);
 let room,owner;
 for(let i=0;i<7;i++){
   const rid=id+'-'+i; const list=[...starts];list.splice(i,0,servant);
   server.hub.createRoom({roomId:rid,hostClientId:'host',seed:72,startingMasterIds:[master,...roster.filter(x=>x.id!==master&&x.kind==='master').slice(0,6).map(x=>x.id)],startingServantIds:list});
   room=server.hub.getRoom(rid);
   for(let seat=1;seat<=7;seat++){
     const c=clientForSeat(seat);
     if(seat!==1) room.joinRoom({clientId:c,displayName:c,role:'player'});
     room.selectSeat(c,seat);
   }
   room.startMatch('host');
   owner=room.session.state.players.find(p=>p.masterCardId===master&&p.servantCardId===servant);
   if(owner) break;
 }
 assert(owner,'Gatou + Shakespeare loaded from accepted pack');
 const session=room.session,state=session.state;
 for(let i=0;i<30;i++){
   const {pendingDecision:d,responseWindows:[w]}=state.abilityRuntime;
   if(!d&&!w)break;
   const result=d ? session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)})
     : session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});
   assert(result.ok,JSON.stringify(result.rejection));
 }
 owner=state.players.find(x=>x.id===owner.id);
 const peer=state.players.find(x=>x.id!==owner.id);
 state.round.activePhase='action';state.round.prioritySeat=owner.seat;
 state.eventPlacements=[];state.currentSituationModifiers=[];owner.mana=12;
 owner.locationId=peer.locationId='miyama_town';
 state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[owner.id]:{movement:'skipped',regularPlay:'pending'}}}};
 const actualSource=state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===servant+'.skill.sc-shakespeare-2');
 assert(actualSource);
 const unlock={type:'activate_ability',cardInstanceId:actualSource.instanceId,abilityId:'sc-shakespeare-2.role-reversal'};
vite = await createServer({root:'apps/client', server:{host:'127.0.0.1',port:5296,strictPort:true},
  plugins:[{name:'p1-ascension-audit',enforce:'pre',transform(_src,path){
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
 const failures=[];
 const pages=await Promise.all([owner,peer].map(async player=>{
   const clientId=clientForSeat(player.seat);
   const page=await browser.newPage({viewport:{width:1440,height:900}});
   page.on('pageerror',e=>failures.push(e.message));
   await page.addInitScript(c=>window.connection=c,{wsBaseUrl:'ws://127.0.0.1:'+port,roomId:room.getProjection(clientId).roomId,clientId,reconnectToken:room.getIssuedCredential(clientId)});
   await page.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
   await page.waitForSelector('.table-ascension-token',{timeout:30000});
   await page.evaluate(()=>{
     window.pulses=0;
     new MutationObserver(records=>{for(const record of records)for(const n of record.addedNodes)
        if(n instanceof HTMLElement&&n.dataset.vfx==='ascension')window.pulses++;
     }).observe(document.body,{childList:true,subtree:true});
   });
   return page;
 }));
 const [a,b]=pages;
 const send=async command=>{
   const next=await a.evaluate(command=>{
     const revision=window.snap.match.view.revision;
     window.auditTransport.send({type:'client:dispatch_command',expectedRevision:revision,requestId:'ascension-'+revision,command});
     return revision+1;
   },command);
   for(const p of pages)await p.waitForFunction(n=>window.snap.match.view.revision>=n,next,{timeout:10000});
 };
 const hasFace=p=>p.evaluate(id=>window.snap.match.view.cards.some(c=>c.definitionId===id),cardId);
 assert.equal(await a.getByText('未解锁',{exact:true}).count(),1);
 assert.equal(await b.getByText('未解锁',{exact:true}).count(),1);
 assert.equal(await hasFace(b),false);
 await send(unlock);
 const ready=a.getByRole('button',{name:/查看升华技 豪快战意，可发动/});
 try { await ready.waitFor({timeout:6000}); } catch(e) { console.error(await a.evaluate(id=>({error:window.auditError,who:window.snap.viewer,face:window.snap.match.view.cards.find(c=>c.definitionId===id),skill:document.querySelector('.table-ascension-slot')?.innerHTML,actions:window.snap.match.view.legalActions,rev:window.snap.match.view.revision,waiting:window.snap.match.view.waitingLabel}),cardId));throw e; }
 assert.equal(await hasFace(a),true);assert.equal(await hasFace(b),false);
 assert.equal(await a.evaluate(()=>window.pulses),0);
 await ready.click();
 const inspect=a.getByRole('dialog',{name:'检视卡牌：豪快战意'});
 await inspect.waitFor();
 assert.match(await inspect.textContent(),/令咒/);
 mkdirSync('artifacts/table-p1-ascension',{recursive:true});
 await a.screenshot({path:'artifacts/table-p1-ascension/owner-ready.png'});
 await b.screenshot({path:'artifacts/table-p1-ascension/peer-private.png'});
 await a.getByRole('button',{name:'关闭卡牌检视'}).click();
 const basic=state.cards.find(c=>c.ownerPlayerId===owner.id&&c.zone==='hand'&&state.abilityRuntime.pack.cards[c.definitionId]?.cardType==='basic_attack');
 assert(basic);
 const asc=state.cards.find(c=>c.definitionId===cardId);assert(asc&&asc.generatedBy===actualSource.instanceId);
 await send({type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:true});
 await send({type:'stage_attack_card',cardInstanceId:asc.instanceId});
 assert.equal(await a.evaluate(()=>window.pulses),0);
 await send({type:'confirm_staged_attack'});
 await a.getByRole('button',{name:/查看升华技 豪快战意，已使用/}).waitFor();
 await a.waitForFunction(()=>window.pulses===1);
 assert.equal(await hasFace(b),true);
 assert.equal(await b.getByText('未解锁',{exact:true}).count(),1);
 assert.equal(await b.evaluate(()=>window.pulses),0,'A newly public face alone is not a spectator activation receipt');
 await a.screenshot({path:'artifacts/table-p1-ascension/owner-consumed.png'});
 assert.deepEqual(failures,[]);
 console.log('Gatou/Shakespeare via two real WebSockets: locked -> private ready -> inspect printed rules -> staged (no pulse) -> confirmed used (one pulse), peer redaction -> public face');
} finally { await browser?.close();await vite?.close();await server.close(); }
