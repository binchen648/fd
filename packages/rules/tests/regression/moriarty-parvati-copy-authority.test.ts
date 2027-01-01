import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {PARVATI_PLAY,PARVATI_DEFEAT,PARVATI_TRISHULA,parvatiTrishulaArmed} from '../../src/ability/parvati-trishula';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

it.each([true,false])('copied Trishula uses actual shared-cost attack batch and grants defeat only for 3 real magic attacks (%s)',allMagic=>{
 const auth={persistenceSecret:'moriarty-parvati-copy',persistenceScope:'moriarty-parvati-copy'};
 let room=createMatchSession({...auth,seed:202716,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.parvati','servant.chloe','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);let s=room.state;
 const phase=(round:number)=>{
   advanceAbilityPhase(s,'action',round);s.round.startingSeat=1;s.round.prioritySeat=1;
   s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
   Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
   for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 };
 phase(2);
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const result=room.dispatchPlayerAction(id,cmd);expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
 };
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   const pick=a.candidates.find(id=>!s.cards.find(c=>c.instanceId===id)!.definitionId.startsWith('card.carda'))??a.candidates[0]!;
   send('p1',{type:'choose_target',decisionId:a.id,selectedIds:[pick]});
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);expect(b.candidates).toContain(target);
   send('p1',{type:'choose_target',decisionId:b.id,selectedIds:[target]});
 };
 const pen=source('p1',MORIARTY_S3),donor=source('p2',PARVATI_TRISHULA);
 // The true-name card itself is the donor: real play, public reveal, then actual round cleanup returns it inactive.
 s.round.prioritySeat=2;send('p2',{type:'skip_normal_move'});playPair(room,'p2',donor);amplify(donor);
 expect(s.abilityRuntime!.cardState[donor]?.active).toBe(true);
 (room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
 expect(s.cards.find(c=>c.instanceId===donor)?.zone).toBe('skill');
 expect(s.abilityRuntime!.cardState[donor]?.active).toBe(false);
 phase(3);
 send('p1',{type:'skip_normal_move'});playPair(room,'p1',pen);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor);
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
 expect(getActiveMoriartyPenCopy(s,pen)?.originalSkillId).toBe(donor);
 // Select actual owned physical basics; no fake play, payment or attributes.
 for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'))c.zone='deck';
 const magic=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&['card.carda2','card.carda3'].includes(c.definitionId)).slice(0,3);
 expect(magic).toHaveLength(3);
 const other=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&c.definitionId==='basic.preparation')!;
 expect(other).toBeDefined();
 const picked=allMagic?magic:[...magic.slice(0,2),other];
 for(const c of picked){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 s.players[0]!.mana=12;
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:PARVATI_PLAY});
 const choose=s.abilityRuntime!.pendingDecision!;expect(choose.target.id).toBe('parvati-trishula-hand');
 expect(choose.candidates).toEqual(expect.arrayContaining(picked.map(c=>c.instanceId)));
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const before=s.players[0]!.mana,beforeFacts=s.abilityRuntime!.attackPlayFacts!.length;
 // The three native magic basics really print 0. Only the mixed preparation basic prints 1.
 if(!allMagic){
   s.players[0]!.mana=0;
   const rejected=room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:choose.id,selectedIds:picked.map(c=>c.instanceId)});
   expect(rejected.ok).toBe(false);expect(s.abilityRuntime!.attackPlayFacts).toHaveLength(beforeFacts);expect(s.players[0]!.mana).toBe(0);
   s.players[0]!.mana=before;
 }
 send('p1',{type:'choose_target',decisionId:choose.id,selectedIds:picked.map(c=>c.instanceId)});
 expect(s.players[0]!.mana).toBe(before-(allMagic?0:1));
 expect(s.abilityRuntime!.attackPlayFacts?.slice(beforeFacts).map(f=>f.instanceId)).toEqual(picked.map(c=>c.instanceId));
 expect(parvatiTrishulaArmed(s,pen,'p1')).toBe(allMagic);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 advanceAbilityPhase(s,'battle',3);s.round.prioritySeat=1;
 const offered=room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===pen&&a.abilityId===PARVATI_DEFEAT);
 expect(offered).toBe(allMagic);
 if(allMagic){
   send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:PARVATI_DEFEAT});
   const target=s.abilityRuntime!.pendingDecision!;
   expect(target.candidates).toContain('p2');
   send('p1',{type:'choose_target',decisionId:target.id,selectedIds:['p2']});
   expect(s.abilityRuntime!.effectDefeats?.find(f=>f.sourceCardId===pen)).toMatchObject({sourceDefinitionId:MORIARTY_S3,abilityId:PARVATI_DEFEAT,targetPlayerIds:['p2']});
   room=restoreMatchSession(room.serializeSession(),auth);
   expect(room.state.abilityRuntime!.effectDefeats?.find(f=>f.sourceCardId===pen)?.targetPlayerIds).toEqual(['p2']);
   const copied=room.state.abilityRuntime!.events.find(e=>e.type==='moriarty_parvati_defeat_committed'&&e.sourceCardId===pen)!;
   expect(copied).toBeDefined();
   copied.details!.targetId='p3';
   expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
 }else{
   expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:PARVATI_DEFEAT}).ok).toBe(false);
 }
},30000);
