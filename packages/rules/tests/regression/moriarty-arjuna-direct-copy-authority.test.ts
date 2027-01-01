import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {ARJUNA_S1,ARJUNA_S2,ARJUNA_S3,ARJUNA_BLESSED_HERO_ABILITY,ARJUNA_BLESSED_HERO_TARGET,ARJUNA_BLESSED_HERO_PLAY_TARGET,ARJUNA_JUDGMENT_ABILITY} from '../../src/ability/arjuna-abilities';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'moriarty-arjuna-direct-copy',persistenceScope:'moriarty-arjuna-direct-copy'};

function setup(donorDef:string){
 const room=createMatchSession({...auth,seed:202719,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.arjuna','servant.chloe','servant.tomoe','servant.karna','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=2;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const result=room.dispatchPlayerAction(id,cmd);expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
 };
 const choose=(id:string,pick:string)=>{
   const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(pick);send(id,{type:'choose_target',decisionId:d.id,selectedIds:[pick]});
 };
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   choose('p1',a.candidates.find(id=>s.cards.find(c=>c.instanceId===id)!.definitionId!=='basic.preparation')??a.candidates[0]!);
   expect(s.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);choose('p1',target);
 };
 const pen=source('p1',MORIARTY_S3),donor=source('p2',donorDef);
 send('p2',{type:'skip_normal_move'});playPair(room,'p2',source('p2',ARJUNA_S2));amplify(donor);
 s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});playPair(room,'p1',pen);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 expect(s.abilityRuntime!.pendingDecision!.target.id).toBe(MORIARTY_PEN_TARGET);choose('p1',donor);
 return {room,s,pen,source,send,choose,amplify};
}
it('copied Blessed Hero pays actual 1 and optional paid 2+1 follow-up, with exact private pick and keep branch',()=>{
 let {room,s,pen}=setup(ARJUNA_S1);
 const send=(cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const result=room.dispatchPlayerAction('p1',cmd);expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
 };
 const picked=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='basic.preparation'&&['deck','discard'].includes(c.zone))!;
 expect(picked).toBeDefined();s.players[0]!.mana=12;
 const before=s.players[0]!.mana,facts=s.abilityRuntime!.attackPlayFacts!.length;
 send({type:'activate_ability',cardInstanceId:pen,abilityId:ARJUNA_BLESSED_HERO_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(ARJUNA_BLESSED_HERO_TARGET);expect(d.candidates).toContain(picked.instanceId);
 send({type:'choose_target',decisionId:d.id,selectedIds:[picked.instanceId]});
 expect(s.players[0]!.mana).toBe(before-1);expect(s.abilityRuntime!.attackPlayFacts).toHaveLength(facts);
 expect(s.cards.find(c=>c.instanceId===picked.instanceId)?.zone).toBe('hand');
 const follow=s.abilityRuntime!.pendingDecision!;expect(follow.target.id).toBe(ARJUNA_BLESSED_HERO_PLAY_TARGET);
 for(const viewer of ['p2','spectator:blessed']){
   expect(room.projectToClientState(viewer).view.cards.some(c=>c.instanceId===picked.instanceId)).toBe(false);
   expect(room.projectToClientState(viewer).interactionWindows.some(w=>w.id===follow.id)).toBe(false);
 }
 const kept=restoreMatchSession(room.serializeSession(),auth);
 expect(kept.dispatchPlayerAction('p1',{type:'choose_target',decisionId:follow.id,selectedIds:['keep']}).ok).toBe(true);
 expect(kept.state.players[0]!.mana).toBe(before-1);expect(kept.state.abilityRuntime!.attackPlayFacts).toHaveLength(facts);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 s.players[0]!.mana=2;
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:follow.id,selectedIds:['play:'+picked.instanceId]}).ok).toBe(false);
 expect(s.players[0]!.mana).toBe(2);expect(s.abilityRuntime!.attackPlayFacts).toHaveLength(facts);
 s.players[0]!.mana=before-1;
 send({type:'choose_target',decisionId:follow.id,selectedIds:['play:'+picked.instanceId]});
 expect(s.players[0]!.mana).toBe(before-4);
 expect(s.abilityRuntime!.attackPlayFacts?.slice(facts).map(f=>f.instanceId)).toEqual([picked.instanceId]);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='moriarty_pen_blessed_hero_picked'&&e.sourceCardId===pen)!;
 expect(receipt).toBeDefined();receipt.cardInstanceId='forged-pick';expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);

it('copied Judgment closes actual Luck and defeats only its engaged non-NP opponent, with physical Pen fact and signed history',()=>{
 let {room,s,pen,source,send,amplify}=setup(ARJUNA_S3);
 for(const p of s.players)p.locationId=['p1','p3','p4'].includes(p.id)?'miyama_town':'recon';
 expect(room.passPriority('p1').ok).toBe(true);
 s.round.prioritySeat=3;send('p3',{type:'skip_normal_move'});playPair(room,'p3',source('p3','servant.chloe.skill.sc-chloe-3'));
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p3','servant.chloe.skill.sc-chloe-1'));
 expect(room.passPriority('p3').ok).toBe(true);
 s.round.prioritySeat=4;send('p4',{type:'skip_normal_move'});
 const luck=s.cards.find(c=>c.ownerPlayerId==='p4'&&c.definitionId==='basic.luck')!;
 luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p4'};playPair(room,'p4',luck.instanceId);
 expect(s.abilityRuntime!.cardState[luck.instanceId]?.active).toBe(true);
 expect(room.passPriority('p4').ok).toBe(true);
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:ARJUNA_JUDGMENT_ABILITY});
 expect(s.abilityRuntime!.cardState[luck.instanceId]?.active).toBe(false);
 expect(s.abilityRuntime!.effectDefeats?.find(f=>f.sourceCardId===pen)).toMatchObject({sourceDefinitionId:MORIARTY_S3,abilityId:ARJUNA_JUDGMENT_ABILITY,targetPlayerIds:['p4']});
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='moriarty_pen_judgment_resolved'&&e.sourceCardId===pen)!;
 expect(receipt).toBeDefined();receipt.details!.targetIds='["p3"]';expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);
