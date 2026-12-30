// Run from repository root with node --import tsx e2e/table-effects-live.mjs <skill|np|response|decline|chain-response>
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const scenario=process.argv[2];
assert(['skill','np','response','decline','chain-response'].includes(scenario));

import {assignDeploymentTerrain} from '../packages/rules/src/ability/terrain-state.ts';
import {createMatchServer} from '../apps/server/src/match-server.ts';
import {advanceAbilityPhase,initializeAbilityRuntime} from '@fd/rules';
import {createServer} from 'vite';
import {chromium} from 'playwright';
async function main(useFirstResponse=false){
const out='artifacts/table-effects/'+scenario+(useFirstResponse?'-first-use':'');
mkdirSync(out,{recursive:true});
const server=createMatchServer(), port=await server.listen(0);
const id='duel';
const chainResponse=scenario==='chain-response';
const response=['response','decline'].includes(scenario);
server.hub.createRoom({roomId:id,hostClientId:'host-interaction',seed:20260904,startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya',response?'master.darnic':'master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.artoriac',response?'servant.artoria-alt':'servant.drake','servant.achilles',response?'servant.drake':'servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
const room=server.hub.getRoom(id);
    room.joinRoom({ clientId: 'observer-interaction', displayName: 'Interaction Observer', role: 'player' });
    room.selectSeat('host-interaction', 1);
    room.selectSeat('observer-interaction', 2);
    room.selectEventPool('host-interaction', 'event-set.midsummer');
    room.startMatch('host-interaction');
    const session = room.session;
    const state = session.state;

for(let i=0;i<12&&state.round.activePhase==='round_start';i++){
 const id=session.projectToClientState('p1').priorityPlayerId;
 const acts=session.getPlayerView(id).legalActions,t=acts.find(a=>a.type==='choose_target');
 const action=t?{type:'choose_target',decisionId:t.decisionId,selectedIds:t.candidates.slice(0,t.min)}:acts.find(a=>a.type==='decline_this_window');
 if(!action||!session.dispatchPlayerAction(id,action).ok)throw Error('opening');
}
state.round.activePhase='action';state.round.prioritySeat=1;state.eventPlacements=[];state.currentSituationModifiers=[];
state.modeState.cardPlayForbids=[];state.modeState.closedLocations=[];
for(const [i,p] of state.players.entries())p.locationId=['miyama_town','miyama_town','magic_workshop','shinto','recon','magic_workshop','shinto'][i];
// Bounded scene setup only. Browser commands below go through the real dispatch path.
const actor=state.players.find(p=>p.servantCardId===(response?'servant.artoria-alt':'servant.drake'));state.round.prioritySeat=actor.seat;actor.mana=12;actor.locationId='miyama_town';
function actions(){return session.getPlayerView(actor.id).legalActions}
function send(a){if(!a)throw Error('missing action');const r=session.dispatchPlayerCommand(actor.id,a);if(!r.ok)throw Error(JSON.stringify(r.rejection))}
const skip=actions().find(a=>a.type==='skip_normal_move');if(skip&&!chainResponse)send(skip);
const np=scenario==='np';
if(chainResponse){
 const pack=state.abilityRuntime.pack;
 actor.servantCardId='servant.okita-alt';
 state.cards=[
  {instanceId:'okita-chain-source',definitionId:'servant.okita-alt.skill.sc-okita-alt-1',ownerPlayerId:actor.id,controllerPlayerId:actor.id,zone:'attack_area',visibility:{scope:'public'}},
  {instanceId:'okita-trigger-1',definitionId:'basic.strength.3',ownerPlayerId:actor.id,controllerPlayerId:actor.id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:actor.id}},
  {instanceId:'okita-trigger-2',definitionId:'basic.agility.2',ownerPlayerId:actor.id,controllerPlayerId:actor.id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:actor.id}},
 ];
 delete state.abilityRuntime;
 initializeAbilityRuntime(state,pack);
 state.abilityRuntime.cardState['okita-chain-source']={active:true,faceDown:false,playedRound:1,paidManaOnPlay:2};
 state.round={roundNumber:1,activePhase:'action',prioritySeat:actor.seat,startingSeat:actor.seat};
 state.modeState={actionTurns:{version:1,round:1,byPlayer:{[actor.id]:{movement:'skipped',regularPlay:'pending'}}}};
 for(const id of ['okita-trigger-1','okita-trigger-2'])send({type:'stage_attack_card',cardInstanceId:id});
 send({type:'confirm_staged_attack'});
}else if(response){
 // P07 checks the real paid attack and frozen participants of this battlefield.
 // Do not seed a round-wide cost array or fabricate the result event.
 const npId=actor.id+'-servant.artoria-alt.skill.sc-artoria-alt-1';
 send(actions().find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===npId&&!a.faceDown));
 send(actions().find(a=>a.type==='stage_attack_card'&&a.faceDown&&
   session.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand')));
 send({type:'confirm_staged_attack'});
 const paid=session.state.abilityRuntime.cardState[npId]?.paidManaOnPlay;
 assert(Number.isSafeInteger(paid)&&paid>=0&&paid<4,'the fixture must earn exactly the base Noble Bloom point');
 assert.equal(actor.masterCardId,'master.darnic','the response actor must be dealt the real master at opening');
 advanceAbilityPhase(session.state,'battle',session.state.round.roundNumber);
 session.resolveBattlePhase();
 assert(actions().some(a=>a.type==='resolve_response'&&a.abilityId==='darnic.s1a.soul-eater-win'),
   'a native battlefield win must open the actor’s post-battle response');
}else{
send(actions().find(a=>a.type==='stage_attack_card'&&a.cardInstanceId.endsWith(np?'sc-drake-2':'sc-drake-1')));
send(actions().find(a=>a.type==='stage_attack_card'&&!a.faceDown&&session.state.cards.find(c=>c.instanceId===a.cardInstanceId)?.zone==='hand'));
send({type:'confirm_staged_attack'});
if(np){session.state.players[0].locationId='magic_workshop';session.state.round.activePhase='battle'; session.state.round.prioritySeat=2}
}
assert.equal(actor.id,'p2');
if(np){
 // The optional fifth field is explicitly enabled in this bounded scene.
 state.locationConfig.enabledLocationIds.push('moon_holy_grail');
 // Both terrain slots already occupied. The arriving player does not inherit a bonus.
 const holders=session.state.players.filter(p=>p.locationId==='shinto');
 assert.equal(holders.length,2);
 for(const [i,p] of holders.entries())assert.equal(assignDeploymentTerrain(session.state,p.id,'shinto',[0,1]),i);
}
const errors=[];
const vite=await createServer({root:'apps/client',server:{port:Number(process.env.FD_TABLE_VITE_PORT??5276),strictPort:true,host:'127.0.0.1'},plugins:[{name:'duel',enforce:'pre',transform(code,path){
if(path.endsWith('/src/main.tsx'))return `
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {RemoteMatchRoomClient} from './state/match-room-client'
import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'
import './App'
const client=new RemoteMatchRoomClient(window.connection)
function Screen(){
const [p,set]=useState(null)
useEffect(()=>{const off=client.subscribe(m=>{if(m.type==='server:projection'){window.snap=m.projection;set(m.projection)} else if(m.type==='server:error')console.error(m.message)});client.connect();return off},[])
return p?<V3LiveRuntimeTable initialEventPoolId="event-set.midsummer" remoteClient={client} remoteProjection={p}/>:null}
createRoot(document.getElementById('root')).render(<Screen/>)`
}}]});
await vite.listen();
const browser=await chromium.launch();
try{
const submitted=[[],[]];
const observedResponseNodes=[new Set(),new Set()];
const observedResponseSources=[new Set(),new Set()];
const observedResponseFrames=[[],[]];
const pages=await Promise.all(['observer-interaction','host-interaction'].map(async(clientId,i)=>{
const p=await browser.newPage({viewport:{width:1600,height:900},
  ...(process.env.FD_TABLE_VIDEO === '1' ? {recordVideo:{dir:out,size:{width:1600,height:900}}} : {})});
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))console.log(m.text().slice(0,150))});
await p.addInitScript(c=>window.connection=c,{wsBaseUrl:'ws://127.0.0.1:'+port,roomId:id,clientId,reconnectToken:room.getIssuedCredential(clientId)});
p.on('websocket',ws=>{
  ws.on('framereceived',frame=>{
    const msg=JSON.parse(String(frame.payload));
    if(msg.type==='server:error')errors.push(msg.message);
    if(chainResponse && msg.type==='server:projection'){
      const view=msg.projection.match?.view;
      for(const node of view?.activeChain?.nodes??[]){
        if(node.kind==='response'){
          observedResponseNodes[i].add(node.nodeId);
          observedResponseFrames[i].push({revision:view.revision,node,
            // Only the actor's own ordered WS stream establishes whether its
            // decline/response was sent before the arriving projection.
            commands:i===0?submitted[0].map(m=>m.command):[]});
        }
      }
      if(view?.responseWindow)observedResponseSources[i].add(view.responseWindow.sourceCardInstanceId);
    }
  });
  ws.on('framesent',frame=>{
    const msg=JSON.parse(String(frame.payload));
    if(msg.type==='client:dispatch_command')submitted[i].push(msg);
  });
});
await p.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
await p.waitForSelector('.v3-table-root',{timeout:30000});
await p.evaluate(()=>{
  window.renderedChainOutcomes=[];
  window.renderedLocationCues=[];
  const locationCue='.chain-exact-hit[data-hit-kind="location"]';
  new MutationObserver(records=>{
    for(const record of records) for(const node of record.addedNodes){
      if(!(node instanceof HTMLElement))continue;
      for(const cue of [...(node.matches(locationCue)?[node]:[]),...node.querySelectorAll(locationCue)]){
        const rect=cue.getBoundingClientRect();
        const place=[...document.querySelectorAll('.v3-loc-card[data-location-id]')].find(el=>{
          const anchor=el.getBoundingClientRect();
          return ['left','top','width','height'].every(key=>Math.abs(anchor[key]-rect[key])<2);
        });
        window.renderedLocationCues.push({revision:window.snap.match.view.revision,
          locationId:place?.dataset.locationId,narration:document.querySelector('.fd-beat')?.textContent});
      }
      const markers=[...(node.matches('[data-chain-outcome]')?[node]:[]),...node.querySelectorAll('[data-chain-outcome]')];
      for(const marker of markers)window.renderedChainOutcomes.push({
        status:marker.dataset.chainOutcome,revision:window.snap.match.view.revision,
      });
    }
  }).observe(document.querySelector('.v3-table-root'),{childList:true,subtree:true});
});
return p}));

const [a,b]=pages;
const evidence=[];
const chainRows=async p=>p.evaluate(()=>{
  const match=window.snap.match;
  const view=match.view;
  const active=view.activeChain;
  return {
    chainId:active?.chainId??null,
    resolving:active?.resolvingNodeId??null,
    nodes:active?.nodes??[],
    windows:match.interactionWindows?.map(w=>({id:w.id,chainId:w.chainId,nodeId:w.nodeId,parentNodeId:w.parentNodeId}))??[],
    terminals:(match.recentVisualEvents??[]).filter(e=>e.kind==='chain_node_updated'),
    latestSeq:match.latestVisualEventSeq??null,
    rendered:[...document.querySelectorAll('[data-chain-node-id]')].map(n=>({
      id:n.getAttribute('data-chain-node-id'),
      parent:n.getAttribute('data-parent-node-id'),
      status:n.getAttribute('data-chain-status'),
      current:n.getAttribute('aria-current')==='step',
    })),
  };
});
const get=async p=>p.evaluate(()=>{const v=window.snap.match.view; const user=v.players.find(p=>p.id==='p2');return {
  revision:v.revision,waiting:v.waitingLabel,targets:v.pendingDecision?.candidates,window:v.responseWindow?.kind,
  vp:user.vp,mana:user.mana,location:user.locationId,attacks:v.cards.filter(c=>c.controllerPlayerId==='p2'&&c.zone==='attack_area').length
}});
const before=await get(a);
console.log('recording-baseline',await a.evaluate(()=>performance.now()));
async function capture(tag,revision){
 await Promise.all(pages.map(p=>p.waitForFunction(r=>window.snap.match.view.revision>=r,revision,{timeout:6000})));
 await a.waitForTimeout(tag==='done'?450:1050);
 const [own,other]=await Promise.all(pages.map(get));
 console.log(tag,own,other);
 assert.equal(own.revision,revision);
 assert.equal(other.revision,revision);
 assert.equal(own.vp,other.vp);
 assert.equal(own.location,other.location);
 assert.equal(own.attacks,other.attacks);
 assert(!other.targets && !other.window);
 if(tag==='done'){
   assert.equal(other.waiting,undefined);
   // Read the receipt when it was actually rendered: the approximately one-second
   // cue can expire before slow browser screenshot work finishes.
   await a.waitForFunction(({status,revision})=>window.renderedChainOutcomes.some(
     event=>event.status===status&&event.revision===revision),
   {status:scenario==='decline'?'declined':'resolved',revision},{timeout:6000});
 }
 if(own.targets||own.window){
   assert.equal(other.waiting,'等待响应结算');
   assert.equal(await b.locator('.table-chain button').count(),0);
   assert.equal(await b.locator('.v3-ability-candidates button').count(),0);
   assert.equal(await a.locator('.table-chain.is-noble').count(),np?1:0);
 }
 if(own.targets||own.window)
   assert.match(await b.locator('.table-chain .chain-step b').first().textContent(),/对手正在抉择/);
 const viewerRows=await Promise.all(pages.map(chainRows));
 const [mine,peer]=viewerRows;
 evidence.push({tag,revision,mine,peer});
 for(const p of pages)assert.equal(await p.getByText('待结算',{exact:true}).count(),0);
 if(tag==='pending'){
   assert.match(mine.chainId,/^chain:\d+$/);
   assert.equal(peer.chainId,mine.chainId);
   const step=mine.nodes.find(n=>n.nodeId===mine.resolving);
   assert(step?.parentNodeId && step.kind==='decision');
   const parent=mine.nodes.find(n=>n.nodeId===step.parentNodeId);
   assert.equal(parent?.kind,'action');
   assert(mine.nodes.indexOf(parent)<mine.nodes.indexOf(step));
   assert.equal(peer.nodes.find(n=>n.nodeId===step.nodeId)?.parentNodeId,step.parentNodeId);
   assert.equal(peer.nodes.find(n=>n.nodeId===step.nodeId)?.windowId,undefined);
   assert(!peer.windows.some(w=>w.nodeId===step.nodeId));
   assert(mine.rendered.some(n=>n.id===step.nodeId && n.parent===step.parentNodeId));
   assert(mine.rendered.some(n=>n.id===mine.resolving && n.current));
   assert(peer.rendered.some(n=>n.id===step.nodeId));
   // Pending choices are previews only; the committed-hit cue may not render yet.
   assert.equal(await a.locator('.chain-exact-hit').count(),0);
   assert.equal(await b.locator('.chain-exact-hit').count(),0);
   assert.equal(await b.locator('.v3-ability-candidates button').count(),0);
   const candidates=await a.evaluate(()=>window.snap.match.view.pendingDecision?.candidates??[]);
   for(const id of candidates){
     assert(!await b.evaluate(id=>[...document.querySelectorAll('.table-chain *')].some(e=>
       [...e.attributes].some(x=>x.value===id)),id),'Opposing chain leaks candidate value');
   }
 }
 if(chainResponse && (tag==='start'||tag==='second-response')){
   assert.match(mine.chainId,/^chain:\d+$/);
   assert.equal(peer.chainId,mine.chainId);
   const rows=mine.nodes.filter(n=>n.kind==='response');
   // The next formal on-play callback is evaluated only after the first
   // response settles. Do not project a hypothetical second response.
   assert.equal(rows.length,tag==='start'?1:2);
   const root=mine.nodes.find(n=>n.kind==='action');
   assert(root);
   assert.equal(rows[0].parentNodeId,root.nodeId);
   const focused=rows[tag==='start'?0:1];
   assert.equal(focused.status,'waiting');
   assert.equal(focused.actorPlayerId,'p2');
   assert(focused.windowId);
   assert.equal(peer.nodes.filter(n=>n.kind==='response').length,rows.length);
   assert.deepEqual(mine.windows.filter(w=>w.nodeId===focused.nodeId),[
     {id:focused.windowId,chainId:mine.chainId,nodeId:focused.nodeId,parentNodeId:focused.parentNodeId},
   ]);
   assert.equal(mine.windows.length,1,'only the current response is actionable');
   assert.equal(peer.windows.length,0);
   if(tag==='second-response'){
     const first=evidence.find(e=>e.tag==='start').mine;
     const previous=first.nodes.find(n=>n.kind==='response');
     assert.equal(mine.chainId,first.chainId);
     assert.equal(rows[0].nodeId,previous.nodeId);
     assert.equal(rows[0].sourceCardInstanceId,'okita-trigger-1');
     assert.equal(rows[0].status,'declined');
     assert.notEqual(focused.nodeId,previous.nodeId);
     // This serial callback is reached by the committed first decline, rather
     // than materializing both sibling offers before either one resolves.
     assert.equal(focused.parentNodeId,previous.nodeId);
     const peerPrevious=peer.nodes.find(n=>n.nodeId===previous.nodeId);
     assert(peerPrevious);
     assert.equal(peerPrevious.parentNodeId,previous.parentNodeId);
     assert.equal(peerPrevious.windowId,undefined);
     assert.equal(peerPrevious.abilityId,undefined);
     assert.equal(peerPrevious.actorPlayerId,undefined);
     assert.equal(peerPrevious.sourceCardInstanceId,undefined);
   }
   assert.equal(focused.nodeId,mine.resolving);
   assert.equal(focused.sourceCardInstanceId,tag==='start'?'okita-trigger-1':'okita-trigger-2');
   const peerFocused=peer.nodes.find(n=>n.nodeId===focused.nodeId);
   assert(peerFocused);
   assert.equal(peerFocused.parentNodeId,focused.parentNodeId);
   assert.equal(peerFocused.windowId,undefined);
   assert.equal(peerFocused.abilityId,undefined);
   assert.equal(peerFocused.actorPlayerId,undefined);
   assert.equal(peerFocused.sourceCardInstanceId,undefined);
   assert(mine.rendered.some(n=>n.id===focused.nodeId && n.parent===focused.parentNodeId && n.current));
   assert(peer.rendered.some(n=>n.id===focused.nodeId && n.parent===focused.parentNodeId));
   if(tag==='second-response'){
     const ownDecline=mine.terminals.find(n=>n.nodeId===rows[0].nodeId && n.resolutionStatus==='declined');
     assert(ownDecline,'Responding seat must see its committed decline');
     const decline=peer.terminals.find(n=>n.nodeId===rows[0].nodeId && n.resolutionStatus==='declined');
     if(decline)assert.equal(decline.actorPlayerId,undefined,'Decline must not identify the private responder');
   }
 }
 if(tag==='done'){
   assert.equal(mine.chainId,null);
   assert.equal(peer.chainId,null);
   const pending=evidence.find(e=>e.tag==='pending');
   const status=scenario==='decline'?'declined':'resolved';
   const final=mine.terminals.filter(t=>t.resolutionStatus===status &&
     (pending ? t.chainId===pending.mine.chainId : t.seq>(evidence[0].mine.latestSeq??0)));
   assert(final.length>0,'Server must send terminal status after activeChain disappears');
   if(pending){
     const parent=pending.mine.nodes.find(n=>n.kind==='action');
     assert(final.some(e=>e.nodeId===parent?.nodeId));
     const privateDecision=pending.mine.nodes.find(n=>n.nodeId===pending.mine.resolving);
     const peerPrivateTerminal=peer.terminals.find(e=>e.nodeId===privateDecision?.nodeId);
     if(peerPrivateTerminal){
       assert.equal(peerPrivateTerminal.effectOutcome,undefined);
       assert.equal(peerPrivateTerminal.targetCardInstanceIds,undefined);
       assert.equal(peerPrivateTerminal.affectedLocationIds,undefined);
     }
     // A public action may close through a private child; the peer must clear the
     // wait without reconstructing a result that was not authorized for its view.
     const peerParent=peer.terminals.find(e=>e.nodeId===parent?.nodeId);
     if(peerParent)assert.equal(peerParent.resolutionStatus,'resolved');
   }
   if(np){
     const movement=final.find(e=>e.effectOutcome==='applied' && e.abilityCategory==='noble_phantasm' &&
       e.affectedLocationIds?.includes('miyama_town') && e.affectedLocationIds?.includes('shinto'));
     assert(movement,'real Drake move must have source-bound origin and landing');
     // Raw receipt authority is checked above. The visual play follows the
     // narration queue, not receipt arrival; observe the exact location pair.
     await a.waitForFunction(({revision,locations})=>{
       const seen=new Set(window.renderedLocationCues.filter(cue=>cue.revision===revision &&
         cue.narration?.includes('效果结算')).map(cue=>cue.locationId));
       return locations.every(id=>seen.has(id));
     },{revision,locations:['miyama_town','shinto']},{timeout:8000});
     assert.equal(await b.locator('.chain-exact-hit[data-hit-kind="location"]').count(),0,
       'peer must not receive a precise cue for a private chain terminal');
   }
   if(chainResponse){
     const first=evidence.find(e=>e.tag==='start').mine;
     const lastOffer=useFirstResponse?first:evidence.find(e=>e.tag==='second-response').mine;
     const firstNode=first.nodes.find(n=>n.kind==='response');
     const resolvedNode=lastOffer.nodes.find(n=>n.nodeId===lastOffer.resolving);
     const resolved=mine.terminals.filter(e=>e.nodeId===resolvedNode.nodeId && e.resolutionStatus==='resolved');
     assert.equal(resolved.length,1,'the actually used response terminates exactly once');
     assert.equal(resolved[0].cardInstanceId,useFirstResponse?'okita-trigger-1':'okita-trigger-2');
     assert.equal(resolved[0].responseCardInstanceId,'okita-chain-source');
     assert.equal(resolved[0].chainId,first.chainId);
     const peerResolution=peer.terminals.find(e=>e.nodeId===resolvedNode.nodeId);
     if(peerResolution?.responseCardInstanceId)assert.equal(peerResolution.responseCardInstanceId,'okita-chain-source');
     if(!useFirstResponse){
       const declined=mine.terminals.filter(e=>e.nodeId===firstNode.nodeId && e.resolutionStatus==='declined');
       assert.equal(declined.length,1,'the actually declined response terminates exactly once');
       assert.equal(declined[0].chainId,first.chainId);
       assert.equal(declined[0].cardInstanceId,'okita-trigger-1');
     }else{
       // Resolving the first offer closes Okita's source. Both attacks were
       // committed, but the second callback must not create a response.
       assert(!mine.terminals.some(e=>e.cardInstanceId==='okita-trigger-2' && e.responseCardInstanceId));
     }
     const expectedNodes=useFirstResponse?[firstNode.nodeId]:[firstNode.nodeId,resolvedNode.nodeId];
     for(const nodes of observedResponseNodes)assert.deepEqual([...nodes],expectedNodes);
     assert.deepEqual([...observedResponseSources[0]],useFirstResponse?
       ['okita-trigger-1']:['okita-trigger-1','okita-trigger-2']);
     assert.deepEqual([...observedResponseSources[1]],[]);
     const [actorFrames,peerFrames]=observedResponseFrames;
     const firstSeen=actorFrames.find(f=>f.node.nodeId===firstNode.nodeId);
     assert.deepEqual(firstSeen.commands,[]);
     if(!useFirstResponse){
       const secondSeen=actorFrames.find(f=>f.node.nodeId===resolvedNode.nodeId);
       assert.deepEqual(secondSeen.commands,[{type:'decline_this_window',windowId:firstSeen.node.windowId}],
         'second offer must first materialize after submitting the actual first decline');
     }
     // Compare projections at the same authoritative revision, not browser
     // arrival time. All private waits/declines must redact four fields even
     // if a broken peer projection were to mislabel its node status.
     const privateFields=['windowId','abilityId','actorPlayerId','sourceCardInstanceId'];
     for(const frame of peerFrames){
       const {node}=frame;
       const own=actorFrames.find(f=>f.revision===frame.revision && f.node.nodeId===node.nodeId);
       assert(own,'peer response must correspond to an actor-visible response');
       assert.equal(node.windowId,undefined,'peer never receives a response window ID');
       if(['waiting','declined'].includes(own.node.status)||['waiting','declined'].includes(node.status)){
         for(const key of privateFields)assert.equal(node[key],undefined,`private response leaks ${key}`);
       }else{
         // A committed use of the already-public Okita card may expose the
         // authorized response during its next choice. Do not forbid that.
         const offered=actorFrames.find(f=>f.node.nodeId===node.nodeId);
         assert(own.commands.some(c=>c.type==='resolve_response' && c.windowId===offered.node.windowId));
         for(const key of privateFields)if(node[key]!==undefined)assert.equal(node[key],own.node[key]);
       }
     }
     const r=session.state.abilityRuntime;
     assert.equal(r.cardState['okita-chain-source'].active,false);
     assert.equal(r.responseWindows.length,0);
     assert.equal(r.pendingDecision,undefined);
     assert.equal(r.pendingCurseGuardPlayQueue,undefined);
     const facts=r.attackPlayFacts.filter(f=>f.instanceId==='okita-trigger-1'||f.instanceId==='okita-trigger-2');
     assert.equal(facts.length,2);
     for(const id of ['okita-trigger-1','okita-trigger-2']){
       const cardFacts=facts.filter(f=>f.instanceId===id);
       assert.equal(cardFacts.length,1,'each physical attack was formally played exactly once');
       assert.equal(cardFacts[0].playerId,'p2');
       assert.equal(cardFacts[0].round,session.state.round.roundNumber);
       assert.equal(cardFacts[0].faceDown,false);
     }
   }
   const ids=mine.terminals.map(e=>e.eventId);
   assert.equal(new Set(ids).size,ids.length);
 }
 await Promise.all(pages.map((p,i)=>p.screenshot({path:out+'/'+tag+i+'.png'})));
 if((chainResponse && tag==='second-response') || (np && tag==='pending')){
   await Promise.all(pages.map((p,i)=>p.locator('.table-chain').first().screenshot({path:out+'/chain-seat-'+i+'.png'})));
 }
 return own;
}
await capture('start',before.revision);
if(response)assert.equal(await a.locator('.v3-ability-window__source').count(),0);
await a.waitForTimeout(700);
// Count across the whole table, never silently pick the first duplicate.
async function submitOnce(type, cardId, visibleSourceName) {
 const selector='button[data-table-submit="'+type+'"]';
 const controlFor=page=>visibleSourceName
   ? page.locator(selector).and(page.getByRole('button',{name:visibleSourceName}))
   : page.locator(selector);
 const control=controlFor(a);
 await control.waitFor({state:'visible',timeout:4000});
 assert.equal(await control.count(),1,'unique actor submit: '+type);
 assert.equal(await controlFor(b).count(),0,'no peer submit: '+type);
 const revision=(await get(a)).revision;
 const actorCount=submitted[0].length;
 const peerCount=submitted[1].length;
 await control.click({timeout:4000});
 await Promise.all(pages.map(p=>p.waitForFunction(r=>window.snap.match.view.revision>=r,revision+1,{timeout:6000})));
 const settledRevision=(await get(a)).revision;
 // A genuine battle response can also advance engine-managed phase steps before
 // the next projection. The WebSocket assertions below still require one command.
 if(!response)assert.equal(settledRevision,revision+1,'one accepted runtime revision: '+type);
 else assert(settledRevision>revision,'response advances the authoritative projection');
 assert.equal(submitted[0].length,actorCount+1,'one command was sent: '+type);
 assert.equal(submitted[0][actorCount].command.type,type);
 if(cardId)assert.equal(submitted[0][actorCount].command.cardInstanceId,cardId);
 assert.equal(submitted[1].length,peerCount,'peer did not submit');
 return settledRevision;
}
let settledResponseRevision;
if(chainResponse){
 if(!useFirstResponse){
   await submitOnce('decline_this_window');
   const second=await capture('second-response',before.revision+1);
   assert(second.window);
 }
 await submitOnce('resolve_response','okita-chain-source');
 const after=await get(a);
 assert(after.targets?.length,'Okita must open the native attribute choice');
 await a.locator('.v3-ability-candidates button').first().click({timeout:3000});
 await submitOnce('choose_target');
 assert.deepEqual(submitted[0].map(m=>m.command.type),useFirstResponse?
   ['resolve_response','choose_target']:['decline_this_window','resolve_response','choose_target']);
 assert.deepEqual(submitted[1],[]);
}else if(response){
 settledResponseRevision=await submitOnce(scenario==='decline'?'decline_this_window':'resolve_response');
}else{
 const cardId='p2-servant.drake.skill.'+(np?'sc-drake-2':'sc-drake-1');
 assert(actions().some(action=>action.type==='activate_ability'&&action.cardInstanceId===cardId),'seeded activation must be legal');
 const source=state.cards.find(card=>card.instanceId===cardId);
 const visibleSourceName=state.abilityRuntime.pack.cards[source?.definitionId]?.name;
 assert(visibleSourceName,'the actor can use the existing visible card label');
 // Ordinary abilities start collapsed. Only the player opens this panel; private
 // data attributes are not a test API. The recorder below still proves the card id.
 const launch=a.locator('[data-console-state="S0"] .v3-right-log__expand-btn');
 await launch.click();
 await a.locator('[data-console-state="S1"]').waitFor();
 assert.equal(submitted[0].length,0,'opening the console never submits an action');
 await submitOnce('activate_ability',cardId,visibleSourceName);
 const pending=await capture('pending',before.revision+1);
 assert(pending.targets?.length);
 if(np)await a.locator('[data-location-id="shinto"] .v3-loc-card__zh').click({timeout:3000});
 else await a.locator('.v3-ability-candidates button').first().click({timeout:3000});
 await capture('choice',before.revision+1);
 assert.equal(await a.locator('.v3-cand-chip.is-picked').count(),1);
 await submitOnce('choose_target');
}
if(chainResponse) await a.waitForFunction(() => !window.snap.match.view.pendingDecision && !window.snap.match.view.responseWindow,{},{timeout:6000});
const finalRevision=chainResponse?(await get(a)).revision:response?settledResponseRevision:before.revision+2;
const done=await capture('done',finalRevision);
assert(!done.targets&&!done.window);
// A completed interaction restores each viewer's own resting layout. Inspect
// the guide deliberately instead of relying on the old always-open side panel.
const beforeGuideCheck=submitted.map(list=>list.length);
const actorExpand=a.locator('.v3-right-log__expand-btn');
if(await actorExpand.count()) await actorExpand.click();
await a.locator('[data-console-state="S1"]').waitFor();
const journal = await a.locator('.table-guide').textContent();
console.log('操作引导',journal);
// Commands and decisions are verified by transport/chain assertions above, not UI debug labels.
const operationOnly = /本轮操作|提交选择|发动响应|放弃响应/;
assert.doesNotMatch(journal,operationOnly,'actor guide only presents gameplay feedback');
if(scenario==='skill') assert.match(journal,/魔力\s*[−-]\d+/,'show the actually applied mana effect');
const peerExpand=b.locator('[data-console-state="S0"] .v3-right-log__expand-btn');
assert.equal(await peerExpand.count(),1,'peer was not auto-opened by the actor settlement');
await peerExpand.click();
await b.locator('[data-console-state="S1"]').waitFor();
assert.doesNotMatch(await b.locator('.table-guide').innerText(),operationOnly,'peer guide does not show operation labels');
assert.deepEqual(submitted.map(list=>list.length),beforeGuideCheck,'opening guides must not send commands');
if(response)assert.equal(done.mana,scenario==='decline'?before.mana+2:6);
else if(np)assert.equal(done.location,'shinto');
else if(!chainResponse)assert.equal(done.attacks,before.attacks+1);
await a.waitForTimeout(1300);
if(np){
 assert.deepEqual(await b.evaluate(()=>window.renderedLocationCues),[],
   'peer must never render a precise location cue for the private chain terminal');
 for(const page of [a,b]){
   const place=page.locator('[data-location-id="shinto"]');
   const moon=page.locator('[data-location-id="moon_holy_grail"]');
   assert.deepEqual(await moon.locator('.slot-token > span').allTextContents(),['地利 +4','地利 +2','地利 +1']);
   assert.equal(await page.locator('.v3-ground-row > .v3-loc-card').count(),4);
   assert.equal(await place.locator('.slot-token').count(),2);
   assert.equal(await place.locator('.slot-token[data-filled="true"]').count(),2);
   assert.equal(await place.locator('.slot-token[data-seat-link="p2"]').count(),0);
   await place.locator('.slot-caption').click();
   assert.match(await page.locator('.board-note').innerText(),/通常将地利计入合计威力/);
   await page.screenshot({path:out+'/board-moon-'+(page===a?'actor':'peer')+'.png'});
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('.board-note').count(),0);
 }
 assert.deepEqual(submitted.map(list=>list.length),beforeGuideCheck);
}
assert.deepEqual(errors,[]);
writeFileSync(out+'/chain-observation.json',JSON.stringify(evidence.map(e=>({
  tag:e.tag,revision:e.revision,seats:[e.mine,e.peer].map(row=>({
    chainId:row.chainId,resolving:row.resolving,latestSeq:row.latestSeq,
    nodes:row.nodes.map(n=>({id:n.nodeId,parent:n.parentNodeId,kind:n.kind,status:n.status})),
    terminals:row.terminals.map(n=>({id:n.nodeId,parent:n.parentNodeId,status:n.resolutionStatus,seq:n.seq,
      outcome:n.effectOutcome,category:n.abilityCategory,cards:n.targetCardInstanceIds?.length,locations:n.affectedLocationIds})),
  })),
})),null,2));
console.log('verified',scenario+(useFirstResponse?'-first-use':''));
for(const [i,p] of pages.entries()){const video=p.video();await p.close();if(video){await video.saveAs(out+'/seat-'+i+'.webm');await video.delete()}}
}finally{await browser.close();await vite.close();await server.close()}
}
main().then(()=>scenario==='chain-response'?main(true):undefined).catch(e=>{console.error(e);process.exit(1)})
