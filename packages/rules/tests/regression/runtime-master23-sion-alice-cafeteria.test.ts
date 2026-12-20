
import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

it('grants Cafeteria mana once to a same-location phantom owner and retains the experience on restore',()=>{
 const seats=['p1','p2','p3','p4','p5','p6','p7'];
 const auth={persistenceSecret:'audit-cross',persistenceScope:'audit-cross'};
 const masters=['master.alice','master.sion','master.akiha','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
 const servants=Object.entries(pack.rules.decks).filter(([,d])=>d.length===12).slice(0,7).map(([id])=>id);
 let m=createMatchSession({seed:17,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats,...auth});
 const cmd=(id:string,c:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const result=m.dispatchPlayerAction(id,c);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 for(let i=0;i<50;i++){
  const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
  if(!d&&!w)break;
  if(d)cmd(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
  else cmd(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
 }
 const alice=()=>m.state.players.find(p=>p.masterCardId==='master.alice')!;
 const sion=()=>m.state.players.find(p=>p.masterCardId==='master.sion')!;
 const src=(id:string)=>m.state.cards.find(c=>c.definitionId===id)!;
 for(const p of m.state.players){p.mana=10;p.locationId=p.id===alice().id?'miyama_town':'magic_workshop';}
 Object.assign(m.state.round,{roundNumber:2,activePhase:'advance',prioritySeat:alice().seat});
 cmd(alice().id,{type:'activate_ability',cardInstanceId:src('master.alice.skill.s1').instanceId,abilityId:'alice.s1.deploy'});
 const d=m.state.abilityRuntime!.pendingDecision!;
 cmd(alice().id,{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.getClientProjection(sion().id).view.extraPlayerPresences).toContainEqual({playerId:alice().id,locationId:'shinto',kind:'alice_phantom'});
 sion().locationId='shinto';
 Object.assign(m.state.round,{activePhase:'battle',prioritySeat:sion().seat});
 const ca=src('master.sion.skill.s3').instanceId;
 cmd(sion().id,{type:'activate_ability',cardInstanceId:ca,abilityId:'sion.s3.cafeteria'});
 m=restoreMatchSession(m.serializeSession(),auth);
 expect([sion().mana,alice().mana,m.state.abilityRuntime!.cardState[ca]?.sionCafeteriaExperience]).toEqual([11,11,1]);
 expect(alice().locationId).toBe('miyama_town');
 expect(m.state.players.filter(p=>p.id!==alice().id&&p.id!==sion().id).map(p=>p.mana)).toEqual([10,10,10,10,10]);
});


it('declares all three formal Sion schools ability-only with no printed mana cost',()=>{
 for(const id of ['master.sion.skill.s2','master.sion.skill.s3','master.sion.skill.s4'] as const) {
  const def=pack.rules.cards[id];
  expect(def.playTiming).toEqual({mode:'ability_only'});
  expect(def.playKind).toBe('ability_only');
  expect(def.cardFace).not.toHaveProperty('cost');
 }
});
