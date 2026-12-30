import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore,skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { EMIYA_UBW,EMIYA_CALADBOLG,EMIYA_UBW_HAND_TARGET } from '../../src/ability/emiya-ubw';
import { SAKURA_CORROSION,SAKURA_CORROSION_ABILITY } from '../../src/ability/sakura-master';
import { isHistoricalAmakusaCopiedSource } from '../../src/ability/amakusa-linked-copy';
import { finishOpening,humans,dispatch,playPair } from '../acceptance/seven-roster-test-helpers';
import { clean,next } from './roche-draw-test-helpers';

const auth={persistenceSecret:'emiya-amakusa-sakura-history',persistenceScope:'emiya-amakusa-sakura-history'};
it.each([false,true])('a genuine Amakusa UBW use survives Sakura inheritance of its original donor skill (same round: %s)',sameRound=>{
 const copyRound=sameRound?8:2;
 let r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.amakusa','master.waver','master.sakura','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.achilles','servant.emiya','servant.shakespeare','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(r);clean(r);let s=r.state;
 function action(actor:string,round:number){
  advanceAbilityPhase(s,'action',round);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});delete s.modeState?.actionTurns;
  for(const p of s.players){p.locationId=p.id===actor?'shinto':'magic_workshop';p.mana=15;}
  initializeActionTurns(s);dispatch(r,actor,{type:'skip_normal_move'});
 }
 action('p2',1);playPair(r,'p2','p2-'+EMIYA_CALADBOLG);clean(r);
 const original='p2-'+EMIYA_UBW;const originalCard=s.cards.find(c=>c.instanceId===original)!;
 expect(originalCard.zone).toBe('skill');expect(skillCurrentlyFaceUp(s,originalCard)).toBe(true);
 function unlockSakura(){
  action('p3',4);s.players.find(p=>p.id==='p3')!.locationId='miyama_town';
  const shakespeare=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(r,'p3',{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(s.cards.some(c=>c.ownerPlayerId==='p3'&&c.definitionId===SAKURA_CORROSION)).toBe(true);
 }
 if(sameRound)unlockSakura();
 action('p1',copyRound);const leader='p1-master.amakusa.skill.s1a';
 dispatch(r,'p1',{type:'activate_ability',cardInstanceId:leader,abilityId:'amakusa.s1a.copy'});
 const copyDecision=s.abilityRuntime!.pendingDecision!;expect(copyDecision.candidates).toContain(original);
 dispatch(r,'p1',{type:'choose_target',decisionId:copyDecision.id,selectedIds:[original]});
 const copy=s.cards.find(c=>c.definitionId===EMIYA_UBW&&c.generatedBy===leader)!;
 playPair(r,'p1',copy.instanceId);const build=s.abilityRuntime!.pendingDecision!;expect(build.target.id).toBe(EMIYA_UBW_HAND_TARGET);
 dispatch(r,'p1',{type:'choose_target',decisionId:build.id,selectedIds:build.candidates.slice(0,2)});clean(r);
 expect(isHistoricalAmakusaCopiedSource(s,'p1',copy.instanceId,EMIYA_UBW,copyRound,s.abilityRuntime!.events.length)).toBe(true);
 if(!sameRound)next(r);r=restoreMatchSession(r.serializeSession(),auth);s=r.state;
 if(!sameRound){expect(s.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');unlockSakura();}
 // Actual elimination. The same-round branch leaves the used copy in current provenance rows.
 const vp:Record<string,number>={p1:25,p2:0,p3:20,p4:30,p5:22,p6:10,p7:5};
 for(const p of s.players){p.vp=vp[p.id]!;delete p.locationId;}
 s.round.activePhase='cleanup';delete s.modeState?.actionTurns;advanceAbilityPhase(s,'round_end',8);
 (r as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
 expect(s.players.find(p=>p.id==='p2')?.status).toBe('eliminated');
 const w=s.abilityRuntime!.responseWindows.find(w=>w.event.playerId==='p2'&&w.choices.some(c=>c.abilityId===SAKURA_CORROSION_ABILITY))!;
 const choice=w.choices.find(c=>c.abilityId===SAKURA_CORROSION_ABILITY)!;
 dispatch(r,'p3',{type:'resolve_response',windowId:w.id,cardInstanceId:choice.cardInstanceId,abilityId:choice.abilityId});
 const decision=s.abilityRuntime!.pendingDecision!;
 const eligible=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone!=='removed_from_game'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill');
 const i=eligible.findIndex(c=>c.instanceId===original);expect(i).toBeGreaterThanOrEqual(0);
 dispatch(r,'p3',{type:'choose_target',decisionId:decision.id,selectedIds:[decision.candidates[i]!]});clean(r);
 expect(s.cards.find(c=>c.instanceId===original)).toMatchObject({ownerPlayerId:'p3',controllerPlayerId:'p3',zone:'skill'});
 const inherited=restoreMatchSession(r.serializeSession(),auth);
 expect(inherited.state.cards.find(c=>c.instanceId===original)?.ownerPlayerId).toBe('p3');
 expect(isHistoricalAmakusaCopiedSource(s,'p1',copy.instanceId,EMIYA_UBW,copyRound,s.abilityRuntime!.events.length)).toBe(true);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
 const proof=s.abilityRuntime!.events.find(e=>e.type==='sakura_corrosion_card_inherited'&&e.cardInstanceId===original)!;
 expect(proof).toMatchObject({playerId:'p3',visibility:'p3',roundNumber:8,triggerEventId:'any-player-eliminated:8:p2',fromZone:'skill',toZone:'skill',details:{previousOwner:'p2',definitionId:EMIYA_UBW}});
 expect(s.abilityRuntime!.events.find(e=>e.type==='sakura_corrosion_committed'&&e.playerId==='p3')).toMatchObject({movedCount:1});
 for(const viewer of ['p1','p2','spectator:emiya-ownership']){
   const wire=JSON.stringify(inherited.projectToClientState(viewer));
   expect(wire).not.toContain('sakura_corrosion_card_inherited');
   expect(wire).not.toContain('sakura-corrosion-transfer:');
 }
 const forged=structuredClone(s);forged.abilityRuntime!.events.find(e=>e.type===proof.type&&e.cardInstanceId===original)!.details!.previousOwner='p4';
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged)).toBe(false);
 const lost=structuredClone(s);lost.abilityRuntime!.events=lost.abilityRuntime!.events.filter(e=>e.type!==proof.type);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(lost)).toBe(false);
 // Even deleting both independent private records cannot make a changed physical owner authoritative.
 lost.abilityRuntime!.processedEvents=lost.abilityRuntime!.processedEvents.filter(k=>!k.startsWith('sakura-corrosion-transfer:'));
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(lost)).toBe(false);
 const late=structuredClone(s),events=late.abilityRuntime!.events;
 const usedIndex=events.findIndex(e=>e.type==='amakusa_public_skill_used'&&e.sourceCardId===copy.instanceId);
 const priorUse=events.splice(usedIndex,1)[0]!;events.push(priorUse);
 expect(isHistoricalAmakusaCopiedSource(late,'p1',copy.instanceId,EMIYA_UBW,copyRound,events.length)).toBe(false);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(late)).toBe(false);
},60000);
