import { it,expect } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {boundCardInfo} from '../../src/ability/interpreter';
import {finishOpening,humans} from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'roche-innocence-test-secret',persistenceScope:'roche-innocence-contract'};
function room(seat=1,suzuka=false,ai=false,otherSuzuka=false){
 let r:ReturnType<typeof createMatchSession>;
 const humanIds=ai?humans.filter(id=>id!=='p'+seat):humans;
 // Exact original roster variants for seat/suzuka/AI contracts.
 switch([seat,suzuka,otherSuzuka].join(':')){
  case '1:false:false': r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humanIds,startingMasterIds:['master.roche','master.celenike','master.dan','master.caren','master.bazett','master.fujino','master.gatou'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});break;
  case '3:false:false': r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humanIds,startingMasterIds:['master.waver','master.celenike','master.roche','master.caren','master.bazett','master.fujino','master.gatou'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});break;
  case '3:true:false': r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humanIds,startingMasterIds:['master.waver','master.celenike','master.roche','master.caren','master.bazett','master.fujino','master.gatou'],startingServantIds:['servant.artoriac','servant.drake','servant.suzuka','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});break;
  case '3:false:true': r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humanIds,startingMasterIds:['master.waver','master.celenike','master.roche','master.caren','master.bazett','master.fujino','master.gatou'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.suzuka','servant.kintoki','servant.jeanne','servant.medea']});break;
  default:throw new Error('Unknown Roche preparation fixture roster');
 }
 finishOpening(r);
 return r;
}
type Room=ReturnType<typeof room>;
const hand=(r:Room,p:string)=>r.state.cards.filter(c=>c.ownerPlayerId===p&&c.zone==='hand');
const deck=(r:Room,p:string)=>r.state.cards.filter(c=>c.ownerPlayerId===p&&c.zone==='deck');
const source=(p:string)=>p+'-master.roche.skill.s1';
function actionEntry(r:Room){
 // Bounded later-phase fixture: real preparation and opening receipts are untouched.
 r.state.round.activePhase='advance';r.state.round.startingSeat=1;r.state.round.prioritySeat=7;
 for(const p of r.state.players){p.locationId='miyama_town';}
 r.advanceToNextDecision();
}
function signed(r:Room){return restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);}
it.each([1,3])('seat %i: skips only preparation ordinary refill and exposes actual hand at global action entry before first action',seat=>{
 let r=room(seat);const p='p'+seat;
 expect(hand(r,p)).toHaveLength(0);
 expect(r.logs.filter(l=>l.type==='cards_drawn'&&l.payload?.playerId===p)).toHaveLength(0);
 expect(hand(r,seat===1?'p2':'p1')).toHaveLength(3);
 r=signed(r);actionEntry(r);
 expect(r.state.round.activePhase).toBe('action');
 expect(r.state.round.prioritySeat).toBe(1);
 expect(hand(r,p)).toHaveLength(3);
 const log=r.logs.filter(l=>l.type==='cards_drawn'&&l.payload?.playerId===p);
 expect(log).toHaveLength(1);expect(log[0]!.phase).toBe('action');
 expect(r.logs.indexOf(log[0]!)).toBeLessThan(r.logs.findIndex(l=>l.type==='phase_started'&&l.phase==='action'));
 for(const id of ['p1','p2','spectator']) for(const c of hand(r,p)) expect(r.getPlayerView(id).cards.some(x=>x.instanceId===c.instanceId)).toBe(true);
 for(const c of deck(r,p))expect(r.getPlayerView('spectator').cards.some(x=>x.instanceId===c.instanceId)).toBe(false);
 const card=hand(r,p)[0]!,who=seat===1?'p2':'p1';
 expect(boundCardInfo(r.state,who,card.instanceId).redacted).not.toBe(true);
 r=signed(r);expect(hand(r,p)).toHaveLength(3);
 const ledger=structuredClone(r.state.abilityRuntime!.cardExposureLedger);
 r.state.cards.find(c=>c.instanceId===source(p))!.zone='removed_from_game';
 expect(r.getPlayerView(who).cards.some(x=>x.instanceId===card.instanceId)).toBe(false);
 expect(boundCardInfo(r.state,who,card.instanceId).redacted).toBe(true);
 expect(r.state.abilityRuntime!.cardExposureLedger).toEqual(ledger);
},30000);
it('actual Suzuka recycles during global entry, remains pending across signed restore, ends once then starts the first seat',()=>{
 let r=room(3,true),p='p3';
 expect(hand(r,p)).toHaveLength(0);
 for(const c of deck(r,p)){c.zone='discard';c.visibility={scope:'public'};}
 actionEntry(r);
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.interaction?.kind).toBe('automatic_recycle_keep_v1');
 expect(r.logs.some(l=>l.type==='phase_started'&&l.phase==='action')).toBe(false);
 expect(r.getPlayerView('p1').legalActions).toEqual([]);
 r=signed(r);const rd=r.state.abilityRuntime!.pendingDecision!;expect(rd.id).toBe(d.id);
 const res=r.dispatchPlayerAction(p,{type:'choose_target',decisionId:rd.id,selectedIds:[]});expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
 expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(hand(r,p)).toHaveLength(3);
 expect(r.logs.filter(l=>l.type==='phase_started'&&l.phase==='action')).toHaveLength(1);
 expect(r.getPlayerView('p1').legalActions.length).toBeGreaterThan(0);
 expect(r.dispatchPlayerAction(p,{type:'choose_target',decisionId:rd.id,selectedIds:[]}).ok).toBe(false);
 r=signed(r);expect(hand(r,p)).toHaveLength(3);
},30000);

import {applyTimedGlobalResourceSuppression} from '../../src/core/rule-overrides';
import {cloneDoExecutionState,commitDoExecutionLedger,doEventsOfTypesInOrder} from '../../src/do-incremental-capture';
import {SHIFT_SKIP,SHIFT_START,SHIFT_PAUSE,SHIFT_COMPLETE,validShiftedRefillState} from '../../src/ability/deferred-refill';
import {acceptedShiftedRefillDefinition} from '../../src/ability/deferred-refill-contract';
import type {ExecutableCardDefinition} from '../../src/ability/types';
it.each([0,2,3])('actual prior hand count %i yields only missing ordinary cards and one complete receipt',count=>{
 const r=room(),p='p1';
 // Bounded real-deck fixture simulates legitimate acquisition in advance.
 for(const c of deck(r,p).slice(0,count)){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p};}
 actionEntry(r);
 expect(hand(r,p)).toHaveLength(3);
 const ev=r.state.abilityRuntime!.events.filter(e=>e.type===SHIFT_START);
 expect(ev).toHaveLength(1);expect(ev[0]!.details?.requested).toBe(String(3-count));
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===SHIFT_COMPLETE)).toHaveLength(1);
 const logs=r.logs.filter(l=>l.type==='cards_drawn'&&l.payload?.playerId===p);
 expect(logs).toHaveLength(count===3?0:1);
 expect(r.state.abilityRuntime!.processedEvents.filter(e=>e==='action-turn-start:1:p1')).toHaveLength(1);
});
it('shared draw suppression yields zero draw and one completion; old save without skip cannot backfill',()=>{
 let r=room();
 applyTimedGlobalResourceSuppression(r.state,'normal_card_draw','bounded-existing-suppression','test.freeze','p2');
 actionEntry(r);
 expect(hand(r,'p1')).toHaveLength(0);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===SHIFT_COMPLETE)).toHaveLength(1);
 expect(r.logs.some(l=>l.type==='cards_drawn'&&l.payload?.playerId==='p1')).toBe(false);
 r=room();
 // An old signed fixture with no skip receipt has no newly established refill.
 r.state.abilityRuntime!.events=r.state.abilityRuntime!.events.filter(e=>e.type!==SHIFT_SKIP);
 r=signed(r);actionEntry(r);expect(hand(r,'p1')).toHaveLength(0);
 expect(r.state.abilityRuntime!.events.some(e=>e.type===SHIFT_START||e.type===SHIFT_COMPLETE)).toBe(false);
});
it('real pending rejects duplicate/altered signed receipt and forged owner or suffix, both restore and submit',()=>{
 const r=room(3,true),p='p3';
 for(const c of deck(r,p)){c.zone='discard';c.visibility={scope:'public'};}
 actionEntry(r);const d=r.state.abilityRuntime!.pendingDecision!;
 const snapshot=r.serializeSession();const choose={type:'choose_target' as const,decisionId:d.id,selectedIds:[]};
 expect(r.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(false);
 for(const edit of [
  (s:Room['state'])=>s.abilityRuntime!.events.push(structuredClone(s.abilityRuntime!.events.find(e=>e.type===SHIFT_SKIP)!)),
  (s:Room['state'])=>{s.abilityRuntime!.events=s.abilityRuntime!.events.filter(e=>![SHIFT_SKIP,SHIFT_START,SHIFT_PAUSE].includes(e.type));},
  (s:Room['state'])=>{s.abilityRuntime!.events=s.abilityRuntime!.events.filter(e=>![SHIFT_START,SHIFT_PAUSE].includes(e.type));},
  (s:Room['state'])=>{const es=s.abilityRuntime!.events,i=es.findIndex(e=>e.type===SHIFT_SKIP),j=es.findIndex(e=>e.type===SHIFT_START);[es[i],es[j]]=[es[j]!,es[i]!];},
  (s:Room['state'])=>{s.abilityRuntime!.events.find(e=>e.type===SHIFT_PAUSE)!.details!.remaining='1';},
  (s:Room['state'])=>{s.abilityRuntime!.pendingDecision!.context.controllerId='p2';},
  (s:Room['state'])=>{s.abilityRuntime!.pendingDecision!.remainingEffects=[{type:'adjust_mana',amount:9}];},
 ]){
  const bad=restoreMatchSession(JSON.parse(JSON.stringify(snapshot)),auth);edit(bad.state);
  expect(()=>signed(bad)).toThrow();
  expect(bad.getPlayerView(p).legalActions).toEqual([]);
  expect(bad.dispatchPlayerAction(p,choose).ok).toBe(false);
  expect(hand(bad,p)).toHaveLength(0);
 }
 // Same actual pending state on both original and DO indexed copy; unrelated events not misread.
 expect(validShiftedRefillState(r.state)).toBe(true);
 expect(doEventsOfTypesInOrder(r.state.abilityRuntime!.events,[SHIFT_PAUSE,SHIFT_SKIP,SHIFT_START,SHIFT_SKIP]).map(e=>e.type)).toEqual([SHIFT_SKIP,SHIFT_START,SHIFT_PAUSE]);
 const reversed=signed(r).state,es=reversed.abilityRuntime!.events,i=es.findIndex(e=>e.type===SHIFT_SKIP),j=es.findIndex(e=>e.type===SHIFT_START);
 [es[i],es[j]]=[es[j]!,es[i]!];const indexedReversed=cloneDoExecutionState(reversed,true)!;commitDoExecutionLedger(indexedReversed);
 expect(doEventsOfTypesInOrder(indexedReversed.abilityRuntime!.events,[SHIFT_PAUSE,SHIFT_SKIP,SHIFT_START]).map(e=>e.type)).toEqual([SHIFT_START,SHIFT_SKIP,SHIFT_PAUSE]);
 expect(validShiftedRefillState(indexedReversed)).toBe(false);
 const indexed=cloneDoExecutionState(r.state,true)!;
 commitDoExecutionLedger(indexed);
 expect(validShiftedRefillState(indexed)).toBe(true);
 expect(doEventsOfTypesInOrder(indexed.abilityRuntime!.events,[SHIFT_PAUSE,SHIFT_SKIP,SHIFT_START,SHIFT_SKIP]).map(e=>e.type)).toEqual([SHIFT_SKIP,SHIFT_START,SHIFT_PAUSE]);
 indexed.abilityRuntime!.events.push({type:'unrelated_private',visibility:'p1'});
 expect(validShiftedRefillState(indexed)).toBe(true);
 indexed.abilityRuntime!.events.push(structuredClone(r.state.abilityRuntime!.events.find(e=>e.type===SHIFT_SKIP)!));
 expect(validShiftedRefillState(indexed)).toBe(false);
},30000);
it('AI seat finishes actual deferred recycle choice and returns global first human action',()=>{
 const r=room(3,true,true),p='p3';
 for(const c of deck(r,p)){c.zone='discard';c.visibility={scope:'public'};}
 actionEntry(r);
 expect(r.state.abilityRuntime!.pendingDecision?.controllerId).toBe(p);
 for(let i=0;i<8&&r.state.abilityRuntime!.pendingDecision;i++)r.stepAiOnce();
 expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(hand(r,p)).toHaveLength(3);
 expect(r.getPlayerView('p1').legalActions.length).toBeGreaterThan(0);
});
it('exact native marker contract rejects fragment, wrong trigger, copied/nonred category drift and extra effect',()=>{
 const r=room(),d=r.state.abilityRuntime!.pack.cards['master.roche.skill.s1'] as ExecutableCardDefinition,a=d.abilities[0]!;
 expect(acceptedShiftedRefillDefinition(a,d)).toBe(true);
 expect(acceptedShiftedRefillDefinition({...a,effects:a.effects.slice(0,1)},d)).toBe(false);
 expect(acceptedShiftedRefillDefinition({...a,activation:{trigger:'game_start'}},d)).toBe(false);
 expect(acceptedShiftedRefillDefinition({...a,effects:[...a.effects,{type:'adjust_mana',amount:1}]},d)).toBe(false);
 expect(acceptedShiftedRefillDefinition(a,{...d,cardType:'command_spell'})).toBe(false);
});

it('a signed unstarted action-entry checkpoint offers no ordinary action or pass and resumes the refill first',()=>{
 let r=room(3); r.state.round.activePhase='action';r.state.round.prioritySeat=1;
 r=signed(r);
 expect(r.getPlayerView('p1').legalActions).toEqual([]);
 expect(r.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(false);
 expect(r.passPriority('p1').ok).toBe(false);
 r.advanceToNextDecision();
 expect(hand(r,'p3')).toHaveLength(3);
 expect(r.logs.filter(l=>l.type==='phase_started'&&l.phase==='action')).toHaveLength(1);
 expect(r.getPlayerView('p1').legalActions.length).toBeGreaterThan(0);
});

import {advanceAbilityPhase} from '../../src/ability/interpreter';
import {fujinoPhysicalInjury} from '../../src/ability/fujino-injury-draw';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../../src/ability/event-rule';
it('real native Head injury settles after Roche global refill and before first action',()=>{
 const start=room(3),id='p6',roche='p3';actionEntry(start);
 function clean(m:Room){for(let i=0;i<30;i++){
  const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];if(!d&&!w)return;
  const out=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
 }throw new Error('fixture did not settle');}
 clean(start);const base=start.serializeSession();let m:Room|undefined;
 for(let seed=1;seed<=32;seed++){
  const x=restoreMatchSession(JSON.parse(JSON.stringify(base)),auth),p=x.state.players.find(p=>p.id===id)!;
  p.locationId='shinto';p.mana=15;x.state.round.prioritySeat=p.seat;x.state.abilityRuntime!.randomState=(seed*2654435761)>>>0;
  advanceAbilityPhase(x.state,'battle',1);
  const d=x.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('fujino-injury-activation');
  expect(x.dispatchPlayerAction(id,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates}).ok).toBe(true);
  const offer=x.state.abilityRuntime!.pendingDecision;if(!offer?.candidates.includes('head'))continue;
  expect(x.dispatchPlayerAction(id,{type:'choose_target',decisionId:offer.id,selectedIds:['head']}).ok).toBe(true);
  expect(fujinoPhysicalInjury(x.state,id,'head')).toBeTruthy();clean(x);m=x;break;
 }
 if(!m)throw new Error('no real Head offer');
 // Bounded end-round fixture consumes real ordinary cards before the next prep, never manufactures a draw or injury fact.
 for(const c of hand(m,roche)){c.zone='discard';c.visibility={scope:'public'};}
 m['finishBattleRound']();clean(m);expect(m['startNextRound']()).toBe(true);clean(m);
 expect(m.state.round.roundNumber).toBe(2);expect(hand(m,roche)).toHaveLength(0);
 const placements=listEventRuleCandidates(m.state,m.state.abilityRuntime!.pack,['event_battlefield']);
 if(placements.length)moveEventRuleCandidates(m.state,m.state.abilityRuntime!.pack,placements.map(c=>c.token),'event_discard');
 const before=hand(m,id).length;expect(before).toBeGreaterThan(0);
 const old=m.state.abilityRuntime!.events.filter(e=>e.type==='injury_random_discard').length;
 actionEntry(m);clean(m);
 expect(hand(m,roche)).toHaveLength(3);expect(hand(m,id)).toHaveLength(before-1);
 const ev=m.state.abilityRuntime!.events;
 expect(ev.filter(e=>e.type==='injury_random_discard')).toHaveLength(old+1);
 const refilled=ev.findIndex(e=>e.type===SHIFT_COMPLETE&&e.roundNumber===2);expect(refilled).toBeGreaterThanOrEqual(0);
 expect(refilled).toBeLessThan(ev.findLastIndex(e=>e.type==='injury_random_discard'));
 expect(m.state.abilityRuntime!.processedEvents.filter(e=>e==='action-turn-start:2:p1')).toHaveLength(1);
},30000);

it('a real next-round ordinary Suzuka window cannot rewind past an already consumed Roche skip',()=>{
 const m=room(3,false,false,true);actionEntry(m);
 m.state.round.activePhase='battle';
 for(const c of m.state.cards.filter(c=>c.ownerPlayerId==='p4'&&(c.zone==='hand'||c.zone==='deck'))){c.zone='discard';c.visibility={scope:'public'};}
 m['finishBattleRound']();expect(m['startNextRound']()).toBe(true);
 const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d?.interaction?.kind).toBe('automatic_recycle_keep_v1');expect(d.controllerId).toBe('p4');
 expect(m.state.round.activePhase).toBe('round_start');
 const r=signed(m),opening=(r.state as typeof r.state&{modeState:{roundOpening:{drawCursor:number}}}).modeState.roundOpening;
 const skip=Number(r.state.abilityRuntime!.events.find(e=>e.type===SHIFT_SKIP&&e.roundNumber===2)!.details!.cursor);
 expect(skip).toBeGreaterThanOrEqual(3);expect(opening.drawCursor).toBe(skip+2);opening.drawCursor=skip-2;
 expect(validShiftedRefillState(r.state)).toBe(false);expect(()=>signed(r)).toThrow();
 expect(r.dispatchPlayerAction('p4',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
},30000);