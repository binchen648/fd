import {expect,it} from 'vitest';
import {advanceAbilityPhase,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../../src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {hasAshwatthamaAngerDouble,ashwatthamaAngerDoubleKey,ashwatthamaDustBonus,ashwatthamaDustBonusKey,ASHWATTHAMA_S1,ASHWATTHAMA_S3,ASHWATTHAMA_DUST_ABILITY,ASHWATTHAMA_DUST_TARGET,ASHWATTHAMA_EXTRA_SITUATION_TARGET,ashwatthamaExtraSituationDueKey} from '../../src/ability/ashwatthama-abilities';
import {dispatch,finishOpening,humans,playPair,activate,choose} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'ashwatthama-history-authority-test',persistenceScope:'ashwatthama-history-authority-test'};
function table(definitionId=ASHWATTHAMA_S1){
 const m=createMatchSession({...auth,seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.waver'],
  startingServantIds:['servant.ashwatthama','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpening(m);const s=m.state;
 if(definitionId===ASHWATTHAMA_S3){
   const first=s.currentSituationCardId!;
   (m as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();
   expect(s.situationDiscardPile).toContain(first);
   delete s.modeState!.roundOpening;
   (m as unknown as {startRound(round:number,state:unknown,seat:number):void}).startRound(2,s,1);
   expect(s.round.roundNumber).toBe(2);
   expect(s.situationDiscardPile).toContain(first);
 }
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'recon';p.mana=16;p.vp=10;}
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 const a=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===definitionId)!;
 dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',a.instanceId);
 expect(s.cards.find(c=>c.instanceId===a.instanceId)?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.attackPlayFacts?.some(row=>row.instanceId===a.instanceId&&row.playerId==='p1')).toBe(true);
 return {m,s,a};
}
it('uncommitted anger usage claim cannot grant a doubled situation bonus',()=>{
 const {s}=table(),r=s.abilityRuntime!;
 expect(hasAshwatthamaAngerDouble(s,'p1')).toBe(false);
 r.abilityUsage[ashwatthamaAngerDoubleKey('p1')]=s.round.roundNumber;
 expect(hasAshwatthamaAngerDouble(s,'p1')).toBe(false);
},15000);
it('uncommitted dust usage claim cannot grant six power without actually moving situations',()=>{
 const {s}=table(),r=s.abilityRuntime!,source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ASHWATTHAMA_S3)!;
 const burnedBefore=[...(s.burnedSituationCardIds??[])];
 expect(ashwatthamaDustBonus(s,source.instanceId)).toBe(0);
 r.abilityUsage[ashwatthamaDustBonusKey(source.instanceId,s.round.roundNumber)]=6;
 expect(s.burnedSituationCardIds??[]).toEqual(burnedBefore);
 expect(ashwatthamaDustBonus(s,source.instanceId)).toBe(0);
},15000);
it('an unearned next-round key cannot create a real additional situation offer from the legal discard pile',()=>{
 const {m,s}=table();
 const actualDiscarded=s.currentSituationCardId!;
 expect(actualDiscarded).toBeDefined();
 (m as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();
 expect(m.state.situationDiscardPile).toContain(actualDiscarded);
 delete m.state.modeState!.roundOpening;
 // The physical S2 exists but has never played or activated its action.
 m.state.abilityRuntime!.abilityUsage[ashwatthamaExtraSituationDueKey('p1')]=2;
 (m as unknown as {startRound(round:number,state:unknown,startingSeat:number):void}).startRound(2,m.state,1);
 expect(m.state.abilityRuntime!.pendingDecision?.target.id).not.toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);
},15000);
it('native Dust declaration and actual removal settle exactly once across signed restore; deleting either or both proof sides is rejected',()=>{
 let {m,s,a}=table(ASHWATTHAMA_S3);
 activate(m,'p1',a.instanceId,ASHWATTHAMA_DUST_ABILITY);
 let d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(ASHWATTHAMA_DUST_TARGET);
 expect(d.candidates.length).toBeGreaterThan(0);
 expect(d.candidates.every(id=>!s.burnedSituationCardIds?.includes(id))).toBe(true);
 const chosen=d.candidates[0]!;
 expect(s.situationDiscardPile).toContain(chosen);expect(s.burnedSituationCardIds??[]).not.toContain(chosen);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
 m=restoreMatchSession(m.serializeSession(),auth);s=m.state;d=s.abilityRuntime!.pendingDecision!;
 const id=d.id;choose(m,'p1',[chosen]);
 expect(s.situationDiscardPile).not.toContain(chosen);expect(s.burnedSituationCardIds).toContain(chosen);
 expect(ashwatthamaDustBonus(s,a.instanceId)).toBe(2);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
 m=restoreMatchSession(m.serializeSession(),auth);s=m.state;
 expect(ashwatthamaDustBonus(s,a.instanceId)).toBe(2);
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:id,selectedIds:[chosen]}).ok).toBe(false);
 for(const variant of ['receipt','witness','both','duplicate'] as const){
   const row=structuredClone(s),r=row.abilityRuntime!;
   const event=r.events.find(e=>e.type==='ashwatthama_dust_settled'&&e.triggerEventId===id)!;
   const key=r.processedEvents.find(k=>k.startsWith('ashwatthama-dust-settled:')&&k.includes(id))!;
   expect(event).toBeDefined();expect(key).toBeDefined();
   if(variant==='receipt'||variant==='both')r.events=r.events.filter(e=>e!==event);
   if(variant==='witness'||variant==='both')r.processedEvents=r.processedEvents.filter(k=>k!==key);
   if(variant==='duplicate'){r.events.push(structuredClone(event));r.processedEvents.push(key);}
   expect(isDeferredAbilityRuntimeProvenanceValidForRestore(row),variant).toBe(false);
 }
 // Deleting both dedicated receipt tables AND the materialized gain cannot
 // erase this genuinely committed shared phase use.
 const erased=structuredClone(s), er=erased.abilityRuntime!;
 er.events=er.events.filter(e=>e.type!=='ashwatthama_phase_committed'&&e.type!=='ashwatthama_dust_settled');
 er.processedEvents=er.processedEvents.filter(k=>!k.startsWith('ashwatthama-phase-commit:')&&!k.startsWith('ashwatthama-dust-settled:'));
 delete er.abilityUsage[ashwatthamaDustBonusKey(a.instanceId,s.round.roundNumber)];
 expect(er.abilityUsage[`phase_action:${s.round.roundNumber}:${a.instanceId}:${ASHWATTHAMA_DUST_ABILITY}`]).toBe(1);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(erased)).toBe(false);
 const materialized=structuredClone(s);
 delete materialized.abilityRuntime!.abilityUsage[ashwatthamaDustBonusKey(a.instanceId,s.round.roundNumber)];
 expect(ashwatthamaDustBonus(materialized,a.instanceId)).toBe(2);
},20000);