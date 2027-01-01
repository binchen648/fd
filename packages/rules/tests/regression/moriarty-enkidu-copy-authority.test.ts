import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower,cardManaCost} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {ENKIDU_ARMAMENT_CARD,ENKIDU_ARMAMENT_STACK,ENKIDU_ARMAMENT_DISCARD} from '../../src/ability/loader';
import {sourceStackZone} from '../../src/ability/movement-competition-suppression';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'moriarty-enkidu-copy',persistenceScope:'moriarty-enkidu-copy'};
function setup(){
 const room=createMatchSession({...auth,seed:202726,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.enkidu','servant.atalanta','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 const actor='p2',donorDef=ENKIDU_ARMAMENT_CARD;
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>expect(room.dispatchPlayerAction(id,cmd).ok,JSON.stringify(cmd)).toBe(true);
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   send('p1',{type:'choose_target',decisionId:a.id,selectedIds:[a.candidates.find(id=>!['basic.preparation','basic.surveil','card.carda2'].includes(s.cards.find(c=>c.instanceId===id)!.definitionId))??a.candidates[0]!]});
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);expect(b.candidates).toContain(target);
   send('p1',{type:'choose_target',decisionId:b.id,selectedIds:[target]});
 };
 const pen=source('p1',MORIARTY_S3),donor=source(actor,donorDef);
 s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;send(actor,{type:'skip_normal_move'});
 playPair(room,actor,source(actor,'servant.enkidu.skill.sc-enkidu-2'));
 amplify(donor);
 const own=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.carda2'&&['hand','deck'].includes(c.zone))!;
 expect(own).toBeDefined();own.zone='hand';own.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});
 for(const id of [pen,own.instanceId])send('p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});
 send('p1',{type:'confirm_staged_attack'});
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor);
 const handBefore=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId).sort();
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
 expect(getActiveMoriartyPenCopy(s,pen)?.originalSkillId).toBe(donor);
 return {room,s,pen,source,send,amplify,handBefore,own:own.instanceId};
}
it.each([true,false])('copied Armament stacks real own physical card, gains printed top and either discards or clears at copy boundary (%s)',discard=>{
 let {room,s,pen,own}=setup();
 const top=s.cards.find(c=>c.ownerPlayerId==='p1'&&['basic.preparation','basic.surveil'].includes(c.definitionId)&&['hand','deck','discard'].includes(c.zone))!;
 expect(top).toBeDefined();top.zone='hand';top.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 const def=s.abilityRuntime!.pack.cards[top.definitionId]!,power=calculateCardPower(s,pen).value,cost=cardManaCost(s,pen);
 const paid=s.abilityRuntime!.cardState[pen]!.paidManaOnPlay,initialFacts=s.abilityRuntime!.attackPlayFacts!.length;
 const send=(cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{const res=room.dispatchPlayerAction('p1',cmd);expect(res.ok,JSON.stringify({cmd,rejection:res.rejection})).toBe(true);};
 send({type:'activate_ability',cardInstanceId:pen,abilityId:ENKIDU_ARMAMENT_STACK});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(top.instanceId);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 send({type:'choose_target',decisionId:d.id,selectedIds:[top.instanceId]});
 expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe(sourceStackZone(pen));
 expect(s.abilityRuntime!.attackPlayFacts).toHaveLength(initialFacts);expect(s.abilityRuntime!.cardState[pen]!.paidManaOnPlay).toBe(paid);
 expect(calculateCardPower(s,pen).value).toBe(power+Number(def.cardFace.basePower));
 expect(cardManaCost(s,pen)).toBe(cost+Number(def.cardFace.cost));
 expect(getEffectiveCardAttributes(s,pen)).toEqual(expect.arrayContaining(def.cardFace.attributes as string[]));
 expect(room.projectToClientState('p2').view.cards.some(c=>c.instanceId===top.instanceId)).toBe(false);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const acquired=def.abilities.find(a=>a.kind==='phase_action'&&a.activation.phase==='action')!;
 expect(acquired).toBeDefined();
 const action={type:'activate_ability' as const,cardInstanceId:pen,abilityId:acquired.id};
 expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(action));
 if(discard){
   const beforeLocation=s.players[0]!.locationId;
   send(action);
   if(acquired.id==='basic.surveil.battle-dash'){
     const move=s.abilityRuntime!.pendingDecision!;expect(move.candidates.length).toBeGreaterThan(0);
     const chosen=move.candidates.find(id=>id!==beforeLocation)!;expect(chosen).toBeDefined();
     send({type:'choose_target',decisionId:move.id,selectedIds:[chosen]});
     expect(s.players[0]!.locationId).toBe(chosen);
   }else expect((s.modeState!.terrainMultipliers as Array<{playerId:string;multiplier:number}>).some(m=>m.playerId==='p1'&&m.multiplier===2)).toBe(true);
   send({type:'activate_ability',cardInstanceId:pen,abilityId:ENKIDU_ARMAMENT_DISCARD});
   const q=s.abilityRuntime!.pendingDecision!;expect(q.candidates).toContain(top.instanceId);
   send({type:'choose_target',decisionId:q.id,selectedIds:[top.instanceId]});
   expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('discard');
   expect(calculateCardPower(s,pen).value).toBe(power);expect(cardManaCost(s,pen)).toBe(cost);
   expect(getEffectiveCardAttributes(s,own)).toEqual(expect.arrayContaining(def.cardFace.attributes as string[]));
   room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
   const forged=restoreMatchSession(room.serializeSession(),auth);
   const grant=forged.state.abilityRuntime!.ongoingEffects.find(o=>o.id.startsWith('moriarty-enkidu-armament-attributes-')&&o.sourceCardId===own)!;
   expect(grant).toBeDefined();grant.sourceCardId=pen;grant.ruleModifiers[0]!.sourceCardId=pen;
   expect(()=>restoreMatchSession(forged.serializeSession(),auth)).toThrow();
 }else{
   advanceAbilityPhase(s,'round_end',2);
   expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('discard');
   room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 }
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='moriarty_pen_armament_stacked'&&e.sourceCardId===pen)!;
 receipt.cardInstanceId='false-card';expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);
