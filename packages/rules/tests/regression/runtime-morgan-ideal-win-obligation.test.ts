import {TEZCAT_S2_ABILITY_ID,TEZCAT_S2_SOURCE_ID} from '../../src/ability/tezcat-secret-battle-plan';
import {expect,it} from 'vitest';
import {restoreMatchSession} from '../../src/match-session';
import {createPostOpeningSession,referenceSevenMasters,referenceSevenServants,humans} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {MORGAN_AVALON,MORGAN_AVALON_ABILITY,morganAvalonActive} from '../../src/ability/morgan-avalon-advance';
import {MORGAN_IDEAL,MORGAN_IDEAL_RECEIPT,morganCurrentActivatedNoblePhantasms} from '../../src/ability/morgan-ideal-removals';
import {ANGEL_HEART,ANGEL_GRANT,BLUE_MAGIC,BLUE_MAGIC_REWARD,LAST_LAUGH,LAST_REWARD,LAST_DISCARD} from '../../src/ability/event-reward-routing';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../../src/ability/event-rule';
type Session=ReturnType<typeof createPostOpeningSession>;
const auth={persistenceSecret:'morgan-win-obligation-probe',persistenceScope:'morgan-win-obligation-probe'};
function dispatch(room:Session,id:string,command:Parameters<Session['dispatchPlayerAction']>[1]){
 const result=room.dispatchPlayerAction(id,command);expect(result.ok,JSON.stringify({command,rejection:result.rejection})).toBe(true);
}
function setup(first:string,second:string,events:string[]=[],opponent:string=referenceSevenServants[1]!,qualifies=true){
 const room=createPostOpeningSession({seed:71,preserveRosterOrder:true,startingMasterIds:[...referenceSevenMasters],
 startingServantIds:['servant.morgan',opponent,...referenceSevenServants.slice(2)],humanPlayerIds:[...humans],eventPoolId:'event-set.moon_holy_grail',...auth});
 let s=room.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 s.abilityRuntime!.pendingDecision=undefined;s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];
 for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';p.mana=25;p.vp=12;}
 s.players[0]!.commandSpells=3;advanceAbilityPhase(s,'advance',s.round.roundNumber);s.round.prioritySeat=1;
 dispatch(room,'p1',{type:'activate_ability',cardInstanceId:'p1-'+MORGAN_AVALON,abilityId:MORGAN_AVALON_ABILITY});
 if(room.state.abilityRuntime!.pendingDecision){const d=room.state.abilityRuntime!.pendingDecision;dispatch(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]});}
 expect(morganAvalonActive(room.state,'p1')).toBe(true);
 s=room.state;advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=1;
 dispatch(room,'p1',{type:'skip_normal_move'});
 const ids:string[]=[];
 for(const def of [first,second]){
   const c=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===def&&!ids.includes(c.instanceId))!;
   expect(c,def).toBeDefined();
   if(def!==MORGAN_IDEAL){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
   ids.push(c.instanceId);
   dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
 }
 dispatch(room,'p1',{type:'confirm_staged_attack'});
 s=room.state;
 if(qualifies)for(const id of ids)expect(getEffectiveCardAttributes(s,id)).toContain('宝具');
 expect(morganCurrentActivatedNoblePhantasms(s,'p1',()=>false).map(c=>c.id).sort()).toEqual(qualifies?[...ids].sort():[]);
 for(const event of events){
  if(!s.eventDeck!.includes(event))s.eventDeck!.unshift(event);
  const candidate=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(c=>c.eventCardId===event)!;
  expect(candidate).toBeDefined();
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[candidate.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
 }
 if(opponent==='servant.medea'){
   const removed=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.medea.skill.sc-medea-np')!;
   removed.zone='removed_from_game';removed.visibility={scope:'public'};
   const medea=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.medea.skill.sc-medea-1')!;
   const hand=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')!;
   s.round.prioritySeat=2;
   dispatch(room,'p2',{type:'skip_normal_move'});
   dispatch(room,'p2',{type:'stage_attack_card',cardInstanceId:medea.instanceId,faceDown:false});
   dispatch(room,'p2',{type:'stage_attack_card',cardInstanceId:hand.instanceId,faceDown:true});
   dispatch(room,'p2',{type:'confirm_staged_attack'});
 }
 if(opponent==='servant.nursery'){
   s.players[1]!.locationId='shinto';s.players[2]!.locationId='shinto';s.players[3]!.locationId='miyama_town';
   const nursery=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
   const dark=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')!;
   s.round.prioritySeat=2;dispatch(room,'p2',{type:'skip_normal_move'});
   dispatch(room,'p2',{type:'stage_attack_card',cardInstanceId:nursery.instanceId,faceDown:false});
   dispatch(room,'p2',{type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});
   dispatch(room,'p2',{type:'confirm_staged_attack'});
   s.round.prioritySeat=3;dispatch(room,'p3',{type:'skip_normal_move'});
   const strong=s.cards.filter(c=>c.ownerPlayerId==='p3'&&['hand','deck'].includes(c.zone)&&
     s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').sort((a,b)=>
       Number(s.abilityRuntime!.pack.cards[b.definitionId]?.cardFace.basePower??0)-Number(s.abilityRuntime!.pack.cards[a.definitionId]?.cardFace.basePower??0)).slice(0,2);
   expect(strong).toHaveLength(2);
   for(const c of strong){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p3'};}
   for(const c of strong)dispatch(room,'p3',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
   dispatch(room,'p3',{type:'confirm_staged_attack'});
 }
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.startingSeat=1;s.round.prioritySeat=1;
 if(opponent==='servant.medea'){
   const medea=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.medea.skill.sc-medea-1')!;
   s.round.prioritySeat=2;dispatch(room,'p2',{type:'activate_ability',cardInstanceId:medea.instanceId,abilityId:'sc-medea-1.declare'});s.round.prioritySeat=1;
 }
 return {room,ids};
}
function run(room:Session,stopAtWindow?:string,stopAtDecisionController?:string){
 for(let i=0;i<40&&room.state.round.activePhase==='battle';i++){
  const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(stopAtWindow&&w?.opens===stopAtWindow)return;
  if(stopAtDecisionController&&d?.controllerId===stopAtDecisionController)return;
  if(d){dispatch(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
  if(w){dispatch(room,w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
  const p=room.projectToClientState('p1').priorityPlayerId;
  const result=room.passPriority(p);if(result.rejection?.code==='battle_settling'){room.advanceToNextDecision();continue;}expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
}
const receipts=(room:Session)=>room.state.abilityRuntime!.events.filter(e=>e.type===MORGAN_IDEAL_RECEIPT).map(e=>e.cardInstanceId).sort();
const verify=(room:Session,ids:string[])=>{
 expect(room.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual(['p1']);
 expect(receipts(room)).toEqual([...ids].sort());
 for(const id of ids)expect(room.state.cards.find(c=>c.instanceId===id)?.zone).toBe('removed_from_game');
}
it.each([['basic.preparation','card.carda3'],['card.carda3',MORGAN_IDEAL],['basic.preparation','basic.preparation'],['card.carda3','card.carda3']])('natural mixed and equal attack win %s + %s removes both without pending event', (first,second)=>{
 const {room,ids}=setup(first,second);run(room);verify(room,ids);
},30000);
it.each([['basic.preparation','card.carda3'],['card.carda3',MORGAN_IDEAL]])('real Angel Heart selection after win %s + %s keeps Morgan removal once',(first,second)=>{
 const {room,ids}=setup(first,second,[ANGEL_HEART]);run(room,ANGEL_GRANT);
 const w=room.state.abilityRuntime!.responseWindows[0]!;
 expect(w.opens).toBe(ANGEL_GRANT);expect(receipts(room)).toEqual([]);
 dispatch(room,'p1',{type:'resolve_response',windowId:w.id,cardInstanceId:w.choices[0]!.cardInstanceId,abilityId:ANGEL_GRANT});
 run(room);expect(room.state.abilityRuntime!.rulerSealBindings.some(b=>b.abilityId===ANGEL_GRANT)).toBe(true);verify(room,ids);
},30000);

it('multiple real win windows survive a signed restore, decline then grant, and settle exactly once',()=>{
 let {room,ids}=setup('basic.preparation','card.carda3',[LAST_LAUGH,ANGEL_HEART]);run(room,LAST_REWARD);
 expect(room.state.abilityRuntime!.responseWindows.map(w=>w.opens)).toContain(ANGEL_GRANT);
 expect(receipts(room)).toEqual([]);
 const declared=room.state.abilityRuntime!.events.find(e=>e.type==='morgan_ideal_win_obligation_declared')!;
 expect(declared.visibility).toBe('p1');
 const tamper=restoreMatchSession(room.serializeSession(),auth);
 tamper.state.abilityRuntime!.processedEvents=tamper.state.abilityRuntime!.processedEvents.filter(k=>!k.startsWith('morgan-ideal-win-obligation:declared:'));
 expect(()=>restoreMatchSession(tamper.serializeSession(),auth)).toThrow();
 const forged=restoreMatchSession(room.serializeSession(),auth);
 const key=forged.state.abilityRuntime!.processedEvents.find(k=>k.startsWith('morgan-ideal-win-obligation:declared:'))!;
 forged.state.abilityRuntime!.processedEvents.push(key.replace(':declared:',':done:'));
 expect(()=>restoreMatchSession(forged.serializeSession(),auth)).toThrow();
 const deleted=restoreMatchSession(room.serializeSession(),auth);
 deleted.state.abilityRuntime!.events=deleted.state.abilityRuntime!.events.filter(e=>e.type!=='morgan_ideal_win_obligation_declared');
 expect(()=>restoreMatchSession(deleted.serializeSession(),auth)).toThrow();
 room=restoreMatchSession(room.serializeSession(),auth);
 const first=room.state.abilityRuntime!.responseWindows[0]!;
 dispatch(room,'p1',{type:'decline_this_window',windowId:first.id});
 expect(receipts(room)).toEqual([]);
 room=restoreMatchSession(room.serializeSession(),auth);
 const w=room.state.abilityRuntime!.responseWindows[0]!;
 expect(w.opens).toBe(ANGEL_GRANT);
 const cmd={type:'resolve_response' as const,windowId:w.id,cardInstanceId:w.choices[0]!.cardInstanceId,abilityId:ANGEL_GRANT};
 dispatch(room,'p1',cmd);
 expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(false);
 run(room);verify(room,ids);
 room=restoreMatchSession(room.serializeSession(),auth);verify(room,ids);
 const done=room.state.abilityRuntime!.events.filter(e=>e.type==='morgan_ideal_win_obligation_consumed');
 expect(done).toHaveLength(1);expect(done[0]!.movedCount).toBe(2);
 done[0]!.movedCount=0;expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);
it('real Blue Magic reward branch also resumes the established Morgan removal',()=>{
 const {room,ids}=setup('card.carda3',MORGAN_IDEAL,[BLUE_MAGIC]);
 room.state.players[0]!.mana=12;run(room,BLUE_MAGIC_REWARD);
 const w=room.state.abilityRuntime!.responseWindows[0]!;expect(w.opens).toBe(BLUE_MAGIC_REWARD);expect(receipts(room)).toEqual([]);
 dispatch(room,'p1',{type:'resolve_response',windowId:w.id,cardInstanceId:w.choices[0]!.cardInstanceId,abilityId:BLUE_MAGIC_REWARD});
 run(room);verify(room,ids);
},30000);
it('real losing Medea private selection and Angel response both finish before Morgan consumption',()=>{
 let {room,ids}=setup('card.carda3',MORGAN_IDEAL,[ANGEL_HEART],'servant.medea');
 const removed=room.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.medea.skill.sc-medea-np')!;
 run(room,ANGEL_GRANT);
 expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(receipts(room)).toEqual([]);
 const w=room.state.abilityRuntime!.responseWindows[0]!;expect(w.opens).toBe(ANGEL_GRANT);
 dispatch(room,'p1',{type:'resolve_response',windowId:w.id,cardInstanceId:w.choices[0]!.cardInstanceId,abilityId:ANGEL_GRANT});
 run(room,undefined,'p2');
 expect(room.state.abilityRuntime!.responseWindows.some(w=>w.opens===ANGEL_GRANT)).toBe(false);
 const decision=room.state.abilityRuntime!.pendingDecision!;
 expect(decision?.controllerId).toBe('p2');expect(decision.candidates).toContain(removed.instanceId);expect(receipts(room)).toEqual([]);
 room=restoreMatchSession(room.serializeSession(),auth);
 const resumed=room.state.abilityRuntime!.pendingDecision!;
 dispatch(room,'p2',{type:'choose_target',decisionId:resumed.id,selectedIds:[removed.instanceId]});
 expect(room.state.cards.find(c=>c.instanceId===removed.instanceId)?.zone).toBe('skill');
 run(room);verify(room,ids);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='morgan_ideal_win_obligation_consumed')).toHaveLength(1);
},30000);

it('holds the actual Tezcat joined attack across a win response and signed restore',()=>{
  const morganFirst=true;
  const auth={persistenceSecret:'morgan-tezcat-joint-match-signed-regression-private',persistenceScope:'morgan-tezcat-joint-match'};
  const roster=['servant.morgan','servant.tezcat','servant.carmilla','servant.sasaki','servant.darius','servant.stheno','servant.hassan'];
  let room=createPostOpeningSession({startingMasterIds:referenceSevenMasters,...auth,startingServantIds:roster,humanPlayerIds:[...humans],seed:8832});
  const s=room.state;
  const m=s.players.find(p=>p.servantCardId===roster[0])!,t=s.players.find(p=>p.servantCardId===roster[1])!;
  const send=(id:string,command:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const res=room.dispatchPlayerAction(id,command);
    expect(res.ok,JSON.stringify({id,command,rejection:res.rejection})).toBe(true);
  };
  for(let i=0;i<35&&s.round.activePhase==='round_start';i++){
    const w=s.abilityRuntime!.responseWindows[0]!;
    send(w.controllerId,{type:'decline_this_window',windowId:w.id});
  }
  expect(s.round.activePhase).toBe('preparation');
  const round=s.round.roundNumber;
  advanceAbilityPhase(s,'advance',round);
  s.round.prioritySeat=m.seat;
  const av=room.getPlayerView(m.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===MORGAN_AVALON_ABILITY);
  expect(av?.type).toBe('activate_ability');
  if(av?.type!=='activate_ability')throw Error('Missing Avalon');
  send(m.id,av);
  advanceAbilityPhase(s,'action',round);
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players)p.locationId=p.id===m.id||p.id===t.id?'miyama_town':'shinto';
  for(const p of s.players.filter(p=>p.id===m.id||p.id===t.id)){p.mana=25;p.vp=6;}
  const pack=s.abilityRuntime!.pack;
  const top=s.cards.find(c=>c.ownerPlayerId===m.id&&c.zone==='deck'&&
    (pack.cards[c.definitionId]?.cardFace.attributes as string[]|undefined)?.includes('魔术'))!;
  expect(top).toBeDefined();
  s.cards=[top,...s.cards.filter(c=>c!==top)];
  const stage=(id:string,definitionId:string)=>{
    const card=s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===definitionId)!;
    const partner=s.cards.find(c=>c.ownerPlayerId===id&&c.zone==='hand'&&pack.cards[c.definitionId]?.cardType==='basic_attack'&&
      !(pack.cards[c.definitionId]?.cardFace.attributes as string[]|undefined)?.includes('魔术')&&c.definitionId!=='basic.preparation')!;
    expect(partner).toBeDefined();
    s.round.prioritySeat=s.players.find(p=>p.id===id)!.seat;
    send(id,{type:'skip_normal_move'});
    send(id,{type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
    send(id,{type:'stage_attack_card',cardInstanceId:partner.instanceId,faceDown:false});
    send(id,{type:'confirm_staged_attack'});
  };
  initializeActionTurns(s);
  stage(m.id,MORGAN_IDEAL);
  stage(t.id,TEZCAT_S2_SOURCE_ID);
  if(!s.eventDeck!.includes(ANGEL_HEART))s.eventDeck!.unshift(ANGEL_HEART);
  const candidate=listEventRuleCandidates(s,pack,['event_deck']).find(c=>c.eventCardId===ANGEL_HEART)!;
  moveEventRuleCandidates(s,pack,[candidate.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
  advanceAbilityPhase(s,'battle',round);
  s.round.startingSeat=(morganFirst?m:t).seat;
  s.round.prioritySeat=t.seat;
  send(t.id,{type:'activate_ability',cardInstanceId:s.cards.find(c=>c.ownerPlayerId===t.id&&c.definitionId===TEZCAT_S2_SOURCE_ID)!.instanceId,abilityId:TEZCAT_S2_ABILITY_ID});
  expect(room.runUntilHumanInputOrStop()).toBe('human_input');
  room=restoreMatchSession(room.serializeSession(),auth);
  for(const [player,x] of [[m,1],[t,0]] as const){
    const ticket=room.getPlayerView(player.id).pendingDecision!;
    expect(ticket?.candidates).toContain('tezcat-x:'+x);
    send(player.id,{type:'choose_target',decisionId:ticket.id,selectedIds:['tezcat-x:'+x]});
  }
  for(let i=0;i<25&&room.state.round.activePhase==='battle';i++){
    const rt=room.state.abilityRuntime!,w=rt.responseWindows[0];
    if(w?.opens===ANGEL_GRANT)break;
    if(w){send(w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
    const d=rt.pendingDecision;
    if(d){send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
    const p=room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
    const res=room.passPriority(p.id);
    if(res.rejection?.code==='battle_settling'){room.advanceToNextDecision();continue;}
    expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
  }
  expect(room.state.abilityRuntime!.responseWindows[0]?.opens).toBe(ANGEL_GRANT);
  expect(room.state.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('attack_area');
  room=restoreMatchSession(room.serializeSession(),auth);
  const angel=room.state.abilityRuntime!.responseWindows[0]!;
  send(angel.controllerId,{type:'resolve_response',windowId:angel.id,cardInstanceId:angel.choices[0]!.cardInstanceId,abilityId:ANGEL_GRANT});
  for(let i=0;i<25&&room.state.round.activePhase==='battle';i++){
    const rt=room.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(d){send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
    if(w){send(w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
    const p=room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
    const res=room.passPriority(p.id);
    if(res.rejection?.code==='battle_settling'){room.advanceToNextDecision();continue;}
    expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
  }
  const battle=room.battleHistory.find(b=>b.battlefieldId==='miyama_town');
  expect(battle?.winnerPlayerIds).toEqual([m.id]);
  expect(room.state.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('removed_from_game');
  expect(room.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===top.instanceId)).toBe(false);
  const removed=room.state.abilityRuntime!.events.filter(e=>e.type===MORGAN_IDEAL_RECEIPT).map(e=>e.cardInstanceId);
  const played=room.state.cards.find(c=>c.ownerPlayerId===m.id&&c.definitionId===MORGAN_IDEAL)!;
  expect(removed).toContain(played.instanceId);
  expect(removed).toContain(top.instanceId);
  expect(removed.filter(id=>id===top.instanceId)).toHaveLength(1);
  room=restoreMatchSession(room.serializeSession(),auth);
},30000);
it('a legitimate Morgan win with zero qualifying Noble Phantasms consumes once and legacy completed snapshots never replay',()=>{
  let {room}=setup('card.cardb1','card.cardb2',[],referenceSevenServants[1]!,false);
  run(room);verify(room,[]);
  const done=room.state.abilityRuntime!.events.filter(e=>e.type==='morgan_ideal_win_obligation_consumed');
  expect(done).toHaveLength(1);expect(done[0]!.movedCount).toBe(0);
  room=restoreMatchSession(room.serializeSession(),auth);verify(room,[]);
  // A legitimate historical snapshot had no new declaration/completion witness.
  // Compatibility must not recreate or replay the already completed win.
  const runtime=room.state.abilityRuntime!;
  runtime.processedEvents=runtime.processedEvents.filter(key=>!key.startsWith('morgan-ideal-win-obligation:'));
  runtime.events=runtime.events.filter(event=>!event.type.startsWith('morgan_ideal_win_obligation_'));
  room=restoreMatchSession(room.serializeSession(),auth);verify(room,[]);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='morgan_ideal_win_obligation_consumed')).toBe(false);
},30000);
it('a real other-field Nursery pre-loss restart cannot create a Morgan win obligation before the scoring barrier',()=>{
  let {room,ids}=setup('basic.preparation','card.carda3',[],'servant.nursery');
  const round=room.state.round.roundNumber;
  run(room);
  expect(room.state.round.activePhase).toBe('preparation');expect(room.state.round.roundNumber).toBe(round);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='round_restarted_from_preparation')).toBe(true);
  expect(receipts(room)).toEqual([]);
  expect(room.state.abilityRuntime!.events.some(e=>e.type.startsWith('morgan_ideal_win_obligation_'))).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.state.round.activePhase).toBe('preparation');
  const s=room.state;
  for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p4'?'miyama_town':'magic_workshop';p.mana=12;}
  advanceAbilityPhase(s,'advance',round);advanceAbilityPhase(s,'action',round);initializeActionTurns(s);s.round.prioritySeat=1;
  dispatch(room,'p1',{type:'skip_normal_move'});
  const retry=['card.cardb1','card.cardb2'].map(def=>s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===def)!);
  for(const c of retry){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
  for(const c of retry)dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  dispatch(room,'p1',{type:'confirm_staged_attack'});
  advanceAbilityPhase(s,'battle',round);s.round.startingSeat=1;s.round.prioritySeat=1;
  run(room);
  expect(room.battleHistory.some(b=>b.battlefieldId==='miyama_town'&&b.winnerPlayerIds.includes('p1'))).toBe(true);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='morgan_ideal_win_obligation_consumed')).toHaveLength(1);
  expect(receipts(room)).toEqual([]);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='morgan_ideal_win_obligation_consumed')).toHaveLength(1);
},30000);