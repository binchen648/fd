import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {EMIYA_RHO_AIAS,EMIYA_RHO_AIAS_ABILITY} from '../../src/ability/emiya-ubw';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'moriarty-emiya-rho-copy',persistenceScope:'moriarty-emiya-rho-copy'};
function setup(){
 const room=createMatchSession({...auth,seed:202721,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.emiya','servant.atalanta','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 const actor='p2',donorDef=EMIYA_RHO_AIAS;
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>expect(room.dispatchPlayerAction(id,cmd).ok,JSON.stringify(cmd)).toBe(true);
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   send('p1',{type:'choose_target',decisionId:a.id,selectedIds:[a.candidates[0]!]});
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);expect(b.candidates).toContain(target);
   send('p1',{type:'choose_target',decisionId:b.id,selectedIds:[target]});
 };
 const pen=source('p1',MORIARTY_S3),donor=source(actor,donorDef);
 s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;send(actor,{type:'skip_normal_move'});
 playPair(room,actor,source(actor,'servant.emiya.skill.sc-emiya-2'));
 amplify(donor);
 s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});playPair(room,'p1',pen);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor);
 const handBefore=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId).sort();
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
 expect(getActiveMoriartyPenCopy(s,pen)?.originalSkillId).toBe(donor);
 return {room,s,pen,source,send,amplify,handBefore};
}
it('copied Rho Aias uses the exact native modifier on real same-field agility attacks and preserves signed declaration',()=>{
 let {room,s,pen,source,send}=setup();
 const bullet=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kiritsugu.deck.origin-bullet')!;
 bullet.zone='hand';bullet.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 send('p1',{type:'activate_ability',cardInstanceId:source('p1','master.kiritsugu.skill.time-alter'),abilityId:'time-alter.action'});
 const pick=s.abilityRuntime!.pendingDecision!;expect(pick.candidates).toContain(bullet.instanceId);
 send('p1',{type:'choose_target',decisionId:pick.id,selectedIds:[bullet.instanceId]});
 const ready=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='card.cardq4')??s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='card.cardq3')!;
 const control=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='card.cardb1')!;
 expect(ready).toBeDefined();expect(control).toBeDefined();
 for(const p of s.players)p.locationId=['p1','p3'].includes(p.id)?'miyama_town':'recon';
 expect(room.passPriority('p1').ok).toBe(true);s.round.prioritySeat=3;
 for(const c of [ready,control]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p3'};}
 send('p3',{type:'skip_normal_move'});
 for(const c of [ready,control])send('p3',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
 send('p3',{type:'confirm_staged_attack'});expect(room.passPriority('p3').ok).toBe(true);
 const original=calculateCardPower(s,ready.instanceId).value,other=calculateCardPower(s,control.instanceId).value;
 expect(original).toBeGreaterThan(0);
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 const cmd={type:'activate_ability' as const,cardInstanceId:pen,abilityId:EMIYA_RHO_AIAS_ABILITY};
 expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(cmd));
 send('p1',cmd);
 expect(calculateCardPower(s,ready.instanceId).value).toBe(0);expect(calculateCardPower(s,control.instanceId).value).toBe(other);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 expect(calculateCardPower(s,ready.instanceId).value).toBe(0);
 const ongoing=s.abilityRuntime!.ongoingEffects.find(o=>o.sourceCardId===pen&&o.abilityId===EMIYA_RHO_AIAS_ABILITY)!;
 expect(ongoing).toBeDefined();
 const altered=restoreMatchSession(room.serializeSession(),auth);
 altered.state.abilityRuntime!.ongoingEffects.find(o=>o.sourceCardId===pen&&o.abilityId===EMIYA_RHO_AIAS_ABILITY)!.ruleModifiers[0]!.definition.value=999;
 expect(()=>restoreMatchSession(altered.serializeSession(),auth)).toThrow();
 const accel={type:'activate_ability' as const,cardInstanceId:source('p1','master.kiritsugu.skill.square-accel'),abilityId:'square-accel.combat'};
 expect(room.dispatchPlayerAction('p1',accel).ok).toBe(true);
 let d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(pen);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[pen]}).ok).toBe(true);
 d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(bullet.instanceId);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[bullet.instanceId]}).ok).toBe(true);
 expect(s.abilityRuntime!.cardState[pen]?.active).toBe(false);
 expect(calculateCardPower(s,ready.instanceId).value).toBeGreaterThan(0);
 restoreMatchSession(room.serializeSession(),auth);
},30000);
