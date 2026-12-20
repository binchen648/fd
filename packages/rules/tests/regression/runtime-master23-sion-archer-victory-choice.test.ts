
import { expect, it } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession, type MatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns, processAbilityEvent } from '../../src/ability/interpreter';

const auth={persistenceSecret:'sion-archer-victory-opt-in',persistenceScope:'sion-archer-victory-opt-in'};
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const masters=['master.sion','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'];
const partner='servant.robin';
const servants=Object.entries(content.rules.decks).filter(([id,d])=>id!==partner&&d.length===12).slice(0,6).map(([id])=>id);
// Seed 17 pairs the first master with the third supplied servant.
servants.splice(2,0,partner);
const victory='sion.s7.independent-battle';
function make(){
 const m=createMatchSession({seed:17,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats,...auth});
 expect(m.state.players.find(p=>p.masterCardId==='master.sion')?.servantCardId).toBe(partner);
 return m;
}
function command(m:MatchSession,id:string,c:Parameters<MatchSession['dispatchPlayerAction']>[1]){
 const ans=m.dispatchPlayerAction(id,c);expect(ans.ok,JSON.stringify({c,rejection:ans.rejection})).toBe(true);
}
function clear(m:MatchSession){
 for(let i=0;i<50;i++){
  const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
  if(d) command(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
  else if(w) command(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
  else return;
 }
 throw new Error('setup did not clear');
}
it.each(['accept','decline','loss'] as const)('Sion Archer EX handles actual battle outcome: %s',result=>{
 let m=make();
 const owner=()=>m.state.players.find(p=>p.masterCardId==='master.sion')!;
 const pid=owner().id, enemyId=m.state.players.find(p=>p.id!==pid)!.id;
 const other=()=>m.state.players.find(p=>p.id===enemyId)!;
 const saved=()=>restoreMatchSession(m.serializeSession(),auth);
 // Pick the cafeteria's covered skill first, keeping further setup decisions deterministic.
 clear(m);
 const school=m.state.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId==='master.sion.skill.s3')!;
 const origin=school.generatedBy!;
 const source=m.state.abilityRuntime!.cardState[school.instanceId]!.trainingCover!.coveredInstanceId;
 for(let i=1;i<=2;i++){
  advanceAbilityPhase(m.state,'battle',i);
  for(const p of m.state.players){p.locationId='shinto';p.mana=5;}
  m.state.round.prioritySeat=owner().seat;
  command(m,pid,{type:'activate_ability',cardInstanceId:school.instanceId,abilityId:'sion.s3.cafeteria'});
  advanceAbilityPhase(m.state,'preparation',i+1);
  m.state.round.prioritySeat=owner().seat;
  m=saved();
 }
 command(m,pid,{type:'activate_ability',cardInstanceId:origin,abilityId:'sion.s1.train-class-ex'});
 expect(m.state.cards.find(c=>c.instanceId===source)?.definitionId).toBe('master.sion.skill.s7');
 const hand=(id:string,def:string)=>{
  const old=m.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===def&&c.zone==='deck');
  if(old){old.zone='hand';return old.instanceId;}
  const instanceId=id+'-archer-audit-basic-'+m.state.cards.length;
  m.state.cards.push({instanceId,definitionId:def,ownerPlayerId:id,controllerPlayerId:id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:id}});
  return instanceId;
 };
 for(const p of m.state.players){p.locationId=p.id===pid||p.id===enemyId?'shinto':'magic_workshop';p.mana=16;}
 m.state.battleDeclarations=[{battlefieldId:'shinto'}];m.state.eventPlacements=[];m.state.currentSituationModifiers=[];
 owner().vp=20;
 const round=m.state.round.roundNumber;
 advanceAbilityPhase(m.state,'action',round);initializeActionTurns(m.state);
 const play=(id:string,seat:number,ids:string[])=>{
  m.state.round.prioritySeat=seat;
  command(m,id,{type:'skip_normal_move'});
  for(const cardInstanceId of ids)command(m,id,{type:'stage_attack_card',cardInstanceId});
  command(m,id,{type:'confirm_staged_attack'});
 };
 play(pid,owner().seat,[source,hand(pid,'card.cardb1')]);
 const attack=result==='loss'?'card.cardb5':'card.cardb1';
 play(enemyId,other().seat,[hand(enemyId,attack),hand(enemyId,attack)]);
 advanceAbilityPhase(m.state,'battle',round);clear(m);
 m=saved();
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const proof=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.battlefieldId==='shinto'&&x.battlePhaseResolutionId==='battle-phase:'+round)!;
 expect(proof.winners.includes(pid)).toBe(result!=='loss');
 const response=m.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId===victory));
 if(result==='loss'){
  expect(response).toBeUndefined();expect(owner().vp).toBe(17);
  m=saved();expect(owner().vp).toBe(17);
  return;
 }
 expect(response?.controllerId).toBe(pid);
 expect(m.getClientProjection(enemyId).view.responseWindow).toBeUndefined();
 expect(m.state.abilityRuntime!.events.filter(e=>e.sourceCardId===source&&e.abilityId===victory&&e.type==='effect_resolved')).toHaveLength(0);
 const before=owner().vp;
 m=saved();
 expect(m.getClientProjection(pid).view.responseWindow?.id).toBe(response!.id);
 const click={type:'resolve_response' as const,windowId:response!.id,cardInstanceId:source,abilityId:victory};
 expect(m.dispatchPlayerAction(enemyId,click).ok).toBe(false);
 command(m,pid,result==='accept'?click:{type:'decline_this_window',windowId:response!.id});
 m=saved();
 expect(owner().vp).toBe(before+(result==='accept'?2:0));
 expect(m.dispatchPlayerAction(pid,click).ok).toBe(false);
 processAbilityEvent(m.state,response!.event);
 expect(owner().vp).toBe(before+(result==='accept'?2:0));
});


it('awards Gym experience for a genuine contest, then cannot award it again after removal',()=>{
 let m=make();
 clear(m);
 const pid=m.state.players.find(p=>p.masterCardId==='master.sion')!.id;
 const rival=m.state.players.find(p=>p.id!==pid)!.id;
 const gym=m.state.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId==='master.sion.skill.s4')!;
 const acc=()=>m.state.abilityRuntime!.cardState[gym.instanceId]!.sionGymExperience??0;
 const duel=(round:number)=>{
  const s=m.state;
  for(const p of s.players){p.locationId=p.id===pid||p.id===rival?'shinto':'magic_workshop';p.mana=12;}
  s.battleDeclarations=[{battlefieldId:'shinto'}];
  s.currentSituationModifiers=[];s.eventPlacements=[];
  advanceAbilityPhase(s,'action',round);
  initializeActionTurns(s);
  for(const id of [pid,rival]) {
   s.round.prioritySeat=s.players.find(p=>p.id===id)!.seat;
   command(m,id,{type:'skip_normal_move'});
   for(const i of [1,2]){
    const instanceId=id+'-gym-contest-'+round+'-'+i;
    s.cards.push({instanceId,definitionId:'card.cardb1',ownerPlayerId:id,controllerPlayerId:id,zone:'hand',
      visibility:{scope:'owner_only',ownerPlayerId:id}});
    command(m,id,{type:'stage_attack_card',cardInstanceId:instanceId,faceDown:false});
   }
   command(m,id,{type:'confirm_staged_attack'});
  }
  advanceAbilityPhase(s,'battle',round);clear(m);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{})
    .some(x=>x.battlefieldId==='shinto' && x.battlePhaseResolutionId==='battle-phase:'+round)).toBe(true);
 };
 duel(1);
 expect(acc()).toBe(1);
 const facts=(viewer:string)=>m.getClientProjection(viewer).logs.flatMap(log=>{
   const projected=log.payload?.automaticFacts;
   return Array.isArray(projected)?projected.filter(f=>f.change?.kind==='sion_experience'):[];
 });
 const recorded=facts(pid);
 expect(recorded).toHaveLength(1);
 expect(recorded[0]).toMatchObject({sourceCardName:'迦勒底·体育馆',audience:'owner',
   change:{kind:'sion_experience',before:0,after:1,delta:1}});
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(facts(pid)).toEqual(recorded);
 expect(facts(rival)).toEqual([]);
 expect(facts('spectator')).toEqual([]);
 for(const viewer of [rival,'spectator']) {
  expect(JSON.stringify(m.getClientProjection(viewer).logs))
    .not.toContain(String(recorded[0]!.id).split(':auto:')[0]+'"');
 }
 expect(m.getPlayerView(pid).cards.find(c=>c.instanceId===gym.instanceId)?.trainingCover?.experience).toBe(1);
 clear(m);
 advanceAbilityPhase(m.state,'preparation',2);
 m.state.round.prioritySeat=m.state.players.find(p=>p.id===pid)!.seat;
 command(m,pid,{type:'activate_ability',cardInstanceId:gym.generatedBy!,abilityId:'sion.s1.release-gym'});
 expect(m.state.cards.find(c=>c.instanceId===gym.instanceId)?.zone).toBe('removed_from_game');
 duel(2);
 expect(acc()).toBe(1);
 expect(facts(pid)).toEqual(recorded);
},30_000);
