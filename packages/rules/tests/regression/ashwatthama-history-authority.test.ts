import {expect,it} from 'vitest';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {createMatchSession} from '../../src/match-session';
import {hasAshwatthamaAngerDouble,ashwatthamaAngerDoubleKey,ashwatthamaDustBonus,ashwatthamaDustBonusKey,ASHWATTHAMA_S1,ASHWATTHAMA_S3,ASHWATTHAMA_EXTRA_SITUATION_TARGET,ashwatthamaExtraSituationDueKey} from '../../src/ability/ashwatthama-abilities';
import {dispatch,finishOpening,humans,playPair} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'ashwatthama-history-authority-test',persistenceScope:'ashwatthama-history-authority-test'};
function table(){
 const m=createMatchSession({...auth,seed:20261230,preserveRosterOrder:true,humanPlayerIds:humans,
  startingMasterIds:['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.waver'],
  startingServantIds:['servant.ashwatthama','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpening(m);const s=m.state;
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'recon';p.mana=16;p.vp=10;}
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 const a=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ASHWATTHAMA_S1)!;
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