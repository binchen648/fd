import {expect,it} from 'vitest';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {buildAshwatthamaCurseDecision,validAshwatthamaCurseDecision,ASHWATTHAMA_S1,ASHWATTHAMA_CURSE_ABILITY} from '../../src/ability/ashwatthama-abilities';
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
it('cannot create a mandatory victory charge for a genuinely played active S1 before any actual victory',()=>{
 const {m,s,a}=table();
 advanceAbilityPhase(s,'battle',s.round.roundNumber);
 expect(s.battleResults).toHaveLength(0);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 const forged=buildAshwatthamaCurseDecision({sourceCardId:a.instanceId,abilityId:ASHWATTHAMA_CURSE_ABILITY,controllerId:'p1',variables:{},selections:{}},'forged-ashwatthama-curse');
 expect(validAshwatthamaCurseDecision(s,forged)).toBe(false);
 s.abilityRuntime!.pendingDecision=forged;
 // A wholly authenticated server save cannot turn an invented continuation
 // into real game history; this is deliberately not a real victory receipt.
 expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();
},15000);
