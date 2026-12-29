import {it,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {finishOpening,humans} from '../acceptance/seven-roster-test-helpers';
import * as defeat from '../../src/ability/effect-defeat';
const auth={persistenceSecret:'participant-defeat-unit',persistenceScope:'participant-defeat-unit'};
const owner='p1',targetDef='master.roche.skill.s2',guide={type:'activate_ability' as const,cardInstanceId:'p1-master.roche.skill.s1a',abilityId:'roche.giant-guidance'};
function room(){const r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.nursery']});finishOpening(r);entry(r);return r;}
type Room=ReturnType<typeof room>;
function clean(r:Room){for(let i=0;i<30;i++){const a=r.state.abilityRuntime!,d=a.pendingDecision,w=a.responseWindows[0];if(!d&&!w)return;const x=d?r.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):r.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(x.ok,JSON.stringify(x.rejection)).toBe(true);}throw Error('pending fixture');}
function entry(r:Room){const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}r.advanceToNextDecision();clean(r);}
const owned=(r:Room,zone:string)=>r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone===zone);
function fixture(){const r=room();for(let i=0;i<3;i++){
 if(i){for(const c of owned(r,'hand')){c.zone='discard';c.visibility={scope:'public'};}r.state.round.activePhase='battle';r['finishBattleRound']();clean(r);expect(r['startNextRound']()).toBe(true);clean(r);
 const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==targetDef).slice(0,4);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}const ids=new Set(normal.map(c=>c.instanceId));r.state.cards=[...normal,...r.state.cards.filter(c=>!ids.has(c.instanceId))];entry(r);}
 expect(r.dispatchPlayerAction(owner,guide).ok).toBe(true);
 }
 const copies=owned(r,'deck').filter(c=>c.definitionId===targetDef);expect(copies).toHaveLength(3);
 // Bounded genuine physical stock. There is deliberately no implemented A2b hand-entry/VP/payment command in A2a.
 for(const c of copies){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 delete r.state.players.find(p=>p.id===owner)!.locationId;
 const source=copies[0]!;const resultId='participant-defeat:participant-dispute-42';
 const event={type:'participant_effect_defeat_authorized',playerId:owner,controllerId:owner,visibility:owner,sourceCardId:source.instanceId,abilityId:'roche.betrayal.dispute',roundNumber:r.state.round.roundNumber,resultId,details:{producer:'self_dispute_decline_v1',episodeId:'participant-dispute-42',sourceDefinitionId:targetDef,targetPlayerId:owner,cohort:JSON.stringify(copies.map(c=>c.instanceId))}};
 r.state.abilityRuntime!.events.push(event);
 return {r,event,resultId};}
function signed(r:Room){return restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);}
it('internal authority fixture assigns genuine physical owner without a battlefield, retains history and follows actual group later',()=>{
 let {r,resultId}=fixture();expect(typeof defeat.appendParticipantEffectDefeat).toBe('function');
 expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeDefined();
 expect(r.state.abilityRuntime!.effectDefeats).toBeUndefined();expect(defeat.hasEffectDefeat(r.state,owner)).toBe(true);
 expect(defeat.effectDefeatedPlayerIds(r.state,'miyama_town')).not.toContain(owner);
 expect(defeat.validEffectDefeatState(JSON.parse(JSON.stringify(r.state)))).toBe(true);expect(()=>signed(r)).toThrow();r.state.players.find(p=>p.id===owner)!.locationId='miyama_town';expect(defeat.effectDefeatedPlayerIds(r.state,'miyama_town')).toContain(owner);
 expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeUndefined();
 expect(defeat.hasEffectDefeat(r.state,'p2')).toBe(false);
});
it('all-round immunity suppresses active player defeat but preserves actual immutable assignment history',()=>{
 const {r,resultId}=fixture();r.state.abilityRuntime!.effectDefeatImmunityRoundByPlayer={p1:r.state.round.roundNumber};
 expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeDefined();expect(defeat.hasEffectDefeat(r.state,owner)).toBe(false);
 r.state.players.find(p=>p.id===owner)!.locationId='miyama_town';expect(defeat.effectDefeatedPlayerIds(r.state,'miyama_town')).not.toContain(owner);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===defeat.PARTICIPANT_DEFEAT_ASSIGNED)).toHaveLength(1);
 expect(defeat.validEffectDefeatState(r.state)).toBe(true);delete r.state.abilityRuntime!.effectDefeatImmunityRoundByPlayer;
 expect(defeat.hasEffectDefeat(r.state,owner)).toBe(true);expect(defeat.effectDefeatedPlayerIds(r.state,'miyama_town')).toContain(owner);
});
it.each(['wrong-owner','wrong-target','wrong-source','wrong-ability','wrong-round','missing-authority','duplicate-authority'] as const)('cannot append participant assignment from %s fixture',name=>{
 const {r,event,resultId}=fixture();if(name==='wrong-owner')event.playerId='p2';if(name==='wrong-target')event.details.targetPlayerId='p2';
 if(name==='wrong-source')event.sourceCardId=guide.cardInstanceId;if(name==='wrong-ability')event.abilityId=guide.abilityId;
 if(name==='wrong-round')event.roundNumber--;if(name==='missing-authority')r.state.abilityRuntime!.events.pop();
 if(name==='duplicate-authority')r.state.abilityRuntime!.events.push(structuredClone(event));
 const before=structuredClone(r.state);expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeUndefined();expect(r.state).toEqual(before);
});
it.each(['missing-history','duplicate-active','wrong-round','wrong-target','fake-location','orphan-authority','duplicate-assignment','reordered'] as const)('semantic signed-state gate rejects %s participant active/history mismatch',name=>{
 const {r,event,resultId}=fixture();expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeDefined();
 const a=r.state.abilityRuntime!,fact=a.participantEffectDefeats![0]!,last=a.events.at(-1)!;
 if(name==='missing-history')a.events.pop();if(name==='duplicate-active')a.participantEffectDefeats!.push(structuredClone(fact));
 if(name==='wrong-round')fact.round--;if(name==='wrong-target')fact.targetPlayerId='p2';if(name==='fake-location')Object.assign(fact,{battlefieldId:'miyama_town'});
 if(name==='orphan-authority'){delete a.participantEffectDefeats;a.events.pop();}
 if(name==='duplicate-assignment')a.events.push(structuredClone(last));
 if(name==='reordered'){const i=a.events.indexOf(event);[a.events[i],a.events[a.events.length-1]]=[last,event];}
 expect(defeat.validEffectDefeatState(JSON.parse(JSON.stringify(r.state)))).toBe(false);
});
it('actual next-round phase transition closes participant active scope and keeps historical fact, no duplicate close',()=>{
 const {r,resultId}=fixture();expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeDefined();
 const priorRound=r.state.round.roundNumber;advanceAbilityPhase(r.state,'round_start',priorRound+1);
 expect(r.state.abilityRuntime!.participantEffectDefeats).toBeUndefined();expect(defeat.hasEffectDefeat(r.state,owner)).toBe(false);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===defeat.PARTICIPANT_DEFEAT_ASSIGNED)).toHaveLength(1);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===defeat.PARTICIPANT_DEFEAT_EPOCH_CLOSED)).toHaveLength(1);
 expect(defeat.validEffectDefeatState(r.state)).toBe(true);
 defeat.closeParticipantEffectDefeatEpoch(r.state,'new_round');expect(r.state.abilityRuntime!.events.filter(e=>e.type===defeat.PARTICIPANT_DEFEAT_EPOCH_CLOSED)).toHaveLength(1);
});
it('actual round-end finalization closes only active participant scope after hand limit',()=>{
 const {r,resultId}=fixture();expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeDefined();
 for(const c of owned(r,'hand')){c.zone='discard';c.visibility={scope:'public'};}r.state.round.activePhase='round_end';r['finalizeStandardRoundEnd']();
 expect(r.state.abilityRuntime!.participantEffectDefeats).toBeUndefined();expect(defeat.hasEffectDefeat(r.state,owner)).toBe(false);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===defeat.PARTICIPANT_DEFEAT_ASSIGNED)).toHaveLength(1);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===defeat.PARTICIPANT_DEFEAT_EPOCH_CLOSED)[0]?.details?.reason).toBe('round_end');
 expect(defeat.validEffectDefeatState(r.state)).toBe(true);
});
it('private internal authority/assignment proof never returns in actual other-seat public response',()=>{
 const {r,resultId}=fixture();expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeDefined();
 const kinds=[defeat.PARTICIPANT_DEFEAT_AUTHORIZED,defeat.PARTICIPANT_DEFEAT_ASSIGNED,defeat.PARTICIPANT_DEFEAT_EPOCH_CLOSED];
 for(const viewer of [owner,'p2','spectator']){const view=r.getPlayerView(viewer);for(const k of kinds)expect(JSON.stringify(view)).not.toContain(k);expect(view.players.find(p=>p.id===owner)?.effectDefeated).toBe(true);}
 expect(JSON.stringify(r.logs)).not.toContain(defeat.PARTICIPANT_DEFEAT_AUTHORIZED);
 r.state.round.activePhase='preparation';r.state.round.prioritySeat=2;const pass=r.passPriority('p2');expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);expect(pass.events.some(e=>kinds.includes(e.type as typeof kinds[number]))).toBe(false);
});
import {advanceAbilityPhase} from '../../src/ability/interpreter';

it('same-round fake round-end close in action is rejected, actual round-end close cannot be replayed into action',()=>{
 const {r,resultId}=fixture();expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeDefined();
 expect(()=>defeat.closeParticipantEffectDefeatEpoch(r.state,'round_end')).toThrow();expect(defeat.hasEffectDefeat(r.state,owner)).toBe(true);
 r.state.round.activePhase='round_end';defeat.closeParticipantEffectDefeatEpoch(r.state,'round_end');expect(defeat.validEffectDefeatState(r.state)).toBe(true);
 r.state.round.activePhase='action';expect(defeat.validEffectDefeatState(r.state)).toBe(false);
});
it('participant epoch accepts only genuine native restart; fabricated raw restart cannot close it or pass validation',()=>{
 const {r,resultId}=fixture();expect(defeat.hasUnsupportedParticipantRestart(r.state)).toBe(false);expect(defeat.appendParticipantEffectDefeat(r.state,resultId)).toBeDefined();expect(defeat.hasUnsupportedParticipantRestart(r.state)).toBe(true);
 const actor='p7',source='p7-servant.nursery.skill.sc-nursery-1',ability='servant.nursery.skill.sc-nursery-1.restart-round-on-defeat';
 // A raw marker without actual native round/use proof is invalid and cannot clear the active ledger.
 r.state.abilityRuntime!.events.push({type:'round_restarted_from_preparation',playerId:actor,sourceCardId:source,abilityId:ability});
 expect(defeat.hasEffectDefeat(r.state,owner)).toBe(true);expect(defeat.validEffectDefeatState(r.state)).toBe(false);
 r.state.abilityRuntime!.events.push({type:defeat.PARTICIPANT_DEFEAT_EPOCH_CLOSED,playerId:owner,controllerId:owner,visibility:owner,roundNumber:r.state.round.roundNumber,details:{reason:'nursery_restart',assignmentIds:JSON.stringify([resultId])}});
 delete r.state.abilityRuntime!.participantEffectDefeats;expect(defeat.validEffectDefeatState(r.state)).toBe(false);
});
it('actual unrelated event between authority and assignment rejects append and semantic restore including indexed DO',()=>{
 const a=fixture();a.r.state.abilityRuntime!.events.push({type:'unrelated_test_event'});expect(defeat.appendParticipantEffectDefeat(a.r.state,a.resultId)).toBeUndefined();
 const b=fixture();expect(defeat.appendParticipantEffectDefeat(b.r.state,b.resultId)).toBeDefined();const events=b.r.state.abilityRuntime!.events;events.splice(events.length-1,0,{type:'unrelated_test_event'});
 expect(defeat.validEffectDefeatState(b.r.state)).toBe(false);const indexed=cloneDoExecutionState(b.r.state,true)!;commitDoExecutionLedger(indexed);expect(defeat.validEffectDefeatState(indexed)).toBe(false);
});
import {cloneDoExecutionState,commitDoExecutionLedger} from '../../src/do-incremental-capture';