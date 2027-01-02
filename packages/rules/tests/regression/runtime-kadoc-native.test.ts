import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { humans,choose,finishOpening,referenceSevenMasters,referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { KADOC_STOCK } from '../../src/ability/kadoc-contract';
import { validKadocHistory } from '../../src/ability/kadoc-native';
function opened(){return createMatchSession({seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.kadoc',...referenceSevenMasters.slice(1)],startingServantIds:referenceSevenServants})}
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
function quickFixture(){
 const m=createMatchSession({seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.kadoc',...referenceSevenMasters.slice(1)],startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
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
 activate(m,actor,asc.instanceId,'kadoc.quick-expansion');
 const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.target.id).toBe('kadoc-quick-expansion-target');
 return {m,actor,foe,asc,mana,enemyMana,d};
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
 expect(validKadocHistory(m.state)).toBe(true);
},20000);

import {movementExitBlocked} from '../../src/ability/movement-locks';
it('real Survival placement blocks the opponent exit, not Kadoc, and a real battle win opens exactly one additional expansion',()=>{
 const {m,actor,foe,d}=quickFixture();
 choose(m,actor,[d.candidates.find(id=>id.includes(KADOC_SURVIVAL))!]);
 expect(movementExitBlocked(m.state,foe)).toBe(true);expect(movementExitBlocked(m.state,actor)).toBe(false);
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
 expect(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())))).toBeDefined();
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
