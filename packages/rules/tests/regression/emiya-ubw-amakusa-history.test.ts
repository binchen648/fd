import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore,skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { EMIYA_UBW,EMIYA_CALADBOLG,EMIYA_UBW_HAND_TARGET,hasActiveEmiyaUbw } from '../../src/ability/emiya-ubw';
import { isHistoricalAmakusaCopiedSource } from '../../src/ability/amakusa-linked-copy';
import { finishOpening,humans,dispatch,playPair } from '../acceptance/seven-roster-test-helpers';
import { clean,next } from './roche-draw-test-helpers';

const auth={persistenceSecret:'emiya-amakusa-history',persistenceScope:'emiya-amakusa-history'};
it('true name revealed by real member play permits Amakusa copy UBW construction and historical signed restoration',()=>{
 let r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.achilles','servant.emiya','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(r);clean(r);let s=r.state;
 function action(actor:string,round:number){
  advanceAbilityPhase(s,'action',round);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});delete s.modeState?.actionTurns;
  for(const p of s.players){p.locationId=p.id===actor?'shinto':'magic_workshop';p.mana=12;}
  initializeActionTurns(s);dispatch(r,actor,{type:'skip_normal_move'});
 }
 expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(1);
 action('p2',1);playPair(r,'p2','p2-'+EMIYA_CALADBOLG);clean(r);
 expect(s.abilityRuntime!.revealedServants).toContain('p2');
 const original='p2-'+EMIYA_UBW;
 const originalCard=s.cards.find(c=>c.instanceId===original)!;expect(originalCard.zone).toBe('skill');expect(skillCurrentlyFaceUp(s,originalCard)).toBe(true);
 // Donor revealed by real play. The same original UBW stays unplayed in skill.
 action('p1',2);
 const leader='p1-master.amakusa.skill.s1a';
 dispatch(r,'p1',{type:'activate_ability',cardInstanceId:leader,abilityId:'amakusa.s1a.copy'});
 const copyDecision=s.abilityRuntime!.pendingDecision!;expect(copyDecision.candidates).toContain(original);
 dispatch(r,'p1',{type:'choose_target',decisionId:copyDecision.id,selectedIds:[original]});
 const copy=s.cards.find(c=>c.definitionId===EMIYA_UBW&&c.generatedBy===leader)!;expect(copy).toBeDefined();
 playPair(r,'p1',copy.instanceId);const build=s.abilityRuntime!.pendingDecision!;expect(build.target.id).toBe(EMIYA_UBW_HAND_TARGET);
 dispatch(r,'p1',{type:'choose_target',decisionId:build.id,selectedIds:build.candidates.slice(0,2)});clean(r);
 expect(hasActiveEmiyaUbw(s,'p1')).toBe(true);
 expect(isHistoricalAmakusaCopiedSource(s,'p1',copy.instanceId,EMIYA_UBW,2,s.abilityRuntime!.events.length)).toBe(true);
 r=restoreMatchSession(r.serializeSession(),auth);s=r.state;
 expect(s.abilityRuntime!.events.filter(e=>e.type==='emiya_ubw_hand_built'&&e.sourceCardId===copy.instanceId)).toHaveLength(1);
 next(r);s=r.state;expect(s.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');
 r=restoreMatchSession(r.serializeSession(),auth);s=r.state;
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
 const forged=structuredClone(s);const use=forged.abilityRuntime!.events.find(e=>e.type==='amakusa_public_skill_used'&&e.sourceCardId===copy.instanceId)!;
 use.cardInstanceId='p2-'+EMIYA_CALADBOLG;
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged)).toBe(false);
},60000);
