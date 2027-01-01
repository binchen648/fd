import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,unmodifiedPrintedAttackRank} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {CHLOE_S1,CHLOE_S3,CHLOE_UBW_ABILITY,CHLOE_UBW_CLOSE_TARGET,CHLOE_UBW_PLAY_TARGET,CHLOE_PASSIVE_PLAY_ABILITY,CHLOE_CRANE_WING_ABILITY,chloeCraneWingDueKey} from '../../src/ability/chloe-abilities';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,getActiveMoriartyPenCopy,isEffectiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening} from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'moriarty-chloe-direct-copy',persistenceScope:'moriarty-chloe-direct-copy'};
function setup(donorDef:string,workshop=false){
 let room=createMatchSession({...auth,seed:202720,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.chloe','servant.arjuna','servant.parvati','servant.tomoe','servant.kintoki','servant.jeanne']});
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
   const result=room.dispatchPlayerAction(id,cmd);expect(result.ok,JSON.stringify({id,cmd,rejection:result.rejection})).toBe(true);
 };
 const choose=(actor:string,ids:string[])=>{
   const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toEqual(expect.arrayContaining(ids));
   send(actor,{type:'choose_target',decisionId:d.id,selectedIds:ids});
 };
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   choose('p1',[a.candidates[0]!]);
   expect(s.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);choose('p1',[target]);
 };
 const pair=(actor:string,skill:string)=>{
   const basic=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='card.carda2'&&['hand','deck'].includes(c.zone))!;
   expect(basic).toBeDefined();basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:actor};
   send(actor,{type:'stage_attack_card',cardInstanceId:skill,faceDown:false});
   send(actor,{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:false});
   send(actor,{type:'confirm_staged_attack'});
   return basic.instanceId;
 };
 const donor=source('p2',donorDef),pen=source('p1',MORIARTY_S3),p2Ubw=source('p2',CHLOE_S1);
 s.round.prioritySeat=2;send('p2',{type:'skip_normal_move'});const p2Basic=pair('p2',p2Ubw);amplify(donor);
 if(donorDef===CHLOE_S1){
   send('p2',{type:'activate_ability',cardInstanceId:p2Ubw,abilityId:CHLOE_UBW_ABILITY});
   expect(s.abilityRuntime!.pendingDecision?.target.id).toBe(CHLOE_UBW_CLOSE_TARGET);choose('p2',[p2Basic]);
   if(s.abilityRuntime!.pendingDecision?.target.id===CHLOE_UBW_PLAY_TARGET)choose('p2',[]);
   expect(s.cards.find(c=>c.instanceId===donor)?.zone).toBe('skill');
 }
 s.round.prioritySeat=1;if(workshop)s.players[0]!.locationId='magic_workshop';
 send('p1',{type:'skip_normal_move'});const basic=pair('p1',pen);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 expect(s.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_PEN_TARGET);choose('p1',[donor]);
 const restore=()=>{room=restoreMatchSession(room.serializeSession(),auth);s=room.state;};
 return {get room(){return room},get s(){return s},pen,basic,source,send,choose,restore};
}
it('copied UBW closes the real attack and selects matching own cards with retained shared play authority',()=>{
 const f=setup(CHLOE_S1);
 const power=unmodifiedPrintedAttackRank(f.s,f.s.cards.find(c=>c.instanceId===f.basic)!);
 expect(power).toBeDefined();
 f.send('p1',{type:'activate_ability',cardInstanceId:f.pen,abilityId:CHLOE_UBW_ABILITY});
 expect(f.s.abilityRuntime!.pendingDecision?.target.id).toBe(CHLOE_UBW_CLOSE_TARGET);f.choose('p1',[f.basic]);
 const d=f.s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(CHLOE_UBW_PLAY_TARGET);
 expect(f.s.abilityRuntime!.cardState[f.basic]?.active).toBe(false);expect(d.candidates.length).toBeGreaterThan(0);
 const facts=f.s.abilityRuntime!.attackPlayFacts!.length,pick=d.candidates[0]!;
 expect(unmodifiedPrintedAttackRank(f.s,f.s.cards.find(c=>c.instanceId===pick)!)).toBe(power);
 f.restore();f.choose('p1',[pick]);
 expect(f.s.abilityRuntime!.attackPlayFacts?.slice(facts).map(a=>a.instanceId)).toEqual([pick]);
 expect(f.s.abilityRuntime!.cardState[f.pen]?.active).toBe(false);expect(isEffectiveMoriartyPenCopy(f.s,f.pen)).toBeUndefined();f.restore();
 const close=f.s.abilityRuntime!.events.find(e=>e.type==='chloe_pen_ubw_close_committed'&&e.sourceCardId===f.pen)!;
 expect(close.cardInstanceId).toBe(f.basic);close.details!.power='999';
 expect(()=>restoreMatchSession(f.room.serializeSession(),auth)).toThrow();
},30000);
it.each([true,false])('copied Crane depends on actual physical battlefield play and returns the real Pen without a new play (%s)',battlefield=>{
 const f=setup(CHLOE_S3,!battlefield);
 expect(unmodifiedPrintedAttackRank(f.s,f.s.cards.find(c=>c.instanceId===f.pen)!)).toBe(11);
 expect(f.room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===f.pen&&a.abilityId===CHLOE_PASSIVE_PLAY_ABILITY)).toBe(false);
 f.restore();
 // Location after physical play must not overwrite its actual historical play site.
 if(!battlefield)f.s.players[0]!.locationId='miyama_town';
 advanceAbilityPhase(f.s,'battle',2);f.s.round.prioritySeat=1;
 const cmd={type:'activate_ability' as const,cardInstanceId:f.pen,abilityId:CHLOE_CRANE_WING_ABILITY};
 expect(f.room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===f.pen&&a.abilityId===CHLOE_CRANE_WING_ABILITY)).toBe(battlefield);
 if(!battlefield){expect(f.room.dispatchPlayerAction('p1',cmd).ok).toBe(false);return;}
 f.send('p1',cmd);
 expect(f.s.abilityRuntime!.abilityUsage[chloeCraneWingDueKey(f.pen,'p1')]).toBe(3);
 expect(f.s.abilityRuntime!.cardState[f.pen]?.active).toBe(false);f.restore();
 advanceAbilityPhase(f.s,'round_end',2);
 (f.room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
 advanceAbilityPhase(f.s,'round_start',3,'defer');
 expect(f.s.cards.find(c=>c.instanceId===f.pen)).toMatchObject({definitionId:MORIARTY_S3,zone:'attack_area'});
 expect(f.s.abilityRuntime!.cardState[f.pen]?.active).toBe(true);
 expect(f.s.abilityRuntime!.attackPlayFacts?.some(a=>a.instanceId===f.pen&&a.round===3)).toBe(false);
 expect(getActiveMoriartyPenCopy(f.s,f.pen)).toBeUndefined();
 expect(f.s.abilityRuntime!.abilityUsage[chloeCraneWingDueKey(f.pen,'p1')]).toBeUndefined();f.restore();
 const schedule=f.s.abilityRuntime!.events.find(e=>e.type==='chloe_crane_wing_scheduled'&&e.sourceCardId===f.pen)!;
 schedule.details!.dueRound='4';expect(()=>restoreMatchSession(f.room.serializeSession(),auth)).toThrow();
},30000);
