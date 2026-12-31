import {isDeferredAbilityRuntimeProvenanceValidForRestore} from '../../src/ability/interpreter';
import {validParticipantDisputeState} from '../../src/ability/participant-dispute';
import {validShiftedRefillState} from '../../src/ability/deferred-refill';
import {validAmakusaCopyProvenance} from '../../src/ability/amakusa-linked-copy';
import {it,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {finishOpening,humans,dispatch,playPair} from '../acceptance/seven-roster-test-helpers';
import {hasEffectDefeat,validatedParticipantDefeatAssignmentHistory} from '../../src/ability/effect-defeat';
import {DRAW_BONUS_FACT} from '../../src/ability/master-deck-draw-bonus';
const auth={persistenceSecret:'roche-nursery-real-secret',persistenceScope:'roche-nursery-real-restart'};
const owner='p1',def='master.roche.skill.s2',guide={type:'activate_ability' as const,cardInstanceId:'p1-master.roche.skill.s1a',abilityId:'roche.giant-guidance'};
function room(linked=false){const r=(linked?createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.roche','master.amakusa','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.artoriac','servant.achilles','servant.nursery','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}):createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.artoriac','servant.nursery','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}));finishOpening(r);return r;}
type Room=ReturnType<typeof room>;
function clean(r:Room){for(let i=0;i<30;i++){const a=r.state.abilityRuntime!,d=a.pendingDecision,w=a.responseWindows[0];if(!d&&!w)return;const out=d?r.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):r.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(out.ok,JSON.stringify(out.rejection)).toBe(true);}throw Error('fixture pending');}
function entry(r:Room){const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=20;}r.advanceToNextDecision();}
function next(r:Room){for(const c of r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')){c.zone='discard';c.visibility={scope:'public'};}r.state.round.activePhase='battle';r['finishBattleRound']();clean(r);expect(r['startNextRound']()).toBe(true);clean(r);}
function setTop(r:Room,ids:string[]){const old=r.state.cards.slice(),picked=ids.map(id=>old.find(c=>c.instanceId===id)!);expect(picked.every(c=>c.zone==='deck'&&c.ownerPlayerId===owner)).toBe(true);r.state.cards=[...picked,...old.filter(c=>!ids.includes(c.instanceId))];}
function ordinary(r:Room,n:number){const cs=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==def).slice(0,n);expect(cs).toHaveLength(n);for(const c of cs){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}return cs.map(c=>c.instanceId);}
const signed=(r:Room)=>restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);
it('actual Nursery restart clears only active Roche defeat while immutable assignment and settled ordinary refill survive signed restore',()=>{
 let r=room();entry(r);clean(r);dispatch(r,owner,guide);for(let i=1;i<3;i++){next(r);setTop(r,ordinary(r,4));entry(r);clean(r);dispatch(r,owner,guide);}
 next(r);const held=r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck'&&c.definitionId===def);expect(held).toHaveLength(3);setTop(r,[...held.map(c=>c.instanceId),...ordinary(r,3)]);entry(r);const choice=r.state.abilityRuntime!.pendingDecision!;expect(choice.target.id).toBe('participant-dispute');dispatch(r,owner,{type:'choose_target',decisionId:choice.id,selectedIds:['decline']});expect(hasEffectDefeat(r.state,owner)).toBe(true);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);
 const beforeDraws=r.state.abilityRuntime!.events.filter(e=>e.type===DRAW_BONUS_FACT).length,round=r.state.round.roundNumber;
 r.state.round.prioritySeat=2;r.state.players[1]!.mana=20;dispatch(r,'p2',{type:'skip_normal_move'});playPair(r,'p2','p2-servant.nursery.skill.sc-nursery-1');
 r.state.players[1]!.locationId='shinto';r.state.players[2]!.locationId='shinto';for(const p of r.state.players.slice(3)){p.status='eliminated';delete p.locationId;}
 r.state.round.activePhase='battle';r.state.round.prioritySeat=1;r.state.abilityRuntime!.roundTotalPowerAdjustments={round,byPlayer:{p3:100}};
 (r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();expect(r.state.round).toMatchObject({roundNumber:round,activePhase:'preparation'});expect(r.state.abilityRuntime!.events.filter(e=>e.type==='round_restarted_from_preparation')).toHaveLength(1);expect(r.state.abilityRuntime!.participantEffectDefeats).toBeUndefined();expect(hasEffectDefeat(r.state,owner)).toBe(false);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);expect(r.state.abilityRuntime!.events.filter(e=>e.type===DRAW_BONUS_FACT)).toHaveLength(beforeDraws);
 r=signed(r);expect(hasEffectDefeat(r.state,owner)).toBe(false);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);
 const receipt=r.state.abilityRuntime!.events.find(e=>e.type==='round_restarted_from_preparation')!;receipt.sourceCardId='p3-servant.achilles.skill.sc-achilles-1';expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBeUndefined();
},30000);
it('real linked Amakusa copied Nursery restart clears active Roche defeat but permanently retains its assignment history',()=>{
 let r=room(true);entry(r);clean(r);dispatch(r,owner,guide);
 // Reveal the actual member's native Nursery source by a real play in the previous round.
 const original='p3-servant.nursery.skill.sc-nursery-1';r.state.round.prioritySeat=3;r.state.players[2]!.mana=20;dispatch(r,'p3',{type:'skip_normal_move'});playPair(r,'p3','p3-servant.nursery.skill.sc-nursery-2');clean(r);
 expect(r.state.cards.find(c=>c.instanceId===original)?.zone).toBe('skill');expect(r.state.abilityRuntime!.revealedServants).toContain('p3');
 for(let i=1;i<3;i++){next(r);setTop(r,ordinary(r,4));entry(r);clean(r);dispatch(r,owner,guide);}
 next(r);const held=r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck'&&c.definitionId===def);expect(held).toHaveLength(3);setTop(r,[...held.map(c=>c.instanceId),...ordinary(r,3)]);entry(r);const choice=r.state.abilityRuntime!.pendingDecision!;expect(choice.target.id).toBe('participant-dispute');dispatch(r,owner,{type:'choose_target',decisionId:choice.id,selectedIds:['decline']});expect(hasEffectDefeat(r.state,owner)).toBe(true);
 const round=r.state.round.roundNumber,beforeDraws=r.state.abilityRuntime!.events.filter(e=>e.type===DRAW_BONUS_FACT).length;
 r.state.round.prioritySeat=2;r.state.players[1]!.mana=20;dispatch(r,'p2',{type:'skip_normal_move'});const source='p2-master.amakusa.skill.s1a';dispatch(r,'p2',{type:'activate_ability',cardInstanceId:source,abilityId:'amakusa.s1a.copy'});const pending=r.state.abilityRuntime!.pendingDecision!;expect(pending.candidates,JSON.stringify({source:r.state.cards.find(c=>c.instanceId===original),state:r.state.abilityRuntime!.cardState[original],revealed:r.state.abilityRuntime!.revealedServants,flags:r.state.abilityRuntime!.structuredPlayerFlagsByPlayer})).toContain(original);dispatch(r,'p2',{type:'choose_target',decisionId:pending.id,selectedIds:[original]});
 const copy=r.state.cards.find(c=>c.generatedBy===source&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;expect(copy).toBeDefined();playPair(r,'p2',copy.instanceId);
 r.state.players[1]!.locationId='shinto';r.state.players[2]!.locationId='shinto';for(const p of r.state.players.slice(3)){p.status='eliminated';delete p.locationId;}
 r.state.round.activePhase='battle';r.state.round.prioritySeat=1;r.state.abilityRuntime!.roundTotalPowerAdjustments={round,byPlayer:{p3:100}};
 (r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();expect(r.state.round).toMatchObject({roundNumber:round,activePhase:'preparation'});expect(r.state.abilityRuntime!.events.filter(e=>e.type==='round_restarted_from_preparation')).toContainEqual(expect.objectContaining({sourceCardId:copy.instanceId,playerId:'p2',roundNumber:round}));expect(hasEffectDefeat(r.state,owner)).toBe(false);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);expect(r.state.abilityRuntime!.events.filter(e=>e.type===DRAW_BONUS_FACT)).toHaveLength(beforeDraws);
 expect(validAmakusaCopyProvenance(r.state),'linked copy proof').toBe(true);expect(validParticipantDisputeState(r.state),'dispute proof').toBe(true);expect(validShiftedRefillState(r.state),'shifted refill proof').toBe(true);expect(isDeferredAbilityRuntimeProvenanceValidForRestore(r.state),'runtime continuation proofs').toBe(true);
 r=signed(r);expect(hasEffectDefeat(r.state,owner)).toBe(false);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);
 const receipt=r.state.abilityRuntime!.events.find(e=>e.type==='amakusa_public_skill_used'&&e.sourceCardId===copy.instanceId)!;const old=receipt.cardInstanceId;receipt.cardInstanceId=source;try{expect(()=>signed(r)).toThrow();}finally{receipt.cardInstanceId=old;}
 expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);
 // The genuine Amakusa restart is also a new native phase attempt. Retain the original draw and provenance assertions above.
 for(let i=0;i<20&&r.state.round.activePhase==='preparation';i++){
  clean(r);if(r.state.round.activePhase==='preparation')expect(r.passPriority(r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!.id).ok).toBe(true);
 }
 expect(r.state.round.activePhase).toBe('advance');
 const first=r.state.players.find(p=>p.seat===r.state.round.prioritySeat)!;
 dispatch(r,first.id,{type:'deploy_player',locationId:'shinto'});
 expect(r.state.abilityRuntime!.deploymentHistoryThisRound?.byPlayer[first.id]).toContain('shinto');
 expect(r.state.abilityRuntime!.processedEvents).toContain(`deploy-location:${round}:${first.id}:nursery-attempt:1`);
 r=signed(r);
 expect(r.state.abilityRuntime!.deploymentHistoryThisRound?.byPlayer[first.id]).toContain('shinto');
 expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);
},60000);