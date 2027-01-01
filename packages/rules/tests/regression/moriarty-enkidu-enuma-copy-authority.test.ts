import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower,cardManaCost} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {ENKIDU_CHAINS_CARD,ENKIDU_ENUMA,ENKIDU_ENUMA_OPTION,ENKIDU_ENUMA_COMPANION} from '../../src/ability/loader';
import {sourceStackZone} from '../../src/ability/movement-competition-suppression';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'moriarty-enkidu-enuma-copy',persistenceScope:'moriarty-enkidu-enuma-copy'};
function setup(){
 const room=createMatchSession({...auth,seed:202727,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.enkidu','servant.atalanta','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 const actor='p2',donorDef=ENKIDU_CHAINS_CARD;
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
 (room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
 expect(s.cards.find(c=>c.instanceId===donor)?.zone).toBe('skill');
 advanceAbilityPhase(s,'action',3);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=20;p.vp=8;}initializeActionTurns(s);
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
it.each(['double','lock'] as const)('copied Enuma executes only the real current native option: %s',mode=>{
 let {room,s,pen,own,source}=setup();
 const send=(cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{const res=room.dispatchPlayerAction('p1',cmd);expect(res.ok,JSON.stringify({cmd,rejection:res.rejection})).toBe(true);};
 const power=calculateCardPower(s,own).value;expect(power).toBeGreaterThan(0);
 const cmd={type:'activate_ability' as const,cardInstanceId:pen,abilityId:ENKIDU_ENUMA};
 expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(cmd));send(cmd);
 let d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(ENKIDU_ENUMA_OPTION);expect(d.candidates).toContain(mode);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 send({type:'choose_target',decisionId:d.id,selectedIds:[mode]});
 if(mode==='double'){
   d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(ENKIDU_ENUMA_COMPANION);expect(d.candidates).toEqual([own]);
   room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
   send({type:'choose_target',decisionId:d.id,selectedIds:[own]});
   expect(calculateCardPower(s,own).value).toBe(power*2);
 }else{
   expect(room.passPriority('p1').ok).toBe(true);s.round.prioritySeat=4;
   const res=room.dispatchPlayerAction('p4',{type:'skip_normal_move'});expect(res.ok).toBe(true);
   const np=source('p4','servant.arjuna.skill.sc-arjuna-3');
   expect(room.getPlayerView('p4').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===np&&!a.faceDown)).toBe(false);
   expect(room.dispatchPlayerAction('p4',{type:'stage_attack_card',cardInstanceId:np,faceDown:false}).ok).toBe(false);
 }
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const grant=s.abilityRuntime!.ongoingEffects.find(o=>o.sourceCardId===pen&&o.abilityId===ENKIDU_ENUMA)!;expect(grant).toBeDefined();
 grant.ruleModifiers[0]!.sourceCardId='forged';expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);
