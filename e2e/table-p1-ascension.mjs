import assert from 'node:assert/strict';
import { readFileSync,mkdirSync } from 'node:fs';
import { createMatchServer } from '../apps/server/src/match-server.ts';
import { concealServantForRound } from '../packages/rules/src/ability/owner-self-mechanics.ts';
import { createServer } from 'vite';
import { chromium } from 'playwright';
const {rules}=JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8'));
const roster=Object.values(rules.characters);
const paidRulerAudit=process.argv.includes('--ruler-paid');
const moonArtAudit=process.argv.includes('--moon-art-layout');
const boardEventAudit=moonArtAudit || process.argv.includes('--board-events');
const trueNameAudit=process.argv.includes('--true-name');
const aliceRewardAudit=process.argv.includes('--alice-reward');
const laneAudit=process.argv.includes('--alice-amor') || paidRulerAudit || boardEventAudit || trueNameAudit || aliceRewardAudit;
const master=laneAudit?'master.alice':'master.gatou', servant=trueNameAudit?'servant.artoriac':laneAudit?'servant.amor':'servant.shakespeare', cardId=master+'.skill.ascension';
const folder='artifacts/table-p1-ascension'+(moonArtAudit?'/moon-art-layout':paidRulerAudit?'/ruler-paid':boardEventAudit?'/board-events':trueNameAudit?'/true-name':aliceRewardAudit?'/alice-reward':laneAudit?'/alice-amor':'');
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
   server.hub.createRoom({roomId:rid,hostClientId:'host',seed:72,...(laneAudit?{preserveRosterOrder:true}:{}),startingMasterIds:[master,...roster.filter(x=>x.id!==master&&x.kind==='master').slice(0,6).map(x=>x.id)],startingServantIds:list});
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
 assert(owner,master+' + '+servant+' loaded from accepted pack');
 room.joinRoom({clientId:'watcher',displayName:'watcher',role:'spectator'});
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
 if(boardEventAudit){
   state.locationConfig.enabledLocationIds.push('moon_holy_grail');
   const put=(locationId,eventCardId)=>({locationId,eventCardId,victoryPoints:3,visibility:{scope:'public'}});
   state.eventPlacements=[
     put('miyama_town','event.midsummer.sea_flier'),
     put('shinto','event.witch_on_the_holy_night.road_home'),
     put('moon_holy_grail','event.moon_holy_grail.core_intrusion'),
     {...put('shinto','event.midsummer.pool_bar'),visibility:{scope:'hidden_until_trigger'}},
   ];
   state.ruleOverrides={...state.ruleOverrides,viewFaceDownEventsPlayerIds:[owner.id]};
 }
 owner.locationId=peer.locationId='miyama_town';
 state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[owner.id]:{movement:'skipped',regularPlay:'pending'}}}};
 const actualSource=state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===
   (laneAudit?'master.alice.skill.s1':servant+'.skill.sc-shakespeare-2'));
 assert(actualSource);
 const unlock={type:'activate_ability',cardInstanceId:actualSource.instanceId,abilityId:'sc-shakespeare-2.role-reversal'};
 const rulerSource=paidRulerAudit?state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='servant.amor.skill.sc-amor-1'):undefined;
 const rulerAbility=rulerSource&&state.abilityRuntime.pack.cards[rulerSource.definitionId]?.abilities.find(a=>a.effects[0]?.type==='grant_ruler_seals');
 const buddy=paidRulerAudit?state.cards.find(c=>c.ownerPlayerId===owner.id&&['hand','deck'].includes(c.zone)&&
   state.abilityRuntime.pack.cards[c.definitionId]?.cardType==='basic_attack'):undefined;
 if(paidRulerAudit){
   assert(rulerSource&&rulerAbility&&buddy);
   buddy.zone='hand';buddy.visibility={scope:'owner_only',ownerPlayerId:owner.id};
 }
if(aliceRewardAudit){
   const others=state.players.filter(p=>p.id!==owner.id);
   assert.equal(owner.id,'p1');
   assert.equal(state.battleResults.length,0);
   state.round={...state.round,roundNumber:2,activePhase:'advance',prioritySeat:owner.seat};
   for(const player of state.players)player.locationId=player.id===owner.id?'miyama_town':'magic_workshop';
   const deployed=session.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:actualSource.instanceId,abilityId:'alice.s1.deploy'});
   assert(deployed.ok,JSON.stringify(deployed.rejection));
   const pending=state.abilityRuntime.pendingDecision;
   assert(pending?.candidates.includes('shinto'));
   const placed=session.dispatchPlayerAction(owner.id,{type:'choose_target',decisionId:pending.id,selectedIds:['shinto']});
   assert(placed.ok,JSON.stringify(placed.rejection));
   state.round={...state.round,activePhase:'battle',startingSeat:others[0].seat,prioritySeat:owner.seat};
   for(const player of state.players)player.mana=2;
   others[0].locationId='miyama_town';
   others[1].locationId='shinto';
   state.modeState.terrainAssignments={miyama_town:[owner.id,others[0].id],shinto:[null,others[1].id]};
   assert(!state.abilityRuntime.pendingDecision);
   assert.equal(session.battleHistory.length,0);
 }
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
 const pages=await Promise.all([clientForSeat(owner.seat),clientForSeat(peer.seat),'watcher'].map(async clientId=>{
   const page=await browser.newPage({viewport:{width:1440,height:900}});
   page.on('pageerror',e=>{failures.push(e.message); console.error(e.message)});
   page.on('console',e=>{if(e.type()==='error')console.error(e.text())});
   await page.addInitScript(c=>window.connection=c,{wsBaseUrl:'ws://127.0.0.1:'+port,roomId:room.getProjection(clientId).roomId,clientId,reconnectToken:room.getIssuedCredential(clientId)});
   await page.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
   await page.waitForSelector('.v3-table-root',{timeout:30000});
   await page.evaluate(()=>{
     window.pulses=0;
     new MutationObserver(records=>{for(const record of records)for(const n of record.addedNodes)
        if(n instanceof HTMLElement&&n.dataset.vfx==='ascension')window.pulses++;
     }).observe(document.body,{childList:true,subtree:true});
   });
   return page;
 }));
 const [a,b,spectator]=pages;
 const send=async command=>{
   const next=await a.evaluate(command=>{
     const revision=window.snap.match.view.revision;
     window.auditTransport.send({type:'client:dispatch_command',expectedRevision:revision,requestId:'ascension-'+revision,command});
     return revision+1;
   },command);
   for(const p of pages)await p.waitForFunction(n=>window.snap.match.view.revision>=n,next,{timeout:10000});
 };
 const hasFace=p=>p.evaluate(id=>window.snap.match.view.cards.some(c=>c.definitionId===id),cardId);
 assert.equal(await a.getByLabel('御主升华',{exact:true}).count(),0);
 assert.equal(await b.getByLabel('御主升华',{exact:true}).count(),0);
 assert.equal(await hasFace(b),false);
 assert.equal(await hasFace(spectator),false);
 assert.equal(await spectator.locator('.table-ascension-token').count(),0);
 if(boardEventAudit){
   for(const page of pages) {
     for (const [place, id] of [
       ['miyama_town','event.midsummer.sea_flier'],
       ['shinto','event.witch_on_the_holy_night.road_home'],
       ['moon_holy_grail','event.moon_holy_grail.core_intrusion'],
     ]) {
       const original=page.locator(`[data-location-id="${place}"] .v3-event-banner__thumb img[src$="/${id}.png"]`);
       await original.waitFor({state:'visible'});
       await original.evaluate(img => img.decode());
       assert.equal(await original.evaluate(img=>img.naturalWidth>24),true);
     }
     const backdrop=page.locator('[data-location-id="moon_holy_grail"] > img.v3-loc-card__bg[src$="/moon-cell-back.png"]');
     await backdrop.waitFor({state:'visible'});
     await backdrop.evaluate(img=>img.decode());
     assert.equal(await backdrop.evaluate(img=>img.naturalWidth>64),true);
     assert.equal(await page.locator('.v3-event-banner__thumb img[src*="placeholders/event"]').count(),0);
     const names=locationId=>page.locator(`[data-location-id="${locationId}"] .v3-event-banner__name`).allTextContents();
     assert.deepEqual(await names('miyama_town'),['海上飞行者']);
     const shinto=await names('shinto');
     assert.deepEqual(shinto,page===a?['归家之路','泳池边酒吧（暗置·仅你可见）']:['归家之路']);
     assert.equal((await names('moon_holy_grail')).length,1);
     assert.notEqual((await names('moon_holy_grail'))[0],'暗置事件');
     if (page !== a) assert.equal(await page.locator('.v3-event-banner [src*="pool_bar"],.v3-event-banner [alt*="泳池"]').count(),0);
   }
   mkdirSync(folder,{recursive:true});
   await a.screenshot({path:folder+'/public-and-back.png'});
   await spectator.screenshot({path:folder+'/public-only.png'});
   if(moonArtAudit) {
     for(const [w,h] of [[1440,900],[1280,720]]) {
       await a.setViewportSize({width:w,height:h});
       const hit=await a.locator('.v3-live-moon-row').evaluate(row=>{
         const art=row.querySelector('img.v3-loc-card__bg');
         const event=row.querySelector('.v3-event-strip');
         const slots=[...row.querySelectorAll('.slot-token')];
         const rowRect=row.getBoundingClientRect();
         const imageRect=art.getBoundingClientRect();
         const end=Math.max(event.getBoundingClientRect().right,...slots.map(s=>s.getBoundingClientRect().right));
         return {fit:getComputedStyle(art).objectFit, width:imageRect.width,height:imageRect.height,
           aspect:art.naturalWidth/art.naturalHeight, artLeft:imageRect.left, artBottom:imageRect.bottom, interactionEnd:end,
           slotCount:slots.length, rowBottom:rowRect.bottom, slotsBottom:Math.max(...slots.map(s=>s.getBoundingClientRect().bottom))};
       });
       assert.equal(hit.fit,'contain');
       assert.ok(Math.abs(hit.width/hit.height-hit.aspect)<.025,JSON.stringify(hit));
       assert.ok(hit.artLeft>hit.interactionEnd && hit.slotCount===3 && hit.slotsBottom<=hit.rowBottom && hit.artBottom<=hit.rowBottom,JSON.stringify(hit));
       console.log('Moon asset layout '+w+'x'+h,JSON.stringify(hit));
       await a.screenshot({path:folder+'/moon-'+w+'x'+h+'.png'});
     }
   }
   assert.deepEqual(failures,[]);
   console.log('Physical event placement: both ground battlefields and Moon show only their own current public faces; hidden back owner-only.');
 }else if(trueNameAudit){
   const sab=state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='servant.artoriac.skill.sc-artoriac-1');
   const native=state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.zone==='skill'&&c.definitionId.startsWith(servant+'.'));
   const basic=state.cards.find(c=>c.ownerPlayerId===owner.id&&c.zone==='hand'&&state.abilityRuntime.pack.cards[c.definitionId]?.cardType==='basic_attack');
   assert(sab&&basic);assert(native.length>=3);
   const publicKnown=page=>page.evaluate(ids=>window.snap.match.view.cards.filter(c=>ids.includes(c.instanceId)&&c.publiclyVisible&&c.definitionId).map(c=>c.instanceId).sort(),native.map(c=>c.instanceId));
   assert.deepEqual(await publicKnown(b),[]);
   assert.deepEqual(await publicKnown(spectator),[]);
   await send({type:'stage_attack_card',cardInstanceId:sab.instanceId,faceDown:false});
   await send({type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:true});
   await send({type:'confirm_staged_attack'});
   const ids=native.map(c=>c.instanceId).sort();
   const visibleNames=native.filter(c=>c.instanceId!==sab.instanceId).map(c=>state.abilityRuntime.pack.cards[c.definitionId].name);
   for(const page of [b,spectator]){
     assert.deepEqual(await publicKnown(page),ids);
     await page.getByRole('button',{name:/查看 爱丽丝 的情报档案/}).click();
     const dialog=page.getByRole('dialog',{name:'当期公开情报档案'});
     for(const name of visibleNames) assert((await dialog.innerText()).includes(name));
     await page.keyboard.press('Escape');
   }
   // Conceal only the identity; a legal action publishes a new current frame.
   concealServantForRound(state,owner.id);
   const action=await a.evaluate(()=>window.snap.match.view.legalActions.find(x=>x.type==='activate_ability'&&x.abilityId==='command-spell.gain-mana'));
   assert(action);
   await send(action);
   assert.deepEqual(await publicKnown(spectator),ids);
   const portrait=await spectator.evaluate(pid=>window.snap.match.view.players.find(p=>p.id===pid).servantPackage,owner.id);
   assert.equal(portrait,undefined);
   const intel=spectator.getByRole('button',{name:/查看 爱丽丝 的情报档案/});
   await intel.click();
   const dialog=spectator.getByRole('dialog',{name:'当期公开情报档案'});
   assert.match(await dialog.innerText(),/从者真名未公开/);
   for(const name of visibleNames) assert((await dialog.innerText()).includes(name));
   mkdirSync(folder,{recursive:true});
   await spectator.screenshot({path:folder+'/concealed-name-public-skills.png'});
   assert.deepEqual(failures,[]);
   console.log('Real Saber true-name: peer/spectator native skill faces public after release and still listed with portrait concealed.');
 }else if(aliceRewardAudit){
   const chooseField=page=>page.getByRole('button',{name:/^选择目标地点：/});
   const ghostReward=page=>page.evaluate(()=>({
     pending:window.snap.match.view.pendingDecision?.id ?? null,
     privateWindow:window.snap.match.interactionWindows.some(w=>w.id.startsWith('alice-battle-reward-field-')),
     waiting:window.snap.match.view.waitingLabel??'',
   }));
   for(const page of pages)assert.equal(await chooseField(page).count(),0);
   const before=state.players.find(p=>p.id===owner.id).vp;
   const end=a.locator('.v3-f05d-primary-btn.is-end');
   await end.click({trial:true});
   await end.click();
   await a.waitForFunction(()=>window.snap.match.logs.filter(log=>log.type==='battle_scored').length>=2);
   assert.deepEqual(session.battleHistory.map(r=>r.winnerPlayerIds),[[owner.id],[owner.id]]);
   const scored=state.log.filter(log=>log.type==='battle_scored');
   assert.deepEqual(scored.map(log=>log.payload.battlefieldId),['miyama_town','shinto']);
   // Each battle log repeats the player's aggregate settlement, not a separate delta.
   const receipts=scored.map(log=>log.payload.scoringBreakdown.find(row=>row.playerId===owner.id));
   assert.deepEqual(receipts[0],receipts[1]);
   const gains=scored.map(log=>receipts[0].reasons.find(r=>r.label===log.payload.battlefieldId+'.vp')?.value);
   assert(gains.every(v=>v>0));
   assert.equal(receipts[0].vpDelta,receipts[0].reasons.reduce((sum,r)=>sum+r.value,0));
   assert.equal(state.players.find(p=>p.id===owner.id).vp,before+receipts[0].vpDelta);
   for(const page of pages){
     assert.equal(await chooseField(page).count(),0);
     assert.equal((await ghostReward(page)).privateWindow,false);
   }
   assert.deepEqual(failures,[]);
   console.log('Alice wins both fields without a reward picker:',gains);
 }else if(laneAudit){
   await a.getByRole('tab',{name:'全部(5)',exact:true}).waitFor();
   assert.equal(await a.getByRole('tab',{name:'从者(3)',exact:true}).count(),1);
   assert.equal(await a.getByRole('tab',{name:'御主(2)',exact:true}).count(),1);
   const groups=page=>page.evaluate(()=>[...document.querySelectorAll('[data-f05d-skill-group]')].map(e=>[e.dataset.f05dSkillGroup,e.querySelector('.v3-f05d-vcard__name-btn')?.textContent ?? e.querySelector('img')?.alt]));
   const own=await groups(a);
   for(const name of ['赛博幽灵','幻影爱丽丝']) assert(own.some(([group,label])=>group==='master'&&label?.includes(name)));
   for(const name of ['裁决者','黄金之箭','无偿无限普遍之爱']) assert(own.some(([group,label])=>group==='servant'&&label?.includes(name)));
   for(const page of pages){
     assert.equal(await page.locator('.table-ascension-token').count(),0);
     assert.equal(await page.locator('[aria-label*="女王城堡"],[title*="女王城堡"],[alt*="女王城堡"],[src*="master.alice.skill.ascension"]').count(),0);
     assert.equal(await hasFace(page),false);
   }
   const showMaster=spectator.getByRole('button',{name:'查看 爱丽丝 的公开御主资料',exact:true});
   await showMaster.focus();
   await showMaster.press('Enter');
   const masterDialog=spectator.getByRole('dialog',{name:'检视卡牌：爱丽丝',exact:true});
   await masterDialog.waitFor();
   assert.match(await masterDialog.innerText(),/公开御主技能.*赛博幽灵.*幻影爱丽丝/);
   assert.doesNotMatch(await masterDialog.innerText(),/阿摩耳|女王城堡/);
   await spectator.keyboard.press('Escape');
   assert.equal(await masterDialog.count(),0);
   assert.equal(await showMaster.evaluate(el=>document.activeElement===el),true);
   await spectator.getByRole('button',{name:'查看御主头像：爱丽丝',exact:true}).click();
   await masterDialog.waitFor();
   await spectator.getByRole('button',{name:'关闭卡牌检视',exact:true}).click();
   assert.equal(await masterDialog.count(),0);
   mkdirSync(folder,{recursive:true});
   await a.screenshot({path:folder+'/owner-lanes.png'});
   await spectator.screenshot({path:folder+'/spectator-no-hidden-ascension.png'});
   if(paidRulerAudit){
     const binding={type:'activate_ability',cardInstanceId:rulerSource.instanceId,abilityId:rulerAbility.id};
     const enabled=page=>page.evaluate(cmd=>window.snap.match.view.legalActions.some(a=>a.type===cmd.type&&
       a.cardInstanceId===cmd.cardInstanceId&&a.abilityId===cmd.abilityId),binding);
     assert.equal(await enabled(a),false,'Idle skill zone grants no seals');
     assert.equal(await enabled(b),false);
     await send({type:'stage_attack_card',cardInstanceId:rulerSource.instanceId,faceDown:false});
     await send({type:'stage_attack_card',cardInstanceId:buddy.instanceId,faceDown:false});
     assert.equal(await enabled(a),false,'Staged play is not settlement');
     await send({type:'confirm_staged_attack'});
     const paid=state.abilityRuntime.cardState[rulerSource.instanceId];
     assert.equal(paid.paidManaOnPlay,1,'Alice can have taxes on top; this physical Ruler card still paid 1');
     assert.equal(paid.faceDown,false);
     assert.equal(await enabled(a),true);
     assert.equal(await enabled(b),false);
     assert.equal(await enabled(spectator),false);
     const after=state.players.find(x=>x.id===owner.id).mana;
     await send(binding);
     const pending=await a.evaluate(()=>window.snap.match.view.pendingDecision);
     assert(pending?.candidates.length>=2);
     await send({type:'choose_target',decisionId:pending.id,selectedIds:pending.candidates.slice(0,2)});
     assert.equal(state.players.find(x=>x.id===owner.id).mana,after,'No second activation debit');
     assert.equal(state.abilityRuntime.rulerSealBindings.length,2);
     console.log('Real WebSocket paid Ruler: unavailable before staging/confirmation; paid 1 face-up; only owner can grant; no second debit.');
   }
   assert.deepEqual(failures,[]);
   console.log('Alice + Amor: all 5, servant 3, master 2, no locked ascension DOM across owner, peer, spectator');
 } else {
 await a.locator('.v3-f05d-master-avatar-btn').click();
 const preview=a.getByLabel('升华技预览',{exact:true});
 await preview.waitFor();
 const printed=JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8')).cards.find(c=>c.id===cardId).printedText;
 assert.equal(await preview.locator('p').innerText(),printed);
 await preview.locator('img').evaluate(img=>img.decode());
 assert.equal(await preview.getByRole('button').count(),0);
 for(const other of [b,spectator]) assert.equal(await other.evaluate(()=>window.snap.match.ownAscensionPreview),undefined);
 await a.getByRole('button',{name:'关闭御主能力与令咒'}).click();
 await send(unlock);
 // Public on actual grant, while the actionable ascension control and use pulse
 // remain restricted to its owner and require a committed use.
 for(const page of [a,b,spectator]) {
   assert.equal(await hasFace(page),true);
   assert.equal(await page.evaluate(()=>window.pulses),0);
 }
 for(const page of [b,spectator]) assert.equal(await page.evaluate(id=>{
   const card=window.snap.match.view.cards.find(c=>c.definitionId===id);
   return window.snap.match.view.legalActions.some(action=>action.cardInstanceId===card.instanceId);
 },cardId),false);
 assert.equal(await spectator.locator('.table-ascension-token').count(),0);
 const ready=a.getByRole('button',{name:/查看升华技 豪快战意，可发动/});
 try { await ready.waitFor({timeout:6000}); } catch(e) { console.error(await a.evaluate(id=>({error:window.auditError,who:window.snap.viewer,face:window.snap.match.view.cards.find(c=>c.definitionId===id),skill:document.querySelector('.table-ascension-slot')?.innerHTML,actions:window.snap.match.view.legalActions,rev:window.snap.match.view.revision,waiting:window.snap.match.view.waitingLabel}),cardId));throw e; }
 assert.equal(await hasFace(a),true);assert.equal(await hasFace(b),true);
 assert.equal(await a.evaluate(()=>window.pulses),0);
 await ready.click();
 const inspect=a.getByRole('dialog',{name:'检视卡牌：豪快战意'});
 await inspect.waitFor();
 assert.match(await inspect.textContent(),/令咒/);
 mkdirSync('artifacts/table-p1-ascension',{recursive:true});
 await a.screenshot({path:'artifacts/table-p1-ascension/owner-ready.png'});
 await b.screenshot({path:'artifacts/table-p1-ascension/peer-public-ready.png'});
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
 assert.equal(await b.getByLabel('御主升华',{exact:true}).count(),0);
 assert.equal(await b.evaluate(()=>window.pulses),0,'A newly public face alone is not a spectator activation receipt');
 await a.screenshot({path:'artifacts/table-p1-ascension/owner-consumed.png'});
 assert.deepEqual(failures,[]);
 console.log('Gatou/Shakespeare via real WebSockets: absent -> public ready (owner-only command) -> inspect printed rules -> staged (no pulse) -> confirmed used (one pulse), no peer activation receipt');
 }
} finally { await browser?.close();await vite?.close();await server.close(); }
