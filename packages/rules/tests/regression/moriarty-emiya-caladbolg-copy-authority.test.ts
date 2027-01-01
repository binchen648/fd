import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {EMIYA_CALADBOLG,EMIYA_CALADBOLG_WIN_ABILITY} from '../../src/ability/emiya-ubw';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'moriarty-emiya-caladbolg-copy',persistenceScope:'moriarty-emiya-caladbolg-copy'};
function setup(){
 const room=createMatchSession({...auth,seed:202722,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.emiya','servant.atalanta','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 const actor='p2',donorDef=EMIYA_CALADBOLG;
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
 playPair(room,actor,source(actor,'servant.emiya.skill.sc-emiya-1'));
 let amplified=false;
 for(let i=0;i<8;i++){
   const d=s.abilityRuntime!.pendingDecision;if(!d)break;
   if(d.target.id===MORIARTY_AMPLIFY_CARD_TARGET){amplify(donor);amplified=true;}
   else if(d.target.id==='ubw_hand_cards')send('p2',{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,4)});
   else throw new Error('Unexpected pending '+d.target.id);
 }
 expect(amplified).toBe(true);expect(s.cards.find(c=>c.instanceId===donor)?.zone).toBe('skill');
 s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});playPair(room,'p1',pen);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor);
 const handBefore=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId).sort();
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
 expect(getActiveMoriartyPenCopy(s,pen)?.originalSkillId).toBe(donor);
 return {room,s,pen,source,send,amplify,handBefore};
}
it.each(['declare','closed','undeclared'] as const)('copied Caladbolg real win award only with live declaration: %s',branch=>{
 let {room,s,pen,source,send}=setup();
 const bullet=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kiritsugu.deck.origin-bullet')!;
 if(branch==='closed'){
   bullet.zone='hand';bullet.visibility={scope:'owner_only',ownerPlayerId:'p1'};
   send('p1',{type:'activate_ability',cardInstanceId:source('p1','master.kiritsugu.skill.time-alter'),abilityId:'time-alter.action'});
   const pick=s.abilityRuntime!.pendingDecision!;expect(pick.candidates).toContain(bullet.instanceId);
   send('p1',{type:'choose_target',decisionId:pick.id,selectedIds:[bullet.instanceId]});
 }
 const weak=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='card.cardq1')!;
 expect(weak).toBeDefined();weak.zone='hand';weak.visibility={scope:'owner_only',ownerPlayerId:'p3'};
 for(const p of s.players)p.locationId=['p1','p3'].includes(p.id)?'miyama_town':'recon';
 expect(room.passPriority('p1').ok).toBe(true);s.round.prioritySeat=3;
 send('p3',{type:'skip_normal_move'});playPair(room,'p3',weak.instanceId);expect(room.passPriority('p3').ok).toBe(true);
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 if(branch!=='undeclared')send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:EMIYA_CALADBOLG_WIN_ABILITY});
 if(branch==='closed'){
   send('p1',{type:'activate_ability',cardInstanceId:source('p1','master.kiritsugu.skill.square-accel'),abilityId:'square-accel.combat'});
   let d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(pen);send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[pen]});
   d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(bullet.instanceId);send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[bullet.instanceId]});
   expect(s.abilityRuntime!.cardState[pen]?.active).toBe(false);
 }
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const vpBefore=s.players[0]!.vp;
 for(let i=0;i<30&&s.round.activePhase==='battle';i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(d)expect(room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}).ok).toBe(true);
   else if(w)expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
   else expect(room.passPriority(s.players.find(p=>p.seat===s.round.prioritySeat)!.id).ok).toBe(true);
 }
 const awards=s.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.sourceCardId===pen&&e.abilityId===EMIYA_CALADBOLG_WIN_ABILITY+'.settle');
 expect(s.players[0]!.vp).toBeGreaterThan(vpBefore);expect(awards).toHaveLength(branch==='declare'?1:0);if(branch==='declare')expect(awards[0]!.delta).toBe(4);
 restoreMatchSession(room.serializeSession(),auth);
},30000);
