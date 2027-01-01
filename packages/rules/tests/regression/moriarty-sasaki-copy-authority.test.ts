import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

it('actual copied Sasaki silence uses current battlefield and actor-specific declared ongoing effect; true close ends restriction',()=>{
 const auth={persistenceSecret:'moriarty-sasaki-copy',persistenceScope:'moriarty-sasaki-copy'};
 let room=createMatchSession({...auth,seed:202717,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.sasaki','servant.chloe','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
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
 const choose=(id:string,pick:string)=>{
   const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(pick);send(id,{type:'choose_target',decisionId:d.id,selectedIds:[pick]});
 };
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);choose('p1',a.candidates[0]!);
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);choose('p1',target);
 };
 const pen=source('p1',MORIARTY_S3),donor=source('p2','servant.sasaki.skill.sc-sasaki-2');
 s.round.prioritySeat=2;send('p2',{type:'skip_normal_move'});
 for(const n of [1,2,3])send('p2',{type:'stage_attack_card',cardInstanceId:source('p2','servant.sasaki.skill.sc-sasaki-'+n)});
 send('p2',{type:'confirm_staged_attack'});amplify(donor);
 (room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
 expect(s.cards.find(c=>c.instanceId===donor)?.zone).toBe('skill');phase(3);
 const bullet=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kiritsugu.deck.origin-bullet')!;
 bullet.zone='hand';bullet.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 send('p1',{type:'skip_normal_move'});send('p1',{type:'stage_attack_card',cardInstanceId:pen});
 send('p1',{type:'stage_attack_card',cardInstanceId:bullet.instanceId,faceDown:true});send('p1',{type:'confirm_staged_attack'});
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 expect(s.abilityRuntime!.pendingDecision!.target.id).toBe(MORIARTY_PEN_TARGET);choose('p1',donor);
 const ability='sc-sasaki-2.same-battlefield-silence',seal=source('p3','master.gatou.command-spell');
 const gain={type:'activate_ability' as const,cardInstanceId:seal,abilityId:'command-spell.gain-mana'};
 const canGain=()=>room.getPlayerView('p3').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===seal&&a.abilityId===gain.abilityId);
 s.round.prioritySeat=3;expect(canGain()).toBe(true);
 s.round.prioritySeat=1;send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:ability});
 expect(s.abilityRuntime!.ongoingEffects.find(o=>o.abilityId===ability&&o.sourceCardId===pen)?.id).toBe(pen+':'+ability+':p1');
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 s.round.prioritySeat=3;expect(canGain()).toBe(false);expect(room.dispatchPlayerAction('p3',gain).ok).toBe(false);
 s.players.find(p=>p.id==='p3')!.locationId='shinto';expect(canGain()).toBe(true);
 s.players.find(p=>p.id==='p3')!.locationId='miyama_town';expect(canGain()).toBe(false);
 // The seal's printed phase is action-only, so use an actual combat clause for the battle gate.
 send('p3',{type:'skip_normal_move'});
 const crane=source('p3','servant.chloe.skill.sc-chloe-3');playPair(room,'p3',crane);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p3','servant.chloe.skill.sc-chloe-1'));
 const combat={type:'activate_ability' as const,cardInstanceId:crane,abilityId:'sc-chloe-3.crane-wing'};
 const canCombat=()=>room.getPlayerView('p3').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===crane&&a.abilityId===combat.abilityId);
 advanceAbilityPhase(s,'battle',3);s.round.prioritySeat=3;expect(canCombat()).toBe(false);
 expect(room.dispatchPlayerAction('p3',combat).ok).toBe(false);
 s.round.prioritySeat=1;send('p1',{type:'activate_ability',cardInstanceId:source('p1','master.kiritsugu.skill.square-accel'),abilityId:'square-accel.combat'});
 choose('p1',pen);choose('p1',bullet.instanceId);
 expect(s.abilityRuntime!.cardState[pen]?.active).toBe(false);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 s.round.prioritySeat=3;expect(canCombat()).toBe(true);send('p3',combat);
},30000);
