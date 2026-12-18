import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, executeAbility } from '../../src/ability/interpreter';
import { grantMana, spendMana } from '../../src/core/rule-overrides';

const master='master.chaos';
const auth={persistenceSecret:'master-chaos-admission',persistenceScope:'master-chaos-admission'};
const masters=[master,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const servants=Object.entries(pack.rules.decks).filter(([,deck])=>deck.length===12).slice(0,7).map(([id])=>id);

it('opens the default seven-seat pool and replaces Scramble only with a genuine Beast Emperor',()=>{
 let m=new MatchSession({...auth,seed:220,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
 for(let n=0;n<30;n++){
  const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(!d&&!w)break;
  const res=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});
  expect(res.ok).toBe(true);
 }
 expect(pack.masters.map(m=>m.id)).toContain(master);
 const p=m.state.players.find(q=>q.masterCardId===master)!,id=p.id;
 const own=(definitionId:string)=>m.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===definitionId);
 expect(own(master+'.command-spell')).toBeUndefined();
 expect(m.state.cards.filter(c=>c.ownerPlayerId===id&&['definition_side_deck','definition_side_hand'].includes(c.zone))).toHaveLength(15);
 for(let n=2;n<=16;n++){
  const key=master+'.skill.s'+n as keyof typeof pack.rules.cards;
  expect(pack.rules.cards[key]).toMatchObject({playKind:'attack',destinationZone:'attack_area'});
 }
 for(let n=0;n<3;n++){
  spendMana(m.state,id,m.state.players.find(q=>q.id===id)!.mana);
  grantMana(m.state,id,12,{source:'generic'});
 }
 advanceAbilityPhase(m.state,'advance',m.state.round.roundNumber);m.state.round.prioritySeat=p.seat;
 const beast=own(master+'.skill.s11')!.instanceId;
 expect(m.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:own(master+'.skill.s1')!.instanceId,abilityId:'chaos.s1.play-beast'}).ok).toBe(true);
 let d=m.state.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction(id,{type:'choose_target',decisionId:d.id,selectedIds:[beast]}).ok).toBe(true);
 m=restoreMatchSession(m.serializeSession(),auth);d=m.state.abilityRuntime!.pendingDecision!;
 expect(m.dispatchPlayerAction(id,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,1)}).ok).toBe(true);
 expect(own(master+'.skill.s17')!.zone).toBe('removed_from_game');
 const seal=own(master+'.command-spell')!;expect(seal.generatedBy).toBe(beast);
 advanceAbilityPhase(m.state,'action',m.state.round.roundNumber);m.state.round.prioritySeat=p.seat;
 spendMana(m.state,id,m.state.players.find(q=>q.id===id)!.mana);
 const use={type:'activate_ability' as const, cardInstanceId:seal.instanceId, abilityId:'command-spell.gain-mana'};
 expect(m.dispatchPlayerAction(id,use).ok).toBe(true);
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.state.players.find(q=>q.id===id)!.mana).toBe(4);
 expect(own(master+'.skill.s11')?.zone).toBe('definition_side_discard');
 expect(own(master+'.command-spell')?.zone).toBe('removed_from_game');
 expect(m.dispatchPlayerAction(id,use).ok).toBe(false);
});

function clearOpening(m:MatchSession){
 for(let n=0;n<30;n++){
  const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(!d&&!w)return;
  const res=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(res.ok).toBe(true);
 }
 throw new Error('Unresolved opening interaction');
}

it('publishes native Workshop deployment draws once and never exposes the Beast identity to opponents',()=>{
 const m=new MatchSession({...auth,seed:220,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
 clearOpening(m);
 const p=m.state.players.find(q=>q.masterCardId===master)!;
 const opponent=m.state.players.find(q=>q.id!==p.id)!.id;
 spendMana(m.state,p.id,p.mana);
 advanceAbilityPhase(m.state,'advance',m.state.round.roundNumber);
 m.state.round.prioritySeat=p.seat;
 const before=m.getClientProjection(p.id).latestVisualEventSeq ?? 0;
 const result=m.dispatchPlayerAction(p.id,{type:'deploy_player',locationId:'magic_workshop'});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(result.events.some(e=>e.type==='visual_side_deck_draw_committed')).toBe(false);
 const recent=(id:string)=>m.getClientProjection(id).recentVisualEvents!.filter(e=>e.seq>before);
 const own=recent(p.id).filter(e=>e.kind==='card_zone_transition' && e.fromZone==='special_deck');
 expect(own).toHaveLength(1);
 expect(m.state.cards.find(c=>c.instanceId===own[0]!.cardInstanceId)?.zone).toBe('definition_side_hand');
 expect(recent(opponent).filter(e=>e.kind==='cards_drawn')).toEqual([expect.objectContaining({actorPlayerId:p.id,count:1})]);
 expect(recent(opponent).some(e=>e.cardInstanceId===own[0]!.cardInstanceId || e.fromZone==='special_deck')).toBe(false);
 expect(m.getClientProjection(p.id).latestVisualEventSeq).toBe(m.getClientProjection(opponent).latestVisualEventSeq);
 const restored=restoreMatchSession(m.serializeSession(),auth);
 expect(restored.getClientProjection(p.id).recentVisualEvents?.some(e=>e.cardInstanceId===own[0]!.cardInstanceId)).toBe(false);
});

function enterBeastBattle(index:6|7,wrongOutcome=false,faceDown=false){
 let m=new MatchSession({...auth,seed:220,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
 clearOpening(m);
 const id=m.state.players.find(q=>q.masterCardId===master)!.id;
 const pid=(i:string)=>m.state.players.find(q=>q.id===i)!;
 const original=(i:number)=>m.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===master+'.skill.s'+i)!;
 for(let n=0;n<3;n++){
  spendMana(m.state,id,pid(id).mana);
  grantMana(m.state,id,12,{source:'generic'});
 }
 advanceAbilityPhase(m.state,'advance',m.state.round.roundNumber);m.state.round.prioritySeat=pid(id).seat;
 const source=original(index).instanceId;
 expect(original(index).zone).toBe('definition_side_hand');
 expect(m.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:original(1).instanceId,abilityId:'chaos.s1.play-beast'}).ok).toBe(true);
 const choose=(picks:string[])=>m.dispatchPlayerAction(id,{type:'choose_target',decisionId:m.state.abilityRuntime!.pendingDecision!.id,selectedIds:picks});
 expect(choose([source]).ok).toBe(true);
 if(index===7)expect(choose(m.state.abilityRuntime!.pendingDecision!.candidates.slice(0,2)).ok).toBe(true);
 expect(original(index).zone).toBe('attack_area');
 // The deterministic setup above draws the finite reserve to guarantee the
 // exact subject is in hand. Seed two legal, still-private draw cards for S6.
 if(index===6){
  const seeded=m.state.cards.filter(c=>c.ownerPlayerId===id&&c.zone==='definition_side_hand').slice(0,2);
  expect(seeded).toHaveLength(2);
  seeded.forEach(c=>{c.zone='definition_side_deck';});
 }
 const foes=m.state.players.filter(q=>q.id!==id).slice(0,2).map(p=>p.id);
 for(const p of m.state.players){p.locationId=[id,...foes].includes(p.id)?'miyama_town':'magic_workshop';p.vp=5;}
 m.state.eventPlacements=[];m.state.currentSituationModifiers=[];
 Object.assign(m.state.modeState as object,{terrainAssignments:{}});
 if(faceDown){
  m.state.abilityRuntime!.cardState[source]!.faceDown=true;
  original(index).visibility={scope:'owner_only',ownerPlayerId:id};
 }
 if((index===6)!==wrongOutcome){
  const enemy=foes[0]!;
  const stronger=Object.values(pack.rules.cards).find(c=>c.cardType==='basic_attack'&&c.cardFace.basePower===5)!;
  m.state.cards.push({instanceId:'beast-result-fixture-stronger',definitionId:stronger.id,ownerPlayerId:enemy,controllerPlayerId:enemy,zone:'attack_area',visibility:{scope:'public'}});
  m.state.abilityRuntime!.cardState['beast-result-fixture-stronger']={active:true,faceDown:false,playedRound:m.state.round.roundNumber};
 }
 advanceAbilityPhase(m.state,'battle',m.state.round.roundNumber);
 m.state.round.prioritySeat=7;
 expect(m.passPriority('p7').ok).toBe(true);
 return {m,id,foes,source};
}

it.each([[6,false],[6,true],[7,false],[7,true]] as const)('Beast S%s keeps results untouched until private acceptance=%s', (index,accept)=>{
 const {m,id,foes,source}=enterBeastBattle(index);
 const snapshot=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots!).find(r=>r.battleParticipantIds.includes(id))!;
 expect(snapshot).toBeDefined();
 expect(index===6?snapshot.loserIds:snapshot.winners).toContain(id);
 const abilityId=index===6?'chaos.s6.giant':'chaos.s7.sacrifice';
 const w=m.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId===abilityId))!;
 expect(w.controllerId).toBe(id);
 const signed=restoreMatchSession(m.serializeSession(),auth);
 expect(signed.getClientProjection(id).view.responseWindow?.id).toBe(w.id);
 expect(signed.getClientProjection(foes[0]!).view.responseWindow).toBeUndefined();
 const command={type:'resolve_response' as const,windowId:w.id,cardInstanceId:source,abilityId};
 const decline={type:'decline_this_window' as const,windowId:w.id};
 const count=()=>signed.state.cards.filter(c=>c.ownerPlayerId===id&&c.zone==='definition_side_hand').length;
 const points=()=>new Map(signed.state.players.map(p=>[p.id,p.vp]));
 const beforeCount=count(),beforePoints=points(),beforeRandom=signed.state.abilityRuntime!.randomState;
 const ctx={controllerId:id,sourceCardId:source,abilityId,event:w.event,variables:{},selections:{}};
 expect(()=>executeAbility(signed.state,ctx)).toThrow();
 expect(signed.dispatchPlayerAction(foes[0]!,command).ok).toBe(false);
 expect(signed.dispatchPlayerAction(foes[0]!,decline).ok).toBe(false);
 expect(signed.dispatchPlayerAction(id,{...command,windowId:w.id+'-forged'}).ok).toBe(false);
 expect(points()).toEqual(beforePoints);expect(count()).toBe(beforeCount);
 const beforeVisual=signed.getClientProjection(id).latestVisualEventSeq ?? 0;
 expect(signed.dispatchPlayerAction(id,accept?command:decline).ok).toBe(true);
 const transitions=(viewer:string)=>signed.getClientProjection(viewer).recentVisualEvents?.filter(e=>e.seq>beforeVisual && e.kind==='card_zone_transition') ?? [];
 const sideDraws=transitions(id).filter(e=>e.fromZone==='special_deck');
 expect(sideDraws).toHaveLength(accept&&index===6?2:0);
 expect(sideDraws.every(e=>e.toZone==='special_hand' && signed.state.cards.some(c=>c.instanceId===e.cardInstanceId && c.zone==='definition_side_hand'))).toBe(true);
 expect(transitions(foes[0]!)).toHaveLength(0);
 expect(signed.dispatchPlayerAction(id,command).ok).toBe(false);
 expect(count()).toBe(beforeCount+(accept&&index===6?2:0));
 if(!accept)expect(signed.state.abilityRuntime!.randomState).toBe(beforeRandom);
 for(const [playerId,vp] of points()){
  const delta=accept&&index===7?(playerId===id?2:snapshot.loserIds.includes(playerId)?-2:0):0;
  expect(vp).toBe(Math.max(0,beforePoints.get(playerId)!+delta));
 }
 expect(restoreMatchSession(signed.serializeSession(),auth).state.players.map(p=>p.vp)).toEqual(signed.state.players.map(p=>p.vp));
});

it.each([[6,true,false],[7,true,false],[6,false,true],[7,false,true]] as const)('Beast S%s opens no response for wrong result=%s, hidden source=%s',(index,wrong,hidden)=>{
 const {m}=enterBeastBattle(index,wrong,hidden);
 const id=index===6?'chaos.s6.giant':'chaos.s7.sacrifice';
 expect(m.state.abilityRuntime!.responseWindows.some(w=>w.choices.some(c=>c.abilityId===id))).toBe(false);
});

it.each([[5,1],[11,1],[12,1],[5,0]] as const)(
 'Devour reports only applied mana from %i after selecting %i private Beasts', (before,count)=>{
  const session=new MatchSession({...auth,seed:220,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
  clearOpening(session);
  const owner=()=>session.state.players.find(q=>q.masterCardId===master)!;
  const id=owner().id,foe=session.state.players.find(p=>p.id!==id)!.id;
  const own=(index:number)=>session.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===master+'.skill.s'+index)!;
  for(let i=0;i<3;i++){spendMana(session.state,id,owner().mana);grantMana(session.state,id,12,{source:'generic'});}
  advanceAbilityPhase(session.state,'advance',session.state.round.roundNumber);
  session.state.round.prioritySeat=owner().seat;
  expect(own(3).zone).toBe('definition_side_hand');
  expect(session.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:own(1).instanceId,abilityId:'chaos.s1.play-beast'}).ok).toBe(true);
  const first=session.state.abilityRuntime!.pendingDecision!;
  const source=own(3).instanceId;
  expect(session.dispatchPlayerAction(id,{type:'choose_target',decisionId:first.id,selectedIds:[source]}).ok).toBe(true);
  expect(own(3)).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
  advanceAbilityPhase(session.state,'action',session.state.round.roundNumber);
  session.state.round.prioritySeat=owner().seat;
  owner().mana=before;
  const abilityId='chaos.s3.devour';
  expect(session.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:source,abilityId}).ok).toBe(true);
  const pending=session.state.abilityRuntime!.pendingDecision!;
  expect(pending.target.id).toBe('chaos-beast-devour');
  const selected=pending.candidates.slice(0,count);
  expect(selected).toHaveLength(count);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  const choose={type:'choose_target' as const,decisionId:pending.id,selectedIds:selected};
  expect(restored.dispatchPlayerAction(foe,choose).ok).toBe(false);
  expect(restored.dispatchPlayerAction(id,choose).ok).toBe(true);
  const after=Math.min(12,before+2*count),delta=after-before;
  expect(restored.state.players.find(q=>q.id===id)!.mana).toBe(after);
  const read=()=>restored.state.abilityRuntime!.events.filter(e=>e.type==='mana_adjusted'&&e.sourceCardId===source&&e.abilityId===abilityId);
  const expected=delta?[expect.objectContaining({controllerId:id,playerId:id,resource:'mana',before,after,delta,requestedDelta:2*count})]:[];
  expect(read()).toEqual(expected);
  for(const viewer of [foe,'spectator:devour-stage2c']){
    const logs=restored.projectToClientState(viewer).logs;
    const choice=logs.findLast(row=>row.type==='dispatch_ok'&&(row.payload?.command as {type?:string}|undefined)?.type==='choose_target');
    expect(choice?.payload?.command).toEqual({type:'choose_target',privateSelection:'redacted'});
    const journal=Array.isArray(choice?.payload?.tableJournal)?choice.payload.tableJournal:[];
    expect(journal.flatMap(row=>Array.isArray(row.deltas)?row.deltas:[])).toEqual(delta?[{player:id,resource:'mana',amount:delta}]:[]);
    for(const card of selected)expect(JSON.stringify(choice)).not.toContain(card);
  }
  expect(restored.dispatchPlayerAction(id,choose).ok).toBe(false);
  expect(read()).toEqual(expected);
});
