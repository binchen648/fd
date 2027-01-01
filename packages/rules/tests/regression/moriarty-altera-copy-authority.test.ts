import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {ALTERA_SWORD,ALTERA_PROTECTION,alteraProtectsAttack} from '../../src/ability/altera-tear';
import {isCardCloseForbidden} from '../../src/ability/card-close-forbid';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';
it('copied Altera protects own actual active attacks through the existing shared close/power source',()=>{
 const auth={persistenceSecret:'moriarty-altera-copy',persistenceScope:'moriarty-altera-copy'};
 let room=createMatchSession({...auth,seed:202723,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.altera','servant.mordred','servant.chloe','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);let s=room.state;
 const phase=(round:number)=>{
   advanceAbilityPhase(s,'action',round);s.round.startingSeat=1;s.round.prioritySeat=1;
   s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
   Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
   for(const p of s.players){p.locationId='miyama_town';p.mana=20;p.vp=8;}initializeActionTurns(s);
 };
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const result=room.dispatchPlayerAction(id,cmd);expect(result.ok,JSON.stringify({id,cmd,rejection:result.rejection})).toBe(true);
 };
 const choose=(id:string,chosen:string[])=>{
   const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toEqual(expect.arrayContaining(chosen));send(id,{type:'choose_target',decisionId:d.id,selectedIds:chosen});
 };
 const donor=source('p2',ALTERA_SWORD),pen=source('p1',MORIARTY_S3);
 const amplify=()=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);choose('p1',[a.candidates[0]!]);
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);choose('p1',[b.candidates.includes(donor)?donor:b.candidates[0]!]);
 };
 phase(2);
 const tear=source('p2','servant.altera.skill.sc-altera-2');
 for(const p of s.players)p.locationId=['p2','p3'].includes(p.id)?'miyama_town':'recon';
 const weak=s.cards.find(c=>c.ownerPlayerId==='p3'&&['deck','hand'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower===2)!;
 weak.zone='hand';weak.visibility={scope:'owner_only',ownerPlayerId:'p3'};
 s.round.prioritySeat=2;send('p2',{type:'skip_normal_move'});playPair(room,'p2',donor);
 s.round.prioritySeat=3;send('p3',{type:'skip_normal_move'});playPair(room,'p3',weak.instanceId);
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=2;
 send('p2',{type:'activate_ability',cardInstanceId:donor,abilityId:'sc-altera-1.place-tear'});
 expect(s.cards.find(c=>c.instanceId===tear)?.zone).toBe('field');
 (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 for(let i=0;i<20;i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(d?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify();
   else if(d)choose(d.controllerId,d.candidates.slice(0,d.min));
   else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
   else break;
 }
 phase(3);for(const p of s.players)p.locationId=['p2','p3'].includes(p.id)?'miyama_town':'recon';
 advanceAbilityPhase(s,'battle',3);
 for(let i=0;i<20;i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(d?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify();
   else if(d)choose(d.controllerId,d.candidates.slice(0,d.min));
   else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
   else break;
 }
 expect(s.abilityRuntime!.revealedServants).toContain('p2');
 expect(s.cards.find(c=>c.instanceId===tear)?.zone).toBe('attack_area');
 (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 for(let i=0;i<20;i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(d?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify();
   else if(d)choose(d.controllerId,d.candidates.slice(0,d.min));
   else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
   else break;
 }
 phase(4);s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});
 const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.carda2'&&['hand','deck'].includes(c.zone))!;
 basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 for(const id of [pen,basic.instanceId])send('p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});
 send('p1',{type:'confirm_staged_attack'});
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify();
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 expect(s.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_PEN_TARGET);choose('p1',[donor]);
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:ALTERA_PROTECTION});
 expect(alteraProtectsAttack(s,pen)).toBe(true);expect(alteraProtectsAttack(s,basic.instanceId)).toBe(true);
 expect(isCardCloseForbidden(s,basic.instanceId,'p3')).toBe(true);expect(alteraProtectsAttack(s,weak.instanceId)).toBe(false);
 expect(room.passPriority('p1').ok).toBe(true);s.round.prioritySeat=3;send('p3',{type:'skip_normal_move'});
 const anti=source('p3','servant.mordred.skill.sc-mordred-3');playPair(room,'p3',anti);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify();
 expect(room.passPriority('p3').ok).toBe(true);
 advanceAbilityPhase(s,'battle',4);s.round.prioritySeat=3;
 const power=calculateCardPower(s,basic.instanceId).value;expect(power).toBeGreaterThan(0);
 send('p3',{type:'activate_ability',cardInstanceId:anti,abilityId:'sc-mordred-3.magic-resistance'});
 expect(calculateCardPower(s,basic.instanceId).value).toBe(power);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;expect(alteraProtectsAttack(s,basic.instanceId)).toBe(true);
 const o=s.abilityRuntime!.ongoingEffects.find(o=>o.sourceCardId===pen&&o.abilityId===ALTERA_PROTECTION)!;
 expect(o).toBeDefined();o.ruleModifiers[0]!.definition.operation='set';
 expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);
