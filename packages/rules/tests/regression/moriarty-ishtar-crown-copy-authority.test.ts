import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {CROWN_CARD,CROWN_PLAY,CROWN_NEXT,ISHTAR_CROWN_CLOSE,ISHTAR_NP,crownSource} from '../../src/ability/ishtar-claim';
import {hasCrownLuck} from '../../src/ability/andersen-story';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'moriarty-ishtar-crown-copy',persistenceScope:'moriarty-ishtar-crown-copy'};
function setup(selfSpend=false){
 const room=createMatchSession({...auth,seed:202725,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.ishtar','servant.atalanta','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 const actor='p2',donorDef=CROWN_CARD;
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>expect(room.dispatchPlayerAction(id,cmd).ok,JSON.stringify(cmd)).toBe(true);
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   send('p1',{type:'choose_target',decisionId:a.id,selectedIds:[a.candidates.find(id=>(selfSpend&&target===source('p2',CROWN_CARD))===['basic.preparation','basic.surveil'].includes(s.cards.find(c=>c.instanceId===id)!.definitionId))??a.candidates[0]!]});
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);expect(b.candidates).toContain(target);
   send('p1',{type:'choose_target',decisionId:b.id,selectedIds:[target]});
 };
 const pen=source('p1',MORIARTY_S3),donor=source(actor,donorDef);
 if(selfSpend){const special=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='basic.surveil'&&['hand','deck'].includes(c.zone))!;expect(special).toBeDefined();special.zone='hand';special.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;send(actor,{type:'skip_normal_move'});
 playPair(room,actor,source(actor,ISHTAR_NP));
 amplify(donor);
 const prep=s.cards.find(c=>c.ownerPlayerId==='p1'&&(selfSpend?c.definitionId==='card.carda2':['basic.preparation','basic.surveil'].includes(c.definitionId))&&['hand','deck','discard'].includes(c.zone))!;
 expect(prep).toBeDefined();prep.zone='hand';prep.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});
 for(const id of [pen,prep.instanceId])send('p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:false});
 send('p1',{type:'confirm_staged_attack'});
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor);
 const handBefore=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId).sort();
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
 expect(getActiveMoriartyPenCopy(s,pen)?.originalSkillId).toBe(donor);
 return {room,s,pen,source,send,amplify,handBefore,prep:prep.instanceId};
}
it('copied Crown uses actual special as Luck, real paid close/play and native action continuation',()=>{
 let {room,s,pen,prep}=setup();
 const target=s.cards.find(c=>c.ownerPlayerId==='p1'&&['basic.preparation','basic.surveil'].includes(c.definitionId)&&c.instanceId!==prep&&['hand','deck','discard'].includes(c.zone))!;
 expect(target).toBeDefined();target.zone='hand';target.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 expect(crownSource(s,'p1')?.instanceId).toBe(pen);expect(hasCrownLuck(s,prep)).toBe(true);expect(hasCrownLuck(s,target.instanceId)).toBe(true);
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;s.players[0]!.mana=10;
 const send=(cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{const res=room.dispatchPlayerAction('p1',cmd);expect(res.ok,JSON.stringify({cmd,rejection:res.rejection})).toBe(true);};
 const cmd={type:'activate_ability' as const,cardInstanceId:pen,abilityId:CROWN_PLAY};
 expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(cmd));send(cmd);
 let d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(ISHTAR_CROWN_CLOSE);expect(d.candidates).toContain(prep);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 send({type:'choose_target',decisionId:d.id,selectedIds:[prep]});
 d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(CROWN_NEXT);expect(d.candidates).toContain(target.instanceId);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const mana=s.players[0]!.mana,facts=s.abilityRuntime!.attackPlayFacts!.length;
 send({type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]});
 expect(s.abilityRuntime!.cardState[prep]?.active).toBe(false);
 expect(s.abilityRuntime!.attackPlayFacts?.slice(facts).map(f=>f.instanceId)).toEqual([target.instanceId]);
 expect(s.players[0]!.mana).toBeLessThanOrEqual(mana);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='ishtar_luck_exchanged'&&e.sourceCardId===pen)).toHaveLength(1);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='moriarty_pen_crown_closed'&&e.sourceCardId===pen)!;
 expect(receipt.cardInstanceId).toBe(prep);
 const forged=restoreMatchSession(room.serializeSession(),auth);
 forged.state.modeState!.ishtarCrownContinuation={round:2,owner:'p1',sourceId:pen,spent:prep,picked:target.instanceId,nextAction:0,played:false,
   copyReceiptId:receipt.triggerEventId,attempt:0};
 expect(()=>restoreMatchSession(forged.serializeSession(),auth)).toThrow();
 receipt.details!.picked='forged';
 expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);
it('closing copied Crown itself never grants a new Luck designation after loss',()=>{
 const {room,s,pen,prep}=setup(true);
 const target=s.cards.find(c=>c.ownerPlayerId==='p1'&&['basic.preparation','basic.surveil'].includes(c.definitionId)&&
   c.instanceId!==prep&&['hand','deck','discard'].includes(c.zone))!;
 expect(target).toBeDefined();target.zone='hand';target.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 expect(hasCrownLuck(s,pen)).toBe(true);expect(hasCrownLuck(s,target.instanceId)).toBe(true);
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;s.players[0]!.mana=10;
 const send=(cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{const res=room.dispatchPlayerAction('p1',cmd);expect(res.ok,JSON.stringify({cmd,rejection:res.rejection})).toBe(true);};
 send({type:'activate_ability',cardInstanceId:pen,abilityId:CROWN_PLAY});
 let d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(pen);send({type:'choose_target',decisionId:d.id,selectedIds:[pen]});
 d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(target.instanceId);
 const before=s.players[0]!.mana,facts=s.abilityRuntime!.attackPlayFacts!.length;
 send({type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]});
 expect(s.abilityRuntime!.cardState[pen]?.active).toBe(false);expect(hasCrownLuck(s,target.instanceId)).toBe(false);
 expect(s.players[0]!.mana).toBe(before);expect(s.abilityRuntime!.attackPlayFacts).toHaveLength(facts);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='ishtar_luck_exchanged'&&e.sourceCardId===pen)).toHaveLength(0);
 restoreMatchSession(room.serializeSession(),auth);
},30000);
