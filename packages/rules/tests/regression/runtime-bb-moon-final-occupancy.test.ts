import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { moonHolyGrailBattlefieldActive } from '../../src/ability/moon-holy-grail';
import { activeMoonMerge } from '../../src/ability/moon-merge';
import { alicePhantom } from '../../src/ability/alice-play-and-loss';
import { deriveGroupedBattleParticipantsFromState } from '../../src/core/combat-resolver';
import { readPhysicalEventDeck, writePhysicalEventDeck } from '../../src/ability/borrowed-event-identity';
import { finishOpening, humans, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const moon = 'moon_holy_grail';
const actor = 'p7';
const inspiration = 'event.moon_holy_grail.inspiration';
type Session = ReturnType<typeof createMatchSession>;
function setup(alice=false) {
  const session = createMatchSession({ seed:5, eventPoolId:'event-set.moon_holy_grail', preserveRosterOrder:true, humanPlayerIds:humans,
    startingMasterIds:[alice?'master.alice':referenceSevenMasters[0],...referenceSevenMasters.slice(1,6),'master.zouken'],
    startingServantIds:['servant.gawain','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.bb'] });
  finishOpening(session);
  const s=session.state;
  expect(s.players.find(p=>p.id===actor)).toMatchObject({masterCardId:'master.zouken',servantCardId:'servant.bb'});
  expect(s.currentSituationCardId).toBe('situation.furious');
  s.eventPlacements=[];
  s.modeState.closedLocations=[];
  s.modeState.terrainAssignments={};
  for(const p of s.players){delete p.locationId;p.vp=0;p.mana=8;}
  s.players[6]!.mana=16;s.players[6]!.locationId='miyama_town';
  s.round={...s.round,activePhase:'action',startingSeat:1,prioritySeat:7};
  s.modeState.actionTurns={version:1,round:1,byPlayer:{[actor]:{movement:'skipped',regularPlay:'complete'}}};
  // Reorder an actual deck occurrence, never manufacture the event/placement identity.
  const deck=readPhysicalEventDeck(s),index=deck.findIndex(e=>e.eventCardId===inspiration);
  expect(index).toBeGreaterThanOrEqual(0);
  const [draw]=deck.splice(index,1);writePhysicalEventDeck(s,[draw!,...deck]);
  move(session,'servant.bb.skill.sc-bb-1','sc-bb-1.move-to-moon',moon);
  expect(s.eventPlacements.find(e=>e.locationId===moon)).toMatchObject({eventCardId:inspiration,visibility:{scope:'public'},victoryPoints:2});
  // Per user ruling (2026-12-31), move-to-moon and move-from-moon share sc-bb-1's 1/round limit;
  // advance to round 2 so subsequent tests can exercise move-from-moon legally in a fresh round.
  s.round={...s.round,roundNumber:2,activePhase:'action',startingSeat:1,prioritySeat:7};
  s.modeState.actionTurns={version:1,round:2,byPlayer:{[actor]:{movement:'skipped',regularPlay:'complete'}}};
  return session;
}
function move(session:Session,definitionId:string,abilityId:string,destination:string) {
  const source=session.state.cards.find(c=>c.controllerPlayerId===actor&&c.definitionId===definitionId)!;
  expect(source).toBeDefined();
  const opened=session.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId});
  expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
  const pending=session.state.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toContain(destination);
  const selected=session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:pending.id,selectedIds:[destination]});
  expect(selected.ok,JSON.stringify(selected.rejection)).toBe(true);
  expect(session.state.players.find(p=>p.id===actor)?.locationId).toBe(destination);
}
function combatMove(session:Session,destination:string) {
  session.state.round.activePhase='battle';session.state.round.prioritySeat=7;
  session.state.players.find(p=>p.id===actor)!.mana=16;
  move(session,'master.zouken.skill.s4','zouken.s4.insect-body',destination);
}
function finalPass(session:Session) {
  const result=session.passPriority(actor);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(session.logs.some(l=>l.type==='battle_decisions_completed')).toBe(true);
}
function restore(session:Session){return restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));}
function chooseNativeStrength(session:Session,id:string){
  const s=session.state;
  const c=s.cards.find(c=>c.controllerPlayerId===id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes.includes('\u529b\u91cf'))!;
  expect(c).toBeDefined();c.zone='attack_area';c.visibility={scope:'public'};
  s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
}
function placeCityEvent(session:Session,city:'miyama_town'|'shinto',visibility:'public'|'hidden'='public'){
  const s=session.state,deck=readPhysicalEventDeck(s);
  const benign=new Set(['event.moon_holy_grail.moonback_return','event.moon_holy_grail.turning_fortune','event.moon_holy_grail.unmatched','event.moon_holy_grail.showdown','event.moon_holy_grail.stand_firm']);
  const i=deck.findIndex(e=>benign.has(e.eventCardId));expect(i).toBeGreaterThanOrEqual(0);
  const [event]=deck.splice(i,1);writePhysicalEventDeck(s,[event!,...deck]);
  (session as unknown as {placeEvent:(state:typeof s,location:typeof city,visibility:'public'|'hidden')=>void}).placeEvent(s,city,visibility);
  // Public placement can open a real optional Gawain challenge; settle before play.
  for(let i=0;i<7&&s.abilityRuntime!.responseWindows.length;i++){
    const w=s.abilityRuntime!.responseWindows[0]!;const declined=session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});
    expect(declined.ok,JSON.stringify(declined.rejection)).toBe(true);
  }
  expect(s.abilityRuntime!.responseWindows).toHaveLength(0);
  const vp=s.eventPlacements.find(e=>e.locationId===city)?.victoryPoints;
  expect(vp).toBeGreaterThan(0);return vp!;
}
function commitCcc(session:Session,city:'miyama_town'|'shinto'){
  const s=session.state;
  for(const c of s.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand'))c.zone='deck';
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[actor]:{movement:'skipped',regularPlay:'pending'}}};
  const ccc=s.cards.find(c=>c.controllerPlayerId===actor&&c.definitionId==='servant.bb.skill.sc-bb-3')!;
  const staged=session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:ccc.instanceId,faceDown:false});
  expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
  expect(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
  expect(activeMoonMerge(s)?.other).toBe(city);
  s.round.activePhase='battle';s.round.prioritySeat=7;
}

it('a real last-seat combat move into Moon opens a solo battle, pays event VP only, survives signed restore',()=>{
  let session=setup();
  move(session,'servant.bb.skill.sc-bb-1','sc-bb-1.move-from-moon','miyama_town');
  expect(moonHolyGrailBattlefieldActive(session.state)).toBe(false);
  chooseNativeStrength(session,actor);
  combatMove(session,moon);
  expect(moonHolyGrailBattlefieldActive(session.state)).toBe(true);
  session=restore(session);
  finalPass(session);
  const result=session.battleHistory.find(b=>b.battlefieldId===moon)!;
  expect(result).toMatchObject({winnerPlayerIds:[actor],eventVpPool:2,competitionVpPool:0,vpReward:2});
  // Zouken's printed round-end VP loss is independent of the actual Moon payment.
  expect(session.logs.find(l=>l.type==='battle_scored'&&l.message===moon)?.payload?.winAwards).toEqual([{playerId:actor,amount:2}]);
  expect(result.participantBreakdowns[0]!.modifiers.some(m=>m.source==='situation')).toBe(false);
  expect(restore(session).battleHistory).toEqual(session.battleHistory);
});

it('a real initial deployment to Moon then last-seat combat departure does not battle; another resident receives +2 mana',()=>{
  let session=setup();const s=session.state;
  delete s.players[6]!.locationId;s.round.activePhase='advance';s.round.prioritySeat=7;
  const placed=session.dispatchPlayerAction(actor,{type:'deploy_player',locationId:moon,terrainBid:0});
  expect(placed.ok,JSON.stringify(placed.rejection)).toBe(true);
  expect(s.abilityRuntime!.deploymentHistoryThisRound!.byPlayer[actor]).toContain(moon);
  s.players[1]!.locationId=moon;s.players[1]!.mana=4;
  combatMove(session,'miyama_town');
  expect(moonHolyGrailBattlefieldActive(s)).toBe(false);
  session=restore(session);
  finalPass(session);
  expect(session.battleHistory.some(b=>b.battlefieldId===moon)).toBe(false);
  expect(session.state.players[1]!.mana).toBe(6);
  expect(restore(session).battleHistory).toEqual(session.battleHistory);
});

it.each([['miyama_town',5],['shinto',6]] as const)('a native C.C.C. merges physical Moon participants into %s, preserving terrain/scope and combined competition %s',(city,competition)=>{
  let session=setup();const s=session.state;
  move(session,'servant.bb.skill.sc-bb-1','sc-bb-1.move-from-moon',city);
  // Bounded physical placements: native C.C.C. is still actually staged and committed.
  for(const p of s.players.slice(1,4))p.locationId=moon;
  s.players[0]!.locationId=city;
  s.modeState.terrainAssignments={moon_holy_grail:['p2','p3','p4']};
  for(const id of ['p1','p2'])chooseNativeStrength(session,id);
  const cityVp=placeCityEvent(session,city);
  commitCcc(session,city);
  session=restore(session);
  finalPass(session);
  expect(session.battleHistory.some(b=>b.battlefieldId===moon)).toBe(false);
  const result=session.battleHistory.find(b=>b.battlefieldId===city)!;
  expect(result.competitionVpPool).toBe(competition);
  expect(result.eventVpPool).toBe(cityVp+2);
  expect(result.participantBreakdowns.map(b=>b.playerId).sort()).toEqual(['p1','p2','p3','p4',actor].sort());
  const modifiers=(id:string)=>result.participantBreakdowns.find(p=>p.playerId===id)!.modifiers;
  for(const [i,id] of ['p2','p3','p4'].entries()){
    expect(modifiers(id).filter(m=>m.payload?.targetTag==='terrain')).toEqual([expect.objectContaining({value:[4,2,1][i],label:`${moon}.terrain_${i+1}`})]);
    expect(modifiers(id).some(m=>m.source==='situation')).toBe(false);
  }
  expect(modifiers('p1').some(m=>m.source==='situation'&&m.value===2)).toBe(true);
  expect(restore(session).battleHistory).toEqual(session.battleHistory);
});

it('a contested standalone Moon has its own competition 3; C.C.C. alone instead has no competition despite combining both event pools',()=>{
  let session=setup();let s=session.state;
  s.players[1]!.locationId=moon;
  s.round.activePhase='battle';s.round.prioritySeat=7;
  finalPass(session);
  expect(session.battleHistory.find(b=>b.battlefieldId===moon)).toMatchObject({eventVpPool:2,competitionVpPool:3});
  session=setup();s=session.state;
  move(session,'servant.bb.skill.sc-bb-1','sc-bb-1.move-from-moon','miyama_town');
  const cityVp=placeCityEvent(session,'miyama_town');
  commitCcc(session,'miyama_town');finalPass(session);
  const result=session.battleHistory.find(b=>b.battlefieldId==='miyama_town');
  expect(result).toMatchObject({winnerPlayerIds:[actor],eventVpPool:cityVp+2,competitionVpPool:0});
  expect(restore(session).battleHistory).toEqual(session.battleHistory);
});

it.each(['public','hidden'] as const)('projects the actual native BB event swap pair with %s local event privacy and restores exact live selection',visibility=>{
  let session=setup();const s=session.state;
  move(session,'servant.bb.skill.sc-bb-1','sc-bb-1.move-from-moon','shinto');
  placeCityEvent(session,'shinto',visibility);
  const local=s.eventPlacements.find(e=>e.locationId==='shinto')!, lunar=s.eventPlacements.find(e=>e.locationId===moon)!;
  const localName=s.abilityRuntime!.pack.eventCatalog![local.eventCardId]!.name;
  const lunarName=s.abilityRuntime!.pack.eventCatalog![lunar.eventCardId]!.name;
  for(const c of s.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand'))c.zone='deck';
  const source=s.cards.find(c=>c.controllerPlayerId===actor&&c.definitionId==='servant.bb.deck.x-mooncancer')!;
  expect(source).toBeDefined();source.zone='hand';source.visibility={scope:'owner_only',ownerPlayerId:actor};
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[actor]:{movement:'skipped',regularPlay:'pending'}}};
  const staged=session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
  expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
  expect(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
  const opened=session.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-bb-4.exchange-moon'});
  expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
  const d=session.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('moon-event-pair');
  const optionFor=(m:Session)=>m.projectToClientState(actor).interactionWindows.find(w=>w.id===d.id)!.candidates![0]!;
  const candidate=optionFor(session);
  expect(candidate).toMatchObject({id:d.candidates[0],kind:'option'});
  expect(candidate.label).toContain('\u65b0\u90fd');expect(candidate.label).toContain('\u6708\u4e4b\u5723\u676f');expect(candidate.label).toContain(lunarName);
  if(visibility==='hidden'){
    expect(candidate.label).toContain('\u6697\u7f6e\u4e8b\u4ef6\u724c');
    expect(localName).not.toBe(lunarName);expect(candidate.label).not.toContain(localName);
  }else expect(candidate.label).toContain(localName);
  for(const viewer of ['p1','spectator']){
    const projected=session.projectToClientState(viewer);
    expect(projected.interactionWindows.some(w=>w.id===d.id&&w.candidates?.some(c=>c.id===candidate.id))).toBe(false);
  }
  session=restore(session);expect(optionFor(session)).toEqual(candidate);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:['event-slots:999:999']}).ok).toBe(false);
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[candidate.id]}).ok).toBe(true);
  expect(session.state.eventPlacements.find(e=>e.ruleInstanceId===local.ruleInstanceId)).toMatchObject({locationId:moon,eventCardId:local.eventCardId,visibility:local.visibility});
  expect(session.state.eventPlacements.find(e=>e.ruleInstanceId===lunar.ruleInstanceId)).toMatchObject({locationId:'shinto',eventCardId:lunar.eventCardId,visibility:lunar.visibility});
  expect(restore(session).state.eventPlacements).toEqual(session.state.eventPlacements);
});

it.each([false,true])('retains the chosen native Alice token physical city scope through C.C.C. (bodyAtMoon=%s)',bodyAtMoon=>{
  let session=setup(true);const s=session.state;
  move(session,'servant.bb.skill.sc-bb-1','sc-bb-1.move-from-moon','miyama_town');
  s.round.activePhase='advance';
  // The city body takes the second slot if it is the weaker city presence;
  // the native phantom can then win the comparison using Moon's first slot.
  if(!bodyAtMoon){
    s.round.prioritySeat=2;
    expect(session.dispatchPlayerCommand('p2',{type:'deploy_player',locationId:'miyama_town',terrainBid:0}).ok).toBe(true);
  }
  s.round.prioritySeat=1;
  const bodyField=bodyAtMoon?moon:'miyama_town',phantomField=bodyAtMoon?'miyama_town':moon;
  expect(session.dispatchPlayerCommand('p1',{type:'deploy_player',locationId:bodyField,terrainBid:0}).ok).toBe(true);
  s.round.prioritySeat=1;
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.alice.skill.s1')!;
  expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'alice.s1.deploy'}).ok).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(phantomField);
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[phantomField]}).ok).toBe(true);
  expect(alicePhantom(s,'p1')?.location).toBe(phantomField);
  chooseNativeStrength(session,'p1');
  s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p1=20;
  s.round.activePhase='action';s.round.prioritySeat=7;
  commitCcc(session,'miyama_town');
  session=restore(session);
  const rows=deriveGroupedBattleParticipantsFromState(session.state,'miyama_town',['p1']);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({playerId:'p1',aliceTerrainField:phantomField,physicalTerrainField:phantomField});
  finalPass(session);
  const row=session.battleHistory.find(b=>b.battlefieldId==='miyama_town')!.participantBreakdowns.find(p=>p.playerId==='p1')!;
  expect(row.modifiers.filter(m=>m.payload?.targetTag==='terrain')).toEqual([expect.objectContaining({value:bodyAtMoon?3:4,label:`${phantomField}.terrain_1`})]);
  const situation=row.modifiers.filter(m=>m.source==='situation');
  if(bodyAtMoon)expect(situation).toEqual([expect.objectContaining({value:2})]);
  else expect(situation).toHaveLength(0);
  expect(restore(session).battleHistory).toEqual(session.battleHistory);
});
