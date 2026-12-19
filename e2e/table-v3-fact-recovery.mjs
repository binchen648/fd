// Bounded local acceptance, not a complete seven-seat game: a single match branches at the
// real Waver prompt. The app and WS transport are production; we arrange the round/board
// in the fixture and do not exercise process restart, hosting, reconnect timeouts or timers.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {createMatchServer} from '../apps/server/src/match-server.ts';
import {advanceAbilityPhase} from '../packages/rules/src/ability/interpreter.ts';

const roomId='fact-recovery', host='waver-host', opponent='target-seat', spectator='live-watcher';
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
    startingMasterIds:['master.waver','master.shinji','master.kayneth','master.bazett','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.ozymandias','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  const table=()=>server.hub.getRoom(roomId), session=()=>table().session, state=()=>session().state;
  const dispatch=(id,command)=>{const result=session().dispatchPlayerAction(id,command);assert.ok(result.ok,JSON.stringify(result.rejection))};
  for(let seat=1;seat<=7;seat++){if(seat===3)continue;const id=seat===1?host:seat===2?opponent:'seat-'+seat;if(seat>1)table().joinRoom({clientId:id,displayName:id});table().selectSeat(id,seat);}
  table().joinRoom({clientId:spectator,displayName:'Watcher',role:'spectator'});
  table().selectEventPool(host,'event-set.witch_on_the_holy_night');table().startMatch(host);
  for(let n=0;n<24;n++){const {pendingDecision:d,responseWindows:[w]}=state().abilityRuntime;
    if(d)dispatch(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)dispatch(w.controllerId,{type:'decline_this_window',windowId:w.id});else break;}
  // Arrange at an advance-stage opportunity; use the real ability and its two choices.
  advanceAbilityPhase(state(),'advance',4);
  state().round.prioritySeat=1;state().round.startingSeat=1;state().eventPlacements=[];state().currentSituationModifiers=[];
  for(const p of state().players){p.locationId=p.id==='p1'?'shinto':p.id==='p2'?'miyama_town':'magic_workshop';p.mana=16;}
  const source=state().cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.waver.skill.s3').instanceId;
  dispatch('p1',{type:'activate_ability',cardInstanceId:source,abilityId:'waver.investigation'});
  dispatch('p1',{type:'choose_target',decisionId:state().abilityRuntime.pendingDecision.id,selectedIds:['p2']});
  const choice=state().abilityRuntime.pendingDecision, secret=choice.candidates[0];
  assert.equal(choice.target.id,'inspected_hand_card');assert.ok(secret);
  session().checkpoint('private selection before score');
  const pendingSnapshot=table().serializeRoom();
  await vite.listen();browser=await chromium.launch();
  const pages=await Promise.all([host,opponent,spectator].map(async clientId=>{
    const page=await browser.newPage({viewport:{width:1600,height:900}});
    await page.addInitScript(connection=>{window.connection=connection;window.frames=0;window.errors=[]},{
      roomId,clientId,reconnectToken:table().getIssuedCredential(clientId),httpBaseUrl:'http://127.0.0.1:'+port,wsBaseUrl:'ws://127.0.0.1:'+port});
    await page.goto(vite.resolvedUrls.local[0]);await page.waitForFunction(()=>window.snap?.match?.view);return page;
  }));
  const [actor,peer]=pages;
  const snapshots=()=>Promise.all(pages.map(p=>p.evaluate(()=>window.snap.match)));
  const reconnect=async()=>{await Promise.all(pages.map(async p=>{
    const gen=await p.evaluate(()=>window.client.connectionGeneration);
    await p.evaluate(()=>window.client.connect());await p.waitForFunction(g=>window.client.connectionGeneration>g,gen);
  }));};
  const request=async()=>{await Promise.all(pages.map(async p=>{
    const n=await p.evaluate(()=>window.frames);await p.evaluate(()=>window.client.send({type:'client:request_projection'}));
    await p.waitForFunction(x=>window.frames>x,n);
  }));};
  const checkedPending=async()=>{
    const [owner,target,watch]=await snapshots();
    assert.equal(owner.view.pendingDecision.id,choice.id);
    assert.ok(owner.view.pendingDecision.candidates.includes(secret));
    for(const view of [target,watch]){assert.ok(!view.view.pendingDecision);assert.ok(!JSON.stringify(view).includes(choice.id));}
    assert.ok(!JSON.stringify(watch).includes(secret)); // The target may legitimately know its own hand.
  };
  const facts=projected=>projected.logs.flatMap(l=>(l.payload?.tableJournal??[]).map((f,index)=>({id:l.id,index,f})))
    .filter(r=>r.f.kind==='waver_investigation_topdeck');
  const choose=async()=>{
    await actor.evaluate(({id,selected})=>window.client.send({type:'client:dispatch_command',expectedRevision:window.snap.match.view.revision,
      command:{type:'choose_target',decisionId:id,selectedIds:[selected]}}),{id:choice.id,selected:secret});
    for(const p of pages)await p.waitForFunction(()=>window.snap.match.logs.some(l=>l.payload?.tableJournal?.some(f=>f.kind==='waver_investigation_topdeck')));
    const projections=await snapshots(), rows=projections.map(facts);
    for(const r of rows){assert.equal(r.length,1);assert.deepEqual(r[0].f,{kind:'waver_investigation_topdeck',actor:'p1',players:['p2'],count:1});}
    assert.ok(!JSON.stringify(projections[2]).includes(secret));return rows;
  };
  await checkedPending();const uninterrupted=await choose();
  server.hub.restoreRoom(roomId,pendingSnapshot);await reconnect();await checkedPending();
  const resumed=await choose();assert.deepEqual(resumed,uninterrupted);
  // Play a real Sphinx and another attack. Leave its battlefield uncontested so it is not defeated.
  advanceAbilityPhase(state(),'action',4);state().round.prioritySeat=1;
  const sphinx=state().cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.ozymandias.skill.sc-ozymandias-2').instanceId;
  dispatch('p1',{type:'skip_normal_move'});dispatch('p1',{type:'stage_attack_card',cardInstanceId:sphinx});
  dispatch('p1',{type:'stage_attack_card',cardInstanceId:'p1-basic.luck-1'});dispatch('p1',{type:'confirm_staged_attack'});
  assert.equal(session().getPlayerView('p1').cards.find(c=>c.instanceId===sphinx).currentPower,8);
  // Draw the exact formal event through MatchSession's placement path, not a fake V3 effect.
  const bullet='event.witch_on_the_holy_night.magic_bullet';
  state().eventDeck=[bullet,...state().eventDeck.filter(id=>id!==bullet)];
  session().placeEvent(state(),'shinto','public');
  const withEvent=session().getPlayerView('p1').cards.find(c=>c.instanceId===sphinx);
  assert.equal(withEvent.currentPower,10); // Printed 4 → active event 5 → doubled 10.
  const contribution=withEvent.powerBreakdown.find(s=>s.stage==='event');
  assert.deepEqual([contribution.before,contribution.after],[4,5]);
  await request();
  const buff=actor.locator('[data-event-buff]').filter({hasText:'魔弹'}).first();
  await buff.waitFor({timeout:3500});await buff.click();
  const pop=actor.getByRole('dialog',{name:'事件影响'});
  await pop.waitFor({timeout:3500});const details=await pop.innerText();
  assert.match(details,/新都/);assert.match(details,/4\s*→\s*5/);await actor.keyboard.press('Escape');
  await peer.waitForSelector('.v3-opp-capsule__tarot');
  const seat=peer.locator('.v3-opp-capsule__tarot').first();await seat.click();
  const archive=peer.getByRole('dialog',{name:'当期公开情报档案'}),card=archive.locator('.table-inspect-card').first();
  await card.click();const back=peer.getByRole('button',{name:'返回公开情报'});await back.waitFor();await back.click();
  assert.ok(await card.evaluate(e=>document.activeElement===e));await archive.getByRole('button',{name:'关闭情报档案'}).click();
  assert.ok(await seat.evaluate(e=>document.activeElement===e));
  const expand=peer.locator('.v3-right-log__expand-btn');if(await expand.isVisible())await expand.click();
  await peer.getByRole('tab',{name:/行动与被动日志/}).click();
  const scope=peer.getByRole('group',{name:'按关联筛选战报'}),entries=peer.locator('[data-f06a-log-id]');
  const all=await entries.count();await scope.getByRole('button',{name:'与我有关'}).click();
  assert.ok(await entries.count()>0&&await entries.count()<all);assert.equal(await peer.locator('[data-f06a-log-id]:not([data-related])').count(),0);
  await scope.getByRole('button',{name:'全部'}).click();assert.equal(await entries.count(),all);
  // Bound the test with a prepared battle opportunity; leave scoring and cleanup to the engine.
  // Stage real printed attacks for the AI seat before observing its new event action.
  assert.equal(table().getProjection(host).seats.find(s=>s.seat===3)?.controller,'ai');
  const ai=state().players.find(p=>p.id==='p3');ai.locationId='shinto';ai.mana=14;
  state().round.prioritySeat=3;
  const ids=['basic.magecraft.2','basic.strength.1'].map((d,i)=>{
    const c={instanceId:'p3-fact-fixture-'+i,definitionId:d,ownerPlayerId:'p3',controllerPlayerId:'p3',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p3'}};
    assert.ok(state().abilityRuntime.pack.cards[d]);state().cards.push(c);return c.instanceId;
  });
  dispatch('p3',{type:'skip_normal_move'});for(const id of ids)dispatch('p3',{type:'stage_attack_card',cardInstanceId:id});dispatch('p3',{type:'confirm_staged_attack'});
  await request();
  // Start the observer at a clean presentation boundary. Only new scores may animate.
  await peer.reload();await peer.waitForFunction(()=>window.snap?.match?.view);
  await peer.evaluate(()=>{
    window.beatHistory=[];const capture=()=>{
      const e=document.querySelector('[data-table-beat]');if(!e || window.beatHistory.at(-1)?.text===e.textContent)return;
      window.beatHistory.push({kind:e.getAttribute('data-table-beat'),text:e.textContent});
    };new MutationObserver(capture).observe(document.body,{subtree:true,childList:true,characterData:true});capture();
  });
  const option=session().getClientProjection('p3').view.legalActions.find(a=>a.type==='activate_ability'&&a.eventSource?.attackInstanceId===ids[0]);
  assert.ok(option,'public event can upgrade an AI attack');dispatch('p3',option);
  await request();
  const skip=peer.getByRole('button',{name:'跳过本次 AI 效果演出'});await skip.waitFor({timeout:6000});
  assert.match(await peer.locator('[data-table-beat=action]').innerText(),/P3.*魔弹/s);
  advanceAbilityPhase(state(),'battle',4);state().round.startingSeat=2;state().round.prioritySeat=1;
  await request();
  await actor.evaluate(()=>window.client.send({type:'client:end_turn',expectedRevision:window.snap.match.view.revision}));
  await peer.waitForFunction(()=>window.snap.match.logs.some(l=>l.type==='battle_scored'));
  await skip.click({timeout:2500});
  for(const p of pages)await p.waitForFunction(()=>window.snap.match.logs.some(l=>l.type==='battle_scored'));
  const scored=await snapshots();
  const winnerFact=scored[1].logs.find(l=>l.type==='battle_resolved'&&l.payload?.battlefieldId==='shinto');
  assert.deepEqual(winnerFact?.payload.winnerPlayerIds,['p1']);
  await peer.waitForFunction(()=>window.beatHistory.some(b=>b.kind==='winner'&&b.text.includes('新都')&&b.text.includes('获胜')),null,{timeout:60000});
  const winnerBeats=await peer.evaluate(()=>window.beatHistory.filter(b=>b.kind==='winner'));
  assert.ok(winnerBeats.some(b=>b.text.includes('新都')&&/P1[^]*获胜/.test(b.text)));
  // The engine can project several battlefields before their awards. Bound the 3s queue by the actual receipts.
  const awardBudget=3_000*(2*scored[1].logs.filter(l=>l.type==='battle_resolved').length+scored[1].logs.filter(l=>l.type==='battle_scored').length+3);
  const shintoScore=scored[1].logs.find(l=>l.type==='battle_scored'&&l.payload?.battlefieldId==='shinto').payload;
  const win=shintoScore.winAwards.find(r=>r.playerId==='p1').amount,location=shintoScore.scoringBreakdown.find(r=>r.playerId==='p1').vpDelta;
  assert.deepEqual([win,location],[2,3]);
  try{await peer.waitForFunction(({win,location})=>{
    const cues=window.beatHistory.filter(b=>b.kind==='award'&&b.text.includes('新都')&&b.text.includes('P1')).map(b=>b.text);
    const has=n=>cues.some(t=>t.includes('战果 +'+n)||t.includes('+'+n+' 战果'));
    return has(win+location)||(has(win)&&has(location));
  },{win,location},{timeout:awardBudget});}
  catch(e){console.error('Public settlement cues:',JSON.stringify(await peer.evaluate(()=>window.beatHistory)),
    'Score receipts:',JSON.stringify(scored[1].logs.filter(l=>l.type==='battle_scored').map(l=>l.payload)));throw e;}
  const scoreFacts=m=>m.logs.filter(l=>l.type==='battle_scored');
  // Settlement may offer further windows before cleanup. Resolve them as ordinary room commands.
  for(let n=0;n<24&&state().round.activePhase!=='round_end';n++){const {pendingDecision:d,responseWindows:[w]}=state().abilityRuntime;
    if(d)dispatch(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)dispatch(w.controllerId,{type:'decline_this_window',windowId:w.id});
    else{const p=state().players.find(p=>p.seat===state().round.prioritySeat);assert.ok(p);const res=session().passPriority(p.id);assert.ok(res.ok,JSON.stringify(res.rejection));}}
  assert.equal(state().round.activePhase,'round_end');await request();
  const checkResidue=async()=>{for(const view of await snapshots()){
    const c=view.view.cards.find(c=>c.instanceId===sphinx);assert.equal(c?.zone,'attack_area');assert.equal(c?.currentPower,4);
    assert.deepEqual(c?.powerBreakdown.map(s=>s.stage),['base']);assert.equal(facts(view).length,1);
  }};
  await checkResidue();const settledSnapshot=table().serializeRoom();
  server.hub.restoreRoom(roomId,settledSnapshot);await reconnect();await checkResidue();
  const recovered=await snapshots();assert.deepEqual(recovered.map(scoreFacts),scored.map(scoreFacts));assert.deepEqual(recovered.map(facts),uninterrupted);
  assert.ok(!JSON.stringify(recovered[2]).includes(secret));
  for(const p of pages)assert.deepEqual(await p.evaluate(()=>window.errors),[]);
  console.log('PASS: one match, three authenticated WS views / pending restore vs live vs post-settlement restore; identical ordered public facts without private choices, V3 log scope/back-focus, official event Buff (4→5), AI public event skip retains the scored winner and award, Sphinx 8→10→4 persists after cleanup and restore.');
}finally{await browser?.close();await vite.close();await server.close();}
