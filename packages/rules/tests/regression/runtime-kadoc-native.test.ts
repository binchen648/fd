import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { humans,choose,finishOpening } from '../acceptance/seven-roster-test-helpers';
import { KADOC_STOCK } from '../../src/ability/kadoc-contract';
import { validKadocHistory } from '../../src/ability/kadoc-native';
function opened(){return createMatchSession({seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.kadoc','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']})}
it('Kadoc authentic opening expansion shows actual two events, swaps one native Russia and completes a second choice',()=>{
 const m=opened(),s=m.state,r=s.abilityRuntime!,p=s.players.find(p=>p.masterCardId==='master.kadoc')!;
 const decision=r.pendingDecision!;
 expect(decision.target.id).toBe('kadoc-expansion-replacement');
 const receipts=r.events.filter(e=>e.type==='kadoc_expansion_offer');
 expect(receipts).toHaveLength(1);
 expect(JSON.parse(receipts[0]!.details!.shown!).map((e:{eventCardId:string})=>e.eventCardId)).toEqual(s.eventDeck!.slice(0,2));
 for(const [id,n] of Object.entries(KADOC_STOCK)){expect(s.eventOutsideGame!.filter(x=>x===id)).toHaveLength(n);expect(s.eventDeck!.filter(x=>x===id)).toHaveLength(0)}
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(restored.state.abilityRuntime!.pendingDecision).toEqual(decision);
 for(const viewer of [p.id,'p3','spectator:kadoc']){const view=restored.getPlayerView(viewer);expect(view.lastKadocExpansion?.eventIds).toEqual(s.eventDeck!.slice(0,2));expect(JSON.stringify(view.lastKadocExpansion)).not.toContain('ruleInstanceId');if(viewer!==p.id)expect(view.pendingDecision).toBeUndefined();}
 choose(m,p.id,[decision.candidates[0]!]);
 for(const viewer of ['p3','spectator:kadoc'])expect(JSON.stringify(m.getClientProjection(viewer))).not.toContain(decision.candidates[0]);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='kadoc_expansion_settled')).toHaveLength(1);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='kadoc_expansion_offer')).toHaveLength(2);
 expect(Object.keys(KADOC_STOCK).some(id=>m.state.eventDeck!.includes(id))).toBe(true);
 choose(m,p.id,[]);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='kadoc_expansion_settled')).toHaveLength(2);
 expect(validKadocHistory(m.state)).toBe(true);
 finishOpening(m);
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())))).toBeDefined();
},20000);
import { activate, dispatch, playPair } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { kadocQuickSource,kadocQuickPowerSource } from '../../src/ability/kadoc-native';
import { KADOC_FROZEN,KADOC_SURVIVAL,KADOC_EDICT } from '../../src/ability/kadoc-contract';
function quickReady(){
 const m=createMatchSession({seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.kadoc','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 finishOpening(m);const actor=m.state.players.find(p=>p.masterCardId==='master.kadoc')!.id;
 const foe=m.state.players.find(p=>p.id!==actor)!.id;
 const s=m.state;
 for(const p of s.players){p.mana=20;p.locationId=p.id===actor||p.id===foe?'miyama_town':'recon';}
 s.currentSituationModifiers=[];
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 dispatch(m,actor,{type:'skip_normal_move'});
 const provider=m.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,actor,provider.instanceId,'sc-shakespeare-2.role-reversal');
 const asc=m.state.cards.find(c=>c.definitionId==='master.kadoc.skill.ascension')!;
 expect(asc.generatedBy).toBe(provider.instanceId);
 playPair(m,actor,asc.instanceId);
 expect(kadocQuickSource(m.state,actor)?.instanceId).toBe(asc.instanceId);
 const mana=m.state.players.find(p=>p.id===actor)!.mana,enemyMana=m.state.players.find(p=>p.id===foe)!.mana;
 return {m,actor,foe,asc,mana,enemyMana};
}
function quickFixture(){
 const f=quickReady();activate(f.m,f.actor,f.asc.instanceId,'kadoc.quick-expansion');
 const d=f.m.state.abilityRuntime!.pendingDecision!;
 expect(d.target.id).toBe('kadoc-quick-expansion-target');
 return {...f,d};
}
it('native Quick Expansion from true Shakespeare grant and paid skill places a real Russian event, with Frozen mana loss and immunity',()=>{
 const {m,actor,foe,asc,mana,enemyMana,d}=quickFixture();
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state.abilityRuntime!.pendingDecision?.id).toBe(d.id);
 const option=d.candidates.find(id=>id.includes(KADOC_FROZEN))!;
 expect(option).toBeDefined();choose(m,actor,[option]);
 expect(m.state.eventPlacements.at(-1)?.eventCardId).toBe(KADOC_FROZEN);
 expect(m.state.players.find(p=>p.id===actor)!.mana).toBe(mana);
 expect(m.state.players.find(p=>p.id===foe)!.mana).toBe(enemyMana-2);
 expect(kadocQuickPowerSource(m.state,actor,'miyama_town')?.instanceId).toBe(asc.instanceId);
 const publicChange=m.getClientProjection(foe).logs.flatMap(log=>Array.isArray(log.payload?.tableJournal)?log.payload.tableJournal:[]).find(row=>row.kind==='public_board_change'&&row.eventName==='冻土');
 expect(publicChange).toEqual({kind:'public_board_change',actor,change:'event_placed',locationId:'miyama_town',eventName:'冻土'});
 expect(validKadocHistory(m.state)).toBe(true);
},20000);

import {movementExitBlocked} from '../../src/ability/movement-locks';
import {movePlayer} from '../../src/core/movement';
it('real Survival placement blocks the opponent exit, not Kadoc, and a real battle win opens exactly one additional expansion',()=>{
 const {m,actor,foe,d}=quickFixture();
 choose(m,actor,[d.candidates.find(id=>id.includes(KADOC_SURVIVAL))!]);
 expect(movementExitBlocked(m.state,foe)).toBe(true);expect(movementExitBlocked(m.state,actor)).toBe(false);
 expect(movePlayer(m.state,{playerId:foe,to:'shinto',movementKind:'effect'}).reason).toBe('movement_locked');
 m.state.players.find(p=>p.id===foe)!.vp=10;
 m.state.round.activePhase='battle';m.state.round.prioritySeat=7;
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toContain(actor);
 const offers=m.state.abilityRuntime!.events.filter(e=>e.type==='kadoc_expansion_offer'&&e.abilityId==='kadoc.victory');
 expect(offers).toHaveLength(1);
 expect(m.state.abilityRuntime!.pendingDecision?.id).toBe(offers[0]!.resultId);

 choose(m,actor,[]);
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(m.state.abilityRuntime!.events.some(e=>e.type==='victory_points_committed'&&e.abilityId===KADOC_SURVIVAL+'.battle-loss'&&e.playerId===foe&&e.delta===-3)).toBe(true);
 expect(validKadocHistory(m.state)).toBe(true);
 expect(m.state.eventDiscardPile?.some(e=>e.eventCardId===KADOC_SURVIVAL)).toBe(true);
 const afterCleanup=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 // The existing physical discard→deck writer legally loses the transient placement id.
 const oldPlacement=afterCleanup.state.eventDiscardPile!.find(e=>e.eventCardId===KADOC_SURVIVAL)!;
 const restoredPack=afterCleanup.state.abilityRuntime!.pack;
 const returnCandidate=listEventRuleCandidates(afterCleanup.state,restoredPack,['event_discard']).find(e=>e.ruleInstanceId===oldPlacement.ruleInstanceId)!;
 moveEventRuleCandidates(afterCleanup.state,restoredPack,[returnCandidate.token],'event_deck');
 expect(afterCleanup.state.eventDeck).toContain(KADOC_SURVIVAL);
 expect([...afterCleanup.state.eventPlacements,...afterCleanup.state.eventDiscardPile!].some(e=>e.ruleInstanceId===oldPlacement.ruleInstanceId)).toBe(false);
 expect(validKadocHistory(afterCleanup.state)).toBe(true);
 expect(restoreMatchSession(JSON.parse(JSON.stringify(afterCleanup.serializeSession())))).toBeDefined();
 // A bounded end-of-pile setup performed through the same physical event mover;
 // the actual ordinary draw path must recycle the sole remaining discard occurrence.
 const state=m.state,pack=state.abilityRuntime!.pack;
 const remaining=listEventRuleCandidates(state,pack,['event_deck']);
 if(remaining.length)moveEventRuleCandidates(state,pack,remaining.map(row=>row.token),'event_outside_game');
 const ordinaryDiscards=listEventRuleCandidates(state,pack,['event_discard']).filter(row=>row.eventCardId!==KADOC_SURVIVAL);
 if(ordinaryDiscards.length)moveEventRuleCandidates(state,pack,ordinaryDiscards.map(row=>row.token),'event_outside_game');
 expect(state.eventDeck).toHaveLength(0);expect(state.eventDiscardPile?.map(e=>e.eventCardId)).toEqual([KADOC_SURVIVAL]);
 (m as unknown as {placeEvent(target:typeof state,location:'miyama_town',visibility:'public'):void}).placeEvent(state,'miyama_town','public');
 expect(state.eventDiscardPile).toHaveLength(0);expect(state.eventPlacements.at(-1)?.eventCardId).toBe(KADOC_SURVIVAL);
 expect(validKadocHistory(state)).toBe(true);
},20000);
it('real Imperial Edict applies post-battle VP to actual absence and additional earned VP outside all battlefields',()=>{
 const {m,actor,foe,d}=quickFixture();
 choose(m,actor,[d.candidates.find(id=>id.includes(KADOC_EDICT))!]);
 const before=m.state.players.find(p=>p.id===foe)!.vp;
 m.state.players.forEach(p=>{if(p.id!==actor&&p.id!==foe){p.locationId='recon';p.vp=20;}});
 m.state.round.activePhase='battle';m.state.round.prioritySeat=7;
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toContain(actor);
 choose(m,actor,[]);
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const losses=m.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_committed'&&e.abilityId===KADOC_EDICT+'.battle-loss');
 expect(losses.some(l=>l.playerId===actor||l.playerId===foe)).toBe(false);
 expect(losses).toHaveLength(5);expect(losses.every(l=>l.delta===-4)).toBe(true);
 expect(m.state.abilityRuntime!.events.some(e=>e.type==='victory_points_committed'&&e.abilityId===KADOC_EDICT+'.battle-loss')).toBe(true);
 expect(m.state.players.find(p=>p.id===foe)!.vp).toBeGreaterThanOrEqual(before-10);
},20000);

import {LOSTBELT_EVENT_IDS} from '../../src/core/alien-lostbelt-event-pile';
import {getMasterSaintQuartz} from '../../src/core/saint-quartz';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../../src/ability/event-rule';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
it('Russia physical stock is independent of real U-Olga dedicated eight and official Kadoc quartz is five',()=>{
 const m=createMatchSession({seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.kadoc','master.u-olga-marie','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=m.state;
 expect(getMasterSaintQuartz('master.kadoc')).toBe(5);
 expect(s.lostbeltEventPile?.remaining.slice().sort()).toEqual([...LOSTBELT_EVENT_IDS].sort());
 expect(s.eventOutsideGame?.filter(id=>id in KADOC_STOCK)).toHaveLength(8);
 expect(s.eventOutsideGame?.some(id=>(LOSTBELT_EVENT_IDS as readonly string[]).includes(id))).toBe(false);
 expect(s.eventDeck?.some(id=>id in KADOC_STOCK||(LOSTBELT_EVENT_IDS as readonly string[]).includes(id))).toBe(false);
 expect(validKadocHistory(s)).toBe(true);
 finishOpening(m);
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())))).toBeDefined();
},20000);
it('Quick Expansion earns printed five VP only when no Russia outside remains, without opening a dead choice',()=>{
 const {m,actor,asc}=quickReady(),s=m.state,r=s.abilityRuntime!;
 // Bounded stock exhaustion: move each genuine outside Russia occurrence through the normal physical event writer.
 const russian=listEventRuleCandidates(s,r.pack,['event_outside_game']).filter(c=>c.eventCardId in KADOC_STOCK);
 moveEventRuleCandidates(s,r.pack,russian.map(c=>c.token),'event_deck');
 expect(s.eventOutsideGame?.some(id=>id in KADOC_STOCK)).toBe(false);
 const base=s.players.find(p=>p.id===actor)!.vp;
 activate(m,actor,asc.instanceId,'kadoc.quick-expansion');
 expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(m.state.players.find(p=>p.id===actor)!.vp).toBe(base+5);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId==='kadoc.quick-expansion').map(e=>e.delta)).toEqual([5]);
 expect(validKadocHistory(m.state)).toBe(true);
},20000);
it('workshop end loses exactly one VP but recon does not trigger Kadoc insecurity',()=>{
 for(const locationId of ['magic_workshop','recon'] as const){
  const m=opened();finishOpening(m);const s=m.state,p=s.players.find(p=>p.masterCardId==='master.kadoc')!;
  p.vp=10;p.locationId=locationId;
  advanceAbilityPhase(s,'round_end',s.round.roundNumber);
  const losses=s.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId==='kadoc.insecurity');
  expect(losses.map(e=>e.delta)).toEqual(locationId==='magic_workshop'?[-1]:[]);
  expect(s.players.find(q=>q.id===p.id)!.vp).toBe(locationId==='magic_workshop'?9:10);
 }
},20000);
it('signed native sample and stock cannot be removed, repeated, or forged',()=>{
 const m=opened(),s=m.state;
 const copy=()=>structuredClone(s);
 const removed=copy();removed.eventOutsideGame!.splice(removed.eventOutsideGame!.findIndex(id=>id===KADOC_FROZEN),1);expect(validKadocHistory(removed)).toBe(false);
 const forged=copy();forged.abilityRuntime!.pendingDecision!.candidates.push('0|fake');expect(validKadocHistory(forged)).toBe(false);
 const duplicate=copy(),r=duplicate.abilityRuntime!;r.events.push(structuredClone(r.events.find(e=>e.type==='kadoc_expansion_offer')!));expect(validKadocHistory(duplicate)).toBe(false);
 const lost=copy(),raw=lost.abilityRuntime!;raw.events=raw.events.filter(e=>e.type!=='kadoc_russia_initialized');expect(validKadocHistory(lost)).toBe(false);
 const proof=copy();proof.abilityRuntime!.events.find(e=>e.type==='kadoc_expansion_offer')!.details!.shown='[]';expect(validKadocHistory(proof)).toBe(false);
},20000);
it('owner-view AI legally completes both genuine setup expansion decisions',()=>{
 const m=opened(),actor=m.state.players.find(p=>p.masterCardId==='master.kadoc')!.id,policy=new HeuristicPolicy();
 for(let i=0;i<2;i++){
  const matchView=m.getClientProjection(actor),view=matchView.view;
  const decision=policy.decide({view,matchView,seed:20270102,seat:view.players.find(p=>p.id===actor)!.seat,playerId:actor,config:{difficulty:'standard'},memory:createAiPublicMemory(matchView)});
  expect(decision.command.type).toBe('choose_target');
  expect(m.dispatchPlayerAction(actor,decision.command).ok).toBe(true);
 }
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='kadoc_expansion_settled')).toHaveLength(2);
 expect(validKadocHistory(m.state)).toBe(true);
},20000);

it('actual battle expansion with an empty deck and empty discard completes instead of opening a dead window',()=>{
 const {m,actor}=quickReady(),s=m.state,pack=s.abilityRuntime!.pack;
 const available=listEventRuleCandidates(s,pack,['event_deck','event_discard']);
 if(available.length)moveEventRuleCandidates(s,pack,available.map(e=>e.token),'event_outside_game');
 expect(s.eventDeck).toHaveLength(0);expect(s.eventDiscardPile).toHaveLength(0);
 s.round.activePhase='battle';s.round.prioritySeat=7;
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toContain(actor);
 const offers=m.state.abilityRuntime!.events.filter(e=>e.type==='kadoc_expansion_offer'&&e.abilityId==='kadoc.victory');
 expect(offers).toHaveLength(1);expect(offers[0]?.details?.shown).toBe('[]');
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='kadoc_expansion_settled'&&e.abilityId==='kadoc.victory')).toHaveLength(1);
 expect(m.state.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe('kadoc.victory');
 expect(validKadocHistory(m.state)).toBe(true);
},20000);

it('historical exact selection cannot name a different actual Russian physical placement even with changed proof text',()=>{
 const {m,actor,d}=quickFixture();choose(m,actor,[d.candidates.find(id=>id.includes(KADOC_FROZEN))!]);
 const forged=structuredClone(m.state),r=forged.abilityRuntime!;
 const fact=r.events.find(e=>e.type==='kadoc_quick_settled')!;
 const old='kadoc-expansion-proof:'+JSON.stringify(fact);
 fact.details!.eventCardId=KADOC_SURVIVAL;
 r.processedEvents=r.processedEvents.map(k=>k===old?'kadoc-expansion-proof:'+JSON.stringify(fact):k);
 expect(validKadocHistory(forged)).toBe(false);
 const missingPlacement=structuredClone(m.state),missingRuntime=missingPlacement.abilityRuntime!;
 const missingFact=missingRuntime.events.find(e=>e.type==='kadoc_quick_settled')!;
 const genuineProof='kadoc-expansion-proof:'+JSON.stringify(missingFact);
 expect(missingPlacement.eventPlacements.some(e=>e.ruleInstanceId===missingFact.details!.placementId&&e.eventCardId===KADOC_FROZEN)).toBe(true);
 missingFact.details!.placementId='event-rule-999999';
 missingRuntime.processedEvents=missingRuntime.processedEvents.map(k=>k===genuineProof?'kadoc-expansion-proof:'+JSON.stringify(missingFact):k);
 expect(validKadocHistory(missingPlacement)).toBe(false);
 const openedMatch=opened(),pending=openedMatch.state.abilityRuntime!.pendingDecision!;
 choose(openedMatch,pending.controllerId,[pending.candidates[0]!]);choose(openedMatch,pending.controllerId,[]);
 const tampered=structuredClone(openedMatch.state),history=tampered.abilityRuntime!;
 const settled=history.events.find(e=>e.type==='kadoc_expansion_settled'&&e.details?.selected)!;
 const oldSettled='kadoc-expansion-proof:'+JSON.stringify(settled);settled.details!.outgoing=KADOC_EDICT;
 history.processedEvents=history.processedEvents.map(k=>k===oldSettled?'kadoc-expansion-proof:'+JSON.stringify(settled):k);
 expect(validKadocHistory(tampered)).toBe(false);
},20000);
